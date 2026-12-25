// Draws the self-check questions on the page and reads the answers back.
// Used twice: inside the registration form and in "Retake the self-check".
// The questions come from eligibility-rules.js; nothing here stores anything.

import { t } from "./i18n.js";
import { eligibilityRules } from "./eligibility-rules.js";
import { ONGOING, fillText, monthChoices, parseDay, validateAnswers } from "./eligibility.js";
import { createDateField } from "./date-field.js";
import { createFieldErrors } from "./field-errors.js";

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
// `heading: false` leaves out the title, for a place that already has one.
export function createSelfCheck(container, prefix, { heading = true } = {}) {
  const { messages, questions, bloodBankNotice } = eligibilityRules;
  const fields = {}; // field name -> { line, marks, focus }, see js/field-errors.js
  const monthBoxes = []; // { question, box, select, radios }
  let dateField = null; // { name, box }

  container.replaceChildren(
    ...(heading ? [make("h3", {}, messages.heading)] : []),
    make("p", { className: "form-notice" }, bloodBankNotice),
    make("p", { className: "field-hint" }, messages.privacy),
  );

  // The error line under a field. `marks` are the elements it is linked to.
  function errorLine(name, marks, focus = marks[0]) {
    const line = make("p", { className: "field-error", id: `${prefix}-error-${name}` });
    fields[name] = { line, marks, focus };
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
          errorLine(question.id, box.inputs)),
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
    fieldset.setAttribute("role", "radiogroup"); // so it can be marked invalid as a whole
    fieldset.append(errorLine(question.id, [fieldset], radios[0]));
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
        errorLine(name, [select]));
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

  // { age: "yes", ..., tattooMonth: "2026-09", lastDonation: "" }
  function read() {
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
  }

  const errors = createFieldErrors({ root: container, fields, getErrors: () => validateAnswers(read()) });

  // A complete date that is wrong warns at once, without waiting to leave the box.
  dateField?.box.element.addEventListener("input", () => {
    if (/^\d{1,2}\/\d{1,2}\/\d{4}$/.test(dateField.box.getText())) {
      errors.check(dateField.name);
    }
  });

  return {
    read,
    clearErrors: () => errors.clear(),
    hasProblems: errors.hasProblems,
    // Shows every problem and returns the first input to focus (or null).
    showErrors: () => errors.show(),

    // Forgets every answer.
    reset() {
      for (const input of container.querySelectorAll("input[type=radio]")) {
        input.checked = false;
      }
      for (const { select } of monthBoxes) {
        select.value = "";
      }
      dateField?.box.setDay("");
      errors.clear();
      showMonthBoxes();
    },
  };
}
