// Automatic tests for the box that grows out of its button (js/expand.js).

import { expandFrom, insetsFor, stopExpanding } from "../js/expand.js";
import { canAnimate, duration } from "../js/motion.js";
import { $, runAll, withForms } from "./form-fixture.js";

const same = (insets, top, right, bottom, left) => insets.top === top && insets.right === right && insets.bottom === bottom && insets.left === left;
const expanding = () => $("request-shell").classList.contains("is-expanding");
const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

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
];

export const runTests = () => runAll(tests);
