// The ink blot that spreads from the theme switch.
//
// The live page changes theme at once. A picture of the old page (a copy that
// can't be clicked or read out) lies on top, and growing ink eats holes in it.
// The holes are cut with clip-path: path(), written again in every frame. (An SVG
// mask was used before, but it did not move on an iPhone.)

export const INK_MS = 1000;
const SPARE_MS = 1000; // how much later the ink is taken away if it could not finish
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
  const droplets = [];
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
    droplets.push({ x: dropX, y: dropY, size, from: progressAt((distance * lead) / ink.reach), points: dropletPoints(size, random) });
  }
  ink.droplets = withoutOverlaps(droplets);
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
function dropletPoints(size, random) {
  const squash = 0.75 + random() * 0.25;
  return Array.from({ length: 9 }, (_, index) => {
    const angle = (index / 9) * TURN;
    const radius = size * (0.85 + random() * 0.35);
    return [Math.cos(angle) * radius, Math.sin(angle) * radius * squash];
  });
}

// Two holes on top of each other would cancel out (see clipAround), so a droplet
// that would touch an earlier one is left out. 1.2 is the widest a droplet gets.
export function withoutOverlaps(droplets) {
  const kept = [];
  for (const drop of droplets) {
    if (kept.every((other) => Math.hypot(drop.x - other.x, drop.y - other.y) > 1.2 * (drop.size + other.size))) {
      kept.push(drop);
    }
  }
  return kept;
}

// The window as an outline with holes in it. "evenodd" means: inside the window
// but also inside a hole is cut away.
export function outlineAround(width, height, holes) {
  return `M0 0H${width}V${height}H0Z${holes.join("")}`;
}

// The blob and the droplets are two separate clips, because they do overlap.
export function blobOutline(ink, progress, width, height) {
  return outlineAround(width, height, [smoothPath(edgePoints(ink, progress))]);
}

export function dropletOutline(ink, progress, width, height) {
  const landed = ink.droplets.filter((droplet) => dropletScale(droplet, progress) > 0);
  return outlineAround(width, height, landed.map((droplet) => {
    const scale = dropletScale(droplet, progress);
    return smoothPath(droplet.points.map(([x, y]) => [droplet.x + x * scale, droplet.y + y * scale]));
  }));
}

const clipAround = (outline) => `path(evenodd, "${outline}")`;

// --- On the page ---

export function canSpreadInk() {
  return CSS.supports("clip-path", clipAround("M0 0H1V1Z"));
}

// A copy with these would double every id, and tie its labels to the live fields.
const LINKS = ["id", "name", "for", "aria-labelledby", "aria-describedby", "aria-controls"];
// Lines that repeat what was typed: the reviews, and a donor's contact on a card.
const TYPED_LINES = ".review-section dd, .contact-value";

// Makes a copied part of the page only a picture: no links, and nothing typed.
// The style rules must therefore use classes, never ids.
function cleanCopy(copy) {
  for (const element of [copy, ...copy.querySelectorAll("*")]) {
    LINKS.forEach((name) => element.removeAttribute(name));
  }
  for (const input of copy.querySelectorAll("input")) {
    if (input.type === "radio" || input.type === "checkbox") {
      input.checked = false; // its value is fixed, only the tick is an answer
    } else {
      input.value = "";
    }
  }
  for (const select of copy.querySelectorAll("form select")) {
    select.selectedIndex = 0;
  }
  for (const line of copy.querySelectorAll(TYPED_LINES)) {
    line.textContent = "\u00a0"; // an empty line that keeps its height
  }
}

// Fills `page` with a copy of the page as it looks now (without the ink itself).
// The copy is cleaned before it is put in the page.
function copyPage(page, host) {
  const parts = [...document.body.children].filter((part) => part !== host && part.tagName !== "SCRIPT");
  const copies = parts.map((part) => part.cloneNode(true));
  // A copied dropdown forgets its choice. The ones in a form are emptied by cleanCopy.
  const selectsIn = (elements) => elements.flatMap((element) => [...element.querySelectorAll("select")]);
  const selects = selectsIn(parts);
  selectsIn(copies).forEach((select, index) => {
    select.selectedIndex = selects[index].selectedIndex;
  });
  copies.forEach(cleanCopy);
  page.replaceChildren(...copies);
}

let stopCurrent = null;

// The theme switch ignores presses while this is true (js/theme.js).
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
  const blobView = document.createElement("div");
  const dropletView = document.createElement("div");
  blobView.className = "ink-view";
  dropletView.className = "ink-view";
  const page = document.createElement("div");
  page.className = "ink-page";
  page.dataset.theme = oldTheme;
  dropletView.append(page);
  blobView.append(dropletView);
  host.append(blobView);
  copyPage(page, host);

  function draw(progress) {
    page.style.setProperty("--ink-scroll", `${-window.scrollY}px`); // the copy scrolls along
    blobView.style.clipPath = clipAround(blobOutline(ink, progress, width, height));
    dropletView.style.clipPath = clipAround(dropletOutline(ink, progress, width, height));
  }

  // When the visitor does something meanwhile, the ink carries on and the copy is
  // made again in the next frame, so it never shows anything out of date. Picking
  // from a dropdown changes no elements, so the events are needed as well.
  let outOfDate = false;
  const onChange = () => {
    outOfDate = true;
  };
  const observer = new MutationObserver(onChange);
  const events = ["input", "change"];
  let frame = 0;
  // The ink normally ends with its last frame. If the frames stop (a hidden tab, or an
  // error), this timer ends it, so the theme switch can never stay locked.
  let rescue = 0;
  const stop = () => {
    cancelAnimationFrame(frame);
    clearTimeout(rescue);
    events.forEach((name) => window.removeEventListener(name, onChange, true));
    observer.disconnect();
    host.remove();
    stopCurrent = null;
  };
  stopCurrent = stop;
  rescue = setTimeout(stop, INK_MS + SPARE_MS);

  draw(0);
  document.body.append(host); // last, so the live page's ids are always found first
  events.forEach((name) => window.addEventListener(name, onChange, true));

  let began = null;
  const step = (now) => {
    if (began === null) {
      began = now; // the clock starts with the first frame, after the copy is made
      clearTimeout(rescue);
      rescue = setTimeout(stop, INK_MS + SPARE_MS);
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
