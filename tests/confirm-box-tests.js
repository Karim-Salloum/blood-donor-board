// Automatic tests for the shared in-page "Are you sure?" box (js/confirm-box.js),
// which "Reset demo data" and "Cancel request" both use. Each test puts a
// temporary button and box on the page and removes them afterwards.
// Nothing is saved.

import { createConfirmBox } from "../js/confirm-box.js";
import { createRequestCard } from "../js/board.js";
import { createSeedData } from "../js/seed.js";
import { t } from "../js/i18n.js";

// A trigger button and a box for the reset text. `run` gets { trigger, box, log }:
// `log` records every time the destructive button ran its action.
function withBox(run) {
  const trigger = Object.assign(document.createElement("button"), { type: "button", textContent: "Reset demo data" });
  const outside = Object.assign(document.createElement("button"), { type: "button", textContent: "Somewhere else" });
  const log = [];
  const box = createConfirmBox({
    trigger,
    message: t("resetConfirm"),
    confirmLabel: t("resetConfirmYes"),
    keepLabel: t("resetConfirmKeep"),
    onConfirm: () => log.push("confirmed"),
  });
  document.body.append(trigger, box.element, outside);
  try {
    return run({ trigger, outside, box, log });
  } finally {
    box.close({ refocus: false }); // always remove the page-wide listeners
    trigger.remove();
    box.element.remove();
    outside.remove();
  }
}

const button = (box, text) => [...box.element.querySelectorAll("button")].find((candidate) => candidate.textContent === text);
const press = (target, type) => target.dispatchEvent(new PointerEvent(type, { bubbles: true }));
const escape = (target = document.body) => target.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }));

export const tests = [
  // --- The reset wording ---
  ["Reset box: the question reads 'Reset demo data? This removes every profile and request you added and restores the original fake data.'",
    () => t("resetConfirm") === "Reset demo data? This removes every profile and request you added and restores the original fake data."],
  ["Reset box: the buttons read 'Reset demo data' and 'Keep my data'", () => t("resetConfirmYes") === "Reset demo data" && t("resetConfirmKeep") === "Keep my data"],

  // --- Opening ---
  ["Box: it is closed to begin with, and the button that opens it is showing",
    () => withBox(({ trigger, box }) => box.element.hidden === true && trigger.hidden === false && box.isOpen() === false)],
  ["Box: pressing the button opens it and hides that button",
    () => withBox(({ trigger, box }) => { trigger.click(); return box.element.hidden === false && trigger.hidden === true && box.isOpen(); })],
  ["Box: it shows the question and exactly two buttons, 'Reset demo data' then 'Keep my data'",
    () => withBox(({ trigger, box }) => {
      trigger.click();
      return box.element.textContent.startsWith(t("resetConfirm")) &&
        [...box.element.querySelectorAll("button")].map((item) => item.textContent).join("|") === "Reset demo data|Keep my data";
    })],
  ["Box: 'Keep my data' is the default, so it has the focus when the box opens",
    () => withBox(({ trigger, box }) => { trigger.click(); return document.activeElement === button(box, "Keep my data"); })],
  ["Box: it is labelled by its question, for screen readers",
    () => withBox(({ box }) => document.getElementById(box.element.getAttribute("aria-labelledby")).textContent === t("resetConfirm"))],
  ["Box: opening does not run the action", () => withBox(({ trigger, log }) => { trigger.click(); return log.length === 0; })],

  // --- Keeping: nothing happens ---
  ["Keep: 'Keep my data' closes the box and does not run the action",
    () => withBox(({ trigger, box, log }) => { trigger.click(); button(box, "Keep my data").click(); return box.element.hidden && log.length === 0 && trigger.hidden === false; })],
  ["Keep: the focus goes back to the button that opened the box",
    () => withBox(({ trigger, box }) => { trigger.click(); button(box, "Keep my data").click(); return document.activeElement === trigger; })],
  ["Keep: pressing Escape closes the box and does not run the action",
    () => withBox(({ trigger, box, log }) => { trigger.click(); escape(); return box.element.hidden && log.length === 0 && trigger.hidden === false; })],
  ["Keep: Escape pressed while the focus is inside the box does the same",
    () => withBox(({ trigger, box, log }) => { trigger.click(); escape(button(box, "Keep my data")); return box.element.hidden && log.length === 0; })],
  ["Keep: other keys do not close it",
    () => withBox(({ trigger, box }) => { trigger.click(); document.body.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true })); return box.isOpen(); })],
  ["Keep: clicking outside the box closes it and does not run the action",
    () => withBox(({ trigger, outside, box, log }) => { trigger.click(); press(outside, "pointerdown"); return box.element.hidden && log.length === 0 && trigger.hidden === false; })],
  ["Keep: clicking on empty page space outside the box closes it too",
    () => withBox(({ trigger, box, log }) => { trigger.click(); press(document.body, "pointerdown"); return box.element.hidden && log.length === 0; })],
  ["Keep: a click outside does not steal the focus from what was clicked",
    () => withBox(({ trigger, outside, box }) => { trigger.click(); outside.focus(); press(outside, "pointerdown"); return document.activeElement === outside; })],
  ["Keep: pressing inside the box (on its text or buttons) does not close it",
    () => withBox(({ trigger, box }) => { trigger.click(); press(box.element.querySelector("p"), "pointerdown"); press(button(box, "Reset demo data"), "pointerdown"); return box.isOpen(); })],

  // --- Confirming ---
  ["Confirm: 'Reset demo data' runs the action exactly once and closes the box",
    () => withBox(({ trigger, box, log }) => { trigger.click(); button(box, "Reset demo data").click(); return log.join() === "confirmed" && box.element.hidden && trigger.hidden === false; })],
  ["Confirm: the action never runs from opening, keeping, Escape or an outside click",
    () => withBox(({ trigger, outside, box, log }) => {
      trigger.click(); button(box, "Keep my data").click();
      trigger.click(); escape();
      trigger.click(); press(outside, "pointerdown");
      return log.length === 0;
    })],
  ["Confirm: it can be opened and kept again and again, then confirmed once",
    () => withBox(({ trigger, box, log }) => {
      for (let round = 0; round < 3; round += 1) { trigger.click(); button(box, "Keep my data").click(); }
      trigger.click(); button(box, "Reset demo data").click();
      return log.length === 1;
    })],

  // --- Tidy up: no listeners left behind ---
  ["Tidy: after the box closes, Escape and outside clicks do nothing more",
    () => withBox(({ trigger, outside, box, log }) => {
      trigger.click(); button(box, "Keep my data").click();
      escape(); press(outside, "pointerdown");
      return log.length === 0 && box.element.hidden && trigger.hidden === false && !box.isOpen();
    })],
  ["Tidy: closing a box that is already closed does nothing", () => withBox(({ trigger, box }) => { box.close(); box.close(); return trigger.hidden === false && box.element.hidden; })],
  ["Tidy: opening twice does not open two boxes or break closing",
    () => withBox(({ trigger, box }) => { box.open(); box.open(); escape(); return box.element.hidden && trigger.hidden === false; })],

  // --- Style ---
  ["Style: 'Reset demo data' is a destructive button and 'Keep my data' is not",
    () => withBox(({ box }) => button(box, "Reset demo data").classList.contains("danger-button") && !button(box, "Keep my data").className.includes("danger"))],

  // --- Safe text ---
  ["Safe: the question and button text are plain text, never HTML",
    () => {
      const trigger = document.createElement("button");
      const box = createConfirmBox({ trigger, message: "<img src=x onerror=alert(1)>", confirmLabel: "<b>Yes</b>", keepLabel: "<i>No</i>", onConfirm() {} });
      return box.element.querySelector("img, b, i") === null && box.element.textContent.includes("<img src=x onerror=alert(1)>");
    }],

  // --- The same box is used for "Cancel request" ---
  ["Cancel request: clicking outside its question closes it and cancels nothing",
    () => {
      const cancelled = [];
      const card = createRequestCard(createSeedData().requests[0], { canCancel: true, onCancel: (id) => cancelled.push(id) });
      document.body.append(card);
      try {
        const openButton = [...card.querySelectorAll("button")].find((item) => item.textContent === "Cancel request");
        openButton.click();
        const box = card.querySelector(".confirm-box");
        const wasOpen = box.hidden === false;
        press(document.body, "pointerdown");
        return wasOpen && box.hidden === true && cancelled.length === 0 && openButton.hidden === false;
      } finally {
        card.remove();
      }
    }],
  ["Cancel request: it uses the same wording and the same shared box class as the reset dialog",
    () => {
      const card = createRequestCard(createSeedData().requests[0], { canCancel: true });
      return card.querySelector(".confirm-box") !== null && card.querySelector(".confirm-box .danger-button") !== null;
    }],
];

// Runs every test and returns [{ name, passed }]. A test that crashes counts as failed.
export function runTests() {
  return tests.map(([name, test]) => {
    let passed = false;
    try {
      passed = test() === true;
    } catch (error) {
      console.error(`Test crashed: ${name}`, error);
    }
    return { name, passed };
  });
}
