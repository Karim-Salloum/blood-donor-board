// Automatic tests for hover and press feedback (js/press.js and style.css), and for
// the message of a refused accept (showRefusal in js/board.js).

import { pressLeft, setUpPress } from "../js/press.js";
import { createRequestCard, showRefusal } from "../js/board.js";
import { canAnimate, duration } from "../js/motion.js";
import { t } from "../js/i18n.js";
import { runAll } from "./form-fixture.js";

// Every rule of style.css, with the conditions of the @media blocks around it.
function allRules(rules, conditions = []) {
  return [...rules].flatMap((rule) => {
    if (rule instanceof CSSMediaRule) {
      return allRules(rule.cssRules, [...conditions, rule.conditionText]);
    }
    return rule.selectorText ? [{ selector: rule.selectorText, conditions }] : [];
  });
}
const styleRules = () => allRules([...document.styleSheets].find((sheet) => sheet.href?.endsWith("style.css")).cssRules);

const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const send = (element, type, options = {}) => element.dispatchEvent(new PointerEvent(type, { bubbles: true, button: 0, ...options }));

async function withControls(test) {
  const holder = document.createElement("div");
  holder.innerHTML = `
    <button type="button" class="primary-button">Next</button>
    <button type="button" class="primary-button" aria-disabled="true">Next</button>
    <label class="choice"><input type="radio"><span>Donor</span></label>
    <div class="question"><label class="choice"><input type="radio"><span>Yes</span></label></div>
    <button type="button" class="switch theme-toggle"><span class="switch-track"></span></button>
    <label class="profile-switcher"><select><option>A</option></select></label>
    <p>Text</p>`;
  document.body.append(holder);
  setUpPress(holder);
  try {
    return await test((selector) => holder.querySelector(selector));
  } finally {
    holder.remove();
  }
}
const isPressed = (element) => element.classList.contains("is-pressed");

// The look of a control once its transition is over.
function look(control, part = control) {
  void getComputedStyle(part).backgroundColor;
  control.getAnimations({ subtree: true }).forEach((animation) => animation.finish());
  const { backgroundColor } = getComputedStyle(part);
  return { backgroundColor, moved: getComputedStyle(control).transform !== "none" };
}
function pressedLook(control, part) {
  const before = look(control, part);
  control.classList.add("is-pressed");
  const after = look(control, part);
  return { coloured: before.backgroundColor !== after.backgroundColor, moved: after.moved };
}

const request = { id: "r77", requesterId: "u1", bloodType: "O+", hospital: "Cedar Demo Hospital", city: "Beirut", urgency: "low", deadline: "2099-01-01T10:00:00.000Z" };
function listOf(...ids) {
  const list = document.createElement("ul");
  list.append(...ids.map((id) => createRequestCard({ ...request, id })));
  return list;
}

const tests = [
  // --- The rules in style.css ---
  ["Hover: every hover colour is only for devices that can hover, so none stays after a tap", () => {
    const hovers = styleRules().filter(({ selector }) => selector.includes(":hover"));
    return hovers.length >= 10 && hovers.every(({ conditions }) => conditions.some((condition) => condition.includes("hover: hover")));
  }],
  ["Press: every :active look also shows with .is-pressed, for phones", () => {
    const presses = styleRules().filter(({ selector }) => selector.includes(":active"));
    return presses.length >= 10 && presses.every(({ selector }) => selector.split(":active").length === selector.split(".is-pressed").length);
  }],

  // --- How long ---
  ["Press: a quick tap still shows for the shortest time", () => pressLeft(1000, 1030, 100) === 70],
  ["Press: a long press ends as soon as it is let go", () => pressLeft(1000, 1500, 100) === 0 && pressLeft(1000, 1100, 100) === 0],

  // --- On controls ---
  ["Press: it shows at once, and is gone shortly after letting go", () => withControls(async (find) => {
    const button = find("button");
    send(button, "pointerdown");
    const down = isPressed(button);
    send(button, "pointerup");
    const quick = isPressed(button);
    await wait(duration("--time-press") + 60);
    return down && quick && !isPressed(button);
  })],
  ["Press: touching the text inside a choice presses the whole choice", () => withControls((find) => {
    send(find(".choice span"), "pointerdown");
    return isPressed(find(".choice"));
  })],
  ["Press: starting to scroll ends it at once", () => withControls((find) => {
    send(find("button"), "pointerdown");
    send(find("button"), "pointercancel");
    return !isPressed(find("button"));
  })],
  ["Press: a second press ends the first", () => withControls((find) => {
    send(find("button"), "pointerdown");
    send(find(".choice"), "pointerdown");
    return !isPressed(find("button")) && isPressed(find(".choice"));
  })],
  ["Press: the right mouse button and plain text do nothing", () => withControls((find) => {
    send(find("button"), "pointerdown", { button: 2 });
    send(find("p"), "pointerdown");
    return !isPressed(find("button")) && !isPressed(find("p"));
  })],
  ["Press: Donor / Recipient, answer cards and buttons change colour and move 1 px", () => withControls((find) =>
    ["button", ".choice", ".question .choice"].every((selector) => {
      const { coloured, moved } = pressedLook(find(selector));
      return coloured && moved === !window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    }))],
  ["Press: the theme switch and the profile list change colour", () => withControls((find) =>
    pressedLook(find(".theme-toggle"), find(".switch-track")).coloured && pressedLook(find("select")).coloured)],
  ["Press: a Next that looks switched off doesn't move or change colour", () => withControls((find) => {
    const { coloured, moved } = pressedLook(find("[aria-disabled]"));
    return !coloured && !moved;
  })],
  ["Press: the new controls use the same time as the buttons", () => withControls((find) => {
    const times = [".choice", ".question .choice", ".theme-toggle", ".switch-track", "select"].map((selector) => getComputedStyle(find(selector)).transitionDuration);
    const same = getComputedStyle(find("button")).transitionDuration.split(",")[0];
    return !canAnimate() || times.every((time) => time.split(",").every((part) => part.trim() === same));
  })],

  // --- A refused accept ---
  ["Refused: the message is at the end of the card, where the button was", () => {
    const list = listOf("r1", "r2");
    const message = showRefusal({ list, index: 1, id: "r2" }, t("acceptRefused_taken"));
    return list.children.length === 2 && list.children[1].lastElementChild === message && message.textContent === t("acceptRefused_taken");
  }],
  ["Refused: when the card is gone, the message takes its place in the list", () => {
    const list = listOf("r1", "r3");
    const message = showRefusal({ list, index: 1, id: "r2" }, t("acceptRefused_expired"));
    return list.children.length === 3 && list.children[1] === message && message.tagName === "LI";
  }],
  ["Refused: also when it was the only card", () => {
    const list = listOf();
    return showRefusal({ list, index: 0, id: "r2" }, "Gone").parentElement === list;
  }],
  ["Refused: the visible message isn't read out twice", () => showRefusal({ list: listOf(), index: 0, id: "r2" }, "Gone").getAttribute("aria-hidden") === "true"],
];

export const runTests = () => runAll(tests);
