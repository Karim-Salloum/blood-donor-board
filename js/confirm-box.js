// A small in-page "Are you sure?" box, used instead of the browser's confirm()
// popup. Shared by "Cancel request", "Reset demo data", "Delete my data",
// "Accept this request" and "Leave without posting".
//
// It sits right next to the button that opens it. While it is open the button
// is hidden. "Keep it" is the safe default: it gets the focus when the box
// opens. Pressing Escape, pressing "Keep it", or clicking anywhere outside the
// box all close it WITHOUT doing anything. Only the destructive button calls
// `onConfirm`. With `hold: true` that button must be held for a second (js/hold.js).
//
// Text is set with textContent (never innerHTML).

import { createIcon } from "./icons.js";
import { ignoreRepeats, setUpHold } from "./hold.js";
import { focusQuietly } from "./scroll.js";
import { bareCopy, foldAway, unfold } from "./fold.js";

let boxCount = 0;

function makeButton(className, text) {
  const button = document.createElement("button");
  button.type = "button";
  button.className = className;
  button.textContent = text;
  return button;
}

// The picture of a box that folds away: its fixed texts, and nothing to press.
function boxCopy(element) {
  const copy = bareCopy(element);
  for (const part of element.children) {
    if (!part.matches(".visually-hidden")) {
      const line = bareCopy(part, { withText: true, tag: part.tagName === "BUTTON" ? "div" : part.tagName });
      line.classList.remove("is-holding", "is-pressed");
      const icon = part.querySelector(".icon");
      if (icon) {
        line.prepend(icon.cloneNode(true));
      }
      copy.append(line);
    }
  }
  return copy;
}

// `trigger` is the button that opens the box. Put `element` in the page
// (for example `trigger.after(box.element)`). Returns { element, open, close, isOpen }.
// `shouldAsk()` may return false when there is nothing to lose: the trigger then acts at once.
export function createConfirmBox({ trigger, message, confirmLabel, keepLabel, onConfirm, calm = false, hold = false, shouldAsk = () => true }) {
  boxCount += 1;
  const element = document.createElement("div");
  element.className = calm ? "confirm-box confirm-box-calm" : "confirm-box"; // calm: a question that isn't destructive
  element.hidden = true;
  element.setAttribute("role", "group");

  const question = document.createElement("p");
  question.className = "confirm-question";
  question.id = `confirm-question-${boxCount}`;
  question.textContent = message;
  element.setAttribute("aria-labelledby", question.id);

  const confirmButton = makeButton(calm ? "primary-button" : "danger-button", confirmLabel);
  const keepButton = makeButton("secondary-button", keepLabel);
  if (!calm) {
    confirmButton.prepend(createIcon("trash"));
  }
  element.append(question, confirmButton, keepButton);

  let opened = false;
  let holding = null; // only with `hold: true`
  let ghost = null; // the picture of the box while it folds away

  function confirm() {
    close({ refocus: false }); // the caller decides where the focus goes next
    onConfirm();
  }

  if (hold) {
    const hint = document.createElement("p");
    hint.className = "hold-hint";
    hint.id = `hold-hint-${boxCount}`;
    const status = document.createElement("p");
    status.className = "visually-hidden";
    status.setAttribute("role", "status");
    confirmButton.setAttribute("aria-describedby", hint.id);
    confirmButton.after(hint, status);
    holding = setUpHold(confirmButton, { hint, status, onConfirm: confirm });
  } else {
    confirmButton.addEventListener("click", confirm);
  }

  // Holding Enter must not open and close the box over and over.
  ignoreRepeats(trigger);
  ignoreRepeats(element);

  // Anything pressed outside the box means "keep". It does not take the focus
  // back, so the thing the visitor clicked on keeps it.
  function onOutsidePress(event) {
    if (!element.contains(event.target)) {
      close({ refocus: false });
    }
  }
  function onKey(event) {
    if (event.key === "Escape") {
      close();
    }
  }

  function open() {
    if (opened) {
      return;
    }
    opened = true;
    ghost?.remove();
    const from = trigger.getBoundingClientRect().height;
    trigger.hidden = true;
    element.hidden = false;
    focusQuietly(keepButton);
    unfold(element, { from }); // it grows out of the button's place
    document.addEventListener("pointerdown", onOutsidePress, true);
    document.addEventListener("keydown", onKey);
  }

  function close({ refocus = true } = {}) {
    if (!opened) {
      return;
    }
    opened = false;
    holding?.reset(); // Escape or a click outside also stops a hold
    ghost = foldAway(element, () => {
      element.hidden = true;
      trigger.hidden = false;
    }, { copy: boxCopy(element), instead: trigger });
    document.removeEventListener("pointerdown", onOutsidePress, true);
    document.removeEventListener("keydown", onKey);
    if (refocus) {
      focusQuietly(trigger);
    }
  }

  trigger.addEventListener("click", () => {
    if (shouldAsk()) {
      open();
    } else {
      onConfirm();
    }
  });
  keepButton.addEventListener("click", () => close());

  return { element, open, close, isOpen: () => opened };
}
