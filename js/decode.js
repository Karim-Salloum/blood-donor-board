// The page headline "decodes" once on load: scrambled letters that settle from
// left to right.
//
// The real text never leaves the heading. It is only see-through for a moment, so
// the heading keeps its size and screen readers read it as usual. The scramble is
// a layer on top that is hidden from them.

import { canAnimate, duration } from "./motion.js";

const FRAME_MS = 50; // new letters 20 times a second
const LETTERS = "abcdefghijklmnopqrstuvwxyz";

// --- Pure functions ---

// Only text whose letters are all Latin. Arabic letters join up and change shape,
// so scrambling them would break the word.
export function canDecode(text) {
  const letters = text.match(/\p{L}/gu) ?? [];
  return letters.length > 0 && letters.every((letter) => /\p{Script=Latin}/u.test(letter));
}

// The headline at `progress` (0 to 1). Spaces and signs stay, capitals stay capitals.
export function decodeFrame(text, progress, random = Math.random) {
  const characters = [...text];
  return characters.map((character, index) => {
    if (index < progress * characters.length || !/\p{L}/u.test(character)) {
      return character;
    }
    const letter = LETTERS[Math.floor(random() * LETTERS.length)];
    return character === character.toUpperCase() ? letter.toUpperCase() : letter;
  }).join("");
}

// --- On the page ---

// Returns a function that ends it early, or null when it doesn't run.
export function decodeHeadline(heading) {
  const text = heading.textContent;
  // With forced colours the real text can't be made see-through.
  if (!canAnimate() || !canDecode(text) || window.matchMedia("(forced-colors: active)").matches) {
    return null;
  }
  const layer = document.createElement("span");
  layer.className = "decode-layer";
  layer.setAttribute("aria-hidden", "true");
  layer.textContent = decodeFrame(text, 0);
  heading.append(layer);
  heading.classList.add("is-decoding");

  let frame = 0;
  const stop = () => {
    cancelAnimationFrame(frame);
    window.removeEventListener("click", stop, true);
    layer.remove();
    heading.classList.remove("is-decoding");
  };
  // Any click ends it, before the theme switch copies the page for its ink.
  window.addEventListener("click", stop, true);

  const time = duration("--time-headline");
  const began = performance.now();
  let shown = 0;
  const step = (now) => {
    const passed = now - began;
    if (passed >= time || !canAnimate()) {
      stop();
      return;
    }
    const number = Math.floor(passed / FRAME_MS);
    if (number > shown) {
      shown = number;
      layer.textContent = decodeFrame(text, passed / time);
    }
    frame = requestAnimationFrame(step);
  };
  frame = requestAnimationFrame(step);
  return stop;
}
