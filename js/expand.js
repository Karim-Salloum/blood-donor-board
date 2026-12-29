// Lets a box open from the size and place of the button inside it.
//
// The page gets its final layout at once, so nothing below moves twice. Only an
// empty frame behind the content grows, from the button's outline to the whole
// box, and turns from the button's colour into the card's. The content fades in
// after that. The drawing is in style.css (.is-expanding).

import { canAnimate, duration } from "./motion.js";

let stopCurrent = null;

// Pure: how far the button is from each side of the opened box. `boxBefore` is the
// box while it was closed: its top left corner stays where it is.
export function insetsFor(button, boxBefore, boxAfter) {
  const top = Math.max(0, button.top - boxBefore.top);
  const left = Math.max(0, button.left - boxBefore.left);
  return {
    top,
    left,
    right: Math.max(0, boxAfter.width - left - button.width),
    bottom: Math.max(0, boxAfter.height - top - button.height),
  };
}

export function stopExpanding() {
  stopCurrent?.();
}

// `open()` shows the content (and moves the focus). It always runs at once.
export function expandFrom(button, box, open) {
  stopExpanding();
  const buttonSize = button.getBoundingClientRect();
  const before = box.getBoundingClientRect();
  open();
  if (!canAnimate()) {
    return;
  }

  const insets = insetsFor(buttonSize, before, box.getBoundingClientRect());
  const values = {};
  for (const [side, distance] of Object.entries(insets)) {
    values[`--from-${side}`] = `${distance}px`;
  }
  Object.entries(values).forEach(([name, value]) => box.style.setProperty(name, value));
  box.classList.add("is-expanding");
  const timer = setTimeout(stopExpanding, duration("--time-expand"));
  stopCurrent = () => {
    clearTimeout(timer);
    box.classList.remove("is-expanding");
    Object.keys(values).forEach((name) => box.style.removeProperty(name));
    stopCurrent = null;
  };
}
