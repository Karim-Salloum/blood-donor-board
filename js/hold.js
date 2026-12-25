// "Hold to confirm": a destructive button only acts after it was held for about
// a second, with the mouse, a finger, Enter or Space. The bar that fills up is
// drawn by style.css (.is-holding); the time is measured here, so the action
// never depends on an animation.

import { t } from "./i18n.js";

export const HOLD_MS = 1000;
const TICK_MS = 40;

// --- Pure functions ---

// How far a hold is, from 0 (just pressed) to 1 (done).
export function holdProgress(startedAt, now, duration = HOLD_MS) {
  return Math.min(1, Math.max(0, (now - startedAt) / duration));
}

// The number shown instead of the filling bar under reduced motion: 3, 2, 1.
export function countdownNumber(progress, steps = 3) {
  return Math.max(1, Math.ceil((1 - progress) * steps));
}

// --- Keys that are still down ---

const isPressKey = (event) => event.key === "Enter" || event.key === " ";

// A held key repeats. A repeat must not press whatever has the focus by then.
export function ignoreRepeats(element) {
  element.addEventListener("keydown", (event) => {
    if (event.repeat && isPressKey(event)) {
      event.preventDefault();
    }
  });
}

// After a finished hold the key is still down while the focus moves elsewhere:
// ignore it everywhere until it is released.
function ignoreUntilReleased(key) {
  const stop = () => {
    document.removeEventListener("keydown", onDown, true);
    document.removeEventListener("keyup", onUp, true);
  };
  const onDown = (event) => {
    if (event.repeat && event.key === key) {
      event.preventDefault();
      event.stopPropagation();
    } else {
      stop(); // a new press, so the old one is over
    }
  };
  const onUp = (event) => {
    if (event.key === key) {
      event.preventDefault();
      stop();
    }
  };
  document.addEventListener("keydown", onDown, true);
  document.addEventListener("keyup", onUp, true);
}

// --- The button ---

// `hint` is the visible line under the button, `status` a line that screen readers
// read out. Returns { reset }, which stops a hold without doing anything.
export function setUpHold(button, { hint, status, onConfirm, duration = HOLD_MS }) {
  let heldBy = null; // "pointer", "Enter" or " " while held
  let startedAt = 0;
  let timer = 0;
  let pointerWasDown = false; // kept until its click arrives, also after a finished hold

  button.classList.add("hold-button");
  button.style.setProperty("--hold-time", `${duration}ms`);

  function stop() {
    clearInterval(timer);
    heldBy = null;
    button.classList.remove("is-holding");
  }

  function reset() {
    stop();
    hint.textContent = t("holdHint");
    status.textContent = "";
  }

  function start(by) {
    if (heldBy) {
      return;
    }
    heldBy = by;
    startedAt = performance.now();
    button.classList.add("is-holding");
    const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const draw = (progress) => {
      const text = calm ? t("holdCountdown", { number: countdownNumber(progress) }) : t("holdHint");
      if (hint.textContent !== text) {
        hint.textContent = text;
      }
    };
    draw(0);
    status.textContent = t("holdStarted");
    timer = setInterval(() => {
      if (!button.isConnected) { // the card was redrawn meanwhile
        stop();
        return;
      }
      const progress = holdProgress(startedAt, performance.now(), duration);
      draw(progress);
      if (progress === 1) {
        const key = heldBy;
        reset();
        if (key !== "pointer") {
          ignoreUntilReleased(key);
        }
        onConfirm();
      }
    }, TICK_MS);
  }

  // Let go too early: the bar drains back and nothing happens.
  function release() {
    if (heldBy) {
      stop();
      hint.textContent = t("holdTooShort");
      status.textContent = t("holdTooShort");
    }
  }

  button.addEventListener("pointerdown", (event) => {
    if (event.button === 0) {
      pointerWasDown = true;
      start("pointer");
    }
  });
  for (const type of ["pointerup", "pointerleave", "pointercancel"]) {
    button.addEventListener(type, () => {
      if (heldBy === "pointer") {
        release();
      }
    });
  }
  button.addEventListener("contextmenu", (event) => event.preventDefault()); // a long press on a phone

  button.addEventListener("keydown", (event) => {
    if (isPressKey(event)) {
      event.preventDefault(); // no ordinary click
      if (!event.repeat) {
        start(event.key);
      }
    }
  });
  button.addEventListener("keyup", (event) => {
    if (isPressKey(event)) {
      event.preventDefault();
    }
    if (event.key === heldBy) {
      release();
    }
  });
  button.addEventListener("blur", release);
  window.addEventListener("blur", release);

  // Screen readers and voice control often send only a click, with no press
  // before it. They can't hold, so that click confirms. An ordinary quick click
  // was already answered by release().
  button.addEventListener("click", (event) => {
    const onlyClick = event.detail === 0 || !pointerWasDown;
    pointerWasDown = false;
    if (onlyClick) {
      reset();
      onConfirm();
    }
  });

  reset();
  return { reset };
}
