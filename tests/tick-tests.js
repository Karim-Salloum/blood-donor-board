// Automatic tests for the success line with the checkmark that draws itself (js/tick.js).

import { createTick, showSuccess } from "../js/tick.js";
import { duration } from "../js/motion.js";
import { runAll } from "./form-fixture.js";

function withLine(test) {
  const line = document.createElement("p");
  line.className = "form-success";
  document.body.append(line);
  try {
    return test(line);
  } finally {
    line.remove();
  }
}

const milliseconds = (list) => Math.max(...list.split(",").map((time) => parseFloat(time) * 1000));

const tests = [
  ["Tick: it is a circle and a tick, drawn in the text's colour", () => {
    const tick = createTick();
    return tick.querySelectorAll("path").length === 2 && tick.querySelector(".tick-circle") !== null && tick.querySelector(".tick-mark") !== null;
  }],
  ["Tick: it is hidden from screen readers and adds no text", () => createTick().getAttribute("aria-hidden") === "true" && createTick().textContent === ""],
  ["Tick: it has no inline style (the page's security policy blocks them)", () => createTick().outerHTML.includes("style") === false],
  ["Success: the message is exactly the text", () => withLine((line) => { showSuccess(line, "Request posted."); return line.textContent === "Request posted."; })],
  ["Success: a name is shown as plain text, never run as HTML", () => withLine((line) => {
    showSuccess(line, "<b>Sam</b>");
    return line.querySelector("b") === null && line.textContent === "<b>Sam</b>";
  })],
  ["Success: there is never a second checkmark", () => withLine((line) => {
    showSuccess(line, "One");
    showSuccess(line, "Two");
    return line.querySelectorAll("svg").length === 1 && getComputedStyle(line, "::before").display === "none";
  })],
  ["Success: an ordinary message afterwards has its old checkmark back", () => withLine((line) => {
    showSuccess(line, "One");
    line.textContent = "Request cancelled.";
    return line.querySelector("svg") === null && getComputedStyle(line, "::before").display !== "none";
  })],
  ["Success: everything is over within its time in the Timing block", () => withLine((line) => {
    showSuccess(line, "One");
    return [".success-line", ".tick-circle", ".tick-mark"].every((part) => {
      const style = getComputedStyle(line.querySelector(part));
      return milliseconds(style.animationDuration) + milliseconds(style.animationDelay) <= duration("--time-success") + 1;
    });
  })],
  ["Success: told to stay plain, the finished checkmark is just there", () => withLine((line) => {
    line.classList.add("no-fade");
    showSuccess(line, "One");
    return [".success-line", ".tick-circle", ".tick-mark"].every((part) => getComputedStyle(line.querySelector(part)).animationName === "none") &&
      parseFloat(getComputedStyle(line.querySelector(".tick-mark")).strokeDashoffset) === 0;
  })],
];

export const runTests = () => runAll(tests);
