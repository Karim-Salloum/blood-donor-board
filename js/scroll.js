// The page never scrolls by itself, except in the four cases listed in SCROLLS.
//
//   scrollFor(event, ...)   the only function that slides the page
//   focusQuietly(element)   moves the focus without scrolling (use it for every focus)
//   keepInPlace(...)        redraws something without the page moving under the visitor
//   keepSection(...)        the same for a section that gets much shorter
//   keepScroll(...)         the same while something is replaced by its closing picture
//
// A slide stops at once if the visitor scrolls or presses a key. It is one instant
// move for people who asked for reduced motion, or while the ink is spreading.

import { canAnimate, duration } from "./motion.js";

const EDGE = 8; // pixels kept free at the edge of the window

// "always": also when it is on the screen already. "if-hidden": only as far as needed.
const SCROLLS = {
  "request-accepted": "always", // to the "Accepted requests" heading
  "request-posted": "if-hidden", // to the new card
  "step-heading": "if-hidden", // the next step's heading
  "first-mistake": "if-hidden", // the first wrong field after Next
};

// --- Pure functions ---

export function mayScroll(event) {
  return Object.hasOwn(SCROLLS, event);
}

// How many pixels to scroll (0: stay). `target` must be visible; when it is not,
// `area` (the target and what belongs to it) is brought in. Both are { top, bottom }
// and `view` is { top, bottom }, the part of the window that can be seen.
export function distanceFor(event, target, area, view) {
  if (!mayScroll(event)) {
    return 0;
  }
  if (SCROLLS[event] === "always") {
    return area.top - EDGE - view.top;
  }
  if (target.top >= view.top && target.bottom <= view.bottom) {
    return 0;
  }
  const toTop = area.top - EDGE - view.top;
  const toBottom = area.bottom + EDGE - view.bottom;
  // Upwards to its top. Downwards until all of it shows, but never past its top.
  return target.top < view.top ? toTop : Math.min(toTop, toBottom);
}

// Slow start and end.
export const easeSlide = (progress) => (1 - Math.cos(Math.PI * progress)) / 2;

// Where the top of a section goes after it got shorter: where it was, or at the
// edge of the window if it was above it.
export const sectionTop = (before) => (before >= 0 ? before : EDGE);

// --- Sliding ---

let current = null; // the running slide: { start, target, stop }

function slideBy(wanted) {
  current?.stop();
  const start = window.scrollY;
  const target = Math.max(0, start + wanted);
  if (!canAnimate()) {
    window.scrollTo(0, target);
    return;
  }

  const time = duration("--time-slide");
  const began = performance.now();
  let frame = 0;
  const events = ["wheel", "touchstart", "keydown", "mousedown"];
  const slide = {
    start,
    target,
    stop() {
      cancelAnimationFrame(frame);
      events.forEach((name) => window.removeEventListener(name, slide.stop));
      current = null;
    },
  };
  current = slide;
  events.forEach((name) => window.addEventListener(name, slide.stop, { passive: true }));

  const step = (now) => {
    const progress = Math.min(1, Math.max(0, (now - began) / time));
    window.scrollTo(0, slide.start + (slide.target - slide.start) * easeSlide(progress));
    if (progress < 1) {
      frame = requestAnimationFrame(step);
    } else {
      slide.stop();
    }
  };
  frame = requestAnimationFrame(step);
}

const boxOf = (element) => {
  const { top, bottom } = element.getBoundingClientRect();
  return { top, bottom };
};

// The visible part of the window: less than the window while a phone's keyboard is open.
function visibleArea() {
  const { offsetTop: top, height } = window.visualViewport ?? { offsetTop: 0, height: window.innerHeight };
  return { top, bottom: top + height };
}

// `from` is an element above the target that should come into view with it, and
// `around` one that contains it.
export function scrollFor(event, target, { from = target, around = target } = {}) {
  const area = { top: Math.min(boxOf(from).top, boxOf(around).top), bottom: boxOf(around).bottom };
  const distance = distanceFor(event, boxOf(target), area, visibleArea());
  if (Math.abs(distance) >= 1) {
    slideBy(distance);
  }
}

// --- Staying in place ---

export function focusQuietly(element) {
  element?.focus({ preventScroll: true });
}

// After Next: the first wrong field gets the focus, and is brought in if it is off the screen.
export function goToMistake(input) {
  if (input) {
    focusQuietly(input);
    scrollFor("first-mistake", input, { around: input.closest(".field") });
  }
}

function moveBy(distance) {
  if (Math.abs(distance) >= 1) {
    window.scrollBy(0, distance);
    if (current) {
      current.start += distance; // a slide that is running moves along with the page
      current.target += distance;
    }
  }
}

// The first thing on the screen: what the visitor is looking at when nothing was pressed.
export function firstOnScreen() {
  const { top, bottom } = visibleArea();
  return [...document.querySelectorAll("main :is(h2, h3, button, .field, .request-card:not(.ghost))")].find((element) => {
    const box = element.getBoundingClientRect();
    return box.height > 0 && box.top >= top && box.top < bottom;
  }) ?? null;
}

// Runs `redraw` and puts the page back so that `anchor` hasn't moved on the screen.
// It all happens before the browser draws the next frame. If the anchor was in a card
// that is drawn again, the new card (found by its id) is compared with the old one.
export function keepInPlace(anchor, redraw) {
  if (!anchor) {
    redraw();
    return;
  }
  const oldCard = anchor.closest("[data-request-id]");
  const anchorTop = anchor.getBoundingClientRect().top;
  const cardTop = oldCard?.getBoundingClientRect().top;
  redraw();
  const redrawn = !anchor.isConnected && oldCard;
  const now = redrawn
    ? document.querySelector(`.request-card:not(.ghost)[data-request-id="${CSS.escape(oldCard.dataset.requestId)}"]`)
    : anchor;
  const box = now?.getBoundingClientRect();
  if (box?.height > 0) { // 0: it is gone or hidden, so there is nothing to keep
    moveBy(box.top - (redrawn ? cardTop : anchorTop));
  }
}

// The same for a section whose form closes, so it gets much shorter.
export function keepSection(section, redraw) {
  current?.stop(); // what it was sliding to is about to close
  const before = section.getBoundingClientRect().top;
  redraw();
  placeAt(section, before);
}

// Runs `change`, which may make the page shorter for a moment, and scrolls back if the
// browser moved the page because of it. Nothing is drawn in between.
export function keepScroll(change) {
  const before = window.scrollY;
  change();
  if (window.scrollY !== before) {
    window.scrollTo(0, before);
  }
}

// Puts `element` this far from the top of the screen, or at the edge if that is above it.
export function placeAt(element, top) {
  moveBy(element.getBoundingClientRect().top - sectionTop(top));
}
