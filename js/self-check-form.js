// Draws the self-check questions on the page and reads the answers back.
// Used twice: inside the registration form and in "Retake the self-check".
// The questions come from eligibility-rules.js; nothing here stores anything.

import { t } from "./i18n.js";
import { eligibilityRules } from "./eligibility-rules.js";
import { ONGOING, fillText, monthChoices, toDay } from "./eligibility.js";

// Makes an element, e.g. make("p", { className: "field-hint" }, "Hello").
function make(tag, properties = {}, ...children) {
  const element = Object.assign(document.createElement(tag), properties);
  element.append(...children);
  return element;
}

// "2026-09" -> "September 2026"
function monthLabel(month) {
  const [year, number] = month.split("-").map(Number);
  return new Date(year, number - 1, 1).toLocaleDateString("en-GB", { month: "long", year: "numeric" });
}

// Builds the questions inside `container`. `prefix` keeps the ids unique.
export function createSelfCheck(container, prefix) {
  const { messages, questions, bloodBankNotice } = eligibilityRules;
  const inputs = {}; // field name -> the input, select or first radio button
  const errorLines = {}; // field name -> the line for its error message
  const monthBoxes = []; // { question, box, select, radios }
  let dateInput = null;

  container.replaceChildren(
    make("h3", {}, messages.heading),
    make("p", { className: "form-notice" }, bloodBankNotice),
    make("p", { className: "field-hint" }, messages.privacy),
  );

  // The error line under a field, linked to it for screen readers.
  function errorLine(name, input) {
    const line = make("p", { className: "field-error", id: `${prefix}-error-${name}` });
    errorLines[name] = line;
    inputs[name] = input;
    input.setAttribute("aria-describedby", line.id);
    return line;
  }

  for (const question of questions) {
    const id = `${prefix}-${question.id}`;

    if (question.type === "date") {
      dateInput = make("input", { type: "date", id, name: question.id, max: toDay(new Date()) });
      container.append(
        make("div", { className: "field" },
          make("label", { htmlFor: id }, fillText(question.text)),
          dateInput,
          errorLine(question.id, dateInput)),
      );
      continue;
    }

    const radios = ["yes", "no"].map((value) =>
      make("input", { type: "radio", name: question.id, value }));
    const fieldset = make("fieldset", { className: "field" },
      make("legend", {}, fillText(question.text)),
      ...radios.map((radio) =>
        make("label", { className: "choice" }, radio, t(radio.value === "yes" ? "answerYes" : "answerNo"))));
    fieldset.append(errorLine(question.id, radios[0]));
    container.append(fieldset);

    // "In which month?" appears only after the answer that needs it.
    if (question.result === "wait") {
      const name = `${question.id}Month`;
      const select = make("select", { id: `${id}-month`, name });
      select.append(new Option(messages.monthPlaceholder, ""));
      if (question.ongoingLabel) {
        select.append(new Option(question.ongoingLabel, ONGOING));
      }
      for (const month of monthChoices(question)) {
        select.append(new Option(monthLabel(month), month));
      }
      const box = make("div", { className: "field", hidden: true },
        make("label", { htmlFor: select.id }, question.monthText),
        select,
        errorLine(name, select));
      container.append(box);
      monthBoxes.push({ question, box, select, radios });
    }
  }

  function showMonthBoxes() {
    for (const { question, box, radios } of monthBoxes) {
      box.hidden = !radios.some((radio) => radio.checked && radio.value === question.failAnswer);
    }
  }
  container.addEventListener("change", showMonthBoxes);

  function clearErrors() {
    for (const name of Object.keys(errorLines)) {
      errorLines[name].textContent = "";
      inputs[name].removeAttribute("aria-invalid");
    }
  }

  return {
    clearErrors,

    // { age: "yes", ..., tattooMonth: "2026-09", lastDonation: "" }
    read() {
      const answers = {};
      for (const { id } of questions) {
        answers[id] = container.querySelector(`[name="${id}"]:checked`)?.value ?? "";
      }
      for (const { question, select } of monthBoxes) {
        answers[`${question.id}Month`] = select.value;
      }
      // A half-typed date reads as "", so ask the browser whether it is broken.
      if (dateInput) {
        answers[dateInput.name] = dateInput.validity.badInput ? "incomplete" : dateInput.value;
      }
      return answers;
    },

    // Shows the messages and returns the first field with a problem (or null).
    showErrors(errors) {
      for (const [name, message] of Object.entries(errors)) {
        errorLines[name].textContent = message;
        inputs[name].setAttribute("aria-invalid", "true");
      }
      const first = Object.keys(inputs).find((name) => name in errors);
      return first ? inputs[first] : null;
    },

    // Forgets every answer. `lastDonated` pre-fills the date for a retake.
    reset(lastDonated = "") {
      for (const input of container.querySelectorAll("input[type=radio]")) {
        input.checked = false;
      }
      for (const { select } of monthBoxes) {
        select.value = "";
      }
      if (dateInput) {
        dateInput.value = lastDonated;
      }
      clearErrors();
      showMonthBoxes();
    },
  };
}
