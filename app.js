"use strict";

const byId = id => document.getElementById(id);

/* --- 1. Video players with viewport-aware autoplay --- */
const players = [...document.querySelectorAll("[data-player]")].map(node => ({
  node,
  video: node.querySelector("video"),
  cover: node.querySelector(".cover"),
  fallback: node.closest("figure, .hero-stage").querySelector(".direct"),
  visible: false,
  held: false,
  mode: null,
  requestedPauses: 0,
  attempt: 0,
  failed: false,
}));
const [preview, ...grid] = players;
const motion = matchMedia("(prefers-reduced-motion: reduce)");
const wide = matchMedia("(min-width: 961px)");
const medium = matchMedia("(min-width: 621px)");
const connection = navigator.connection;

function showPoster(player) {
  player.video.hidden = true;
  player.cover.hidden = false;
}

function stop(player) {
  player.attempt++;
  if (!player.video.paused) {
    player.requestedPauses++;
    player.video.pause();
  }
  player.mode = null;
}

function fail(player) {
  player.attempt++;
  player.mode = null;
  player.held = true;
  player.failed = true;
  showPoster(player);
  player.fallback?.classList.add("media-failed");
}

function resetSource(player, url) {
  stop(player);
  player.failed = false;
  player.fallback?.classList.remove("media-failed");
  player.cover.href = url;
  if (player.fallback) player.fallback.href = url;
  showPoster(player);
  player.video.src = url;
  player.video.load();
}

function start(player, mode) {
  if (player.failed) resetSource(player, player.cover.href);
  const {video} = player;
  const attempt = ++player.attempt;
  player.mode = mode;
  video.hidden = false;
  if (video.ended) video.currentTime = 0;
  if (player === preview && preview.node.dataset.hero === "overview" && video.currentTime < 0.55) {
    try { video.currentTime = 0.65; } catch {}
  }
  video.play().catch(error => {
    if (attempt !== player.attempt) return;
    if (error.name === "NotSupportedError" && video.currentSrc === video.src) {
      fail(player);
      return;
    }
    player.mode = null;
    if (error.name === "NotAllowedError") {
      player.held = true;
      showPoster(player);
    }
  });
}

function updatePlayback() {
  const fullScreen = document.fullscreenElement;
  const canAutoPlay = !motion.matches && !document.hidden && !fullScreen &&
    !connection?.saveData && !["slow-2g", "2g"].includes(connection?.effectiveType);
  const gridVisible = grid.some(player => player.visible && !player.node.closest("[hidden]"));
  const limit = wide.matches ? 3 : medium.matches ? 2 : 1;
  const manualCount = grid.filter(player => player.visible && !player.node.closest("[hidden]") && player.mode === "manual").length;
  const automatic = canAutoPlay ? grid.filter(player => player.visible && !player.node.closest("[hidden]") && !player.held && player.mode !== "manual")
    .slice(0, Math.max(0, limit - manualCount)) : [];
  if (canAutoPlay && preview.visible && !preview.held && !gridVisible) {
    automatic.push(preview);
  }
  for (const player of players) {
    if (fullScreen === player.video || player.video.webkitDisplayingFullscreen) continue;
    const isHidden = Boolean(player.node.closest("[hidden]"));
    if (document.hidden || !player.visible || isHidden || (player === preview && gridVisible)) {
      stop(player);
    } else if (automatic.includes(player)) {
      if (player.video.paused) start(player, "auto");
    } else if (player.mode === "auto") {
      stop(player);
    }
  }
}

for (const player of players) {
  const {video, cover, fallback} = player;
  cover.addEventListener("click", event => {
    event.preventDefault();
    player.held = false;
    start(player, "manual");
    if (player === preview) {
      for (const tile of grid) if (tile.mode === "auto") stop(tile);
    } else {
      stop(preview);
    }
  });
  video.addEventListener("play", () => {
    if (video.paused) return;
    if (!player.mode) { player.held = false; player.mode = "manual"; }
  });
  video.addEventListener("playing", () => {
    if (video.paused) return;
    if (document.activeElement === cover) video.focus({preventScroll: true});
    cover.hidden = true;
    player.failed = false;
    fallback?.classList.remove("media-failed");
  });
  video.addEventListener("pause", () => {
    if (player.requestedPauses > 0) player.requestedPauses--;
    else if (video.paused) { player.held = true; player.mode = null; }
  });
  video.addEventListener("error", () => {
    if (video.currentSrc !== video.src || ![2, 3, 4].includes(video.error?.code)) return;
    fail(player);
  });
  video.src = cover.href;
}

/* --- 2. Hero Showcase Switcher --- */
const heroNarrow = matchMedia("(max-width: 720px)");
const heroButtons = [...document.querySelectorAll("[data-hero-mode]")];
const heroStat = byId("hero-title-stat");
const heroContext = byId("hero-context");

const HERO_META = {
  overview: {
    stat: "936/936 blind trials · 0 falls.",
    sub: "Closed-loop WBC on Unitree A2-W + Z1.",
    name: "WIRES closed-loop demonstration",
  },
  hardware: {
    stat: "Real Unitree A2-W + Z1.",
    sub: "50 Hz whole-body control · 4.66 mm tracking.",
    name: "Hardware demonstration",
  },
  simulation: {
    stat: "Real2Sim tabletop manipulation.",
    sub: "3DGS scene + PhysX contact with π₀.₅.",
    name: "Tabletop simulation demonstration",
  },
};

function chooseFeatured(mode, userSelected = false) {
  const meta = HERO_META[mode] || HERO_META.overview;
  const asset = mode === "overview"
    ? "hero-wires-v7"
    : mode === "simulation"
      ? (heroNarrow.matches ? "hero-simulation-mobile-v62" : "hero-simulation-v62")
      : (heroNarrow.matches ? "hero-hardware-mobile-v6" : "hero-hardware-v6");
  const poster = "./assets/" + asset + ".webp";
  const url = "./assets/" + asset + ".mp4";
  const {video, node, cover} = preview;
  const resume = !video.paused && !motion.matches;

  if (userSelected) preview.held = false;
  video.poster = poster;
  video.setAttribute("aria-label", meta.name);
  cover.querySelector("img").src = poster;
  cover.setAttribute("aria-label", "Play " + meta.name.toLowerCase());
  node.dataset.hero = mode;
  heroStat.textContent = meta.stat;
  heroContext.textContent = meta.sub;
  for (const b of heroButtons) b.setAttribute("aria-pressed", String(b.dataset.heroMode === mode));

  resetSource(preview, url);
  if (resume || userSelected) start(preview, "manual");
}

for (const button of heroButtons) {
  button.addEventListener("click", () => {
    if (button.dataset.heroMode !== preview.node.dataset.hero) chooseFeatured(button.dataset.heroMode, true);
  });
}
heroNarrow.addEventListener("change", () => {
  if (preview.node.dataset.hero !== "overview") chooseFeatured(preview.node.dataset.hero);
});

/* --- 3. Demo Category Tabs (Hardware / Simulation) --- */
const demoButtons = [...document.querySelectorAll("[data-demo-tab]")];
const demoPanels = {
  hardware: byId("demo-hardware"),
  simulation: byId("demo-simulation"),
};
for (const btn of demoButtons) {
  btn.addEventListener("click", () => {
    const target = btn.dataset.demoTab;
    for (const b of demoButtons) b.setAttribute("aria-pressed", String(b === btn));
    for (const [k, panel] of Object.entries(demoPanels)) panel.hidden = k !== target;
    updatePlayback();
  });
}

/* --- 4. Results Figure Switcher --- */
const resButtons = [...document.querySelectorAll("[data-res-tab]")];
const resImg = byId("res-img");
const RES_FIGS = {
  sweep:    {src: "./assets/results-sweep.png",    alt: "936-episode velocity sweep comparison"},
  ablation: {src: "./assets/results-ablation.png", alt: "Targeted stress tests and four-policy ablation"},
  hardware: {src: "./assets/results-hardware.png", alt: "Real hardware circle tracking and hip thermal measurements"},
  sim2real: {src: "./assets/results-sim2real.png", alt: "Sim-to-Real alignment and closed-loop pi0.5 manipulation"},
};
for (const btn of resButtons) {
  btn.addEventListener("click", () => {
    const fig = RES_FIGS[btn.dataset.resTab];
    if (!fig) return;
    for (const b of resButtons) b.setAttribute("aria-pressed", String(b === btn));
    resImg.src = fig.src;
    resImg.alt = fig.alt;
  });
}

/* --- 5. Intersection Observers (Videos + Scroll Reveal) --- */
if ("IntersectionObserver" in window) {
  const vObs = new IntersectionObserver(entries => {
    for (const entry of entries) {
      const player = players.find(c => c.node === entry.target);
      if (player) player.visible = entry.intersectionRatio >= 0.45;
    }
    updatePlayback();
  }, {threshold: [0.45]});
  for (const player of players) vObs.observe(player.node);
  for (const target of [motion, wide, medium, connection]) target?.addEventListener("change", updatePlayback);
  document.addEventListener("fullscreenchange", updatePlayback);

  const rvNodes = [...document.querySelectorAll(".rv")];
  if (motion.matches) {
    rvNodes.forEach(el => el.classList.add("in"));
  } else {
    const rObs = new IntersectionObserver(entries => {
      for (const entry of entries) {
        if (entry.isIntersecting) {
          entry.target.classList.add("in");
          rObs.unobserve(entry.target);
        }
      }
    }, {threshold: 0.08, rootMargin: "0px 0px -30px 0px"});
    rvNodes.forEach(el => {
      if (el.getBoundingClientRect().top < window.innerHeight * 0.92) el.classList.add("in");
      else rObs.observe(el);
    });
  }
}
document.addEventListener("visibilitychange", updatePlayback);

/* --- 6. Interactive A2-W + Z1 Kinematics SVG --- */
const pitch = byId("pitch");
const height = byId("height");
function attributes(id, values) {
  const el = byId(id);
  for (const [k, v] of Object.entries(values)) el.setAttribute(k, v);
}
const legLink = 82.5;
const hipSpan = 155.664;
const wheelRadius = 18;
const stance = [
  {id: "rear-far",   hipX: -112,           wheelX: 121, rear: true},
  {id: "front-far",  hipX: -112 + hipSpan, wheelX: 235},
  {id: "rear-near",  hipX: -126,           wheelX: 107, rear: true},
  {id: "front-near", hipX: -126 + hipSpan, wheelX: 221},
];
function drawLeg({id, hipX, wheelX}, rotate, groundY) {
  const [x, y] = rotate(hipX, 24);
  const wheelY = groundY - wheelRadius;
  const dx = wheelX - x, dy = wheelY - y;
  const reach = Math.hypot(dx, dy);
  const offset = Math.sqrt(legLink * legLink - (reach / 2) ** 2) / reach;
  const kneeX = (x + wheelX) / 2 - dy * offset;
  const kneeY = (y + wheelY) / 2 + dx * offset;
  attributes(id + "-leg", {points: x + "," + y + " " + kneeX + "," + kneeY + " " + wheelX + "," + wheelY});
  attributes(id + "-knee", {cx: kneeX, cy: kneeY});
  attributes(id + "-wheel", {x: wheelX, y: wheelY});
}
function updateGeometry() {
  const angle = Number(pitch.value);
  const elevation = Number(height.value);
  const rad = angle * Math.PI / 180;
  const c = Math.cos(rad), s = Math.sin(rad);
  const armX = 190, armY = 131, groundY = 245, scale = 3, forward = 58;
  const hFromBase = elevation - 38;
  const localX = forward * c - hFromBase * s;
  const localZ = forward * s + hFromBase * c;
  const pointX = armX + forward * scale;
  const pointY = groundY - elevation * scale;
  const rotate = (x, y) => [armX + x * c - y * s, armY + x * s + y * c];
  const frame = "translate(" + armX + "," + armY + ") rotate(" + angle + ")";
  const vert = Math.abs(localZ) < 0.05 ? "0.0 cm offset" : Math.abs(localZ).toFixed(1) + (localZ < 0 ? " cm down" : " cm up");
  byId("pitch-value").value = angle + "°";
  byId("height-value").value = elevation + " cm";
  byId("target-reading").textContent = "Arm frame: " + localX.toFixed(1) + " cm forward, " + vert + ".";
  for (const leg of stance) drawLeg({...leg, wheelX: leg.wheelX - (leg.rear ? 38 * s : 0)}, rotate, groundY);
  attributes("chassis", {transform: frame});
  attributes("arm-axes", {transform: frame});
  const [ax, axy] = rotate(74, -7);
  const [azx, az] = rotate(-7, -68);
  attributes("axis-x", {x: ax, y: axy});
  attributes("axis-z", {x: azx, y: az});
  const [arcX, arcY] = rotate(42, 0);
  attributes("pitch-arc", {d: "M232 131 A42 42 0 0 1 " + arcX + " " + arcY});
  attributes("pitch-label", {x: 237, y: 122});
  byId("pitch-label").textContent = angle + "°";
  const dimX = 390;
  attributes("ground-frame", {transform: "translate(" + armX + "," + groundY + ")"});
  attributes("base-projection", {d: "M" + armX + " " + armY + "V" + (groundY - 4)});
  attributes("forward-dimension", {d: "M" + armX + " " + (groundY + 7) + "v7m0-4H" + ((armX + pointX) / 2 - 29) + "m58 0H" + pointX + "m0-3v7"});
  attributes("forward-label", {x: (armX + pointX) / 2});
  attributes("height-guide", {d: "M" + pointX + " " + groundY + "V" + pointY + "H" + dimX});
  attributes("height-dimension", {d: "M" + dimX + " " + pointY + "V" + groundY + "m-4 0h8M" + (dimX - 4) + " " + pointY + "h8"});
  attributes("height-label", {x: 397, y: (pointY + groundY) / 2 - 5});
  byId("height-label").textContent = elevation + " cm";
  attributes("target-vector", {d: "M" + armX + " " + armY + "L" + pointX + " " + pointY});
  attributes("target", {cx: pointX, cy: pointY});
  attributes("target-label", {x: pointX - 6, y: pointY - 9});
}
for (const input of [pitch, height]) input.addEventListener("input", updateGeometry);
byId("reset").addEventListener("click", () => { pitch.value = 15; height.value = 22; updateGeometry(); });
updateGeometry();

/* --- 7. Architecture Diagram Zoom Modal --- */
const architecture = document.querySelector(".arch-preview");
const viewer = byId("arch-dialog");
const viewport = viewer.querySelector(".viewer-scroll");
const zoomImage = viewport.querySelector("img");
let zoom = 1;
function applyZoom(next) {
  zoom = Math.max(1, Math.min(5, next));
  zoomImage.style.width = (zoom * 100) + "%";
  if (zoom === 1) viewport.scrollTo(0, 0);
}
architecture.addEventListener("click", event => {
  if (event.ctrlKey || event.metaKey || typeof viewer.showModal !== "function") return;
  event.preventDefault();
  viewer.showModal();
  applyZoom(1);
});
for (const b of viewer.querySelectorAll("[data-zoom]")) {
  b.addEventListener("click", () => applyZoom(zoom + Number(b.dataset.zoom) * 0.55));
}
byId("zoom-reset").addEventListener("click", () => applyZoom(1));
byId("viewer-close").addEventListener("click", () => viewer.close());
viewer.addEventListener("close", () => architecture.focus({preventScroll: true}));
let drag;
viewport.addEventListener("pointerdown", e => {
  if (e.pointerType === "touch" || e.button !== 0 || zoom <= 1 || e.target !== zoomImage) return;
  e.preventDefault();
  drag = [e.clientX, e.clientY, viewport.scrollLeft, viewport.scrollTop];
  viewport.setPointerCapture(e.pointerId);
});
viewport.addEventListener("pointermove", e => {
  if (drag) viewport.scrollTo(drag[2] + drag[0] - e.clientX, drag[3] + drag[1] - e.clientY);
});
viewport.addEventListener("lostpointercapture", () => { drag = undefined; });
