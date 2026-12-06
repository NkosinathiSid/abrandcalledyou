/*
 * lookbook.js
 * The "Worn by you" photo gallery with its full-screen viewer, and the
 * Style finder that matches a visitor's answers to looks from the gallery.
 */

/* ---------- Lookbook photos ----------
 * Each photo: file number (img/g<number>.jpg), category, caption, mood.
 * Mood is used by the Style finder: "bold", "classic" or "earthy".
 */
const LOOKS = [
  { file: 26, category: "evening", caption: "Burgundy sequin suit", mood: "bold" },
  { file: 17, category: "weddings", caption: "Navy wedding pair", mood: "classic" },
  { file: 14, category: "traditional", caption: "Heritage couple", mood: "earthy" },
  { file: 18, category: "evening", caption: "White dinner jacket", mood: "bold" },
  { file: 34, category: "weddings", caption: "White tuxedo, wedding day", mood: "classic" },
  { file: 31, category: "traditional", caption: "Sand set with heritage sash", mood: "earthy" },
  { file: 13, category: "everyday", caption: "Sage green set", mood: "earthy" },
  { file: 19, category: "evening", caption: "Black tuxedo", mood: "classic" },
  { file: 37, category: "traditional", caption: "Burgundy heritage pair", mood: "bold" },
  { file: 25, category: "evening", caption: "Navy double-breasted", mood: "classic" },
  { file: 20, category: "weddings", caption: "Groom in black", mood: "classic" },
  { file: 11, category: "everyday", caption: "Sage shirt, white trouser", mood: "earthy" },
  { file: 27, category: "evening", caption: "Burgundy his & hers", mood: "bold" },
  { file: 16, category: "traditional", caption: "Royal blue celebration", mood: "bold" },
  { file: 29, category: "evening", caption: "Embroidered tuxedo", mood: "bold" },
  { file: 36, category: "weddings", caption: "The toast", mood: "classic" },
  { file: 24, category: "evening", caption: "Navy suit, gold buttons", mood: "classic" },
  { file: 33, category: "traditional", caption: "Traditional wedding", mood: "earthy" },
  { file: 28, category: "evening", caption: "Burgundy on the balcony", mood: "bold" },
  { file: 10, category: "everyday", caption: "In the store", mood: "earthy" },
];

const LOOK_FILTERS = [
  ["all", "All"],
  ["weddings", "Weddings"],
  ["evening", "Evening"],
  ["traditional", "Traditional"],
  ["everyday", "Everyday"],
];

const lookImage = (look) => `img/g${look.file}.jpg`;

/* ---------- Gallery ---------- */

let lookFilter = "all";
let visibleLooks = [];

const filterBar = $("#lbf");
const galleryGrid = $("#mas");
const viewer = $("#lb");
const viewerTrack = $("#lbt");
const viewerCaption = $("#lbc");
let viewerIndex = 0;

filterBar.innerHTML = LOOK_FILTERS.map(([key, label]) => `<button data-g="${key}">${label}</button>`).join(
  "",
);

function renderGallery() {
  filterBar
    .querySelectorAll("button")
    .forEach((button) => button.setAttribute("aria-pressed", button.dataset.g === lookFilter));

  visibleLooks = LOOKS.filter((look) => lookFilter === "all" || look.category === lookFilter);

  galleryGrid.innerHTML = visibleLooks
    .map((look, index) => {
      const caption = escapeHtml(look.caption);
      return `<button data-i="${index}" aria-label="Open ${caption}">
        <img src="${lookImage(look)}" alt="${caption}" loading="lazy"><span>${caption}</span>
      </button>`;
    })
    .join("");

  // The full-screen viewer holds the same photos, one per "page".
  viewerTrack.innerHTML = visibleLooks
    .map(
      (look) =>
        `<figure><img src="${lookImage(look)}" alt="${escapeHtml(look.caption)}" loading="lazy"></figure>`,
    )
    .join("");
}

filterBar.addEventListener("click", (event) => {
  const button = event.target.closest("button");
  if (!button) return;
  lookFilter = button.dataset.g;
  renderGallery();
});

/* ---------- Full-screen viewer ---------- */

function updateViewerCaption() {
  viewerCaption.textContent = `${visibleLooks[viewerIndex].caption} · ${viewerIndex + 1} / ${visibleLooks.length}`;
}

function showLook(index) {
  viewerIndex = (index + visibleLooks.length) % visibleLooks.length;
  viewerTrack.scrollTo({ left: viewerIndex * viewerTrack.clientWidth, behavior: "smooth" });
  updateViewerCaption();
}

function openViewer(index) {
  viewer.classList.add("open");
  document.body.style.overflow = "hidden";
  viewerIndex = index;
  requestAnimationFrame(() => {
    viewerTrack.scrollTo({ left: viewerIndex * viewerTrack.clientWidth });
    updateViewerCaption();
    viewerTrack.focus();
  });
}

function closeViewer() {
  viewer.classList.remove("open");
  document.body.style.overflow = "";
}

galleryGrid.addEventListener("click", (event) => {
  const tile = event.target.closest("button[data-i]");
  if (tile) openViewer(Number(tile.dataset.i));
});
$("#lbx").addEventListener("click", closeViewer);
$("#lbp").addEventListener("click", () => showLook(viewerIndex - 1));
$("#lbn").addEventListener("click", () => showLook(viewerIndex + 1));

// Swiping on a phone scrolls the track, so keep the caption in step.
viewerTrack.addEventListener(
  "scroll",
  () => {
    const index = Math.round(viewerTrack.scrollLeft / viewerTrack.clientWidth);
    if (index !== viewerIndex && visibleLooks[index]) {
      viewerIndex = index;
      updateViewerCaption();
    }
  },
  { passive: true },
);

window.addEventListener("keydown", (event) => {
  if (!viewer.classList.contains("open")) return;
  if (event.key === "ArrowRight") showLook(viewerIndex + 1);
  if (event.key === "ArrowLeft") showLook(viewerIndex - 1);
  if (event.key === "Escape") closeViewer();
});

/* ---------- Style finder ---------- */

// The three questions and their answers: [value, label].
const FINDER_QUESTIONS = {
  occasion: [
    ["weddings", "Wedding"],
    ["evening", "Evening / matric"],
    ["traditional", "Traditional"],
    ["everyday", "Everyday"],
  ],
  mood: [
    ["bold", "Bold"],
    ["classic", "Classic"],
    ["earthy", "Earthy"],
  ],
  fit: [
    ["slim", "Slim"],
    ["classic", "Classic"],
    ["relaxed", "Relaxed"],
  ],
};

// The answers selected when the page opens.
const finderAnswers = { occasion: "evening", mood: "bold", fit: "slim" };

const answerLabel = (question, value) => FINDER_QUESTIONS[question].find(([v]) => v === value)[1];

// Draw the answer buttons for each question (the HTML has data-q="occasion" etc.).
document.querySelectorAll(".sf .ch").forEach((box) => {
  const question = box.dataset.q;
  box.innerHTML = FINDER_QUESTIONS[question]
    .map(([value, label]) => `<button data-v="${value}">${label}</button>`)
    .join("");
  box.addEventListener("click", (event) => {
    const button = event.target.closest("button");
    if (!button) return;
    finderAnswers[question] = button.dataset.v;
    updateStyleFinder(true);
  });
});

function updateStyleFinder(playScan) {
  document
    .querySelectorAll(".sf .ch")
    .forEach((box) =>
      box
        .querySelectorAll("button")
        .forEach((button) =>
          button.setAttribute("aria-pressed", button.dataset.v === finderAnswers[box.dataset.q]),
        ),
    );

  // Best match: same occasion and mood. If none, fall back to the occasion only.
  let matches = LOOKS.filter(
    (look) => look.category === finderAnswers.occasion && look.mood === finderAnswers.mood,
  );
  const exactMatch = matches.length > 0;
  if (!exactMatch) matches = LOOKS.filter((look) => look.category === finderAnswers.occasion);
  matches = matches.slice(0, 3);
  const topLook = matches[0];

  $("#rimgs").innerHTML = matches
    .map((look) => `<img src="${lookImage(look)}" alt="${escapeHtml(look.caption)}">`)
    .join("");
  $("#rmatch").textContent = exactMatch
    ? `${matches.length} matching look${matches.length > 1 ? "s" : ""}`
    : "Closest looks for this occasion";

  const occasion = answerLabel("occasion", finderAnswers.occasion);
  const mood = answerLabel("mood", finderAnswers.mood);
  const fit = answerLabel("fit", finderAnswers.fit);

  $("#rh").textContent = `${mood} ${occasion.toLowerCase()}, ${fit.toLowerCase()} fit`;
  $("#rp").textContent =
    `Starting point: ${topLook ? topLook.caption.toLowerCase() : "a custom look"}. Bring the idea to a fitting and we cut it to your measurements.`;

  const customerName = nameInput.value.trim(); // nameInput is in shop.js
  $("#rwa").href = whatsappLink(
    `Hi A Brand Called YOU!${customerName ? " This is " + customerName + "." : ""} I used your style finder: ${occasion}, ${mood} mood, ${fit} fit. I like the "${topLook ? topLook.caption : "custom"}" look. Can I book a fitting?`,
  );

  // Replay the gold scan line across the result.
  if (playScan) {
    const result = $("#res");
    result.classList.remove("go");
    void result.offsetWidth; // forces the browser to restart the animation
    result.classList.add("go");
  }
}

/* ---------- Start ---------- */

renderGallery();
updateStyleFinder(false);
