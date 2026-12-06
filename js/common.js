/*
 * common.js
 * Shared helpers used by every other script, plus the parts of the page
 * that are always present: the header, the side drawers (menu, bag,
 * product quick view) and the opening slideshow.
 */

/* ---------- Settings ---------- */

// Every "Book" / "Order" button opens WhatsApp with a ready-made message.
const WHATSAPP_NUMBER = "27796775776"; // 079 677 5776 in international format
const WHATSAPP_URL = `https://wa.me/${WHATSAPP_NUMBER}?text=`;

// Slideshow: seconds each slide stays before moving on.
const SLIDE_SECONDS = 6;

/* ---------- Small helpers ---------- */

// Shorthand for finding one element on the page.
const $ = (selector) => document.querySelector(selector);

// Makes text safe to put inside HTML (stops names like <b> breaking the page).
function escapeHtml(text) {
  const map = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" };
  return String(text).replace(/[&<>"']/g, (char) => map[char]);
}

// Builds a WhatsApp link that opens a chat with the given message.
function whatsappLink(message) {
  return WHATSAPP_URL + encodeURIComponent(message);
}

// Saves and loads small values in the visitor's browser (bag, typed name).
// Wrapped in try/catch because some browsers block storage.
function saveLocal(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch (error) {}
}
function loadLocal(key, fallback) {
  try {
    const stored = localStorage.getItem(key);
    return stored === null ? fallback : JSON.parse(stored);
  } catch (error) {
    return fallback;
  }
}

const prefersReducedMotion = matchMedia("(prefers-reduced-motion: reduce)").matches;

/* ---------- Header ---------- */

// The header is see-through over the slideshow, then turns solid white
// as soon as the visitor starts scrolling.
const header = $("#top");

function updateHeader() {
  const scrolled = window.scrollY > 30;
  header.classList.toggle("solid", scrolled);
  header.classList.toggle("light", !scrolled);
}
window.addEventListener("scroll", updateHeader, { passive: true });
updateHeader();

// The category bar sticks just under the header, so CSS needs the
// header's current height (it shrinks when it turns solid).
function updateHeaderHeight() {
  document.documentElement.style.setProperty("--hh", header.offsetHeight + "px");
}
window.addEventListener("scroll", updateHeaderHeight, { passive: true });
window.addEventListener("resize", updateHeaderHeight);
setTimeout(updateHeaderHeight, 400);

/* ---------- Drawers (menu, bag, product quick view) ---------- */

function openDrawer(id) {
  document.getElementById(id).classList.add("open");
  document.body.style.overflow = "hidden"; // stop the page scrolling behind it
}

function closeDrawers() {
  stop3dViewer(); // defined in viewer3d.js; stops the 3D animation if it is running
  document.querySelectorAll(".drawer.open").forEach((drawer) => drawer.classList.remove("open"));
  document.body.style.overflow = "";
}

// Anything marked data-close (the × buttons, the dark backdrop, menu links) closes the drawer.
document.querySelectorAll(".drawer").forEach((drawer) => {
  drawer.addEventListener("click", (event) => {
    if (event.target.closest("[data-close]")) closeDrawers();
  });
});
window.addEventListener("keydown", (event) => {
  if (event.key === "Escape") closeDrawers();
});

$("#openMenu").addEventListener("click", () => openDrawer("menu"));

/* ---------- Opening slideshow ---------- */

const slideTrack = $("#slides");
const slideCount = slideTrack.children.length;
const slideDotsBox = $("#dots");

// One dot per slide.
slideDotsBox.innerHTML = [...Array(slideCount)]
  .map((_, index) => `<button aria-label="Slide ${index + 1}"></button>`)
  .join("");
const slideDots = [...slideDotsBox.children];

function currentSlide() {
  return Math.round(slideTrack.scrollLeft / slideTrack.clientWidth);
}

function goToSlide(index) {
  const wrapped = (index + slideCount) % slideCount; // after the last slide, go back to the first
  slideTrack.scrollTo({ left: wrapped * slideTrack.clientWidth, behavior: "smooth" });
}

// Highlight the dot for the slide in view.
function updateSlideDots() {
  slideDots.forEach((dot, index) => dot.setAttribute("aria-current", index === currentSlide()));
}
slideTrack.addEventListener("scroll", updateSlideDots, { passive: true });
slideDots[0].setAttribute("aria-current", "true");

// Auto-play, which stops for good once the visitor takes control.
let slideTimer = prefersReducedMotion
  ? null
  : setInterval(() => goToSlide(currentSlide() + 1), SLIDE_SECONDS * 1000);
if (!slideTimer) slideDotsBox.classList.add("paused");

function stopSlideshow() {
  clearInterval(slideTimer);
  slideTimer = null;
  slideDotsBox.classList.add("paused"); // stops the gold progress bar on the dots
}

slideDots.forEach((dot, index) =>
  dot.addEventListener("click", () => {
    goToSlide(index);
    stopSlideshow();
  }),
);
slideTrack.addEventListener("pointerdown", stopSlideshow);
slideTrack.addEventListener("keydown", (event) => {
  if (event.key === "ArrowRight") {
    goToSlide(currentSlide() + 1);
    stopSlideshow();
  }
  if (event.key === "ArrowLeft") {
    goToSlide(currentSlide() - 1);
    stopSlideshow();
  }
});
