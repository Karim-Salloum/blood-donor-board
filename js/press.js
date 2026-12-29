// Press feedback that also shows on a phone. An iPhone often skips the CSS :active
// state for a quick tap, so the pressed control gets the class .is-pressed, for at
// least as long as its colour needs to change. Only the look: clicks are untouched.

import { duration } from "./motion.js";

const CONTROLS = "button, .choice, .calendar-button, .profile-switcher select";

// Pure: how much longer a control must look pressed after it was let go.
export function pressLeft(pressedAt, releasedAt, shortest) {
  return Math.max(0, shortest - (releasedAt - pressedAt));
}

export function setUpPress(root = document) {
  let pressed = null; // { control, at, timer }

  function clear() {
    if (pressed) {
      clearTimeout(pressed.timer);
      pressed.control.classList.remove("is-pressed");
      pressed = null;
    }
  }

  root.addEventListener("pointerdown", (event) => {
    clear();
    const control = event.button === 0 ? event.target.closest(CONTROLS) : null;
    if (control) {
      control.classList.add("is-pressed");
      pressed = { control, at: performance.now(), timer: 0 };
    }
  }, true);
  root.addEventListener("pointerup", () => {
    if (pressed) {
      pressed.timer = setTimeout(clear, pressLeft(pressed.at, performance.now(), duration("--time-press")));
    }
  }, true);
  root.addEventListener("pointercancel", clear, true); // the finger started to scroll
}
