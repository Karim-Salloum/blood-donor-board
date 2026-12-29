// Shows one step of a form at a time: the "Step 2 of 3" line, the bar with the
// step names, the step's heading, and the Back and Next buttons. Which steps
// exist, and where Next and Back lead, is decided by js/steps.js.
// Nothing here is saved: after a refresh a form starts at its first step again.

import { t } from "./i18n.js";
import { firstStep, groupsFor, stepInfo, nextStep, previousStep } from "./steps.js";
import { focusQuietly, scrollFor } from "./scroll.js";

const stepName = (id) => t(`step_${id}`);

// `root` holds the elements (found by their data attributes, see index.html).
// `getFlow()` says which flow applies now, `lastLabel` is the text of the final
// button, and `onShow(step)` is called every time a step is shown.
// `titleFor(step)` may give a heading of its own (a question), and `isReady(step)`
// says whether a question is answered, so Next can look switched off until then.
export function createStepper({ root, getFlow, lastLabel, lastClass = "", onShow = () => {}, titleFor = () => null, isReady = () => true }) {
  const find = (name) => root.querySelector(`[data-step-${name}]`);
  const count = find("count");
  const list = find("list"); // not there in a form with only one group of steps
  const title = find("title");
  const back = find("back");
  const submit = find("submit");
  let current = firstStep(getFlow());
  let returnStep = null; // where Next leads after "Edit" on the review of the answers

  list?.setAttribute("aria-label", t("stepsLabel"));

  // The same list items are reused, so the bar can fade to its new colour.
  function drawProgress(step) {
    const groups = groupsFor(getFlow());
    while (list.children.length < groups.length) {
      list.append(document.createElement("li"));
    }
    groups.forEach((id, index) => {
      const item = list.children[index];
      const isCurrent = index + 1 === step.number;
      item.textContent = id ? stepName(id) : "";
      item.className = index + 1 < step.number ? "step-done" : isCurrent ? "step-current" : "";
      if (id) {
        item.removeAttribute("aria-hidden");
      } else {
        item.setAttribute("aria-hidden", "true"); // not known until a role is chosen
      }
      if (isCurrent) {
        item.setAttribute("aria-current", "step");
      } else {
        item.removeAttribute("aria-current");
      }
    });
  }

  // "Step 2 of 3", "Step 2 of 3, question 4 of 8" or only "Question 4 of 8"
  function countText(step) {
    if (step.total === 1) {
      return step.question ? t("questionCount", step) : "";
    }
    return t(step.question ? "stepQuestionCount" : "stepCount", step);
  }

  // Next looks switched off until a question is answered. It is only
  // aria-disabled: pressing it says what is missing.
  function updateReady() {
    const step = stepInfo(getFlow(), current);
    if (step.question && !isReady(step)) {
      submit.setAttribute("aria-disabled", "true");
    } else {
      submit.removeAttribute("aria-disabled");
    }
  }

  // Shows a step. With `focus`, the keyboard focus moves to its heading, and the
  // page slides to it (progress bar included) if it is off the screen. With
  // `returnTo`, Next goes back to that step instead of on to the next one.
  function show(stepId, { focus = true, returnTo = null } = {}) {
    const step = stepInfo(getFlow(), stepId);
    current = step.id;
    returnStep = returnTo;
    if (list) {
      drawProgress(step);
    }
    count.textContent = countText(step);
    title.textContent = titleFor(step) ?? stepName(step.id);
    title.classList.toggle("question-title", Boolean(step.question));
    for (const part of root.querySelectorAll("[data-part]")) {
      part.hidden = !step.parts.includes(part.dataset.part);
    }
    back.hidden = step.isFirst;
    submit.textContent = step.isLast ? lastLabel : t(returnTo ? "backToReviewButton" : "nextButton");
    if (lastClass) {
      submit.classList.toggle(lastClass, step.isLast);
    }
    onShow(step);
    updateReady();
    if (focus) {
      focusQuietly(title);
      scrollFor("step-heading", title, { from: count });
    }
  }

  back.addEventListener("click", () => show(previousStep(getFlow(), current)));
  // The second half of a double-click on Next would land on the next step's
  // button (perhaps the final one), so it is ignored.
  submit.addEventListener("click", (event) => {
    if (event.detail > 1) {
      event.preventDefault();
    }
  });

  return {
    show,
    updateReady,
    step: () => stepInfo(getFlow(), current),
    refresh: () => show(current, { focus: false, returnTo: returnStep }), // the role changed, so the steps did
    restart: () => show(firstStep(getFlow()), { focus: false }),
    // Goes to the next step and returns true, or stays and returns false.
    next(errorFields) {
      const target = nextStep(getFlow(), current, errorFields);
      if (target === current) {
        return false;
      }
      show(returnStep ?? target);
      return true;
    },
  };
}

// Fills the review step. `sections` is a list of { step, title, rows: [[label, value]] };
// `title` is only needed when it is not the name of the step.
// each one gets an Edit button that calls onEdit(step). Text only (textContent).
export function drawReview(container, sections, onEdit) {
  container.replaceChildren(...sections.map(({ step, title = stepName(step), rows }) => {
    const section = document.createElement("div");
    section.className = "review-section";
    const heading = document.createElement("h4");
    heading.textContent = title;
    const list = document.createElement("dl");
    for (const [label, value] of rows) {
      const term = document.createElement("dt");
      term.textContent = label;
      const detail = document.createElement("dd");
      detail.textContent = value;
      list.append(term, detail);
    }
    const edit = document.createElement("button");
    edit.type = "button";
    edit.className = "secondary-button";
    edit.textContent = t("editButton");
    edit.setAttribute("aria-label", t("editAria", { step: title }));
    edit.addEventListener("click", () => onEdit(step));
    section.append(heading, list, edit);
    return section;
  }));
}
