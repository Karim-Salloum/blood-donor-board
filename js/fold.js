// Small things that unfold when they appear and fold away when they go: question
// boxes, notices, messages, fields and deleted cards.
//
// The page always gets its final state first. Something that appears is really
// there and only grows into its place. Something that goes is gone at once, and a
// "ghost" folds away where it was: a plain copy that can't be clicked, focused or
// read out. The drawing is in style.css (.is-unfolding and .ghost).

import { canAnimate, duration } from "./motion.js";
import { keepScroll } from "./scroll.js";

const heightOf = (element) => element.getBoundingClientRect().height;
const unfolding = new WeakMap(); // element -> its timer

// Only the tag, the classes and (if asked) the text: no ids, labels or titles.
export function bareCopy(element, { withText = false, tag = element.tagName } = {}) {
  const copy = document.createElement(tag);
  copy.className = element.className;
  if (withText) {
    copy.textContent = element.textContent;
  }
  return copy;
}

// Makes `copy` a ghost that starts `height` pixels tall. The margins (CSS lengths)
// are the space above it, and the space below it at the start and at the end.
export function haunt(copy, height, { marginStart = null, marginFrom = "0px", marginTo = "0px", time = "--time-fold" } = {}) {
  copy.classList.add("ghost");
  copy.inert = true;
  copy.setAttribute("aria-hidden", "true");
  copy.style.setProperty("--ghost-height", `${height}px`);
  copy.style.setProperty("--ghost-margin-from", marginFrom);
  copy.style.setProperty("--ghost-margin-to", marginTo);
  copy.style.setProperty("--ghost-time", `${duration(time)}ms`);
  if (marginStart !== null) {
    copy.style.setProperty("margin-block-start", marginStart);
  }
  setTimeout(() => copy.remove(), duration(time));
  return copy;
}

// May this element fold or unfold now? Not when nobody can see it.
export function canFold(element) {
  const { top, bottom, height } = element.getBoundingClientRect();
  return height > 0 && bottom > 0 && top < window.innerHeight && canAnimate();
}

function stopUnfolding(element) {
  clearTimeout(unfolding.get(element));
  unfolding.delete(element);
  element.classList.remove("is-unfolding");
  ["--unfold-from", "--unfold-to", "--unfold-start", "--unfold-end", "--unfold-time"].forEach((name) => element.style.removeProperty(name));
}

// Call this AFTER the element is shown. `from` is the height it starts with: that
// of the button it takes the place of, or 0.
export function unfold(element, { from = 0, time = "--time-box" } = {}) {
  stopUnfolding(element);
  if (!canFold(element)) {
    return;
  }
  const height = heightOf(element);
  const { marginBlockStart, marginBlockEnd } = getComputedStyle(element);
  const values = {
    "--unfold-from": `${Math.min(from, height)}px`,
    "--unfold-to": `${height}px`,
    "--unfold-start": from > 0 ? marginBlockStart : "0px",
    "--unfold-end": from > 0 ? marginBlockEnd : "0px",
    "--unfold-time": `${duration(time)}ms`,
  };
  Object.entries(values).forEach(([name, value]) => element.style.setProperty(name, value));
  element.classList.add("is-unfolding");
  unfolding.set(element, setTimeout(() => stopUnfolding(element), duration(time)));
}

// Runs `hide`, and lets a ghost fold away where `element` was. The ghost is an
// empty space unless there is a `copy`. `instead` is what takes the element's place.
// Returns the ghost, or null.
export function foldAway(element, hide, { copy = document.createElement("div"), instead = null, marginTo, time = "--time-box" } = {}) {
  const may = canFold(element);
  const height = heightOf(element); // also right when it was still unfolding
  const { marginBlockStart, marginBlockEnd } = getComputedStyle(element);
  const place = document.createComment(""); // `hide` may take the element out of the page
  element.after(place);
  stopUnfolding(element);
  if (!may) {
    hide();
    place.remove();
    return null;
  }
  let ghost = null;
  keepScroll(() => {
    hide();
    ghost = haunt(copy, Math.max(0, height - (instead ? heightOf(instead) : 0)), {
      marginStart: instead ? "0px" : marginBlockStart, marginFrom: marginBlockEnd, marginTo, time,
    });
    place.replaceWith(ghost);
  });
  return ghost;
}

// Shows or hides a field that depends on another one. With `animate` (the visitor
// just made the choice) it unfolds or folds. Its ghost is empty: a field can hold
// something typed.
export function setShown(element, shown, { animate = false } = {}) {
  if (element.hidden === !shown) {
    return;
  }
  if (!animate) {
    stopUnfolding(element);
    element.hidden = !shown;
  } else if (shown) {
    element.hidden = false;
    unfold(element);
  } else {
    foldAway(element, () => { element.hidden = true; });
  }
}
