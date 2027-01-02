// "Post a blood request", one step at a time. Only recipients see it. A big button
// opens the form in the same place. It reads the typed values, lets
// js/requests.js decide if they are valid, and hands the finished request to
// `save` (the store). Nothing is posted or saved before the last step.

import { t } from "./i18n.js";
import { BLOOD_TYPES, formatBloodType } from "./matching.js";
import { CITIES } from "./validation.js";
import { hospitalsIn, URGENCIES, DEADLINE_MAX_DAYS, validateRequest, buildRequest, requestBloodType, hasDraft } from "./requests.js";
import { createDateField } from "./date-field.js";
import { toDay } from "./eligibility.js";
import { createConfirmBox } from "./confirm-box.js";
import { createFieldErrors, writeProblem } from "./field-errors.js";
import { createStepper, drawReview } from "./step-view.js";
import { firstProblemStep } from "./steps.js";
import { collapseInto, expandFrom, stopExpanding } from "./expand.js";
import { focusQuietly, goToMistake, keepInPlace, keepSection } from "./scroll.js";
import { formatDeadline } from "./board.js";

const DAY_MS = 24 * 60 * 60 * 1000;

let form;
let dateBox;
let errors;
let stepper;
let leaveBox;
let viewedId = null; // whose draft this is
let getViewed = () => null; // returns the profile being viewed
let ownType = ""; // the recipient's blood type while the form is open

const byId = (id) => document.getElementById(id);

function fillSelect(select, placeholder, options) {
  select.replaceChildren(new Option(placeholder, ""));
  for (const [label, value] of options) {
    select.append(new Option(label, value));
  }
}

// The hospital list shows only the hospitals in the chosen city. Without a
// city it is empty and switched off, and changing the city clears the choice.
function fillHospitals() {
  const city = form.elements.city.value;
  const select = form.elements.hospital;
  fillSelect(select, t(city ? "hospitalPlaceholder" : "hospitalNeedsCity"), hospitalsIn(city).map((name) => [name, name]));
  select.disabled = city === "";
}

// "This request is for someone else" is only read here. It is never saved.
const isForSomeoneElse = () => form.elements.forSomeoneElse.checked;

// Locks the blood type to the recipient's own, or unlocks it. Unlocked, it starts
// with the own type; locked again, it goes back to it.
function updateBloodType() {
  const select = form.elements.bloodType;
  const locked = !isForSomeoneElse();
  select.value = ownType;
  select.disabled = locked; // a list can't be read-only in HTML
  const hint = byId("hint-req-bloodType");
  hint.textContent = t(locked ? "requestOwnTypeHint" : "requestOtherTypeHint");
  hint.classList.toggle("is-locked", locked);
}

function read() {
  const fields = form.elements;
  return {
    bloodType: requestBloodType({ ownType, forSomeoneElse: isForSomeoneElse(), chosen: fields.bloodType.value }),
    hospital: fields.hospital.value,
    city: fields.city.value,
    urgency: fields.urgency.value,
    deadlineDate: dateBox.getText(),
    deadlineTime: fields.deadlineTime.value,
  };
}

function requestErrors() {
  const { errors: found } = validateRequest(read());
  return Object.fromEntries(Object.entries(found).map(([field, { key, values }]) => [field, t(key, values)]));
}

// Shows the problems of the current step and moves focus to the first one.
function showProblems() {
  const first = errors.show(stepper.step().fields);
  writeProblem(byId("request-summary"), t("errSummary"));
  goToMistake(first);
}

function clearProblems() {
  errors.clear();
  writeProblem(byId("request-summary"), "");
}

function fillReview() {
  const { values } = validateRequest(read());
  drawReview(byId("request-review"), [
    {
      step: "place",
      rows: [
        [t("requestBloodTypeLabel"), formatBloodType(values.bloodType)],
        [t("cityLabel"), values.city],
        [t("hospitalLabel"), values.hospital],
      ],
    },
    {
      step: "deadline",
      rows: [
        [t("urgencyLabel"), t(`urgency_${values.urgency}`)],
        [t("step_deadline"), values.deadline ? formatDeadline(values.deadline) : ""],
      ],
    },
  ], (step) => stepper.show(step));
}

function openForm() {
  ownType = getViewed()?.bloodType ?? "";
  updateBloodType();
  byId("request-open").hidden = true;
  byId("request-body").hidden = false;
  stepper.show("place");
}

// Closes the form and forgets everything typed in it.
function closeForm() {
  stopExpanding();
  leaveBox.close({ refocus: false });
  form.reset(); // also unticks "for someone else"
  ownType = "";
  updateBloodType();
  dateBox.setDay("");
  fillHospitals();
  clearProblems();
  stepper.restart();
  byId("request-body").hidden = true;
  byId("request-open").hidden = false;
}

// Closes the form back into its button, but stays at this section although it gets
// much shorter. `redraw` changes the rest of the page in the same moment.
function closeInPlace(redraw = () => {}) {
  collapseInto(byId("request-open"), byId("request-shell"), () => keepSection(byId("request-panel"), () => {
    closeForm();
    redraw();
  }));
  focusQuietly(byId("request-open"));
}

// Shows the button only to a recipient. Everyone else (donors, nobody) gets
// nothing. A draft belongs to one profile: viewing another one closes the form
// and clears it, so a request can't be posted as the wrong person.
export function renderRequestPanel(user) {
  const id = user?.id ?? null;
  if (stepper && id !== viewedId) { // no stepper yet if the page failed to draw
    viewedId = id;
    closeForm();
  }
  byId("request-panel").hidden = user?.role !== "requester";
}

// `getUser()` returns the profile being viewed, `save(request)` stores a finished
// request, `onPosted(request)` redraws the page while the form closes, and
// `showCard(request)` then goes to the new card.
export function setUpRequestForm({ getUser, save, onPosted, showCard = () => {} }) {
  form = document.getElementById("request-form");
  getViewed = getUser;

  fillSelect(form.elements.bloodType, t("bloodTypePlaceholder"), BLOOD_TYPES.map((type) => [formatBloodType(type), type]));
  fillSelect(form.elements.city, t("cityPlaceholder"), CITIES.map((city) => [city, city]));
  fillHospitals();
  fillSelect(form.elements.urgency, t("urgencyPlaceholder"), URGENCIES.map((level) => [t(`urgency_${level}`), level]));

  // The calendar only offers today up to 30 days ahead.
  const today = new Date();
  dateBox = createDateField({
    id: "req-date",
    labelId: "req-date-label",
    calendarLabel: t("deadlineCalendarLabel"),
    min: toDay(today),
    max: toDay(new Date(today.getTime() + DEADLINE_MAX_DAYS * DAY_MS)),
  });
  document.getElementById("req-date-slot").append(dateBox.element);
  document.getElementById("hint-req-deadline").textContent = t("deadlineHint", { days: DEADLINE_MAX_DAYS });
  for (const input of dateBox.inputs) {
    input.setAttribute("aria-describedby", "hint-req-deadline");
  }

  // Added before the listeners below, so the hospital list is already updated
  // when the messages are refreshed.
  form.elements.city.addEventListener("change", fillHospitals);
  form.elements.forSomeoneElse.addEventListener("change", () => {
    updateBloodType();
    errors.clear(["bloodType"]);
  });

  const field = (name, marks = [form.elements[name]]) => ({ line: byId(`error-req-${name}`), marks, focus: marks[0] });
  errors = createFieldErrors({
    root: form,
    getErrors: requestErrors,
    fields: {
      bloodType: field("bloodType"),
      city: field("city"),
      hospital: field("hospital"),
      urgency: field("urgency"),
      deadlineDate: field("deadlineDate", dateBox.inputs),
      deadlineTime: field("deadlineTime"),
    },
    related: { deadlineTime: ["deadlineDate"] }, // "in the past" shows under the date
  });
  const updateSummary = () => {
    if (!errors.hasProblems()) {
      writeProblem(byId("request-summary"), "");
    }
  };
  form.addEventListener("input", updateSummary);
  form.addEventListener("change", updateSummary);

  stepper = createStepper({
    root: byId("request-body"),
    getFlow: () => "request",
    lastLabel: t("postRequestButton"),
    lastClass: "post-button",
    onShow(step) {
      writeProblem(byId("request-summary"), "");
      if (step.isLast) {
        fillReview();
      } else {
        byId("request-review").replaceChildren();
      }
    },
  });

  // Leaving asks first with the shared in-page box, unless nothing was filled in.
  const leaveButton = byId("request-leave");
  leaveBox = createConfirmBox({
    trigger: leaveButton,
    message: t("leaveConfirm"),
    confirmLabel: t("leaveConfirmYes"),
    keepLabel: t("leaveConfirmKeep"),
    shouldAsk: () => hasDraft(read(), isForSomeoneElse()),
    onConfirm: () => closeInPlace(),
  });
  leaveButton.after(leaveBox.element);

  // The box around the button and the steps grows out of the button.
  byId("request-open").addEventListener("click", () => {
    const shell = byId("request-shell");
    keepInPlace(shell, () => { // an old message above it goes away
      byId("request-message").textContent = "";
    });
    expandFrom(byId("request-open"), shell, openForm);
  });

  form.addEventListener("submit", (event) => {
    event.preventDefault();
    clearProblems();
    const problems = Object.keys(requestErrors());

    if (!stepper.step().isLast) {
      if (!stepper.next(problems)) {
        showProblems();
      }
      return;
    }

    // The last step checks everything again: the deadline may have passed meanwhile.
    const problemStep = firstProblemStep("request", problems);
    if (problemStep) {
      stepper.show(problemStep, { focus: false });
      showProblems();
      return;
    }
    const user = getUser();
    if (user?.role !== "requester") {
      return; // only a recipient can post
    }
    const posted = save(buildRequest(validateRequest(read()).values, user.id));
    closeInPlace(() => onPosted(posted));
    showCard(posted);
  });

  viewedId = null;
  closeForm();
}
