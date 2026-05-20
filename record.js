// === Grab elements from the page (buttons, record, labels, etc.) ===
const audio = document.getElementById("audio");
const playPauseBtn = document.getElementById("playPauseBtn");
const flipBtn = document.getElementById("flipBtn");
const recordWrapper = document.querySelector(".record-wrapper");
const record = document.querySelector(".record");
const tonearm = document.querySelector(".tonearm");

const recordLabelFront = document.getElementById("recordLabelFront");
const recordLabelBack = document.getElementById("recordLabelBack");

const albumCover = document.querySelector(".album-cover");

// === Optional Web Audio analyser variables (for visualiser effects) ===
let audioCtx;
let analyser;
let dataArray;
let vizRafId = null;

const albumWrapper = document.querySelector(".album-wrapper");

// === Settings for timing, animation speeds, tonearm angles, delays ===
const ARM_ANIM_MS = 800;     
const FLIP_MS = 1500;        
const FLIP_HALF_MS = FLIP_MS / 3; 
const NOTES_DELAY_MS = 2500; 
const REST_ANGLE = 0;        
const START_ANGLE = 21;      
const END_ANGLE = 40;        

// === Current state of the turntable ===
let isPlaying = false;       
let isMoving = false;        
let currentSide = "A";       
let rotation = 0;            
let spinSpeed = 0.72;       
let spinning = false;        
let rafId = null;            
let notesTimeout = null;     

// === Function to remove the "music notes" visual effect ===
function resetNotesVisual() {
  if (notesTimeout) {
    clearTimeout(notesTimeout);
    notesTimeout = null;
  }
  albumWrapper.classList.remove("notes-on");
}

// === Data for Side A and Side B (audio + label images) ===
const sides = {
  A: {
    src: "music/side-a.mp3",
    frontImg: "images/record/side-a.jpg",
    backImg:  "images/record/side-b.jpg"
  },
  B: {
    src: "music/side-b.mp3",
    frontImg: "images/record/side-b.jpg",
    backImg:  "images/record/side-a.jpg"
  }
};

// === Sets the tonearm rotation angle using CSS variable ===
function setTonearmAngle(deg) {
  tonearm.style.setProperty("--tonearm-angle", deg + "deg");
}

// === Create analyser for visualiser (only once) ===
function initAudioAnalyser() {
  if (audioCtx) return; // prevent duplicates

  const AudioContext = window.AudioContext || window.webkitAudioContext;
  if (!AudioContext) return; // if browser is too old

  audioCtx = new AudioContext();
  analyser = audioCtx.createAnalyser();
  analyser.fftSize = 256; // resolution of audio data

  const bufferLength = analyser.frequencyBinCount;
  dataArray = new Uint8Array(bufferLength);

  const source = audioCtx.createMediaElementSource(audio);
  source.connect(analyser);
  analyser.connect(audioCtx.destination);
}

// (empty until you add visualiser display)
function startAudioViz() {}
function stopAudioViz() {}

// === Switch play icon between Play/Pause states ===
function updatePlayIcon() {
  const icon = playPauseBtn.querySelector(".icon");
  icon.classList.toggle("icon-play", !isPlaying);
  icon.classList.toggle("icon-pause", isPlaying);
}

// === Load a vinyl side: resets audio, tonearm, visuals ===
function loadSide(side) {
  currentSide = side;
  audio.src = sides[side].src;
  audio.currentTime = 0;

  setTonearmAngle(REST_ANGLE);
  tonearm.classList.remove("playing");
  tonearm.classList.add("resting");

  audio.pause();
  isPlaying = false;
  updatePlayIcon();

  // remove playback visuals
  albumWrapper.classList.remove("playing");
  albumCover.classList.remove("playing");

  stopAudioViz();
}

// === Start playing the loaded side ===
function playSide() {
  if (isPlaying || isMoving) return; // safety lock
  isMoving = true;

  tonearm.classList.remove("resting");
  tonearm.classList.add("playing");

  // place needle based on current audio time
  updateTonearmForCurrentTime();

  // delay so tonearm animation finishes first
  setTimeout(() => {
    audio.play();
    spinning = true;   // start rotating disk
    spin();

    isPlaying = true;
    updatePlayIcon();

    // show playback glow
    albumWrapper.classList.add("playing");
    albumCover.classList.add("playing");

    // show floating notes slightly later
    if (notesTimeout) clearTimeout(notesTimeout);
    notesTimeout = setTimeout(() => {
      albumWrapper.classList.add("notes-on");
      notesTimeout = null;
    }, NOTES_DELAY_MS);

    isMoving = false;
  }, ARM_ANIM_MS);
}

// === Pause music and reset tonearm + effects ===
function pauseSide() {
  if (!isPlaying || isMoving) return;
  isMoving = true;

  tonearm.classList.remove("playing");
  tonearm.classList.add("resting");
  setTonearmAngle(REST_ANGLE);

  audio.pause();
  spinning = false;
  cancelAnimationFrame(rafId); // stop rotation

  isPlaying = false;
  updatePlayIcon();

  albumWrapper.classList.remove("playing");
  albumCover.classList.remove("playing");
  resetNotesVisual();

  // small delay to match tonearm animation
  setTimeout(() => (isMoving = false), ARM_ANIM_MS);
}

// === Flip between Side A and B when button is clicked ===
flipBtn.addEventListener("click", () => {
  if (isMoving) return; // prevents double flipping
  resetNotesVisual();   // hide notes instantly
  isMoving = true;

  const newSide = currentSide === "A" ? "B" : "A";

  // === Moves the tonearm away and stops playback if needed ===
  const moveNeedleOff = () => {
    spinning = false;
    if (rafId) cancelAnimationFrame(rafId);

    if (isPlaying) {
      audio.pause();
      isPlaying = false;
      updatePlayIcon();
    }

    tonearm.classList.remove("playing");
    tonearm.classList.add("resting");
    setTonearmAngle(REST_ANGLE);
  };

  // === Main flip animation ===
  const doFlip = () => {
    const startRotation = rotation;

    // lock record spin visually during flip
    recordWrapper.style.transition = "";
    recordWrapper.style.transform = `rotate(${startRotation}deg)`;

    record.classList.add("flipping");
    record.classList.toggle("is-back", newSide === "B");

    // halfway: change label art
    setTimeout(() => {
      recordLabelFront.src = sides[newSide].frontImg;
      recordLabelBack.src  = sides[newSide].backImg;
    }, FLIP_HALF_MS);

    // finish flip
    setTimeout(() => {
      record.classList.remove("flipping");

      // return spin position smoothly to 0 degrees
      const RESET_SPIN_MS = 1800;
      recordWrapper.style.transition = `transform ${RESET_SPIN_MS}ms ease-out`;
      recordWrapper.style.transform = `rotate(0deg)`;

      // after reset, load the other side
      setTimeout(() => {
        recordWrapper.style.transition = "";
        rotation = 0;
        loadSide(newSide);
        isMoving = false;
      }, RESET_SPIN_MS);
    }, FLIP_MS);
  };

  // if tonearm is in playing position, move it off first
  if (tonearm.classList.contains("playing") || isPlaying) {
    moveNeedleOff();
    setTimeout(doFlip, ARM_ANIM_MS);
  } else {
    moveNeedleOff();
    doFlip();
  }
});

// === Click Play/Pause button ===
playPauseBtn.addEventListener("click", () => {
  if (!isPlaying) playSide();
  else pauseSide();
});

// === Adjust tonearm while audio plays ===
audio.addEventListener("timeupdate", () => {
  if (!isPlaying) return;
  updateTonearmForCurrentTime();
});

// === When song ends, stop everything ===
audio.addEventListener("ended", pauseSide);

// === initial vinyl load ===
loadSide("A");
updatePlayIcon();

// === Spinning animation (runs every frame while music plays) ===
function spin() {
  if (!spinning) return;

  rotation = (rotation + spinSpeed) % 360;
  recordWrapper.style.transform = `rotate(${rotation}deg)`;

  rafId = requestAnimationFrame(spin);
}

// === Convert music progress into tonearm angle ===
function updateTonearmForCurrentTime() {
  if (!audio.duration) {
    setTonearmAngle(START_ANGLE);
    return;
  }

  const progress = audio.currentTime / audio.duration;
  const angle = START_ANGLE + (END_ANGLE - START_ANGLE) * progress;
  setTonearmAngle(angle);
}
