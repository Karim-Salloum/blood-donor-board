// Automatic tests for the box that grows out of its button (js/expand.js).

import { expandFrom, insetsFor, stopExpanding } from "../js/expand.js";
import { canAnimate, duration } from "../js/motion.js";
import { $, DONOR, RECIPIENT, SAFE, answerCheck, fillProfile, fillRequest, finishCheck, loadIndexPage, next, runAll, withForms } from "./form-fixture.js";
import { setUpRetakeForm } from "../js/retake-form.js";

const same = (insets, top, right, bottom, left) => insets.top === top && insets.right === right && insets.bottom === bottom && insets.left === left;
const expanding = () => $("request-shell").classList.contains("is-expanding");
const frames = () => [...document.querySelectorAll(".closing-frame")];
const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

// The frame is only a picture: empty, and nothing can reach it.
const isEmptyPicture = (frame) => frame.childNodes.length === 0 && frame.inert && frame.getAttribute("aria-hidden") === "true" &&
  frame.getAttributeNames().every((name) => ["class", "style", "inert", "aria-hidden"].includes(name)) && getComputedStyle(frame).pointerEvents === "none";
const onScreen = (id) => $(id).scrollIntoView({ block: "center" });
const near = (a, b) => Math.abs(a - b) <= 2;

// Stops what is closing at this share of its time.
function stopAt(share) {
  document.querySelectorAll(".closing-space, .closing-frame").forEach((picture) => picture.getAnimations().forEach((animation) => {
    animation.pause();
    animation.currentTime = duration("--time-expand") * share;
  }));
}

const boxOf = (element) => element.getBoundingClientRect();
const SHARES = [0, 0.15, 0.3, 0.45, 0.6, 0.75, 0.9, 0.999];

// `close()` closes a form in `section`. What is below must start where it was, only
// ever move up, end where it belongs, and never be covered by the closing picture.
// All of that is measured on the screen, and the page must not scroll meanwhile.
function slidesUp(section, close) {
  const below = document.createElement("p");
  below.textContent = "Below";
  const room = document.createElement("div"); // so the end of the page is far away
  room.style.setProperty("height", "3000px");
  section.after(below, room);
  const before = boxOf(below).top;
  try {
    close();
    if (!canAnimate()) {
      return document.querySelector(".closing-space, .closing-frame") === null;
    }
    const scroll = window.scrollY;
    const pictures = [...document.querySelectorAll(".closing-space, .closing-frame")];
    const seen = SHARES.map((share) => {
      stopAt(share);
      return {
        space: boxOf(pictures.find((picture) => picture.matches(".closing-space"))).height,
        below: boxOf(below).top,
        free: pictures.every((picture) => boxOf(picture).bottom <= boxOf(section).bottom + 0.5 && boxOf(picture).bottom <= boxOf(below).top + 0.5),
      };
    });
    const stayed = window.scrollY === scroll;
    stopExpanding();
    const end = boxOf(below).top;
    return pictures.length === 2 && stayed && near(seen[0].below, before) && near(seen.at(-1).below, end) && seen[0].space > 50 && seen.at(-1).space < 2 &&
      seen.every(({ space, below: place, free }, index) => free && (index === 0 || (space < seen[index - 1].space && place < seen[index - 1].below)));
  } finally {
    below.remove();
    room.remove();
  }
}

async function withRetake(test) {
  const page = await loadIndexPage();
  const section = document.importNode(page.getElementById("retake-form").closest("section"), true);
  section.hidden = false;
  document.body.append(section);
  try {
    $("retake-button").textContent = "Retake";
    setUpRetakeForm({ onSave() {} });
    onScreen("retake-button");
    return await test();
  } finally {
    stopExpanding();
    section.remove();
  }
}

const tests = [
  ["Expand: it starts at the button's outline",
    () => same(insetsFor({ top: 110, left: 20, width: 200, height: 50 }, { top: 100, left: 20 }, { width: 500, height: 400 }), 10, 300, 340, 0)],
  ["Expand: a full-width button on a phone only grows downwards",
    () => same(insetsFor({ top: 100, left: 20, width: 320, height: 50 }, { top: 100, left: 20 }, { width: 320, height: 700 }), 0, 0, 650, 0)],
  ["Expand: a box smaller than the button never gives a negative inset",
    () => same(insetsFor({ top: 100, left: 20, width: 320, height: 50 }, { top: 100, left: 20 }, { width: 300, height: 40 }), 0, 0, 0, 0)],
  ["Expand: scrolling while it opens makes no difference", () => { // both "before" sizes are measured together
    const box = { width: 500, height: 400 };
    const at = (scroll) => JSON.stringify(insetsFor({ top: 110 - scroll, left: 20, width: 200, height: 50 }, { top: 100 - scroll, left: 20 }, box));
    return at(0) === at(300);
  }],
  ["Expand: the button and the steps are in the same box", () => withForms(() =>
    $("request-shell").contains($("request-open")) && $("request-shell").contains($("request-body")))],
  ["Expand: the steps and the focus are there at once, before the animation ends", () => withForms(() => {
    $("request-open").click();
    return !$("request-body").hidden && $("request-open").hidden && $("request-body").contains(document.activeElement) && expanding() === canAnimate();
  })],
  ["Expand: no colour ever lies over the content, and the content waits until the red is gone", () => withForms(() => {
    $("request-open").click();
    if (!canAnimate()) {
      return !expanding();
    }
    const shell = $("request-shell");
    const at = (share) => shell.getAnimations({ subtree: true }).forEach((animation) => {
      animation.pause();
      animation.currentTime = duration("--time-expand") * share;
    });
    const colour = () => getComputedStyle(shell, "::before").backgroundColor;
    const shown = () => Number(getComputedStyle($("request-body")).opacity);
    at(0);
    const start = [colour(), shown()];
    at(0.35);
    const middle = [colour(), shown()];
    at(0.7);
    return getComputedStyle(shell, "::after").content === "none" && getComputedStyle(shell, "::before").zIndex === "-1" &&
      start[1] === 0 && middle[1] === 0 && start[0] !== middle[0] && colour() === middle[0] && shown() > 0.4;
  })],
  ["Expand: afterwards nothing of it is left on the box", () => withForms(async () => {
    $("request-open").click();
    await wait(duration("--time-expand") + 100);
    return !expanding() && $("request-shell").style.length === 0 && !$("request-body").hidden;
  })],
  ["Expand: leaving while it still grows ends it", () => withForms(() => {
    $("request-open").click();
    $("request-leave").click();
    return !expanding() && $("request-body").hidden && !$("request-open").hidden;
  })],
  ["Expand: the content opens even when the animation is stopped at once", () => withForms(() => {
    let opened = false;
    expandFrom($("request-open"), $("request-shell"), () => { opened = true; });
    stopExpanding();
    return opened && !expanding();
  })],

  // --- Closing is the reverse ---
  ["Collapse: closing the request form takes up space that shrinks to nothing, and never covers what is below", () => withForms(() => {
    $("request-open").click();
    onScreen("request-leave");
    return slidesUp($("request-panel"), () => $("request-leave").click());
  })],
  ["Collapse: the same for the retake form", () => withRetake(() => {
    $("retake-button").click();
    onScreen("retake-cancel");
    return slidesUp($("eligibility-panel"), () => $("retake-cancel").click());
  })],
  ["Collapse: the same for the registration form", () => withForms(() => {
    fillProfile(RECIPIENT);
    next();
    next();
    next();
    $("register-toggle").click();
    onScreen("register-toggle");
    return slidesUp($("register-body").closest("section"), () => $("register-toggle").click());
  })],
  ["Collapse: with the top of the form off the screen, what is below still starts where it was", () => withForms(() => {
    $("request-open").click();
    const panel = $("request-panel");
    window.scrollBy(0, boxOf(panel).top + 150); // its top is 150 pixels above the screen
    return boxOf(panel).top < -100 && slidesUp(panel, () => $("request-leave").click()) && boxOf(panel).top >= 0;
  })],
  ["Collapse: at the end of the page nothing moves at once", () => withForms(() => {
    fillProfile(RECIPIENT);
    next();
    next();
    next();
    $("register-toggle").click();
    window.scrollTo(0, document.documentElement.scrollHeight);
    onScreen("register-toggle");
    const before = boxOf($("register-toggle")).top;
    $("register-toggle").click();
    return !canAnimate() || near(boxOf($("register-toggle")).top, before);
  })],
  ["Collapse: the theme switch ends it at once", () => withForms(() => {
    $("request-open").click();
    onScreen("request-leave");
    $("request-leave").click();
    stopExpanding(); // what js/theme.js calls before it copies the page
    return frames().length === 0 && document.querySelector(".closing-space") === null && $("request-panel").style.length === 0;
  })],
  ["Collapse: leaving the request form closes it at once, and an empty frame shrinks into the button", () => withForms(() => {
    $("request-open").click();
    onScreen("request-leave");
    $("request-leave").click();
    const closed = $("request-body").hidden && !$("request-open").hidden && document.activeElement === $("request-open");
    if (!canAnimate()) {
      return closed && frames().length === 0;
    }
    const [frame] = frames();
    stopAt(0);
    const start = boxOf(frame);
    stopAt(0.999);
    const end = boxOf(frame);
    const button = boxOf($("request-open"));
    return closed && frames().length === 1 && isEmptyPicture(frame) && start.height > end.height &&
      near(end.top, button.top) && near(end.left, button.left) && near(end.width, button.width) && near(end.height, button.height);
  })],
  ["Collapse: posting closes the form the same way, after the request is saved", () => withForms((app) => {
    $("request-open").click();
    fillRequest();
    next("request-form");
    next("request-form");
    onScreen("request-form");
    next("request-form");
    return app.posted.length === 1 && $("request-body").hidden && frames().length === (canAnimate() ? 1 : 0) && frames().every(isEmptyPicture);
  })],
  ["Collapse: opening again while it closes takes the frame away", () => withForms(() => {
    $("request-open").click();
    onScreen("request-leave");
    $("request-leave").click();
    $("request-open").click();
    return frames().length === 0 && !$("request-body").hidden && !$("request-shell").classList.contains("is-collapsing");
  })],
  ["Collapse: afterwards the frame is gone", () => withForms(async () => {
    $("request-open").click();
    onScreen("request-leave");
    $("request-leave").click();
    await wait(duration("--time-expand") + 100);
    return frames().length === 0 && !$("request-shell").classList.contains("is-collapsing");
  })],
  ["Retake: it opens from its button and closes back into it", () => withRetake(() => {
    $("retake-button").click();
    const opened = !$("retake-form").hidden && $("retake-button").hidden && $("retake-shell").classList.contains("is-expanding") === canAnimate();
    onScreen("retake-cancel");
    $("retake-cancel").click();
    return opened && $("retake-form").hidden && document.activeElement === $("retake-button") &&
      frames().length === (canAnimate() ? 1 : 0) && frames().every(isEmptyPicture);
  })],
  ["Registration: it rolls up below its button after registering, with nothing typed in the frame", () => withForms((app) => {
    fillProfile(DONOR);
    next();
    answerCheck(SAFE);
    finishCheck();
    onScreen("register-body");
    next();
    return app.registered.length === 1 && $("register-body").hidden && frames().length === (canAnimate() ? 1 : 0) && frames().every(isEmptyPicture);
  })],
  ["Registration: its button rolls it down, and up again", () => withForms(() => {
    fillProfile(RECIPIENT);
    next();
    next();
    next();
    onScreen("register-toggle");
    $("register-toggle").click();
    const down = !$("register-body").hidden && $("register-body").classList.contains("is-rolling") === canAnimate() && frames().length === 0;
    $("register-toggle").click();
    return down && $("register-body").hidden && !$("register-body").classList.contains("is-rolling") && frames().length === (canAnimate() ? 1 : 0);
  })],
];

export const runTests = () => runAll(tests);
