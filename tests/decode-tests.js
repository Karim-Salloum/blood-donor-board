// Automatic tests for the headline that decodes on load (js/decode.js).

import { DECODE_MS, canDecode, decodeFrame, decodeHeadline } from "../js/decode.js";
import { canAnimate } from "../js/motion.js";
import { runAll } from "./form-fixture.js";

const TITLE = "Blood Donor Matching Board";
const TIMES = [0, 0.25, 0.5, 0.75, 0.99];
const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function withHeading(text, test) {
  const heading = document.createElement("h1");
  heading.textContent = text;
  document.body.append(heading);
  const stop = decodeHeadline(heading);
  try {
    return await test(heading, stop);
  } finally {
    stop?.();
    heading.remove();
  }
}

const isPlain = (heading, text) => heading.innerHTML === text && !heading.classList.contains("is-decoding");

const tests = [
  ["Headline: it takes 600 ms at most", () => DECODE_MS <= 600],
  ["Headline: at the end it is the real text", () => decodeFrame(TITLE, 1) === TITLE],
  ["Headline: at the start the letters are scrambled", () => decodeFrame(TITLE, 0, () => 0.99) === "Zzzzz Zzzzz Zzzzzzzz Zzzzz"],
  ["Headline: it settles from left to right", () => decodeFrame(TITLE, 0.5, () => 0.99).startsWith("Blood Donor") && decodeFrame(TITLE, 0.5, () => 0.99).endsWith("Zzzzz")],
  ["Headline: length, spaces and capitals never change", () => TIMES.every((time) => {
    const shape = (text) => text.replace(/[A-Z]/g, "A").replace(/[a-z]/g, "a");
    return shape(decodeFrame(TITLE, time)) === shape(TITLE);
  })],
  ["Headline: Latin text may be scrambled, accents included", () => canDecode(TITLE) && canDecode("Tableau des donneurs à Beyrouth")],
  ["Headline: Arabic, other scripts and mixed text are never scrambled",
    () => ["لوحة المتبرعين بالدم", "Доноры крови", "献血ボード", "Blood دم", "", "123"].every((text) => !canDecode(text))],
  ["Headline: an Arabic heading is left alone on the page", () => withHeading("لوحة المتبرعين بالدم", (heading, stop) => stop === null && isPlain(heading, "لوحة المتبرعين بالدم"))],
  ["Headline: the real text stays in the heading, and the scramble is hidden from screen readers", () => withHeading(TITLE, (heading) => {
    if (!canAnimate()) {
      return isPlain(heading, TITLE);
    }
    const readable = [...heading.childNodes].filter((node) => node.getAttribute?.("aria-hidden") !== "true");
    return readable.map((node) => node.textContent).join("") === TITLE && heading.querySelectorAll("[aria-hidden='true']").length === 1;
  })],
  ["Headline: the heading keeps its size", () => withHeading(TITLE, (heading, stop) => {
    const during = heading.getBoundingClientRect().height;
    stop?.();
    return heading.getBoundingClientRect().height === during;
  })],
  ["Headline: any click ends it at once (so the ink never copies a scramble)", () => withHeading(TITLE, (heading) => {
    document.body.click();
    return isPlain(heading, TITLE);
  })],
  ["Headline: it ends by itself, with nothing left behind", () => withHeading(TITLE, async (heading) => {
    await wait(DECODE_MS + 200);
    return isPlain(heading, TITLE);
  })],
];

export const runTests = () => runAll(tests);
