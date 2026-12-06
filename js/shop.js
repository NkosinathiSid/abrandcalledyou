/*
 * shop.js
 * The product list, category tabs and search, the product quick view,
 * the shopping bag (which is sent as a WhatsApp order) and the
 * "type your name" woven label.
 */

/* ---------- Products ----------
 * To add a product, copy one block and change the details.
 *   id          short unique name, no spaces (also used by the 3D viewer)
 *   name        shown on the card
 *   colour      shown under the name
 *   category    one of the keys in CATEGORIES below
 *   images      photo file names in /img (without .jpg); the 2nd shows on hover
 *   tag         small gold label, e.g. "New" (leave "" for none)
 *   description shown in the quick view
 */
const PRODUCTS = [
  {
    id: "royal-set",
    name: "Pinstripe shirt & trouser set",
    colour: "Royal blue",
    category: "sets",
    images: ["p0", "p1", "p2"],
    tag: "New",
    description:
      "Two-piece set in fine pinstripe. Button-through shirt with flap pockets, tailored trouser with side adjusters.",
  },
  {
    id: "navy-set",
    name: "Pinstripe utility set",
    colour: "Navy",
    category: "sets",
    images: ["p6", "p5"],
    tag: "New",
    description: "Utility shirt with patch pockets and metal buttons, matching straight trouser.",
  },
  {
    id: "ds-suit",
    name: "Double-breasted suit",
    colour: "Sand",
    category: "suits",
    images: ["p4"],
    tag: "Bespoke",
    description: "Six-button double-breasted jacket with peak lapels and matching trouser. Made to measure.",
  },
  {
    id: "utility-shirt",
    name: "Pinstripe utility shirt",
    colour: "Navy",
    category: "shirts",
    images: ["p7", "p5"],
    tag: "",
    description: "Four patch pockets, gold-tone buttons, a sharp collar. Pairs with the matching trouser.",
  },
  {
    id: "you-knit",
    name: "YOU! knit cardigan",
    colour: "Red",
    category: "knit",
    images: ["p9"],
    tag: "Signature",
    description: "Chunky knit cardigan with the YOU! motif all over. Shown with white shirt and bow tie.",
  },
  {
    id: "animal-shirt",
    name: "Animal print shirt",
    colour: "Caramel / black",
    category: "shirts",
    images: ["p10"],
    tag: "",
    description: "Fluid statement shirt in a bold animal print. Regular collar, long sleeve.",
  },
  {
    id: "sig-tee",
    name: "Signature logo tee",
    colour: "White",
    category: "tees",
    images: ["p11"],
    tag: "",
    description: "Heavy cotton tee with A Brand Called YOU! script across the chest.",
  },
  {
    id: "royal-trouser",
    name: "Tailored pinstripe trouser",
    colour: "Royal blue",
    category: "sets",
    images: ["p1", "p2"],
    tag: "",
    description: "Flat-front trouser with button side adjusters and a clean break.",
  },
];

// Category tabs above the grid: [key, label]. "all" shows everything.
const CATEGORIES = [
  ["all", "New in"],
  ["sets", "Sets"],
  ["suits", "Suits"],
  ["shirts", "Shirts"],
  ["knit", "Knitwear"],
  ["tees", "T-shirts"],
];

const SIZES = ["S", "M", "L", "XL", "XXL", "Made to measure"];

/* ---------- State ---------- */

let activeCategory = "all";
let searchText = "";
let currentProduct = null; // the product open in the quick view
let chosenSize = "M";
let bag = loadLocal("abcy-bag", []); // [{ id, size }]

const findProduct = (id) => PRODUCTS.find((product) => product.id === id);

/* ---------- Category tabs and search ---------- */

const categoryBar = $("#cats");
categoryBar.innerHTML =
  CATEGORIES.map(([key, label]) => `<button data-c="${key}">${label}</button>`).join("") +
  `<input id="q" type="search" placeholder="Search" aria-label="Search products">`;

categoryBar.addEventListener("click", (event) => {
  const tab = event.target.closest("button[data-c]");
  if (!tab) return;
  activeCategory = tab.dataset.c;
  renderProducts();
});

$("#q").addEventListener("input", (event) => {
  searchText = event.target.value.toLowerCase();
  renderProducts();
});

// Links anywhere on the page with data-f="sets" etc. jump to that category.
document.addEventListener("click", (event) => {
  const link = event.target.closest("[data-f]");
  if (!link) return;
  activeCategory = link.dataset.f;
  renderProducts();
});

/* ---------- Product grid ---------- */

const productGrid = $("#grid");

function productCard(product) {
  const name = escapeHtml(product.name);
  const hoverImage = product.images[1]
    ? `<img src="img/${product.images[1]}.jpg" alt="" loading="lazy">`
    : "";
  const tag = product.tag ? `<div class="tagn">${product.tag}</div>` : "";
  return `
    <article class="item" data-id="${product.id}" tabindex="0">
      <div class="ph">
        <button class="b3d" data-3d="${product.id}" aria-label="View ${name} in 3D">3D</button>
        <img src="img/${product.images[0]}.jpg" alt="${name}" loading="lazy">
        ${hoverImage}
        <button class="add" aria-label="Quick add ${name}">+</button>
      </div>
      ${tag}
      <div class="meta"><span>${name}</span><span>${escapeHtml(product.colour)}</span></div>
    </article>`;
}

function renderProducts() {
  categoryBar
    .querySelectorAll("button")
    .forEach((tab) => tab.setAttribute("aria-pressed", tab.dataset.c === activeCategory));

  const visible = PRODUCTS.filter((product) => {
    const inCategory = activeCategory === "all" || product.category === activeCategory;
    const matchesSearch = (product.name + " " + product.colour).toLowerCase().includes(searchText);
    return inCategory && matchesSearch;
  });

  productGrid.innerHTML = visible.length
    ? visible.map(productCard).join("")
    : `<p class="empty">Nothing matches "${escapeHtml(searchText)}". Try another word, or ask us on WhatsApp.</p>`;
}

// Clicking a card opens the quick view; the "3D" badge opens it straight in 3D.
productGrid.addEventListener("click", (event) => {
  const badge = event.target.closest("[data-3d]");
  if (badge) {
    event.stopPropagation();
    openQuickView(badge.dataset["3d"], "3d");
    return;
  }
  const card = event.target.closest(".item");
  if (card) openQuickView(card.dataset.id);
});
productGrid.addEventListener("keydown", (event) => {
  const card = event.target.closest(".item");
  if (card && event.key === "Enter") openQuickView(card.dataset.id);
});

/* ---------- Quick view ---------- */

function openQuickView(productId, startIn = "photo") {
  currentProduct = findProduct(productId);
  chosenSize = "M";

  $("#qgal").innerHTML = currentProduct.images
    .map((image) => `<img src="img/${image}.jpg" alt="${escapeHtml(currentProduct.name)}">`)
    .join("");
  $("#qtag").textContent = currentProduct.tag;
  $("#qn").textContent = currentProduct.name;
  $("#qd").textContent = currentProduct.description;
  $("#qc").textContent = "Colour: " + currentProduct.colour;
  renderSizes();
  openDrawer("qv");

  // Wait a moment so the drawer has its size before the 3D view measures it.
  setTimeout(() => setViewerMode(startIn), 30); // setViewerMode is in viewer3d.js
}

function renderSizes() {
  $("#qs").innerHTML = SIZES.map((size) => {
    const wide = size.length > 3 ? 'style="grid-column:span 3"' : ""; // "Made to measure" gets its own row
    return `<button aria-pressed="${size === chosenSize}" data-s="${size}" ${wide}>${size}</button>`;
  }).join("");

  $("#qwa").href = whatsappLink(
    `Hi A Brand Called YOU! Is the ${currentProduct.name} (${currentProduct.colour}) available in size ${chosenSize}? What's the price?`,
  );
}

$("#qs").addEventListener("click", (event) => {
  const sizeButton = event.target.closest("button");
  if (!sizeButton) return;
  chosenSize = sizeButton.dataset.s;
  renderSizes();
});

$("#qadd").addEventListener("click", () => {
  bag.push({ id: currentProduct.id, size: chosenSize });
  saveBag();
  closeDrawers();
  renderBag();
  openDrawer("bag");
});

/* ---------- Bag (sent as a WhatsApp order) ---------- */

function saveBag() {
  saveLocal("abcy-bag", bag);
  $("#bagN").textContent = bag.length;
}

function renderBag() {
  const rows = bag.map((entry, index) => {
    const product = findProduct(entry.id);
    if (!product) return "";
    return `
      <div class="bagrow">
        <img src="img/${product.images[0]}.jpg" alt="">
        <div>
          <div>${escapeHtml(product.name)}</div>
          <div style="color:var(--mute)">${escapeHtml(product.colour)} · ${escapeHtml(entry.size)}</div>
        </div>
        <button class="x" data-rm="${index}" aria-label="Remove">×</button>
      </div>`;
  });
  $("#bagList").innerHTML = bag.length
    ? rows.join("")
    : '<p style="color:var(--mute);padding:40px 0">Your bag is empty.</p>';

  const customerName = $("#nm").value.trim();
  const orderLines = bag
    .map((entry) => {
      const product = findProduct(entry.id);
      return product ? `- ${product.name} (${product.colour}), size ${entry.size}` : "";
    })
    .join("\n");

  const orderButton = $("#bagGo");
  orderButton.href = whatsappLink(
    `Hi A Brand Called YOU!${customerName ? " This is " + customerName + "." : ""} I'd like to order:\n${orderLines}\nPlease confirm price and availability.`,
  );
  orderButton.style.display = bag.length ? "" : "none";
}

$("#bagList").addEventListener("click", (event) => {
  const removeButton = event.target.closest("[data-rm]");
  if (!removeButton) return;
  bag.splice(Number(removeButton.dataset.rm), 1);
  saveBag();
  renderBag();
});

$("#openBag").addEventListener("click", () => {
  renderBag();
  openDrawer("bag");
});

// Older visits saved the size as "s"; convert those so nothing breaks.
bag = bag.map((entry) => ({ id: entry.id, size: entry.size || entry.s }));

/* ---------- "Type your name" woven label ---------- */

const nameInput = $("#nm");
const wovenName = $("#wv");

nameInput.value = loadLocal("abcy-name", "");

function updateWovenLabel() {
  wovenName.textContent = (nameInput.value.trim() || "YOU!").toUpperCase();
}
nameInput.addEventListener("input", () => {
  saveLocal("abcy-name", nameInput.value);
  updateWovenLabel();
});

/* ---------- Start ---------- */

updateWovenLabel();
renderProducts();
saveBag();
