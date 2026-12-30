// Draws the self-check, one question at a time, and reads the answers back.
// Used twice: inside the registration form and in "Retake the self-check".
// The questions come from eligibility-rules.js; nothing here stores anything.

import { t } from "./i18n.js";
import { eligibilityRules } from "./eligibility-rules.js";
import { ONGOING, fillText, formatDayInput, monthChoices, parseDay, validateAnswers } from "./eligibility.js";
import { createDateField } from "./date-field.js";
import { createFieldErrors } from "./field-errors.js";
import { setShown } from "./fold.js";
import { drawReview } from "./step-view.js";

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
//   review: the element for the review of the answers
//   titleId: the step's heading. It shows the question, so it also names the answers.
//   onEdit(questionId): an Edit button on the review was pressed
export function createSelfCheck(container, prefix, { review, titleId, onEdit }) {
  const { messages, questions, bloodBankNotice } = eligibilityRules;
  const fields = {}; // field name -> { line, marks, focus }, see js/field-errors.js
  const monthBoxes = []; // { question, box, select, radios }
  const screens = new Map(); // question id -> its element
  let dateField = null; // { name, box }
  const notice = () => make("p", { className: "form-notice" }, bloodBankNotice);
  const privacy = make("p", { className: "field-hint" }, messages.privacy);

  // The error line under a field. `marks` are the elements it is linked to.
  function errorLine(name, marks, focus = marks[0]) {
    const line = make("p", { className: "field-error", id: `${prefix}-error-${name}` });
    fields[name] = { line, marks, focus };
    return line;
  }

  for (const question of questions) {
    const id = `${prefix}-${question.id}`;
    const screen = make("div", { className: "question", hidden: true });
    screens.set(question.id, screen);

    if (question.type === "date") {
      const box = createDateField({ id, labelId: titleId, calendarLabel: question.calendarLabel });
      dateField = { name: question.id, box };
      screen.append(make("div", { className: "field" }, box.element, errorLine(question.id, box.inputs)));
      continue;
    }

    const options = question.options ??
      [{ value: "yes", label: t("answerYes") }, { value: "no", label: t("answerNo") }];
    const radios = options.map(({ value }) =>
      make("input", { type: "radio", name: question.id, value }));
    const fieldset = make("fieldset", { className: "field" },
      ...radios.map((radio, index) =>
        make("label", { className: "choice" }, radio, fillText(options[index].label))));
    fieldset.setAttribute("aria-labelledby", titleId);
    fieldset.setAttribute("role", "radiogroup"); // so it can be marked invalid as a whole
    fieldset.append(errorLine(question.id, [fieldset], radios[0]));
    screen.append(fieldset);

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
      screen.append(box);
      monthBoxes.push({ question, box, select, radios });
    }
  }

  // The notice is on every question, below the answers.
  container.replaceChildren(...screens.values(), notice(), privacy);

  // `animate`: the visitor just gave the answer.
  function showMonthBoxes({ animate }) {
    for (const { question, box, radios } of monthBoxes) {
      setShown(box, radios.some((radio) => radio.checked && radio.value === question.failAnswer), { animate });
    }
  }
  container.addEventListener("change", () => showMonthBoxes({ animate: true }));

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

  // What the review says about one question, as [label, value] rows.
  function answerRows(question, answers) {
    const answer = answers[question.id];
    if (question.type === "date") {
      return [[t("reviewAnswerLabel"), formatDayInput(answer) || t("reviewNotGiven")]];
    }
    const option = question.options?.find(({ value }) => value === answer);
    const rows = [[t("reviewAnswerLabel"), option ? fillText(option.label) : t(answer === "yes" ? "answerYes" : "answerNo")]];
    if (question.result === "wait" && answer === question.failAnswer) {
      const month = answers[`${question.id}Month`];
      rows.push([t("reviewMonthLabel"), month === ONGOING ? question.ongoingLabel : monthLabel(month)]);
    }
    return rows;
  }

  // The answers are only written here, and removed when the step is left.
  function fillReview() {
    const answers = read();
    const list = make("div");
    drawReview(list, questions.map((question) => (
      { step: question.id, title: fillText(question.text), rows: answerRows(question, answers) })), onEdit);
    review.replaceChildren(make("p", { className: "field-hint" }, messages.privacy), list, notice());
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
    // Shows the problems of these fields and returns the first input to focus (or null).
    showErrors: (names) => errors.show(names),
    clearReview: () => review.replaceChildren(),

    // The heading of a step: the question itself, or null for any other step.
    titleFor(step) {
      const question = questions.find(({ id }) => id === step.id);
      return question ? fillText(question.text) : null;
    },

    // Shows the question or the review that belongs to this step of the form.
    showStep(step) {
      for (const [id, screen] of screens) {
        screen.hidden = id !== step.id;
      }
      privacy.hidden = step.question !== 1; // on the first question and the review
      if (step.id === "checkReview") {
        fillReview();
      } else {
        review.replaceChildren();
      }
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
      errors.clear();
      showMonthBoxes({ animate: false });
    },
  };
}
