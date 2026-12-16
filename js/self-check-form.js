// Draws the self-check questions on the page and reads the answers back.
// Used twice: inside the registration form and in "Retake the self-check".
// The questions come from eligibility-rules.js; nothing here stores anything.

import { t } from "./i18n.js";
import { eligibilityRules } from "./eligibility-rules.js";
import { ONGOING, fillText, monthChoices, parseDay, validateAnswers } from "./eligibility.js";
import { createDateField } from "./date-field.js";

// Makes an element, e.g. make("p", { className: "field-hint" }, "Hello").
function make(tag, properties = {}, ...children) {
  const element = Object.assign(document.createElement(tag), properties);
  element.append(...children);
  return element;
}

// "2026-09" -> "September"
function monthLabel(month) {
  const [year, number] = month.split("-").map(Number);
  return new Date(year, number - 1, 1).toLocaleDateString("en-GB", { month: "long" });
}

// Builds the questions inside `container`. `prefix` keeps the ids unique.
export function createSelfCheck(container, prefix) {
  const { messages, questions, bloodBankNotice } = eligibilityRules;
  const inputs = {}; // field name -> the input, select or first radio button
  const errorLines = {}; // field name -> the line for its error message
  const monthBoxes = []; // { question, box, select, radios }
  let dateField = null; // { name, box }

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
      const labelId = `${id}-label`;
      const box = createDateField({ id, labelId, calendarLabel: question.calendarLabel });
      dateField = { name: question.id, box };
      container.append(
        make("div", { className: "field" },
          make("label", { id: labelId, htmlFor: id }, fillText(question.text)),
          box.element,
          errorLine(question.id, box.firstInput)),
      );
      continue;
    }

    const options = question.options ??
      [{ value: "yes", label: t("answerYes") }, { value: "no", label: t("answerNo") }];
    const radios = options.map(({ value }) =>
      make("input", { type: "radio", name: question.id, value }));
    const fieldset = make("fieldset", { className: "field" },
      make("legend", {}, fillText(question.text)),
      ...radios.map((radio, index) =>
        make("label", { className: "choice" }, radio, fillText(options[index].label))));
    fieldset.append(errorLine(question.id, radios[0]));
    container.append(fieldset);

    // "In which month?" appears only after the answer that needs it.
    if (question.result === "wait") {
      const name = `${question.id}Month`;
      const select = make("select", { id: `${id}-month`, name });
      select.append(new Option(messages.monthPlaceholder, ""));
      for (const month of monthChoices()) {
        select.append(new Option(monthLabel(month), month));
      }
      if (question.ongoingLabel) {
        select.append(new Option(question.ongoingLabel, ONGOING));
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

  // The date warns as soon as it is wrong, without waiting for the submit
  // button, and the warning stays until the date is real (or the box is empty).
  function checkDate(finished) {
    const { name, box } = dateField;
    const message = validateAnswers(api.read())[name] ?? "";
    const complete = /^\d{1,2}\/\d{1,2}\/\d{4}$/.test(box.getText());
    if (!message) {
      errorLines[name].textContent = "";
      inputs[name].removeAttribute("aria-invalid");
    } else if (finished || complete || errorLines[name].textContent) {
      errorLines[name].textContent = message;
      inputs[name].setAttribute("aria-invalid", "true");
    }
  }
  if (dateField) {
    const { element } = dateField.box;
    element.addEventListener("input", () => checkDate(false));
    element.addEventListener("focusout", (event) => {
      if (!element.contains(event.relatedTarget)) {
        checkDate(true); // left the box with a half-written date
      }
    });
  }

  function clearErrors() {
    for (const name of Object.keys(errorLines)) {
      errorLines[name].textContent = "";
      inputs[name].removeAttribute("aria-invalid");
    }
  }

  const api = {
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
      if (dateField) {
        answers[dateField.name] = parseDay(dateField.box.getText());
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

    // Updates messages already on screen: each one disappears once its field
    // is fine. Never adds new ones. Returns true while any message remains.
    refreshErrors(errors) {
      let remaining = false;
      for (const [name, line] of Object.entries(errorLines)) {
        if (line.textContent === "") {
          continue;
        }
        line.textContent = errors[name] ?? "";
        if (name in errors) {
          remaining = true;
        } else {
          inputs[name].removeAttribute("aria-invalid");
        }
      }
      return remaining;
    },

    // Forgets every answer.
    reset() {
      for (const input of container.querySelectorAll("input[type=radio]")) {
        input.checked = false;
      }
      for (const { select } of monthBoxes) {
        select.value = "";
      }
      dateField?.box.setDay("");
      clearErrors();
      showMonthBoxes();
    },
  };
  return api;
}
