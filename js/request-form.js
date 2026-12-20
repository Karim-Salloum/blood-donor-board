// The "Post a blood request" form. Only recipients see it. It reads the typed
// values, lets js/requests.js decide if they are valid, and saves the request
// with the recipient's id. The page (app.js) is told when a request was posted.

import { t } from "./i18n.js";
import { BLOOD_TYPES, formatBloodType } from "./matching.js";
import { CITIES } from "./validation.js";
import { hospitalsIn, URGENCIES, DEADLINE_MAX_DAYS, validateRequest, buildRequest } from "./requests.js";
import { createDateField } from "./date-field.js";
import { toDay } from "./eligibility.js";
import { addRequest } from "./store.js";

// The order the fields appear in, used to move focus to the first problem.
const FIELD_ORDER = ["bloodType", "city", "hospital", "urgency", "deadlineDate", "deadlineTime"];
const DAY_MS = 24 * 60 * 60 * 1000;

let form;
let dateBox;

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

function read() {
  const fields = form.elements;
  return {
    bloodType: fields.bloodType.value,
    hospital: fields.hospital.value,
    city: fields.city.value,
    urgency: fields.urgency.value,
    deadlineDate: dateBox.getText(),
    deadlineTime: fields.deadlineTime.value,
  };
}

// The input that gets the red border and the focus for each field.
const inputFor = (field) => (field === "deadlineDate" ? dateBox.firstInput : form.elements[field]);

function clearErrors() {
  for (const element of form.querySelectorAll(".field-error")) {
    element.textContent = "";
  }
  for (const element of form.querySelectorAll("[aria-invalid]")) {
    element.removeAttribute("aria-invalid");
  }
}

function showErrors(errors) {
  for (const [field, { key, values }] of Object.entries(errors)) {
    document.getElementById(`error-req-${field}`).textContent = t(key, values);
    inputFor(field).setAttribute("aria-invalid", "true");
  }
  document.getElementById("request-summary").textContent = t("errSummary");
  inputFor(FIELD_ORDER.find((field) => field in errors)).focus();
}

// Messages already on screen disappear as each field is fixed.
function refreshErrors() {
  const { errors } = validateRequest(read());
  let remaining = false;
  for (const field of FIELD_ORDER) {
    const line = document.getElementById(`error-req-${field}`);
    if (line.textContent === "") {
      continue;
    }
    if (field in errors) {
      line.textContent = t(errors[field].key, errors[field].values);
      remaining = true;
    } else {
      line.textContent = "";
      inputFor(field).removeAttribute("aria-invalid");
    }
  }
  if (!remaining) {
    document.getElementById("request-summary").textContent = "";
  }
}

function resetForm() {
  form?.reset();
  dateBox?.setDay("");
  if (form) {
    fillHospitals();
    clearErrors();
  }
}

// Shows the form only to a recipient. Everyone else (donors, nobody) gets
// nothing, and a hidden form never keeps what was typed in it.
export function renderRequestPanel(user) {
  const panel = document.getElementById("request-panel");
  const show = user?.role === "requester";
  if (!show && !panel.hidden) {
    resetForm();
  }
  panel.hidden = !show;
}

// `getUser()` returns the profile being viewed; `onPosted(request)` redraws the page.
export function setUpRequestForm({ getUser, onPosted }) {
  form = document.getElementById("request-form");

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
  dateBox.firstInput.setAttribute("aria-describedby", "hint-req-deadline error-req-deadlineDate");

  // Added before the listeners below, so the hospital list is already updated
  // when the messages are refreshed.
  form.elements.city.addEventListener("change", fillHospitals);

  form.addEventListener("input", refreshErrors);
  form.addEventListener("change", refreshErrors);

  form.addEventListener("submit", (event) => {
    event.preventDefault();
    clearErrors();
    const user = getUser();
    if (user?.role !== "requester") {
      return; // only a recipient can post
    }
    const result = validateRequest(read());
    if (!result.ok) {
      showErrors(result.errors);
      return;
    }
    const request = addRequest(buildRequest(result.values, user.id));
    resetForm();
    onPosted(request);
  });
}
