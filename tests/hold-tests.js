// Automatic tests for "hold to confirm" (js/hold.js) and the boxes that use it.
// Most use a short hold, so the page doesn't take long. Nothing is saved.

import { HOLD_MS, holdProgress, countdownNumber, setUpHold } from "../js/hold.js";
import { createConfirmBox } from "../js/confirm-box.js";
import { createRequestCard } from "../js/board.js";
import { createSeedData } from "../js/seed.js";
import { t } from "../js/i18n.js";

const SHORT = 150;
const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const pointer = (target, type) => target.dispatchEvent(new PointerEvent(type, { bubbles: true, button: 0 }));
const mouseClick = (target) => target.dispatchEvent(new MouseEvent("click", { bubbles: true, detail: 1 }));
// Returns false when the key's normal effect was blocked.
const key = (target, type, name, repeat = false) =>
  target.dispatchEvent(new KeyboardEvent(type, { key: name, repeat, bubbles: true, cancelable: true }));

// A button that must be held for SHORT ms. `log` records every confirm.
async function withHold(run) {
  const button = document.createElement("button");
  const hint = document.createElement("p");
  const status = document.createElement("p");
  const other = document.createElement("button");
  const log = [];
  document.body.append(button, hint, status, other);
  const hold = setUpHold(button, { hint, status, onConfirm: () => log.push("confirmed"), duration: SHORT });
  try {
    return await run({ button, hint, status, other, log, hold });
  } finally {
    hold.reset();
    [button, hint, status, other].forEach((element) => element.remove());
  }
}

async function withBox(options, run) {
  const trigger = document.createElement("button");
  const log = [];
  const box = createConfirmBox({ trigger, message: "Sure?", confirmLabel: "Yes", keepLabel: "Keep", onConfirm: () => log.push("confirmed"), ...options });
  document.body.append(trigger, box.element);
  const [yes, keep] = box.element.querySelectorAll("button");
  try {
    return await run({ trigger, box, yes, keep, log });
  } finally {
    box.close({ refocus: false });
    trigger.remove();
    box.element.remove();
  }
}

export const tests = [
  // --- Pure functions ---
  ["Hold: progress goes from 0 to 1", () => holdProgress(500, 500, 1000) === 0 && holdProgress(500, 1000, 1000) === 0.5 && holdProgress(500, 1500, 1000) === 1],
  ["Hold: progress never leaves 0 to 1", () => holdProgress(500, 400, 1000) === 0 && holdProgress(500, 9000, 1000) === 1],
  ["Hold: it takes about one second", () => HOLD_MS === 1000],
  ["Hold: the countdown shows 3, 2, 1 and never 0", () => [0, 0.2, 0.5, 0.8, 1].map((progress) => countdownNumber(progress)).join() === "3,3,2,1,1"],

  // --- Holding and letting go ---
  ["Hold: holding the mouse or a finger long enough confirms once", () => withHold(async ({ button, log }) => {
    pointer(button, "pointerdown");
    const filling = button.classList.contains("is-holding") && log.length === 0;
    await wait(SHORT + 100);
    pointer(button, "pointerup");
    mouseClick(button);
    return filling && log.length === 1 && !button.classList.contains("is-holding");
  })],
  ["Hold: letting go early does nothing and says so", () => withHold(async ({ button, hint, status, log }) => {
    pointer(button, "pointerdown");
    pointer(button, "pointerup");
    mouseClick(button);
    const drained = !button.classList.contains("is-holding") && [hint, status].every((line) => line.textContent === t("holdTooShort"));
    await wait(SHORT + 100);
    return drained && log.length === 0;
  })],
  ["Hold: sliding off the button, or the browser taking over the touch, stops it", async () => {
    for (const type of ["pointerleave", "pointercancel"]) {
      const stopped = await withHold(async ({ button, log }) => {
        pointer(button, "pointerdown");
        pointer(button, type);
        await wait(SHORT + 100);
        return log.length === 0;
      });
      if (!stopped) {
        return false;
      }
    }
    return true;
  }],
  ["Hold: Enter and Space work when held", async () => {
    for (const name of ["Enter", " "]) {
      const confirmed = await withHold(async ({ button, log }) => {
        key(button, "keydown", name);
        await wait(SHORT + 100);
        key(button, "keyup", name);
        return log.length === 1;
      });
      if (!confirmed) {
        return false;
      }
    }
    return true;
  }],
  ["Hold: a quick press of Enter does nothing", () => withHold(async ({ button, log }) => {
    const blocked = key(button, "keydown", "Enter") === false; // no ordinary click either
    key(button, "keyup", "Enter");
    await wait(SHORT + 100);
    return blocked && log.length === 0;
  })],
  ["Hold: a key that was already down before (a repeat) doesn't start it", () => withHold(({ button }) => {
    key(button, "keydown", "Enter", true);
    return !button.classList.contains("is-holding");
  })],
  ["Hold: after it is done, the key still being down presses nothing else until it is released", () => withHold(async ({ button, other, log }) => {
    key(button, "keydown", "Enter");
    await wait(SHORT + 100);
    const blocked = key(other, "keydown", "Enter", true) === false;
    key(other, "keyup", "Enter");
    return log.length === 1 && blocked && key(other, "keydown", "Enter") === true;
  })],
  ["Hold: losing the focus stops it", () => withHold(async ({ button, log }) => {
    key(button, "keydown", " ");
    button.dispatchEvent(new FocusEvent("blur"));
    await wait(SHORT + 100);
    return log.length === 0;
  })],
  ["Hold: a click with no press before it (screen reader, voice control) confirms", () => withHold(({ button, log }) => {
    button.click();
    return log.length === 1;
  })],
  ["Hold: a button that was removed from the page never confirms", () => withHold(async ({ button, log }) => {
    pointer(button, "pointerdown");
    button.remove();
    await wait(SHORT + 100);
    return log.length === 0;
  })],

  // --- In the confirmation box ---
  ["Hold box: the safe button still has the focus when it opens", () => withBox({ hold: true }, ({ trigger, keep }) => {
    trigger.click();
    return document.activeElement === keep;
  })],
  ["Hold box: the button is described by the hint", () => withBox({ hold: true }, ({ box, yes }) =>
    box.element.querySelector(`#${yes.getAttribute("aria-describedby")}`).textContent === t("holdHint"))],
  ["Hold box: a real hold of one second confirms and closes the box", () => withBox({ hold: true }, async ({ trigger, box, yes, log }) => {
    trigger.click();
    pointer(yes, "pointerdown");
    await wait(HOLD_MS / 2);
    const early = log.length === 0 && box.isOpen();
    await wait(HOLD_MS / 2 + 200);
    return early && log.length === 1 && !box.isOpen();
  })],
  ["Hold box: Escape during a hold closes the box and nothing happens", () => withBox({ hold: true }, async ({ trigger, box, yes, log }) => {
    trigger.click();
    key(yes, "keydown", "Enter");
    key(document.body, "keydown", "Escape");
    const stopped = !box.isOpen() && !yes.classList.contains("is-holding");
    await wait(HOLD_MS + 200);
    return stopped && log.length === 0;
  })],
  ["Hold box: holding Enter on the first button can't press the safe button", () => withBox({ hold: true }, ({ trigger, keep }) => {
    trigger.click();
    return key(keep, "keydown", "Enter", true) === false && key(keep, "keydown", "Enter") === true;
  })],
  ["Normal box: without `hold`, an ordinary click still confirms", () => withBox({}, ({ trigger, yes, log }) => {
    trigger.click();
    pointer(yes, "pointerdown");
    pointer(yes, "pointerup");
    mouseClick(yes);
    return log.length === 1 && !yes.classList.contains("hold-button");
  })],
  ["Hold box: 'Cancel this request' on a card must be held", () => {
    const card = createRequestCard(createSeedData().requests[0], { canCancel: true });
    return card.querySelector(".confirm-box .danger-button").classList.contains("hold-button");
  }],
];

// Runs every test and returns [{ name, passed }]. A test that crashes counts as failed.
export async function runTests() {
  const results = [];
  for (const [name, test] of tests) {
    let passed = false;
    try {
      passed = await test() === true;
    } catch (error) {
      console.error(`Test crashed: ${name}`, error);
    }
    results.push({ name, passed });
  }
  return results;
}
