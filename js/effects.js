/*
 * effects.js
 * The "futuristic" touches. None of them are needed for the site to work,
 * and all are switched off for visitors who ask their device for less motion.
 *   - photos wipe into view as you scroll
 *   - on a laptop: a gold ring cursor that grows into "View" over photos
 *   - on a laptop: product cards tilt in 3D with a light reflection
 */

document.documentElement.classList.add("js"); // lets the CSS know JavaScript is running

/* ---------- Reveal photos on scroll ---------- */

if (!prefersReducedMotion && "IntersectionObserver" in window) {
  const revealObserver = new IntersectionObserver(
    (entries) =>
      entries.forEach((entry) => {
        if (entry.isIntersecting) {
          entry.target.classList.add("in");
          revealObserver.unobserve(entry.target);
        }
      }),
    { rootMargin: "0px 0px -8% 0px" },
  );

  const revealTargets = ".ph, .duo a, .mas button, .ed img, .res .imgs";

  function watchForReveals() {
    document.querySelectorAll(revealTargets).forEach((element) => {
      if (element.classList.contains("rv")) return;
      element.classList.add("rv");
      revealObserver.observe(element);
    });
  }
  watchForReveals();

  // Product and gallery tiles are redrawn when filters change, so watch for new ones.
  const pageObserver = new MutationObserver(watchForReveals);
  pageObserver.observe(document.body, { childList: true, subtree: true });
}

/* ---------- Custom cursor and card tilt (mouse only) ---------- */

const hasMouse = matchMedia("(pointer: fine)").matches;

if (hasMouse && !prefersReducedMotion) {
  const cursor = $("#cur");

  window.addEventListener(
    "pointermove",
    (event) => {
      cursor.style.transform = `translate(${event.clientX}px, ${event.clientY}px)`;
      const overPhoto = event.target.closest(".item, .mas button, .duo a");
      cursor.classList.toggle("big", !!overPhoto);
      cursor.textContent = overPhoto ? "View" : "";
    },
    { passive: true },
  );

  const grid = $("#grid");

  grid.addEventListener("pointermove", (event) => {
    const card = event.target.closest(".item");
    if (!card) return;
    const box = card.getBoundingClientRect();
    const x = (event.clientX - box.left) / box.width; // 0 = left edge, 1 = right edge
    const y = (event.clientY - box.top) / box.height;
    card.style.transform = `perspective(900px) rotateY(${(x - 0.5) * 8}deg) rotateX(${(0.5 - y) * 8}deg)`;

    // Move the light reflection to follow the mouse.
    const photo = card.querySelector(".ph");
    photo.style.setProperty("--gx", x * 100 + "%");
    photo.style.setProperty("--gy", y * 100 + "%");
  });

  grid.addEventListener("pointerout", (event) => {
    const card = event.target.closest(".item");
    if (card && !card.contains(event.relatedTarget)) card.style.transform = "";
  });
}
