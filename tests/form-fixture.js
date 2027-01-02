// Helpers for the form tests. They put the REAL registration and request forms
// from index.html on the test page, with a pretend "save" that only remembers
// what it was given. The app itself (js/app.js) and its saved data are not used.

import { t } from "../js/i18n.js";
import { eligibilityRules } from "../js/eligibility-rules.js";
import { setUpRegisterForm } from "../js/register-form.js";
import { setUpRequestForm, renderRequestPanel } from "../js/request-form.js";

let indexPage = null;

export async function loadIndexPage() {
  indexPage ??= new DOMParser().parseFromString(await (await fetch("index.html")).text(), "text/html");
  return indexPage;
}

export const $ = (id) => document.getElementById(id);
export const tick = () => new Promise((resolve) => setTimeout(resolve, 5));

export const DONOR = { role: "donor", firstName: "Sam Smith", bloodType: "A+", city: "Beirut", contactMethod: "phone", contactValue: "00000777" };
export const RECIPIENT = { role: "requester", firstName: "Dana Demo", bloodType: "B+", city: "Tripoli", contactMethod: "email", contactValue: "dana.review@example.com" };
export const SAFE = { age: "within", weight: "yes", tattoo: "no", recentEvent: "no", longTermCondition: "no", medication: "no", advisedNotToDonate: "no" };

// Runs `test` with both forms on the page, then takes them away again.
export async function withForms(test) {
  const page = await loadIndexPage();
  const holder = document.createElement("div");
  for (const id of ["request-panel", "register-form"]) {
    holder.append(document.importNode(page.getElementById(id).closest("section"), true));
  }
  for (const element of holder.querySelectorAll("[data-i18n]")) {
    element.textContent = t(element.dataset.i18n);
  }
  document.body.append(holder);

  try {
    const app = { holder, registered: [], checks: [], posted: [], user: { id: "u9", role: "requester", bloodType: "B+" } };
    app.register = setUpRegisterForm({
      hasProfile: () => app.registered.length > 0,
      onRegister: (user, check) => { app.registered.push(user); app.checks.push(check); },
    });
    setUpRequestForm({ getUser: () => app.user, save: (request) => app.posted.push(request), onPosted() {} });
    renderRequestPanel(app.user);
    return await test(app);
  } finally {
    holder.remove();
  }
}

// --- Acting like a visitor ---

const fire = (element, name) => element.dispatchEvent(new Event(name, { bubbles: true }));

export function type(element, value) {
  element.value = value;
  fire(element, "input");
  fire(element, "change");
}

export function choose(formId, name, value) {
  const radio = $(formId).querySelector(`input[name="${name}"][value="${value}"]`);
  radio.checked = true;
  fire(radio, "input");
  fire(radio, "change");
}

// Leaves a field, going to `to` (another element) or nowhere in particular.
export async function leave(element, to = null) {
  element.dispatchEvent(new FocusEvent("focusout", { bubbles: true, relatedTarget: to }));
  await tick();
}

export function typeDate(id, text) {
  const [day = "", month = "", year = ""] = text.split("/");
  const parts = [$(id), $(`${id}-month`), $(`${id}-year`)];
  [day, month, year].forEach((value, index) => { parts[index].value = value; });
  fire(parts[2], "input");
}

export function fillProfile(values) {
  choose("register-form", "role", values.role);
  const { elements } = $("register-form");
  for (const name of ["firstName", "bloodType", "city", "contactMethod", "contactValue"]) {
    type(elements[name], values[name]);
  }
}

export function answerCheck(answers) {
  for (const [name, value] of Object.entries(answers)) {
    choose("register-form", name, value);
  }
}

const press = (formId, selector) => $(formId).querySelector(selector).click();
export const next = (formId = "register-form") => press(formId, "[data-step-submit]");
export const back = (formId = "register-form") => press(formId, "[data-step-back]");
export const titleOf = (bodyId = "register-body") => $(bodyId).querySelector("[data-step-title]").textContent;

// From a question to the end of the answers' review, when everything is answered.
export function finishCheck(formId = "register-form") {
  for (let screen = 0; screen <= eligibilityRules.questions.length; screen += 1) {
    next(formId);
  }
}

// From the first question to this one, with safe answers on the way.
export function goToQuestion(id) {
  for (const question of eligibilityRules.questions) {
    if (question.id === id) {
      return;
    }
    answerCheck({ [question.id]: SAFE[question.id] });
    next();
  }
}

// "This request is for someone else": ticks or unticks it, like a click.
export function setForOther(ticked) {
  const box = $("request-form").elements.forSomeoneElse;
  if (box.checked !== ticked) {
    box.click();
  }
}

// "dd/mm/yyyy" some days from now, on the visitor's own clock.
export function dayFromNow(days) {
  const date = new Date();
  date.setDate(date.getDate() + days);
  return [date.getDate(), date.getMonth() + 1, date.getFullYear()].map((part) => String(part).padStart(2, "0")).join("/");
}

export function fillRequest(changes = {}) {
  const values = { bloodType: "O+", city: "Beirut", hospital: "Cedar Demo Hospital", urgency: "high", date: dayFromNow(3), time: "12:30", ...changes };
  const { elements } = $("request-form");
  if (values.bloodType !== elements.bloodType.value) {
    setForOther(true); // the own type is locked
  }
  for (const name of ["bloodType", "city", "hospital", "urgency"]) {
    type(elements[name], values[name]);
  }
  typeDate("req-date", values.date);
  type(elements.deadlineTime, values.time);
}

// Runs tests one after the other (they share the page). A crash counts as failed.
export async function runAll(tests) {
  const results = [];
  for (const [name, test] of tests) {
    let passed = false;
    try {
      passed = (await test()) === true;
    } catch (error) {
      console.error(`Test crashed: ${name}`, error);
    }
    results.push({ name, passed });
  }
  return results;
}
