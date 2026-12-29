// A date box that is always day / month / year, digits only, with a calendar
// button inside it. (The browser's own date box can't be told which order to
// use, so this one is built from three small inputs.)

import { t } from "./i18n.js";
import { parseDay, formatDayInput, toDay, EARLIEST_DAY } from "./eligibility.js";
import { focusQuietly } from "./scroll.js";

const PARTS = [
  { name: "day", length: 2, max: 31 },
  { name: "month", length: 2, max: 12 },
  { name: "year", length: 4 },
];

// What a segment should hold after typing. Returns { value, done }:
// `done` means the segment is full, so the cursor can move on.
//   day:   "4" -> "04" (no day starts with 4), "32" -> "3" (refused)
//   month: "2" -> "02", "13" -> "1" (refused)
export function cleanSegment(partName, typed) {
  const { length, max } = PARTS.find((part) => part.name === partName);
  let value = typed.replace(/\D/g, "").slice(0, length);
  if (max) {
    if (value.length === 1 && Number(value) > Math.floor(max / 10)) {
      value = `0${value}`;
    } else if (value.length === 2 && (Number(value) === 0 || Number(value) > max)) {
      value = value[0];
    }
  }
  return { value, done: value.length === length };
}

// Black calendar silhouette (no outside icon files).
const ICON = `<svg viewBox="0 0 24 24" width="20" height="20" fill="currentColor" aria-hidden="true">
  <path d="M7 2h2v2h6V2h2v2h3a1 1 0 0 1 1 1v16a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V5a1 1 0 0 1 1-1h3V2zM5 10v10h14V10H5zm2 2h3v3H7v-3z"/>
</svg>`;

// Returns { element, firstInput, inputs, getText, setDay }.
//   getText(): "" when empty, otherwise what was typed as "dd/mm/yyyy"
//   setDay("2026-09-25") or setDay("") fills or empties the box
// The box sends a normal "input" event when it changes.
// `min` and `max` ("YYYY-MM-DD") limit the calendar pop-up; by default it
// offers every day up to today (the self-check's "last donation" date).
export function createDateField({ id, labelId, calendarLabel, min = EARLIEST_DAY, max = toDay(new Date()) }) {
  const element = document.createElement("div");
  element.className = "date-box";
  element.dir = "ltr";
  element.setAttribute("role", "group");
  element.setAttribute("aria-labelledby", labelId);

  const inputs = PARTS.map((part, index) => {
    const input = document.createElement("input");
    Object.assign(input, {
      type: "text", id: index === 0 ? id : `${id}-${part.name}`, inputMode: "numeric",
      placeholder: t(`${part.name}Placeholder`), autocomplete: "off",
    });
    input.className = `date-${part.name}`;
    input.setAttribute("aria-label", t(`${part.name}Label`));
    if (index > 0) {
      element.append(Object.assign(document.createElement("span"), { textContent: "/" }));
    }
    element.append(input);
    return input;
  });

  const changed = () => element.dispatchEvent(new Event("input", { bubbles: true }));

  inputs.forEach((input, index) => {
    input.addEventListener("input", () => {
      const { value, done } = cleanSegment(PARTS[index].name, input.value);
      input.value = value;
      if (done && inputs[index + 1]) {
        focusQuietly(inputs[index + 1]);
      }
    });
    input.addEventListener("focus", () => input.select()); // typing replaces it
    input.addEventListener("blur", () => {
      // "5" left alone in day or month means "05".
      if (PARTS[index].max && input.value.length === 1 && input.value !== "0") {
        input.value = `0${input.value}`;
        changed();
      }
    });
    input.addEventListener("keydown", (event) => {
      if (event.key === "Backspace" && input.value === "" && index > 0) {
        event.preventDefault();
        focusQuietly(inputs[index - 1]);
      } else if (event.key === "/" && input.value !== "") {
        event.preventDefault();
        focusQuietly(inputs[index + 1]);
      }
    });
  });

  // The calendar button: an invisible date input on top of the icon opens the
  // browser's pop-up, and the chosen day is written back as day / month / year.
  const button = document.createElement("span");
  button.className = "calendar-button";
  button.title = calendarLabel;
  button.innerHTML = ICON;
  const picker = document.createElement("input");
  picker.type = "date";
  picker.min = min;
  picker.max = max;
  picker.setAttribute("aria-label", calendarLabel);
  button.append(picker);
  element.append(button);

  function getText() {
    const typed = inputs.map((input) => input.value);
    return typed.some(Boolean) ? typed.join("/") : "";
  }

  function setDay(day) {
    const text = formatDayInput(day).split("/");
    inputs.forEach((input, index) => {
      input.value = text[index] ?? "";
    });
  }

  picker.addEventListener("click", () => {
    const typed = parseDay(getText());
    picker.value = /^\d{4}-\d{2}-\d{2}$/.test(typed) ? typed : "";
    picker.showPicker?.();
  });
  picker.addEventListener("input", (event) => {
    event.stopPropagation(); // only report once the boxes are filled
    setDay(picker.value);
    changed();
  });

  return { element, firstInput: inputs[0], inputs, getText, setDay };
}
