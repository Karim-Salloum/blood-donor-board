// "Retake the self-check": the same questions as in the registration form, one
// at a time, then a review of the answers. Answers are never saved or passed on:
// `onSave` only gets the result.

import { t } from "./i18n.js";
import { eligibilityRules } from "./eligibility-rules.js";
import { validateAnswers, evaluate } from "./eligibility.js";
import { createSelfCheck } from "./self-check-form.js";
import { writeProblem } from "./field-errors.js";
import { createStepper } from "./step-view.js";
import { firstProblemStep } from "./steps.js";
import { collapseInto, expandFrom, stopExpanding } from "./expand.js";
import { focusQuietly, goToMistake, keepSection } from "./scroll.js";

const FLOW = "retake";
const byId = (id) => document.getElementById(id);

// Returns { close }, which discards the answers and shows the button again.
export function setUpRetakeForm({ onSave }) {
  const form = byId("retake-form");
  const button = byId("retake-button");
  const shell = byId("retake-shell"); // grows out of the button, and back into it
  const summary = byId("retake-summary");
  form.setAttribute("aria-label", eligibilityRules.messages.heading);

  const selfCheck = createSelfCheck(byId("retake-self-check"), "retake", {
    review: byId("retake-check-review"),
    titleId: "retake-step-title",
    onEdit: (id) => stepper.show(id, { returnTo: "checkReview" }),
  });
  const problemFields = () => Object.keys(validateAnswers(selfCheck.read()));

  const stepper = createStepper({
    root: form,
    getFlow: () => FLOW,
    lastLabel: t("saveCheckButton"),
    titleFor: selfCheck.titleFor,
    isReady: ({ fields }) => !problemFields().some((field) => fields.includes(field)),
    onShow(step) {
      writeProblem(summary, "");
      selfCheck.showStep(step);
    },
  });

  function showProblems() {
    const first = selfCheck.showErrors(stepper.step().fields);
    writeProblem(summary, t("errSummary"));
    goToMistake(first);
  }

  function close() {
    stopExpanding();
    form.hidden = true;
    button.hidden = false;
    selfCheck.reset();
    stepper.restart(); // also empties the review
  }

  function open() {
    close(); // a retake starts blank: nothing carries over
    form.hidden = false;
    button.hidden = true;
    stepper.show(stepper.step().id); // moves the focus to the first question
  }

  button.addEventListener("click", () => expandFrom(button, shell, open));
  byId("retake-cancel").addEventListener("click", () => {
    collapseInto(button, shell, () => keepSection(form.closest("section"), close));
    focusQuietly(button);
  });

  const refresh = () => {
    if (!selfCheck.hasProblems()) {
      writeProblem(summary, ""); // "Some fields need fixing" goes away with the last message
    }
    stepper.updateReady();
  };
  form.addEventListener("input", refresh);
  form.addEventListener("change", refresh);

  // Browser Back button: don't bring old answers back.
  window.addEventListener("pageshow", (event) => {
    if (event.persisted) {
      close();
    }
  });

  form.addEventListener("submit", (event) => {
    event.preventDefault();
    selfCheck.clearErrors();
    const problems = problemFields();
    if (!stepper.step().isLast) {
      if (!stepper.next(problems)) {
        showProblems();
      }
      return;
    }
    // The last step checks everything again.
    const problemStep = firstProblemStep(FLOW, problems);
    if (problemStep) {
      stepper.show(problemStep, { focus: false });
      showProblems();
      return;
    }
    const result = evaluate(selfCheck.read());
    collapseInto(button, shell, () => keepSection(form.closest("section"), () => {
      close(); // forgets the answers
      onSave(result);
    }));
  });

  close();
  return { close };
}
