// A small in-page "Are you sure?" box, used instead of the browser's confirm()
// popup. Shared by "Cancel request" and "Reset demo data".
//
// It sits right next to the button that opens it. While it is open the button
// is hidden. "Keep it" is the safe default: it gets the focus when the box
// opens. Pressing Escape, pressing "Keep it", or clicking anywhere outside the
// box all close it WITHOUT doing anything. Only the destructive button calls
// `onConfirm`.
//
// Text is set with textContent (never innerHTML).

import { createIcon } from "./icons.js";

let boxCount = 0;

function makeButton(className, text) {
  const button = document.createElement("button");
  button.type = "button";
  button.className = className;
  button.textContent = text;
  return button;
}

// `trigger` is the button that opens the box. Put `element` in the page
// (for example `trigger.after(box.element)`). Returns { element, open, close, isOpen }.
// `shouldAsk()` may return false when there is nothing to lose: the trigger then acts at once.
export function createConfirmBox({ trigger, message, confirmLabel, keepLabel, onConfirm, calm = false, shouldAsk = () => true }) {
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
    trigger.hidden = true;
    element.hidden = false;
    keepButton.focus();
    document.addEventListener("pointerdown", onOutsidePress, true);
    document.addEventListener("keydown", onKey);
  }

  function close({ refocus = true } = {}) {
    if (!opened) {
      return;
    }
    opened = false;
    element.hidden = true;
    trigger.hidden = false;
    document.removeEventListener("pointerdown", onOutsidePress, true);
    document.removeEventListener("keydown", onKey);
    if (refocus) {
      trigger.focus();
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
  confirmButton.addEventListener("click", () => {
    close({ refocus: false }); // the caller decides where the focus goes next
    onConfirm();
  });

  return { element, open, close, isOpen: () => opened };
}
