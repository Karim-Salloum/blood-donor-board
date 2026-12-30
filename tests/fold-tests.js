// Automatic tests for what unfolds and folds away (js/fold.js): question boxes,
// notices, messages and extra fields. The real thing must be there, or gone, at
// once; what folds away is only a picture.

import { bareCopy, foldAway, setShown, unfold } from "../js/fold.js";
import { createConfirmBox } from "../js/confirm-box.js";
import { renderNotices } from "../js/notice-banner.js";
import { canAnimate, duration } from "../js/motion.js";
import { $, DONOR, choose, fillProfile, next, runAll, type, withForms } from "./form-fixture.js";

const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const ghosts = (root = document) => [...root.querySelectorAll(".ghost")];
const expected = () => (canAnimate() ? 1 : 0); // none for people who asked for less motion
const isUnfolding = (element) => element.classList.contains("is-unfolding");
const heightOf = (element) => element.getBoundingClientRect().height;
const isPicture = (ghost) => ghost.inert && ghost.getAttribute("aria-hidden") === "true" && getComputedStyle(ghost).pointerEvents === "none" &&
  ghost.querySelector("button, a, input, select, [tabindex], [id], [aria-label], [title], [role]") === null;

// A piece of page at the top of the screen.
async function withPage(test) {
  const start = window.scrollY;
  const holder = document.createElement("div");
  const line = document.createElement("p");
  line.className = "form-success";
  line.textContent = "Request posted.";
  const below = document.createElement("p");
  below.textContent = "Below";
  holder.append(line, below);
  document.body.append(holder);
  holder.scrollIntoView();
  try {
    return await test({ holder, line, below });
  } finally {
    holder.remove();
    window.scrollTo(0, start);
  }
}

function withBox(test, options = {}) {
  return withPage(({ holder }) => {
    const trigger = Object.assign(document.createElement("button"), { type: "button", className: "secondary-button", textContent: "Open" });
    const log = [];
    const box = createConfirmBox({ trigger, message: "Sure?", confirmLabel: "Yes", keepLabel: "Keep", onConfirm: () => log.push(ghosts(holder).length), ...options });
    holder.append(trigger, box.element);
    holder.scrollIntoView();
    return test({ holder, trigger, box, log, press: (text) => [...box.element.querySelectorAll("button")].find((button) => button.textContent === text).click() });
  });
}

// Runs `test` as if the visitor asked for reduced motion.
async function withoutMotion(test) {
  const real = window.matchMedia;
  window.matchMedia = (query) => (query.includes("reduced-motion") ? { matches: true, addEventListener() {} } : real.call(window, query));
  try {
    return await test();
  } finally {
    window.matchMedia = real;
  }
}

const notice = (id) => ({ id, donorId: "u1", kind: "generic" });

const tests = [
  // --- The helper ---
  ["Fold: what goes is gone at once, and its ghost starts exactly as tall", () => withPage(({ holder, line, below }) => {
    const before = below.getBoundingClientRect().top;
    foldAway(line, () => { line.textContent = ""; }, { copy: bareCopy(line, { withText: true }) });
    ghosts(holder).forEach((ghost) => ghost.getAnimations().forEach((animation) => { animation.pause(); animation.currentTime = 0; }));
    return line.textContent === "" && ghosts(holder).length === expected() && ghosts(holder).every(isPicture) &&
      (!canAnimate() || Math.abs(below.getBoundingClientRect().top - before) <= 1);
  })],
  ["Fold: the ghost takes up space that shrinks to nothing, and never covers what is below", () => withPage(({ holder, line, below }) => {
    foldAway(line, () => { line.textContent = ""; }, { copy: bareCopy(line, { withText: true }) });
    const [ghost] = ghosts(holder);
    if (!ghost) {
      return !canAnimate();
    }
    const seen = [0, 0.25, 0.5, 0.75, 0.999].map((share) => {
      ghost.getAnimations().forEach((animation) => { animation.pause(); animation.currentTime = duration("--time-box") * share; });
      return { height: heightOf(ghost), free: ghost.getBoundingClientRect().bottom <= below.getBoundingClientRect().top + 0.5 };
    });
    return seen[0].height > 10 && seen.at(-1).height < 1 && seen.every(({ height, free }, index) => free && (index === 0 || height < seen[index - 1].height));
  })],
  ["Box: at the end of the page, closing it moves nothing at once", () => withBox(({ trigger, box, press }) => {
    trigger.click();
    window.scrollTo(0, document.documentElement.scrollHeight);
    const top = box.element.getBoundingClientRect().top;
    press("Keep");
    return !canAnimate() || Math.abs(trigger.getBoundingClientRect().top - top) <= 20; // the button takes the box's place
  })],
  ["Fold: at the end nothing jumps when the ghost leaves", () => withPage(({ holder, line, below }) => {
    foldAway(line, () => { line.textContent = ""; });
    ghosts(holder).forEach((ghost) => ghost.getAnimations().forEach((animation) => animation.finish()));
    const folded = below.getBoundingClientRect().top;
    ghosts(holder).forEach((ghost) => ghost.remove());
    return Math.abs(below.getBoundingClientRect().top - folded) <= 1;
  })],
  ["Fold: an element that is taken out of the page leaves its ghost in the same place", () => withPage(({ holder, line, below }) => {
    foldAway(line, () => line.remove());
    return !line.isConnected && (!canAnimate() || below.previousElementSibling === ghosts(holder)[0]);
  })],
  ["Fold: without a copy the ghost is empty", () => withPage(({ holder, line }) => {
    foldAway(line, () => { line.textContent = ""; });
    return ghosts(holder).every((ghost) => ghost.childNodes.length === 0);
  })],
  ["Fold: the ghost is gone afterwards", () => withPage(async ({ holder, line }) => {
    foldAway(line, () => { line.textContent = ""; });
    await wait(duration("--time-box") + 100);
    return ghosts(holder).length === 0;
  })],
  ["Unfold: it is there at once, and nothing is left on it afterwards", () => withPage(async ({ line }) => {
    unfold(line);
    const during = isUnfolding(line) === canAnimate() && line.textContent === "Request posted.";
    await wait(duration("--time-box") + 100);
    return during && !isUnfolding(line) && line.style.length === 0;
  })],
  ["Unfold: it grows from nothing to its own height", () => withPage(({ line }) => {
    const full = heightOf(line);
    unfold(line);
    const at = (share) => { line.getAnimations().forEach((animation) => { animation.pause(); animation.currentTime = duration("--time-box") * share; }); return heightOf(line); };
    return !canAnimate() || (at(0) === 0 && at(0.5) > 0 && Math.abs(at(0.999) - full) < 1);
  })],
  ["Fold: off the screen nothing moves, but the change is made", () => withPage(({ holder, line }) => {
    holder.style.setProperty("position", "relative");
    holder.style.setProperty("top", "-5000px");
    unfold(line);
    foldAway(line, () => { line.textContent = ""; });
    return !isUnfolding(line) && ghosts(holder).length === 0 && line.textContent === "";
  })],
  ["Fold: with reduced motion nothing moves, but the change is made", () => withPage(({ holder, line }) => withoutMotion(() => {
    unfold(line);
    foldAway(line, () => { line.textContent = ""; });
    return !isUnfolding(line) && ghosts(holder).length === 0 && line.textContent === "";
  }))],

  // --- Question boxes ---
  ["Box: it unfolds, and is open with the focus on the safe button at once", () => withBox(({ trigger, box }) => {
    trigger.click();
    return box.isOpen() && !box.element.hidden && document.activeElement.textContent === "Keep" && isUnfolding(box.element) === canAnimate();
  })],
  ["Box: keeping closes it at once, and only a picture folds away", () => withBox(({ holder, trigger, box, press }) => {
    trigger.click();
    press("Keep");
    return !box.isOpen() && box.element.hidden && document.activeElement === trigger && ghosts(holder).length === expected() &&
      ghosts(holder).every((ghost) => isPicture(ghost) && ghost.textContent === "Sure?YesKeep");
  })],
  ["Box: confirming acts at once, before anything has folded", () => withBox(({ trigger, log, press }) => {
    trigger.click();
    press("Yes");
    return log.length === 1 && log[0] === expected();
  })],
  ["Box: a box with a button to hold folds the same way", () => withBox(({ holder, trigger, press }) => {
    trigger.click();
    press("Keep");
    return ghosts(holder).length === expected() && ghosts(holder).every((ghost) => isPicture(ghost) && ghost.querySelector(".is-holding") === null);
  }, { hold: true })],
  ["Box: opening it again while it closes leaves one box and no picture", () => withBox(({ holder, trigger, box, press }) => {
    trigger.click();
    press("Keep");
    trigger.click();
    return box.isOpen() && ghosts(holder).length === 0;
  })],
  ["Box: opening and closing it quickly many times leaves nothing behind", () => withBox(async ({ holder, trigger, box, press }) => {
    for (let time = 0; time < 6; time += 1) {
      trigger.click();
      press("Keep");
    }
    await wait(duration("--time-box") + 100);
    return ghosts(holder).length === 0 && box.element.hidden && !trigger.hidden && !isUnfolding(box.element) && box.element.style.length === 0;
  })],

  // --- Cancel notices ---
  ["Notice: a new one unfolds, one that was there already doesn't", () => withPage(({ holder }) => {
    const container = document.createElement("div");
    holder.prepend(container);
    renderNotices(container, [notice("n1")]);
    const first = isUnfolding(container.children[0]);
    renderNotices(container, [notice("n1"), notice("n2")]);
    return first === canAnimate() && !isUnfolding(container.children[0]) && isUnfolding(container.children[1]) === canAnimate();
  })],

  // --- Fields that appear after a choice ---
  ["Field: it is shown and hidden at once, and the ghost is empty", () => withPage(({ holder, line }) => {
    line.hidden = true;
    setShown(line, true, { animate: true });
    const shown = !line.hidden && isUnfolding(line) === canAnimate();
    line.getAnimations().forEach((animation) => animation.finish());
    setShown(line, false, { animate: true });
    return shown && line.hidden && ghosts(holder).length === expected() && ghosts(holder).every((ghost) => ghost.textContent === "");
  })],
  ["Field: when the form does it by itself, nothing moves", () => withPage(({ holder, line }) => {
    setShown(line, false);
    const hidden = line.hidden;
    setShown(line, true);
    return hidden && !line.hidden && !isUnfolding(line) && ghosts(holder).length === 0;
  })],
  ["Field: a typed contact is never in a ghost", () => withForms(({ holder }) => {
    choose("register-form", "role", "donor");
    type($("reg-contact-method"), "phone");
    type($("reg-contact-value"), DONOR.contactValue);
    $("contact-value-field").scrollIntoView();
    $("contact-value-field").getAnimations().forEach((animation) => animation.finish());
    type($("reg-contact-method"), "");
    return $("contact-value-field").hidden && $("reg-contact-value").value === "" && ghosts(holder).length === expected() &&
      ghosts(holder).every((ghost) => ghost.childNodes.length === 0);
  })],
  ["Field: 'In which month?' unfolds after Yes and folds after No", () => withForms(({ holder }) => {
    fillProfile(DONOR);
    next();
    choose("register-form", "age", "within");
    next();
    choose("register-form", "weight", "yes");
    next();
    const box = $("reg-tattoo-month").closest(".field");
    box.closest(".question").scrollIntoView();
    choose("register-form", "tattoo", "yes");
    const open = !box.hidden && isUnfolding(box) === canAnimate();
    box.getAnimations().forEach((animation) => animation.finish());
    choose("register-form", "tattoo", "no");
    return open && box.hidden && ghosts(holder).length === expected();
  })],
];

export const runTests = () => runAll(tests);
