// Automatic tests for the knob of a switch (js/switch.js and style.css): quick, and
// never wider than a small stretch, however often it is pressed.

import { STRETCH_PX, setSwitch, stretchFrames } from "../js/switch.js";
import { duration } from "../js/motion.js";
import { runAll } from "./form-fixture.js";

const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const margins = (from) => stretchFrames(from).map(({ marginInline }) => parseFloat(marginInline));

async function withSwitch(test, className = "") {
  const button = document.createElement("button");
  button.className = `switch ${className}`;
  button.setAttribute("aria-checked", "false");
  button.innerHTML = '<span class="switch-track"><span class="switch-knob"></span></span>';
  document.body.append(button);
  const knob = button.querySelector(".switch-knob");
  const box = () => knob.getBoundingClientRect();
  try {
    return await test({ button, knob, width: () => box().width, left: () => box().left - button.getBoundingClientRect().left });
  } finally {
    button.remove();
  }
}

// Presses it at uneven moments and returns the widest and narrowest knob seen.
async function spam({ button, width }, presses) {
  const seen = [];
  for (let press = 1; press <= presses; press += 1) {
    setSwitch(button, press % 2 === 1);
    for (let look = 0; look < 1 + (press % 4); look += 1) {
      await new Promise((resolve) => requestAnimationFrame(resolve));
      seen.push(width());
    }
  }
  return { widest: Math.max(...seen), narrowest: Math.min(...seen) };
}

const settles = (className) => () => withSwitch(async (parts) => {
  const { button, knob, width, left } = parts;
  const round = width();
  const off = left();
  const { widest, narrowest } = await spam(parts, 25); // an odd number: ends on
  await wait(duration("--time-switch") + 100);
  const on = left();
  const rested = width();
  setSwitch(button, false);
  await wait(duration("--time-switch") + 100);
  return widest <= round + 2 * STRETCH_PX + 1 && narrowest >= round - 1 && on > off + 10 && Math.abs(rested - round) < 0.5 &&
    Math.abs(left() - off) < 0.5 && Math.abs(width() - round) < 0.5 && knob.getAnimations().length === 0;
}, className);

const tests = [
  ["Switch: it has its own duration, quicker than the decoration", () => duration("--time-switch") > 0 && duration("--time-switch") <= 250],
  ["Switch: a stretch starts from the width it has now and ends round", () => margins(0).join() === `0,${-STRETCH_PX},0` && margins(-2)[0] === -2 && margins(-2)[2] === 0],
  ["Switch: a stretch never starts wider than its limit, or from a strange value",
    () => margins(-50)[0] === -STRETCH_PX && margins(9)[0] === 0 && margins(NaN)[0] === 0],
  ["Switch: spamming never makes a blob, and it settles in the right place ('Available now')", settles("")],
  ["Switch: spamming never makes a blob, and it settles in the right place (theme switch)", settles("theme-toggle")],
  ["Switch: there is never more than one stretch at a time", () => withSwitch(({ button, knob }) => {
    [true, false, true, false, true].forEach((on) => setSwitch(button, on));
    return knob.getAnimations().filter((animation) => !(animation instanceof CSSTransition)).length <= 1;
  })],
  ["Switch: showing the same state again moves nothing", () => withSwitch(({ button, knob }) => {
    setSwitch(button, false);
    return knob.getAnimations().length === 0 && button.getAttribute("aria-checked") === "false";
  })],
  ["Switch: a switch without a knob still changes", () => {
    const button = document.createElement("button");
    setSwitch(button, true);
    return button.getAttribute("aria-checked") === "true";
  }],
];

export const runTests = () => runAll(tests);
