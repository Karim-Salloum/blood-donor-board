// Shows one step of a form at a time: the "Step 2 of 3" line, the bar with the
// step names, the step's heading, and the Back and Next buttons. Which steps
// exist, and where Next and Back lead, is decided by js/steps.js.
// Nothing here is saved: after a refresh a form starts at its first step again.

import { t } from "./i18n.js";
import { firstStep, stepInfo, stepsFor, nextStep, previousStep } from "./steps.js";

const stepName = (id) => t(`step_${id}`);

// `root` holds the elements (found by their data attributes, see index.html).
// `getFlow()` says which flow applies now, `lastLabel` is the text of the final
// button, and `onShow(step)` is called every time a step is shown.
export function createStepper({ root, getFlow, lastLabel, lastClass = "", onShow = () => {} }) {
  const find = (name) => root.querySelector(`[data-step-${name}]`);
  const count = find("count");
  const list = find("list");
  const title = find("title");
  const back = find("back");
  const submit = find("submit");
  let current = firstStep(getFlow());

  list.setAttribute("aria-label", t("stepsLabel"));

  // The same list items are reused, so the bar can fade to its new colour.
  function drawProgress(step) {
    const steps = stepsFor(getFlow());
    while (list.children.length < steps.length) {
      list.append(document.createElement("li"));
    }
    steps.forEach(({ id }, index) => {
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
    count.textContent = t("stepCount", { number: step.number, total: step.total });
  }

  // Shows a step. With `focus`, the keyboard focus moves to its heading.
  function show(stepId, { focus = true } = {}) {
    const step = stepInfo(getFlow(), stepId);
    current = step.id;
    drawProgress(step);
    title.textContent = stepName(step.id);
    for (const part of root.querySelectorAll("[data-part]")) {
      part.hidden = !step.parts.includes(part.dataset.part);
    }
    back.hidden = step.isFirst;
    submit.textContent = step.isLast ? lastLabel : t("nextButton");
    if (lastClass) {
      submit.classList.toggle(lastClass, step.isLast);
    }
    onShow(step);
    if (focus) {
      title.focus();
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
    step: () => stepInfo(getFlow(), current),
    refresh: () => show(current, { focus: false }), // the role changed, so the steps did
    restart: () => show(firstStep(getFlow()), { focus: false }),
    // Goes to the next step and returns true, or stays and returns false.
    next(errorFields) {
      const target = nextStep(getFlow(), current, errorFields);
      if (target === current) {
        return false;
      }
      show(target);
      return true;
    },
  };
}

// Fills the review step. `sections` is a list of { step, rows: [[label, value]] };
// each one gets an Edit button that calls onEdit(step). Text only (textContent).
export function drawReview(container, sections, onEdit) {
  container.replaceChildren(...sections.map(({ step, rows }) => {
    const section = document.createElement("div");
    section.className = "review-section";
    const heading = document.createElement("h4");
    heading.textContent = stepName(step);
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
    edit.setAttribute("aria-label", t("editAria", { step: stepName(step) }));
    edit.addEventListener("click", () => onEdit(step));
    section.append(heading, list, edit);
    return section;
  }));
}
