/*
 * viewer3d.js
 * The "3D view" tab in the product quick view.
 *
 * It builds a simple garment on a shop mannequin using three.js (a free 3D
 * graphics library, loaded only when someone opens a 3D view) and wraps it
 * in that product's fabric. Visitors can drag to rotate, pinch or scroll to
 * zoom, and use the Front / Side / Back / Auto-spin buttons.
 *
 * Measurements are in metres, with 0 at the shirt hem. The torso is drawn as a
 * round shape (a "lathe", like a vase) and then squashed front-to-back.
 */

const THREE_JS_URL = "https://cdnjs.cloudflare.com/ajax/libs/three.js/r128/three.min.js";

/* ---------- How each product is built ----------
 *   top       "shirt", "jacket", "knit", "tee" or null (trousers only)
 *   fabric    "royal", "navy", "sand", "knit", "tee" or "animal" (see makeFabricCanvas)
 *   buttons   "gold", "self" (same blue as the fabric), "tan" or "brown"
 *   pockets   "four" (utility shirt), "two" (chest pockets) or none
 *   trousers  true to add matching trousers
 */
const GARMENTS = {
  "royal-set": { top: "shirt", fabric: "royal", buttons: "self", pockets: "two", trousers: true },
  "navy-set": { top: "shirt", fabric: "navy", buttons: "gold", pockets: "four", trousers: true },
  "ds-suit": { top: "jacket", fabric: "sand", buttons: "tan", trousers: true },
  "utility-shirt": { top: "shirt", fabric: "navy", buttons: "gold", pockets: "four" },
  "you-knit": { top: "knit", fabric: "knit", buttons: "brown" },
  "animal-shirt": { top: "shirt", fabric: "animal", buttons: "gold" },
  "sig-tee": { top: "tee", fabric: "tee" },
  "royal-trouser": { top: null, fabric: "royal", trousers: true },
};

// How many times each fabric repeats around and up the torso.
const FABRIC_REPEAT = {
  royal: [9, 4],
  navy: [9, 4],
  sand: [6, 4],
  knit: [3, 2],
  tee: [1, 1],
  animal: [3, 2],
};

const BUTTON_COLOURS = { self: 0x2f3c90, tan: 0x8a7258, brown: 0x4a2a18 };

// The torso is squashed: 15% wider side to side, 38% shallower front to back.
const WIDTH_SCALE = 1.15;
const DEPTH_SCALE = 0.62;

/* ---------- Viewer state ---------- */

const viewer3d = {
  renderer: null,
  scene: null,
  camera: null,
  garment: null,
  frame: 0, // id of the running animation frame
  lastTime: 0,
  spinY: 0, // current rotation, left/right (radians)
  tiltX: 0, // current tilt, up/down
  spinSpeed: 0, // keeps turning a little after a flick
  targetSpin: null, // set by the Front/Side/Back buttons
  autoSpin: true,
  idleTime: 0, // ms since the visitor last touched it
  dragging: false,
  pointers: new Map(), // active fingers / mouse, for pinch zoom
  pinchDistance: 0,
  distance: 3, // camera distance (zoom)
  baseDistance: 3,
  hintTimer: 0,
  fabricCanvases: {},
  animalPrint: null, // the animal-print photo, loaded once
};

/* ---------- Switching between Photos and 3D ---------- */

function setViewerMode(mode) {
  const show3d = mode === "3d";
  document
    .querySelectorAll(".mtabs button")
    .forEach((tab) => tab.setAttribute("aria-pressed", tab.dataset.m === mode));
  $("#v3d").hidden = !show3d;
  $("#v3d")
    .querySelectorAll(".v3msg")
    .forEach((message) => message.remove());
  if (show3d) start3dViewer();
  else stop3dViewer();
}

function stop3dViewer() {
  cancelAnimationFrame(viewer3d.frame);
}

document.querySelector(".mtabs").addEventListener("click", (event) => {
  const tab = event.target.closest("button");
  if (tab) setViewerMode(tab.dataset.m);
});

/* ---------- Loading three.js ---------- */

function loadThreeJs() {
  return new Promise((resolve, reject) => {
    if (window.THREE) return resolve();
    const script = document.createElement("script");
    script.src = THREE_JS_URL;
    script.onload = resolve;
    script.onerror = reject;
    document.head.appendChild(script);
  });
}

function showViewerMessage(text, extraClass = "") {
  $("#v3d").insertAdjacentHTML("beforeend", `<div class="v3msg ${extraClass}">${text}</div>`);
}

/* ---------- Fabrics ----------
 * Most fabrics are drawn in code so they stay sharp when zoomed.
 * The animal print uses a real photo of the shirt (img/tex-animal.jpg).
 */

function makeFabricCanvas(kind) {
  if (viewer3d.fabricCanvases[kind]) return viewer3d.fabricCanvases[kind];

  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 512;
  const pen = canvas.getContext("2d");

  // Fine speckle so flat colours look like woven cloth.
  function addTexture(strength) {
    for (let i = 0; i < 9000; i++) {
      const shade = Math.random() < 0.5 ? "0,0,0" : "255,255,255";
      pen.fillStyle = `rgba(${shade},${strength * Math.random()})`;
      pen.fillRect(Math.random() * 512, Math.random() * 512, 1.5, 1.5);
    }
  }

  function pinstripe(cloth, stripe, gap, stripeWidth) {
    pen.fillStyle = cloth;
    pen.fillRect(0, 0, 512, 512);
    addTexture(0.08);
    for (let y = 0; y < 512; y += 3) {
      pen.fillStyle = "rgba(0,0,0,.04)";
      pen.fillRect(0, y, 512, 1);
    }
    pen.fillStyle = stripe;
    for (let x = gap / 2; x < 512; x += gap) pen.fillRect(x, 0, stripeWidth, 512);
  }

  if (kind === "royal") {
    pinstripe("#2b3690", "rgba(220,226,255,.8)", 64, 2.2);
  } else if (kind === "navy") {
    pinstripe("#1c2350", "rgba(170,182,230,.8)", 64, 2);
  } else if (kind === "sand") {
    pen.fillStyle = "#c6b59b";
    pen.fillRect(0, 0, 512, 512);
    pen.strokeStyle = "rgba(90,70,40,.08)"; // diagonal twill weave
    pen.lineWidth = 2;
    for (let i = -512; i < 512; i += 6) {
      pen.beginPath();
      pen.moveTo(i, 512);
      pen.lineTo(i + 512, 0);
      pen.stroke();
    }
    addTexture(0.06);
  } else if (kind === "knit") {
    pen.fillStyle = "#d3151d";
    pen.fillRect(0, 0, 512, 512);
    pen.strokeStyle = "rgba(90,0,0,.35)"; // little V stitches
    pen.lineWidth = 1.6;
    for (let y = 0; y < 512; y += 10) {
      for (let x = 0; x < 512; x += 10) {
        pen.beginPath();
        pen.moveTo(x, y);
        pen.lineTo(x + 5, y + 8);
        pen.lineTo(x + 10, y);
        pen.stroke();
      }
    }
    pen.fillStyle = "#fff"; // the "You!" motif
    pen.font = "italic 800 64px Inter, Arial, sans-serif";
    pen.textAlign = "center";
    pen.textBaseline = "middle";
    const motifSpots = [
      [128, 96],
      [384, 96],
      [0, 288],
      [256, 288],
      [512, 288],
      [128, 448],
      [384, 448],
    ];
    motifSpots.forEach(([x, y]) => {
      pen.save();
      pen.translate(x, y);
      pen.rotate(-0.18);
      pen.fillText("You!", 0, 0);
      pen.restore();
    });
  } else if (kind === "tee") {
    pen.fillStyle = "#f3f1ec";
    pen.fillRect(0, 0, 512, 512);
    addTexture(0.05);
    // The chest print. The front of the body is at both left and right edges
    // of this image, so the text is drawn at both edges.
    pen.fillStyle = "#a28d78";
    pen.textAlign = "center";
    pen.textBaseline = "middle";
    pen.font = 'italic 500 26px "Bodoni Moda", Georgia, serif';
    pen.fillText("A Brand Called You!", 0, 196);
    pen.fillText("A Brand Called You!", 512, 196);
    pen.font = "500 9px Inter, sans-serif";
    pen.fillText("PRETORIA · MADE TO MEASURE", 0, 218);
    pen.fillText("PRETORIA · MADE TO MEASURE", 512, 218);
  } else if (kind === "white") {
    pen.fillStyle = "#f3f1ec";
    pen.fillRect(0, 0, 512, 512);
    addTexture(0.04);
  } else if (kind === "animal" && viewer3d.animalPrint) {
    pen.drawImage(viewer3d.animalPrint, 0, 0, 512, 512);
  }

  viewer3d.fabricCanvases[kind] = canvas;
  return canvas;
}

function fabricTexture(kind, repeatAround, repeatUp) {
  const texture = new THREE.CanvasTexture(makeFabricCanvas(kind));
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.set(repeatAround, repeatUp);
  texture.encoding = THREE.sRGBEncoding;
  texture.anisotropy = Math.min(8, viewer3d.renderer.capabilities.getMaxAnisotropy());
  return texture;
}

/* ---------- Building the garment ---------- */

function buildGarment(spec) {
  const T = THREE;
  const garment = new T.Group();

  const cloth = (texture, colour = 0xffffff, roughness = 0.85) =>
    new T.MeshStandardMaterial({
      map: texture || null,
      color: colour,
      roughness,
      metalness: 0,
      side: T.DoubleSide,
    });

  const repeat = FABRIC_REPEAT[spec.fabric];
  const whiteShirt = cloth(null, 0xf4f2ee, 0.7);
  const gold = new T.MeshStandardMaterial({ color: 0xc9a24a, metalness: 0.85, roughness: 0.28 });
  const buttonMaterial =
    spec.buttons === "gold"
      ? gold
      : new T.MeshStandardMaterial({ color: BUTTON_COLOURS[spec.buttons] || 0x222222, roughness: 0.35 });

  // Torso outline as [radius, height] pairs from hem to neck.
  let outline = null;

  // Radius of the torso at a given height.
  function radiusAt(height) {
    for (let i = 1; i < outline.length; i++) {
      const [r1, h1] = outline[i - 1];
      const [r2, h2] = outline[i];
      if (height <= h2) {
        const t = Math.max(0, Math.min(1, (height - h1) / (h2 - h1 || 1)));
        return r1 + (r2 - r1) * t;
      }
    }
    return outline[outline.length - 1][0];
  }

  // How far the chest sticks out (z) at a given side-to-side position and height.
  function frontSurface(x, height) {
    const radius = radiusAt(height);
    const u = x / WIDTH_SCALE;
    return radius > Math.abs(u) ? DEPTH_SCALE * Math.sqrt(radius * radius - u * u) : 0;
  }

  // Place a small part (pocket, placket) flat on the front of the torso.
  function attachToFront(mesh, x, height, offset = 0.004) {
    const z = frontSurface(x, height);
    mesh.position.set(x, height, z + offset);
    mesh.rotation.y =
      Math.atan2((x * DEPTH_SCALE * DEPTH_SCALE) / (WIDTH_SCALE * WIDTH_SCALE), z || 0.1) * 1.4;
    garment.add(mesh);
  }

  function addButton(x, height, size = 0.011) {
    const button = new T.Mesh(new T.CylinderGeometry(size, size, 0.006, 18), buttonMaterial);
    button.rotation.x = Math.PI / 2; // face forward
    button.position.set(x, height, frontSurface(x, height) + 0.009);
    garment.add(button);
  }

  if (spec.top) {
    const isTee = spec.top === "tee";

    const OUTLINES = {
      jacket: [
        [0.285, -0.16],
        [0.28, 0],
        [0.268, 0.2],
        [0.278, 0.42],
        [0.298, 0.55],
        [0.292, 0.62],
        [0.215, 0.68],
        [0.125, 0.712],
        [0.1, 0.72],
      ],
      tee: [
        [0.262, 0],
        [0.262, 0.15],
        [0.266, 0.4],
        [0.286, 0.55],
        [0.282, 0.62],
        [0.205, 0.68],
        [0.125, 0.708],
        [0.105, 0.712],
      ],
      shirt: [
        [0.252, 0],
        [0.256, 0.12],
        [0.25, 0.3],
        [0.266, 0.45],
        [0.282, 0.56],
        [0.277, 0.62],
        [0.203, 0.68],
        [0.122, 0.711],
        [0.097, 0.72],
      ],
    };
    outline = OUTLINES[spec.top] || OUTLINES.shirt;

    // Torso
    const bodyCloth = cloth(fabricTexture(spec.fabric, repeat[0], repeat[1]));
    const torso = new T.Mesh(
      new T.LatheGeometry(
        outline.map(([r, h]) => new T.Vector2(r, h)),
        72,
      ),
      bodyCloth,
    );
    torso.scale.set(WIDTH_SCALE, 1, DEPTH_SCALE);
    garment.add(torso);

    // Sleeves, each with a rounded shoulder and (on long sleeves) a cuff
    const sleeveLength = isTee ? 0.24 : 0.64;
    const sleeveCloth = isTee
      ? cloth(fabricTexture("white", 1, 1)) // plain, so the chest print doesn't repeat on the sleeves
      : cloth(fabricTexture(spec.fabric, Math.max(1, Math.round(repeat[0] / 3)), repeat[1]));

    [-1, 1].forEach((side) => {
      const sleeveShape = new T.CylinderGeometry(
        isTee ? 0.098 : 0.09,
        isTee ? 0.104 : 0.064,
        sleeveLength,
        32,
        1,
        true,
      );
      sleeveShape.translate(0, -sleeveLength / 2, 0); // hang from the top
      const sleeve = new T.Mesh(sleeveShape, sleeveCloth);
      sleeve.position.set(side * 0.275, 0.64, 0);
      sleeve.rotation.z = side * (isTee ? 0.5 : 0.11);
      sleeve.scale.z = 0.88;
      garment.add(sleeve);

      const shoulder = new T.Mesh(new T.SphereGeometry(isTee ? 0.095 : 0.086, 28, 18), sleeveCloth);
      shoulder.position.set(side * 0.262, 0.628, 0);
      shoulder.scale.set(1, 0.7, 0.86);
      garment.add(shoulder);

      if (!isTee) {
        const cuffShape = new T.CylinderGeometry(0.066, 0.066, 0.055, 28, 1, true);
        cuffShape.translate(0, -sleeveLength + 0.028, 0);
        const shirtCuffShowing = spec.top === "jacket" || spec.top === "knit";
        const cuff = new T.Mesh(cuffShape, shirtCuffShowing ? whiteShirt : bodyCloth);
        cuff.position.copy(sleeve.position);
        cuff.rotation.z = sleeve.rotation.z;
        cuff.scale.z = 0.88;
        garment.add(cuff);
      }
    });

    if (spec.top === "shirt" || spec.top === "knit") {
      const isKnit = spec.top === "knit";
      const collarCloth = isKnit ? whiteShirt : bodyCloth; // the cardigan shows a white shirt collar

      // Collar band and collar points
      const collarBand = new T.Mesh(
        new T.CylinderGeometry(isKnit ? 0.098 : 0.1, 0.104, 0.05, 40, 1, true),
        collarCloth,
      );
      collarBand.position.y = 0.738;
      collarBand.scale.z = 0.82;
      garment.add(collarBand);
      [-1, 1].forEach((side) => {
        const point = new T.Mesh(new T.BoxGeometry(0.085, 0.048, 0.006), collarCloth);
        point.position.set(side * 0.045, 0.727, 0.088);
        point.rotation.set(-0.45, side * 0.35, side * 0.55);
        garment.add(point);
      });

      // Button strip (placket) down the front, then the buttons
      for (let height = 0.03; height < 0.68; height += 0.055) {
        attachToFront(new T.Mesh(new T.BoxGeometry(0.034, 0.058, 0.006), bodyCloth), 0, height, 0.003);
      }
      const buttonHeights = isKnit ? [0.12, 0.22, 0.32, 0.42] : [0.08, 0.19, 0.3, 0.41, 0.52, 0.63];
      buttonHeights.forEach((height) => addButton(0, height));

      if (isKnit) {
        // White shirt showing in the V-neck
        const vShape = new T.BufferGeometry().setFromPoints([
          new T.Vector3(-0.075, 0.72, 0),
          new T.Vector3(0.075, 0.72, 0),
          new T.Vector3(0, 0.47, 0),
        ]);
        vShape.computeVertexNormals();
        const shirtV = new T.Mesh(vShape, whiteShirt);
        shirtV.position.z = frontSurface(0, 0.6) + 0.002;
        garment.add(shirtV);

        // Shawl collar
        [-1, 1].forEach((side) => {
          const lapel = new T.Mesh(new T.BoxGeometry(0.07, 0.3, 0.02), cloth(fabricTexture("knit", 1, 1)));
          lapel.position.set(side * 0.06, 0.58, frontSurface(side * 0.06, 0.58) + 0.01);
          lapel.rotation.set(0, side * 0.3, side * 0.42);
          garment.add(lapel);
        });

        // Black bow tie
        const bowTie = new T.Group();
        [-1, 1].forEach((side) => {
          const wing = new T.Mesh(new T.ConeGeometry(0.03, 0.05, 4), cloth(null, 0x0d0d0d, 0.5));
          wing.rotation.z = (side * Math.PI) / 2;
          wing.position.x = side * 0.025;
          bowTie.add(wing);
        });
        bowTie.position.set(0, 0.705, frontSurface(0, 0.7) + 0.03);
        garment.add(bowTie);

        // Ribbed hem
        const hem = new T.Mesh(
          new T.CylinderGeometry(0.262 * WIDTH_SCALE, 0.262 * WIDTH_SCALE, 0.05, 64, 1, true),
          cloth(fabricTexture("knit", 2, 1), 0xb01018),
        );
        hem.scale.z = DEPTH_SCALE / WIDTH_SCALE;
        hem.position.y = 0.02;
        garment.add(hem);
      }

      // Pockets, each with a flap and a button
      function addPocket(x, height) {
        attachToFront(new T.Mesh(new T.BoxGeometry(0.1, 0.11, 0.01), bodyCloth), x, height, 0.006);
        attachToFront(new T.Mesh(new T.BoxGeometry(0.108, 0.035, 0.014), bodyCloth), x, height + 0.058, 0.01);
        const flapButton = new T.Mesh(new T.CylinderGeometry(0.008, 0.008, 0.006, 14), buttonMaterial);
        attachToFront(flapButton, x, height + 0.052, 0.02);
        flapButton.rotation.x = Math.PI / 2;
      }
      if (spec.pockets === "four") {
        [-1, 1].forEach((side) => {
          addPocket(side * 0.12, 0.5);
          addPocket(side * 0.13, 0.16);
        });
      }
      if (spec.pockets === "two") {
        [-1, 1].forEach((side) => addPocket(side * 0.12, 0.5));
      }
    }

    if (spec.top === "jacket") {
      // White shirt between the lapels
      const vShape = new T.BufferGeometry().setFromPoints([
        new T.Vector3(-0.07, 0.72, 0),
        new T.Vector3(0.07, 0.72, 0),
        new T.Vector3(0, 0.4, 0),
      ]);
      vShape.computeVertexNormals();
      const shirtV = new T.Mesh(vShape, whiteShirt);
      shirtV.position.z = frontSurface(0, 0.55) + 0.004;
      garment.add(shirtV);

      // Peak lapels
      const lapelCloth = cloth(fabricTexture("sand", 2, 2), 0xe9e2d6);
      [-1, 1].forEach((side) => {
        const shape = new T.Shape();
        shape.moveTo(0, 0);
        shape.lineTo(side * 0.15, 0.2);
        shape.lineTo(side * 0.11, 0.26);
        shape.lineTo(side * 0.16, 0.27);
        shape.lineTo(side * 0.07, 0.34);
        shape.lineTo(side * 0.02, 0.3);
        shape.lineTo(0, 0);
        const lapel = new T.Mesh(new T.ShapeGeometry(shape), lapelCloth);
        lapel.position.set(0, 0.38, frontSurface(side * 0.08, 0.55) + 0.012);
        lapel.rotation.y = side * 0.18;
        garment.add(lapel);
      });

      // Double-breasted: two columns of three buttons
      [0.12, 0.22, 0.32].forEach((height) =>
        [-1, 1].forEach((side) => addButton(side * 0.06, height, 0.012)),
      );

      // Hip pocket flaps
      [-1, 1].forEach((side) => {
        attachToFront(new T.Mesh(new T.BoxGeometry(0.12, 0.03, 0.012), bodyCloth), side * 0.15, 0.07, 0.008);
      });
    }

    if (isTee) {
      const neckRib = new T.Mesh(
        new T.TorusGeometry(0.105, 0.012, 10, 48),
        cloth(fabricTexture("white", 1, 1)),
      );
      neckRib.rotation.x = Math.PI / 2;
      neckRib.position.y = 0.712;
      neckRib.scale.set(1.12, 0.72, 1);
      garment.add(neckRib);
    }
  }

  /* Mannequin neck and wooden finial, like the forms in the shop */
  const mannequinSkin = cloth(null, 0xd9cdb8, 0.6);
  const wood = cloth(null, 0xb07a4c, 0.45);

  const neck = new T.Mesh(new T.CylinderGeometry(0.065, 0.085, 0.12, 32), mannequinSkin);
  neck.position.y = 0.78;
  neck.scale.z = 0.85;
  garment.add(neck);

  const neckTop = new T.Mesh(
    new T.SphereGeometry(0.066, 32, 16, 0, Math.PI * 2, 0, Math.PI / 2),
    mannequinSkin,
  );
  neckTop.position.y = 0.84;
  neckTop.scale.set(1, 0.35, 0.85);
  garment.add(neckTop);

  const finialStem = new T.Mesh(new T.CylinderGeometry(0.018, 0.03, 0.07, 20), wood);
  finialStem.position.y = 0.88;
  const finialBall = new T.Mesh(new T.SphereGeometry(0.03, 20, 14), wood);
  finialBall.position.y = 0.935;
  const finialTip = new T.Mesh(new T.ConeGeometry(0.018, 0.05, 20), wood);
  finialTip.position.y = 0.985;
  garment.add(finialStem, finialBall, finialTip);

  // Trousers-only product: show the bare mannequin torso.
  if (!spec.top) {
    const bareTorsoOutline = [
      [0.235, -0.02],
      [0.27, 0.25],
      [0.29, 0.5],
      [0.2, 0.68],
      [0.1, 0.72],
    ];
    const bareTorso = new T.Mesh(
      new T.LatheGeometry(
        bareTorsoOutline.map(([r, h]) => new T.Vector2(r, h)),
        48,
      ),
      mannequinSkin,
    );
    bareTorso.scale.set(WIDTH_SCALE, 1, DEPTH_SCALE);
    garment.add(bareTorso);
  }

  if (spec.trousers) {
    const legCloth = cloth(fabricTexture(spec.fabric, 4, 5));
    const hipCloth = cloth(fabricTexture(spec.fabric, 8, 1));

    const hipOutline = [
      [0.255, -0.26],
      [0.25, -0.12],
      [0.238, 0.02],
    ];
    const hips = new T.Mesh(
      new T.LatheGeometry(
        hipOutline.map(([r, h]) => new T.Vector2(r, h)),
        64,
      ),
      hipCloth,
    );
    hips.scale.set(1.08, 1, 0.66);
    garment.add(hips);

    const waistband = new T.Mesh(
      new T.CylinderGeometry(0.24 * 1.08, 0.24 * 1.08, 0.045, 64, 1, true),
      hipCloth,
    );
    waistband.scale.z = 0.66 / 1.08;
    garment.add(waistband);

    [-1, 1].forEach((side) => {
      const legShape = new T.CylinderGeometry(0.128, 0.088, 1, 32, 1, true);
      legShape.translate(0, -0.5, 0);
      const leg = new T.Mesh(legShape, legCloth);
      leg.position.set(side * 0.12, -0.22, 0);
      leg.rotation.z = side * 0.02;
      leg.scale.z = 0.85;
      garment.add(leg);

      const shoe = new T.Mesh(new T.SphereGeometry(0.07, 24, 12), cloth(null, 0x111111, 0.35));
      shoe.scale.set(0.85, 0.45, 1.6);
      shoe.position.set(side * 0.13, -1.24, 0.05);
      garment.add(shoe);
    });

    // Trousers-only: show the waistband side adjusters and front button.
    if (!spec.top) {
      [-1, 1].forEach((side) => {
        const adjuster = new T.Mesh(new T.BoxGeometry(0.06, 0.02, 0.01), hipCloth);
        adjuster.position.set(side * 0.24, -0.02, 0.08);
        adjuster.rotation.y = side * 0.9;
        garment.add(adjuster);
      });
      const waistButton = new T.Mesh(new T.CylinderGeometry(0.009, 0.009, 0.006, 14), buttonMaterial);
      waistButton.rotation.x = Math.PI / 2;
      waistButton.position.set(0, 0, 0.168);
      garment.add(waistButton);
    }
  } else {
    // No trousers: stand the top on a metal pole and round base.
    const metal = new T.MeshStandardMaterial({ color: 0x2a2a2a, metalness: 0.7, roughness: 0.35 });
    const pole = new T.Mesh(new T.CylinderGeometry(0.012, 0.012, 0.9, 16), metal);
    pole.position.y = -0.45;
    const base = new T.Mesh(new T.CylinderGeometry(0.16, 0.19, 0.03, 40), metal);
    base.position.y = -0.9;
    garment.add(pole, base);
  }

  return garment;
}

// Soft round shadow on the floor under the garment.
function makeFloorShadow(floorHeight) {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 128;
  const pen = canvas.getContext("2d");
  const glow = pen.createRadialGradient(64, 64, 4, 64, 64, 64);
  glow.addColorStop(0, "rgba(0,0,0,.35)");
  glow.addColorStop(1, "rgba(0,0,0,0)");
  pen.fillStyle = glow;
  pen.fillRect(0, 0, 128, 128);

  const shadow = new THREE.Mesh(
    new THREE.PlaneGeometry(0.9, 0.9),
    new THREE.MeshBasicMaterial({
      map: new THREE.CanvasTexture(canvas),
      transparent: true,
      depthWrite: false,
    }),
  );
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = floorHeight;
  return shadow;
}

/* ---------- Scene setup ---------- */

function setUpScene(canvas) {
  const T = THREE;
  const renderer = new T.WebGLRenderer({ canvas, antialias: true, alpha: true });
  renderer.outputEncoding = T.sRGBEncoding;
  renderer.toneMapping = T.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
  renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));

  const scene = new T.Scene();
  const camera = new T.PerspectiveCamera(32, 1, 0.05, 50);

  // Studio lighting: soft overall light, a main light, a warm rim light behind, and a fill.
  scene.add(new T.HemisphereLight(0xffffff, 0x8a8070, 0.75));
  const mainLight = new T.DirectionalLight(0xffffff, 1.1);
  mainLight.position.set(1.8, 2.6, 2.4);
  const rimLight = new T.DirectionalLight(0xffe2b0, 0.6);
  rimLight.position.set(-2.2, 1.2, -2.4);
  const fillLight = new T.DirectionalLight(0xffffff, 0.35);
  fillLight.position.set(-2, 0.5, 2);
  scene.add(mainLight, rimLight, fillLight);

  Object.assign(viewer3d, { renderer, scene, camera });
  bindControls(canvas);
}

function disposeGarment() {
  if (!viewer3d.garment) return;
  viewer3d.scene.remove(viewer3d.garment);
  viewer3d.garment.traverse((part) => {
    if (part.geometry) part.geometry.dispose();
    if (part.material) {
      if (part.material.map) part.material.map.dispose();
      part.material.dispose();
    }
  });
}

/* ---------- Starting the viewer ---------- */

async function start3dViewer() {
  const box = $("#v3d");

  if (!window.THREE) showViewerMessage("Loading 3D view…", "v3load");
  try {
    await loadThreeJs();
    if (!viewer3d.animalPrint) {
      viewer3d.animalPrint = new Image();
      viewer3d.animalPrint.src = "img/tex-animal.jpg";
      await viewer3d.animalPrint.decode().catch(() => {});
    }
  } catch (error) {
    showViewerMessage("The 3D view could not load. Check your connection and try again.");
    return;
  }
  box.querySelectorAll(".v3load").forEach((message) => message.remove());

  if (!viewer3d.renderer) {
    try {
      setUpScene($("#v3c"));
    } catch (error) {
      showViewerMessage("This device does not support the 3D view. The photos show every detail.");
      return;
    }
  }

  disposeGarment();
  const spec = GARMENTS[currentProduct.id] || GARMENTS["royal-set"]; // currentProduct is in shop.js
  viewer3d.garment = buildGarment(spec);

  // Centre the garment and pull the camera back far enough to fit it.
  const bounds = new THREE.Box3().setFromObject(viewer3d.garment);
  const size = new THREE.Vector3();
  const centre = new THREE.Vector3();
  bounds.getSize(size);
  bounds.getCenter(centre);
  viewer3d.garment.add(makeFloorShadow(bounds.min.y + 0.002));
  viewer3d.garment.position.y = -centre.y;
  viewer3d.scene.add(viewer3d.garment);

  const halfFieldOfView = (16 * Math.PI) / 180;
  viewer3d.distance = viewer3d.baseDistance = (size.y / 2 / Math.tan(halfFieldOfView)) * 1.42;

  // Start slightly turned so it looks 3D straight away.
  Object.assign(viewer3d, { spinY: -0.5, tiltX: 0.05, spinSpeed: 0, autoSpin: true });
  $("#v3spin").setAttribute("aria-pressed", "true");

  // Show "Drag to rotate" for a few seconds.
  $("#v3hint").style.opacity = 1;
  clearTimeout(viewer3d.hintTimer);
  viewer3d.hintTimer = setTimeout(() => ($("#v3hint").style.opacity = 0), 3200);

  resizeViewer();
  cancelAnimationFrame(viewer3d.frame);
  viewer3d.lastTime = performance.now();
  animate();
}

function resizeViewer() {
  if (!viewer3d.renderer) return;
  const box = $("#v3d");
  const width = box.clientWidth;
  const height = box.clientHeight;
  if (!width || !height) return;
  viewer3d.renderer.setSize(width, height, false);
  viewer3d.camera.aspect = width / height;
  viewer3d.camera.updateProjectionMatrix();
}

/* ---------- Animation loop (runs every frame while the 3D view is open) ---------- */

function animate() {
  viewer3d.frame = requestAnimationFrame(animate);
  const now = performance.now();
  const elapsed = Math.min(50, now - viewer3d.lastTime);
  viewer3d.lastTime = now;

  if (viewer3d.targetSpin !== null) {
    // Ease towards the Front / Side / Back angle by the shortest way round.
    let difference = viewer3d.targetSpin - viewer3d.spinY;
    difference = Math.atan2(Math.sin(difference), Math.cos(difference));
    viewer3d.spinY += difference * 0.12;
    if (Math.abs(difference) < 0.002) viewer3d.targetSpin = null;
  } else if (!viewer3d.dragging) {
    viewer3d.spinY += viewer3d.spinSpeed; // drift after a flick
    viewer3d.spinSpeed *= 0.94; // ...slowing down
    viewer3d.idleTime += elapsed;
    if (viewer3d.autoSpin && viewer3d.idleTime > 1200) viewer3d.spinY += (0.006 * elapsed) / 16;
  }

  viewer3d.garment.rotation.y = viewer3d.spinY;
  viewer3d.garment.rotation.x = viewer3d.tiltX;
  viewer3d.camera.position.set(0, 0, viewer3d.distance);
  viewer3d.camera.lookAt(0, 0, 0);
  viewer3d.renderer.render(viewer3d.scene, viewer3d.camera);

  const degrees = ((Math.round((viewer3d.spinY * 180) / Math.PI) % 360) + 360) % 360;
  $("#v3deg").textContent = degrees + "°";
}

/* ---------- Mouse and touch controls ---------- */

function setZoom(distance) {
  const closest = viewer3d.baseDistance * 0.45;
  const furthest = viewer3d.baseDistance * 1.4;
  viewer3d.distance = Math.max(closest, Math.min(furthest, distance));
}

function bindControls(canvas) {
  canvas.addEventListener("pointerdown", (event) => {
    canvas.setPointerCapture(event.pointerId);
    viewer3d.pointers.set(event.pointerId, [event.clientX, event.clientY]);
    Object.assign(viewer3d, { dragging: true, spinSpeed: 0, targetSpin: null, idleTime: 0 });
    $("#v3hint").style.opacity = 0;

    if (viewer3d.pointers.size === 2) {
      const [a, b] = [...viewer3d.pointers.values()];
      viewer3d.pinchDistance = Math.hypot(a[0] - b[0], a[1] - b[1]);
    }
  });

  canvas.addEventListener("pointermove", (event) => {
    if (!viewer3d.pointers.has(event.pointerId)) return;
    const [lastX, lastY] = viewer3d.pointers.get(event.pointerId);
    const moveX = event.clientX - lastX;
    const moveY = event.clientY - lastY;
    viewer3d.pointers.set(event.pointerId, [event.clientX, event.clientY]);

    // Two fingers: pinch to zoom.
    if (viewer3d.pointers.size === 2) {
      const [a, b] = [...viewer3d.pointers.values()];
      const fingerGap = Math.hypot(a[0] - b[0], a[1] - b[1]);
      if (viewer3d.pinchDistance) setZoom((viewer3d.distance * viewer3d.pinchDistance) / fingerGap);
      viewer3d.pinchDistance = fingerGap;
      return;
    }

    // One finger or the mouse: spin left/right and tilt a little up/down.
    viewer3d.spinY += moveX * 0.011;
    viewer3d.spinSpeed = moveX * 0.011;
    viewer3d.tiltX = Math.max(-0.35, Math.min(0.45, viewer3d.tiltX + moveY * 0.004));
    viewer3d.idleTime = 0;
  });

  function pointerUp(event) {
    viewer3d.pointers.delete(event.pointerId);
    if (viewer3d.pointers.size < 2) viewer3d.pinchDistance = 0;
    if (!viewer3d.pointers.size) viewer3d.dragging = false;
  }
  canvas.addEventListener("pointerup", pointerUp);
  canvas.addEventListener("pointercancel", pointerUp);

  // Mouse wheel / trackpad: zoom.
  canvas.addEventListener(
    "wheel",
    (event) => {
      event.preventDefault();
      setZoom(viewer3d.distance * (1 + event.deltaY * 0.0012));
      viewer3d.idleTime = 0;
    },
    { passive: false },
  );

  // Front / Side / Back buttons turn the garment to that angle and pause auto-spin.
  function turnTo(angle) {
    Object.assign(viewer3d, { targetSpin: angle, spinSpeed: 0, idleTime: 0, autoSpin: false });
    $("#v3spin").setAttribute("aria-pressed", "false");
  }
  $("#v3front").addEventListener("click", () => turnTo(0));
  $("#v3side").addEventListener("click", () => turnTo(Math.PI / 2));
  $("#v3back").addEventListener("click", () => turnTo(Math.PI));

  $("#v3spin").addEventListener("click", () => {
    viewer3d.autoSpin = !viewer3d.autoSpin;
    viewer3d.idleTime = 1300; // start spinning straight away
    $("#v3spin").setAttribute("aria-pressed", viewer3d.autoSpin);
  });

  window.addEventListener("resize", resizeViewer);
}
