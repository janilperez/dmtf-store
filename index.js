const CART_KEY = "dtmf_cart_v1";

/* ---- HELPERS ---- */

function formatMoney(n) { 
  const num = Number(n) || 0;
  return `$${num.toFixed(2)} AUD`;
}

function readCart() { // loads cart data from localStorage
  try {
    const raw = localStorage.getItem(CART_KEY);
    return raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
}

function writeCart(cart) { // saves cart data to localStorage
  localStorage.setItem(CART_KEY, JSON.stringify(cart));
}

/* ---- CART BADGE ---- */

function ensureBadge() { 
  if (!$(".cart-badge").length) {
    $(".cart-icon").wrap('<span class="cart-icon-wrap"></span>');
    $(".cart-icon-wrap").append(
      '<span class="cart-badge" aria-live="polite" aria-atomic="true">0</span>'
    );
  }
}

function updateCartBadge() { 
  const cart = readCart();
  const totalItems = cart.reduce((sum, item) => sum + (Number(item.qty) || 0), 0);
  const $badge = $(".cart-badge");
  if (totalItems > 0) $badge.text(totalItems).show();
  else $badge.hide();
}

/* ---- DISPLAYING ITEMS IN THE CART ---- */

function renderCart() {
  const cart = readCart();

  const $items = $(".cart-items");
  const $tpl = $items.find(".cart-row.template");
  const $empty = $items.find(".cart-empty");
  const $subtotal = $(".subtotal-amount");
  const $footer = $(".cart-footer");

  $items.find(".cart-row:not(.template)").remove();  

  // if cart is empty, show message and hide footer
  if (cart.length === 0) { 
    $empty.prop("hidden", false);
    $subtotal.text(formatMoney(0));
    $footer.hide();
    updateCartBadge();
    return;
  }

  // otherwise, show items + footer
  $empty.prop("hidden", true);
  $footer.show();

  let subtotal = 0;

  cart.forEach((item) => {
    const qty = Number(item.qty) || 0;
    const price = Number(item.price) || 0;
    const lineTotal = price * qty; // single row total = price × qty

    // clone template row and fill content
    const $row = $tpl.clone(true, true)
      .removeClass("template")
      .prop("hidden", false)
      .attr("data-id", item.id);

    $row.find(".cart-image").attr("src", item.image || "").attr("alt", item.title || "");
    $row.find(".title").text(item.title || "");
    $row.find(".size-label").text(`SIZE: ${item.size || ""}`);
    $row.find(".qty-num").text(qty);
    $row.find(".line-price").text(formatMoney(lineTotal));

    subtotal += lineTotal; // add each line to subtotal
    $items.append($row);
  });

  // show subtotal at the bottom
  $subtotal.text(formatMoney(subtotal));
  updateCartBadge();
}

/* ---- ADD ITEMS TO CART ---- */

function addItemToCartFromProduct($product, size) {
  const title = $product.find("h3").first().text().trim();
  const priceText = $product.find(".price").first().text();
  const price = parseFloat(priceText.replace(/[^0-9.]/g, "")) || 0;
  const image = $product.find("img").first().attr("src") || "";
  const id = `${title}__${size}`;

  const cart = readCart();
  const existing = cart.find((i) => i.id === id);

  if (existing) {
    existing.qty = (Number(existing.qty) || 0) + 1;
  } else {
    cart.push({ id, title, size, price, image, qty: 1 }); // add new item
  }

  writeCart(cart);
  renderCart();
}

/* ---- CHANGE QTY ---- */

function changeQty(id, delta) {
  const cart = readCart();
  const item = cart.find((i) => i.id === id);
  if (!item) return;

  const next = (Number(item.qty) || 0) + (Number(delta) || 0);
  if (next <= 0) {
    writeCart(cart.filter((i) => i.id !== id)); // remove item if qty <= 0
  } else {
    item.qty = next;
    writeCart(cart); // otherwise update qty
  }
  renderCart();
}

/* ---- REMOVE ITEM ---- */

function removeItem(id) {
  const newCart = readCart().filter((i) => i.id !== id);
  writeCart(newCart);
  renderCart();
}

/* ---- EVENT SETUP ---- */

$(function () {
  ensureBadge();
  renderCart(); 

   // add to cart from product card
  $(document).on("click", ".product .size-btn", function () {
    const size = $(this).text().trim();
    const $product = $(this).closest(".product");
    addItemToCartFromProduct($product, size);
  });

   // in-cart controls (+ / − / trash)
  $(".cart-items")
    .on("click", ".btn-plus", function () {
      const id = String($(this).closest(".cart-row").data("id"));
      changeQty(id, +1);
    })
    .on("click", ".btn-minus", function () {
      const id = String($(this).closest(".cart-row").data("id"));
      changeQty(id, -1);
    })
    .on("click", ".btn-remove", function () {
      const id = String($(this).closest(".cart-row").data("id"));
      removeItem(id);
    });
});
