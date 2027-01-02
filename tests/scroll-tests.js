// Automatic tests for js/scroll.js: the page scrolls by itself in four cases only,
// and never moves for anything else. Also for the durations in style.css.

import { distanceFor, easeSlide, firstOnScreen, focusQuietly, goToMistake, keepInPlace, keepSection, mayScroll, scrollFor, sectionTop } from "../js/scroll.js";
import { duration, parseTime } from "../js/motion.js";
import { runAll } from "./form-fixture.js";

const VIEW = { top: 0, bottom: 800 };
const box = (top, height = 40) => ({ top, bottom: top + height });
const distance = (event, target, area = target, view = VIEW) => distanceFor(event, target, area, view);
const NEEDED = ["request-posted", "step-heading", "first-mistake"];
const STAY = [
  "availability-changed", "registered", "self-check-saved", "notice-dismissed", "theme-changed", "request-cancelled", "profile-deleted", "data-reset",
  "profile-switched", "box-opened", "box-closed", "form-left", "request-expired", "message-cleared", "accept-refused", "date-typed", "", "toString",
];
const TIMES = ["headline", "success", "fold", "expand", "box", "slide", "fade", "theme-fade", "switch", "step", "press"];

// A tall piece of page with things to scroll to. The page is put back afterwards.
async function withPage(test) {
  const start = window.scrollY;
  const holder = document.createElement("main");
  const add = (tag, height, parent = holder) => {
    const element = document.createElement(tag);
    element.style.setProperty("height", `${height}px`);
    parent.append(element);
    return element;
  };
  const parts = { above: add("div", 2000), section: add("section", 1500), below: add("div", 3000) };
  parts.button = add("button", 40, parts.section);
  document.body.append(holder);
  try {
    window.scrollTo(0, window.scrollY + parts.button.getBoundingClientRect().top - 200);
    return await test(parts);
  } finally {
    holder.remove();
    window.scrollTo(0, start);
  }
}
const topOf = (element) => Math.round(element.getBoundingClientRect().top);
const settle = () => new Promise((resolve) => setTimeout(resolve, duration("--time-slide") + 200));
const near = (a, b) => Math.abs(a - b) <= 1;

const tests = [
  ["Scroll: the browser may not move the page by itself (overflow-anchor is off on html and body)",
    () => [document.documentElement, document.body].every((element) => !CSS.supports("overflow-anchor", "none") || getComputedStyle(element).overflowAnchor === "none")],
  // --- Which events may scroll ---
  ["Scroll: exactly four events may scroll", () => ["request-accepted", ...NEEDED].every(mayScroll)],
  ...STAY.map((event) => [`Scroll: never for "${event}"`, () => !mayScroll(event) && distance(event, box(-500)) === 0 && distance(event, box(2000)) === 0]),

  // --- How far ---
  ["Scroll: never when it is visible already (posted card, step heading, wrong field)",
    () => NEEDED.every((event) => [0, 100, 760].every((top) => distance(event, box(top)) === 0))],
  ["Scroll: something above the screen comes to the top edge", () => NEEDED.every((event) => distance(event, box(-300)) === -308)],
  ["Scroll: something below the screen comes up only as far as needed", () => NEEDED.every((event) => distance(event, box(900)) === 148)],
  ["Scroll: half visible counts as not visible", () => distance("first-mistake", box(780)) === 28 && distance("first-mistake", box(-10)) === -18],
  ["Scroll: a step heading brings the progress bar above it along", () => distance("step-heading", box(-100), { top: -180, bottom: -60 }) === -188],
  ["Scroll: a visible heading doesn't move for a hidden progress bar", () => distance("step-heading", box(20), { top: -60, bottom: 60 }) === 0],
  ["Scroll: a wrong field brings its message along", () => distance("first-mistake", box(900), { top: 870, bottom: 980 }) === 188],
  ["Scroll: something taller than the screen shows its top", () => distance("request-posted", box(900, 1000)) === 892],
  ["Scroll: an open phone keyboard makes the visible part smaller", () => distance("first-mistake", box(500), box(500), { top: 0, bottom: 400 }) === 148],
  ["Scroll: accepting always slides to the section", () => distance("request-accepted", box(300)) === 292 && distance("request-accepted", box(-300)) === -308],
  ["Scroll: the slide starts and ends slowly", () => easeSlide(0) === 0 && near(easeSlide(1) * 100, 100) && easeSlide(0.1) < 0.05 && easeSlide(0.9) > 0.95],
  ["Scroll: a section that gets shorter stays, or goes to the top edge if it was above the screen",
    () => sectionTop(300) === 300 && sectionTop(0) === 0 && sectionTop(-900) === 8],

  // --- On a page ---
  ["Page: moving the focus never scrolls", () => withPage(({ button }) => {
    window.scrollBy(0, -1500);
    const before = window.scrollY;
    focusQuietly(button);
    return document.activeElement === button && window.scrollY === before;
  })],
  ["Page: when something above changes height, the anchor doesn't move", () => withPage(({ above, button }) => {
    const before = topOf(button);
    return [2300, 1700, 2000].every((height) => {
      keepInPlace(button, () => above.style.setProperty("height", `${height}px`));
      return near(topOf(button), before);
    });
  })],
  ["Page: the browser doesn't correct it a second time", () => withPage(async ({ above, button }) => {
    const before = topOf(button);
    keepInPlace(button, () => above.style.setProperty("height", "2300px"));
    await new Promise((resolve) => setTimeout(resolve, 100));
    return near(topOf(button), before);
  })],
  ["Page: a line that goes away higher up in the same card moves nothing", () => withPage(({ button }) => {
    const card = document.createElement("div");
    const line = document.createElement("p");
    card.className = "request-card";
    card.dataset.requestId = "r998";
    line.textContent = "Request posted.";
    button.before(card);
    card.append(line, button);
    const before = topOf(button);
    keepInPlace(button, () => line.remove());
    return near(topOf(button), before);
  })],
  ["Page: a card that is drawn again is found by its id", () => withPage(({ above, button }) => {
    const draw = () => {
      const card = document.createElement("div");
      card.className = "request-card";
      card.dataset.requestId = "r999";
      card.append(document.createElement("button"));
      return card;
    };
    const old = draw();
    button.before(old);
    const before = topOf(old);
    const fresh = draw();
    keepInPlace(old.firstChild, () => {
      above.style.setProperty("height", "2300px");
      old.replaceWith(fresh);
    });
    return near(topOf(fresh), before);
  })],
  ["Page: an anchor that disappears, or none at all, moves nothing", () => withPage(({ button }) => {
    const before = window.scrollY;
    keepInPlace(button, () => { button.hidden = true; });
    keepInPlace(null, () => {});
    return window.scrollY === before;
  })],
  ["Page: a closed form leaves its section on the screen", () => withPage(({ section }) => {
    window.scrollBy(0, 1300);
    const above = topOf(section) < 0;
    keepSection(section, () => section.style.setProperty("height", "200px"));
    return above && near(topOf(section), 8);
  })],
  ["Page: what is on the screen is found from the top", () => withPage(({ button }) => firstOnScreen() === button)],
  ["Page: an allowed event brings it in, any other doesn't", () => withPage(async ({ button }) => {
    window.scrollBy(0, 600);
    scrollFor("registered", button);
    await settle();
    const stayed = topOf(button) < 0;
    scrollFor("step-heading", button);
    await settle();
    return stayed && near(topOf(button), 8);
  })],
  ["Page: a wrong field that is visible gets the focus and nothing moves", () => withPage(async ({ button }) => {
    const field = document.createElement("div");
    field.className = "field";
    button.before(field);
    field.append(button);
    const before = window.scrollY;
    goToMistake(button);
    goToMistake(null);
    await settle();
    return document.activeElement === button && window.scrollY === before;
  })],
  ["Page: scrolling yourself stops a slide", () => withPage(async ({ button }) => {
    window.scrollBy(0, 1200);
    scrollFor("step-heading", button);
    window.dispatchEvent(new WheelEvent("wheel"));
    const stopped = window.scrollY;
    await settle();
    // Under reduced motion there is no slide to stop: it is there already.
    return window.scrollY === stopped;
  })],

  ["Page: a section that closes stops a slide that is still running", () => withPage(async ({ section, button }) => {
    window.scrollBy(0, 1200);
    scrollFor("step-heading", button);
    keepSection(section, () => section.style.setProperty("height", "200px"));
    const top = topOf(section);
    await settle();
    return near(topOf(section), top) && top >= 0;
  })],
  ["Page: a slide still arrives when something above changes height meanwhile", () => withPage(async ({ above, button }) => {
    window.scrollBy(0, 1200);
    scrollFor("step-heading", button);
    keepInPlace(button, () => above.style.setProperty("height", "2400px"));
    await settle();
    return near(topOf(button), 8);
  })],

  // --- Durations ---
  ["Timing: ms and s are both understood, anything else is 0",
    () => parseTime("450ms") === 450 && parseTime(" 0.45s ") === 450 && parseTime("1.4s") === 1400 && parseTime(".5s") === 500 && parseTime("fast") === 0 && parseTime("") === 0],
  ["Timing: every duration is in style.css, and none is longer than 3 seconds",
    () => TIMES.every((name) => duration(`--time-${name}`) > 0 && duration(`--time-${name}`) <= 3000)],
  ["Timing: button feedback stays within 100 ms", () => duration("--time-press") <= 100],
];

export const runTests = () => runAll(tests);
