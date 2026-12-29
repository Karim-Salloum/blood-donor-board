// The ink blot that spreads from the theme switch.
//
// The live page changes theme at once. A picture of the old page (a copy that
// can't be clicked or read out) lies on top, and growing ink eats holes in it.
// The ink is drawn in an SVG mask: white keeps the old picture, black removes it.

export const INK_MS = 1000;
const POINTS = 144; // around the edge of the main blob
const DROPLETS = 26;
const STRAYS = 5;
const FINGERS = 11;
const COVERED = 0.93; // the last corner disappears just before the end
const EASE = 1.5; // 1 is a steady speed; higher starts faster and ends slower
const TURN = Math.PI * 2;

// --- The shape (pure functions) ---

// Random numbers from 0 to 1 that are the same every time for the same seed.
export function createRandom(seed) {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let mixed = Math.imul(state ^ (state >>> 15), 1 | state);
    mixed = (mixed + Math.imul(mixed ^ (mixed >>> 7), 61 | mixed)) ^ mixed;
    return ((mixed ^ (mixed >>> 14)) >>> 0) / 4294967296;
  };
}

// Everything about one blot that starts at (x, y) in a window of this size.
export function createInk({ x, y, width, height, seed }) {
  const random = createRandom(seed);
  const between = (low, high) => low + random() * (high - low);

  // Waves around the edge make lobes; fingers are single long tongues of ink.
  const waves = [[3, 0.09], [5, 0.08], [9, 0.06], [16, 0.03]].map(([count, size]) => (
    { count, size, phase: between(0, TURN), drift: between(-0.7, 0.7) }));
  const fingers = Array.from({ length: FINGERS }, (_, index) => (
    { angle: ((index + between(-0.3, 0.3)) / FINGERS) * TURN, size: between(0.08, 0.5), narrow: between(7, 13) }));

  // Just big enough to have passed every point on the window's sides in time.
  const ink = { x, y, waves, fingers, reach: 1, droplets: [] };
  ink.reach = 1.02 * Math.max(...windowSides(width, height).map(([sideX, sideY]) => (
    Math.hypot(sideX - x, sideY - y) / edgeRadius(ink, Math.atan2(sideY - y, sideX - x), COVERED))));

  for (let index = 0; index < DROPLETS + STRAYS; index += 1) {
    const stray = index >= DROPLETS;
    let dropX = between(0, width);
    let dropY = between(0, height);
    if (stray) { // near a side of the window
      if (random() < 0.5) {
        dropX = random() < 0.5 ? between(0, width * 0.06) : between(width * 0.94, width);
      } else {
        dropY = random() < 0.5 ? between(0, height * 0.06) : between(height * 0.94, height);
      }
    }
    const size = stray ? between(4, 11) : 4 + 24 * random() ** 2; // many small, few large
    const distance = Math.hypot(dropX - x, dropY - y);
    // Lands when the longest finger is still well short of it.
    const lead = stray ? between(0.3, 0.45) : between(0.4, 0.62);
    ink.droplets.push({ x: dropX, y: dropY, size, from: progressAt((distance * lead) / ink.reach), path: dropletPath(size, random) });
  }
  return ink;
}

// Points all the way around the window, corners included.
export function windowSides(width, height, steps = 40) {
  return Array.from({ length: steps + 1 }, (_, index) => index / steps).flatMap((share) => (
    [[share * width, 0], [share * width, height], [0, share * height], [width, share * height]]));
}

// Ease-out: fast at first, slow at the end. `progressAt` is the reverse.
const eased = (progress) => 1 - (1 - progress) ** EASE;
const progressAt = (share) => 1 - (1 - Math.min(1, share)) ** (1 / EASE);

// How far the ink has come in one direction. The edge wobbles while it grows.
export function edgeRadius(ink, angle, progress) {
  let shape = 1;
  for (const { count, size, phase, drift } of ink.waves) {
    shape += size * Math.sin(count * angle + phase + drift * progress * 2);
  }
  for (const finger of ink.fingers) {
    const away = Math.cos(angle - finger.angle) - 1; // 0 at the finger, less elsewhere
    shape += finger.size * Math.exp(away * finger.narrow ** 2);
  }
  return ink.reach * eased(progress) * shape;
}

export function edgePoints(ink, progress, count = POINTS) {
  return Array.from({ length: count }, (_, index) => {
    const angle = (index / count) * TURN;
    const radius = edgeRadius(ink, angle, progress);
    return [ink.x + Math.cos(angle) * radius, ink.y + Math.sin(angle) * radius];
  });
}

// 0 before a droplet lands, 1 once it is fully there.
export function dropletScale(droplet, progress) {
  return Math.min(1, Math.max(0, (progress - droplet.from) / 0.09));
}

// A smooth closed line: each point bends the curve between two midpoints.
export function smoothPath(points) {
  const middle = ([ax, ay], [bx, by]) => `${((ax + bx) / 2).toFixed(1)} ${((ay + by) / 2).toFixed(1)}`;
  const curves = points.map((point, index) => (
    `Q${point[0].toFixed(1)} ${point[1].toFixed(1)} ${middle(point, points[(index + 1) % points.length])}`));
  return `M${middle(points.at(-1), points[0])}${curves.join("")}Z`;
}

// A droplet is a slightly squashed, uneven dot around (0, 0).
function dropletPath(size, random) {
  const squash = 0.75 + random() * 0.25;
  return smoothPath(Array.from({ length: 9 }, (_, index) => {
    const angle = (index / 9) * TURN;
    const radius = size * (0.85 + random() * 0.35);
    return [Math.cos(angle) * radius, Math.sin(angle) * radius * squash];
  }));
}

// The mask's id in one frame: never the same in two frames in a row (see draw).
export function maskId(frameNumber) {
  return `ink-mask-${frameNumber}`;
}

// --- On the page ---

const SVG = "http://www.w3.org/2000/svg";

function svg(tag, attributes, parent) {
  const element = document.createElementNS(SVG, tag);
  for (const [name, value] of Object.entries(attributes)) {
    element.setAttribute(name, value);
  }
  parent.append(element);
  return element;
}

export function canSpreadInk() {
  return CSS.supports("mask-image", "url(#ink)") || CSS.supports("-webkit-mask-image", "url(#ink)");
}

// Fills `page` with a copy of the page as it looks now (without the ink itself).
function copyPage(page, host) {
  const parts = [...document.body.children].filter((part) => part !== host && part.tagName !== "SCRIPT");
  const copies = parts.map((part) => part.cloneNode(true));
  // A copied dropdown forgets its choice.
  const selectsIn = (elements) => elements.flatMap((element) => [...element.querySelectorAll("select")]);
  const selects = selectsIn(parts);
  selectsIn(copies).forEach((select, index) => {
    select.selectedIndex = selects[index].selectedIndex;
  });
  page.replaceChildren(...copies);
}

let stopCurrent = null;

export function isInkRunning() {
  return stopCurrent !== null;
}

// Call this just BEFORE the page gets its new theme. (x, y) is where the ink starts.
export function spreadInk({ x, y, oldTheme }) {
  stopCurrent?.();
  const width = document.documentElement.clientWidth;
  const height = window.innerHeight;
  const ink = createInk({ x, y, width, height, seed: Math.floor(Math.random() * 2 ** 32) });

  const host = document.createElement("div");
  host.className = "ink";
  host.inert = true; // no focus
  host.setAttribute("aria-hidden", "true"); // and not read out
  const view = document.createElement("div");
  view.className = "ink-view";
  const page = document.createElement("div");
  page.className = "ink-page";
  page.dataset.theme = oldTheme;
  view.append(page);
  copyPage(page, host);
  const drawing = svg("svg", { width: 0, height: 0 }, host);
  const mask = svg("mask", { maskUnits: "userSpaceOnUse", x: 0, y: 0, width, height }, drawing);
  svg("rect", { width, height, fill: "#fff" }, mask);
  const blob = svg("path", { fill: "#000" }, mask);
  const drops = ink.droplets.map((droplet) => svg("path", { fill: "#000", d: droplet.path }, mask));
  host.append(view);

  let drawn = 0;
  function draw(progress) {
    page.style.setProperty("--ink-scroll", `${-window.scrollY}px`); // the copy scrolls along
    blob.setAttribute("d", smoothPath(edgePoints(ink, progress)));
    ink.droplets.forEach((droplet, index) => {
      drops[index].setAttribute("transform", `translate(${droplet.x.toFixed(1)} ${droplet.y.toFixed(1)}) scale(${dropletScale(droplet, progress).toFixed(3)})`);
    });
    // Safari (every browser on an iPhone) may not repaint when only the shapes
    // inside a mask change (WebKit bug 327381). A new id in every frame changes
    // the style of the picture itself, which makes it paint again.
    drawn += 1;
    mask.id = maskId(drawn);
    view.style.webkitMaskImage = `url("#${mask.id}")`;
    view.style.maskImage = `url("#${mask.id}")`;
  }

  // When the visitor does something meanwhile, the ink carries on and the copy is
  // made again in the next frame, so it never shows anything out of date (such
  // as a contact typed on the review step). Typing changes no elements, so the
  // events are needed as well.
  let outOfDate = false;
  const onChange = () => {
    outOfDate = true;
  };
  const observer = new MutationObserver(onChange);
  const events = ["input", "change"];
  let frame = 0;
  const stop = () => {
    cancelAnimationFrame(frame);
    events.forEach((name) => window.removeEventListener(name, onChange, true));
    observer.disconnect();
    host.remove();
    stopCurrent = null;
  };
  stopCurrent = stop;

  draw(0);
  document.body.append(host); // last, so the live page's ids are always found first
  events.forEach((name) => window.addEventListener(name, onChange, true));

  let began = null;
  const step = (now) => {
    if (began === null) {
      began = now; // the clock starts with the first frame, after the copy is made
      for (const part of document.body.children) {
        if (part !== host) { // the ink itself changes in every frame
          observer.observe(part, { subtree: true, childList: true, attributes: true, characterData: true });
        }
      }
    }
    const progress = Math.min(1, (now - began) / INK_MS);
    if (progress === 1) {
      stop();
      return;
    }
    if (outOfDate) {
      outOfDate = false;
      copyPage(page, host);
    }
    draw(progress);
    frame = requestAnimationFrame(step);
  };
  frame = requestAnimationFrame(step);
  return stop; // only the tests end it early
}
