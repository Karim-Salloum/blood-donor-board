// Automatic tests for the messages under each field: checked on leaving the
// field, checked again while typing. They use the real forms (form-fixture.js).

import { t } from "../js/i18n.js";
import { eligibilityRules } from "../js/eligibility-rules.js";
import { $, DONOR, choose, dayFromNow, fillProfile, fillRequest, goToQuestion, leave, next, runAll, tick, type, typeDate, withForms } from "./form-fixture.js";

const REG = "register-form";
const reg = (name) => $(REG).elements[name];
const req = (name) => $("request-form").elements[name];
const rules = eligibilityRules.messages;

// Is `message` under the field, with its label, linked and marked invalid?
function shows(lineId, mark, message) {
  return $(lineId).textContent === `${t("errorLabel")} ${message}` &&
    mark.getAttribute("aria-invalid") === "true" &&
    mark.getAttribute("aria-describedby").split(" ").includes(lineId);
}
const isClean = (lineId, mark) => $(lineId).textContent === "" && !mark.hasAttribute("aria-invalid");

// One field: nothing at first, a problem after leaving it, and gone once fixed.
const fieldTest = (label, { before = () => {}, line, mark, from = mark, message, fix }) =>
  [`Inline: ${label}`, () => withForms(async () => {
    before();
    const clean = isClean(line, mark());
    await leave(from());
    const shown = shows(line, mark(), message);
    fix();
    return clean && shown && isClean(line, mark());
  })];

const openRequest = () => $("request-open").click();
const toDeadline = () => { openRequest(); fillRequest({ urgency: "", date: "", time: "" }); next("request-form"); };
const toQuestion = (id) => { fillProfile(DONOR); next(); goToQuestion(id); }; // a donor on this question
const role = (value) => () => choose(REG, "role", value);
const radio = (name) => $(REG).querySelector(`input[name="${name}"]`);
const group = (name) => radio(name).closest("fieldset");
const radioQuestions = eligibilityRules.questions.filter((question) => question.type !== "date");

const tests = [
  // --- Registration: every field ---
  fieldTest("role", { line: "error-role", mark: () => $("role-field"), from: () => reg("role")[0], message: t("errRoleRequired"), fix: role("donor") }),
  fieldTest("name", { line: "error-firstName", mark: () => reg("firstName"), message: t("errNameRequired"), fix: () => type(reg("firstName"), "Sam Smith") }),
  fieldTest("blood type", { before: role("donor"), line: "error-bloodType", mark: () => reg("bloodType"), message: t("errBloodTypeRequired"), fix: () => type(reg("bloodType"), "A+") }),
  fieldTest("city", { line: "error-city", mark: () => reg("city"), message: t("errCityRequired"), fix: () => type(reg("city"), "Beirut") }),
  fieldTest("contact method", {
    before: role("donor"), line: "error-contactMethod", mark: () => reg("contactMethod"), message: t("errContactMethodRequired"), fix: () => type(reg("contactMethod"), "phone"),
  }),
  fieldTest("phone", {
    before: () => { role("donor")(); type(reg("contactMethod"), "phone"); type(reg("contactValue"), "70123456"); },
    line: "error-contactValue", mark: () => reg("contactValue"), message: t("errPhoneFake"), fix: () => type(reg("contactValue"), "00000123"),
  }),
  fieldTest("email", {
    before: () => { role("donor")(); type(reg("contactMethod"), "email"); type(reg("contactValue"), "sam@gmail.com"); },
    line: "error-contactValue", mark: () => reg("contactValue"), message: t("errEmailFake"), fix: () => type(reg("contactValue"), "sam@example.com"),
  }),

  // --- The self-check: every question in the rules file ---
  ...radioQuestions.map(({ id, type: kind }) =>
    fieldTest(`self-check question "${id}"`, {
      before: () => toQuestion(id), line: `reg-error-${id}`, mark: () => group(id), from: () => radio(id), message: rules.errAnswerRequired,
      fix: () => choose(REG, id, kind === "choice" ? "within" : "no"),
    })),
  ...radioQuestions.filter((question) => question.result === "wait").map(({ id }) =>
    fieldTest(`self-check month for "${id}"`, {
      before: () => { toQuestion(id); choose(REG, id, "yes"); },
      line: `reg-error-${id}Month`, mark: () => $(`reg-${id}-month`), message: rules.errMonthRequired,
      fix: () => type($(`reg-${id}-month`), $(`reg-${id}-month`).options[1].value),
    })),
  fieldTest("self-check last donation date (half typed)", {
    before: () => { toQuestion("lastDonation"); typeDate("reg-lastDonation", "05/01"); },
    line: "reg-error-lastDonation", mark: () => $("reg-lastDonation"), message: rules.errDateInvalid, fix: () => typeDate("reg-lastDonation", ""),
  }),
  ["Inline: an empty last donation date is fine (it is optional)", () => withForms(async () => {
    toQuestion("lastDonation");
    await leave($("reg-lastDonation"));
    return isClean("reg-error-lastDonation", $("reg-lastDonation"));
  })],
  ["Inline: a complete future donation date warns before leaving the box", () => withForms(() => {
    toQuestion("lastDonation");
    typeDate("reg-lastDonation", dayFromNow(5));
    return shows("reg-error-lastDonation", $("reg-lastDonation-year"), rules.errDateFuture);
  })],

  // --- Posting a request: every field ---
  fieldTest("request blood type", {
    before: openRequest, line: "error-req-bloodType", mark: () => req("bloodType"), message: t("errBloodTypeRequired"), fix: () => type(req("bloodType"), "O+"),
  }),
  fieldTest("request city", { before: openRequest, line: "error-req-city", mark: () => req("city"), message: t("errCityRequired"), fix: () => type(req("city"), "Beirut") }),
  fieldTest("request hospital", {
    before: () => { openRequest(); type(req("city"), "Beirut"); },
    line: "error-req-hospital", mark: () => req("hospital"), message: t("errHospitalRequired"), fix: () => type(req("hospital"), "Cedar Demo Hospital"),
  }),
  fieldTest("request urgency", { before: toDeadline, line: "error-req-urgency", mark: () => req("urgency"), message: t("errUrgencyRequired"), fix: () => type(req("urgency"), "low") }),
  fieldTest("request deadline date", {
    before: toDeadline, line: "error-req-deadlineDate", mark: () => $("req-date"), message: t("errDeadlineDateRequired"), fix: () => typeDate("req-date", dayFromNow(2)),
  }),
  fieldTest("request deadline time", {
    before: toDeadline, line: "error-req-deadlineTime", mark: () => req("deadlineTime"), message: t("errDeadlineTimeRequired"), fix: () => type(req("deadlineTime"), "12:30"),
  }),
  ["Inline: a deadline in the past shows under the date after leaving the time", () => withForms(async () => {
    toDeadline();
    typeDate("req-date", dayFromNow(-1));
    await leave($("req-date"));
    type(req("deadlineTime"), "12:30");
    await leave(req("deadlineTime"));
    return shows("error-req-deadlineDate", $("req-date-month"), t("errDeadlinePast"));
  })],

  // --- How it behaves ---
  ["Inline: typing never brings up a new message", () => withForms(() => {
    type(reg("firstName"), "S");
    return isClean("error-firstName", reg("firstName"));
  })],
  ["Inline: the message changes while typing (required, then too short, then gone)", () => withForms(async () => {
    await leave(reg("firstName"));
    type(reg("firstName"), "S");
    const short = shows("error-firstName", reg("firstName"), t("errNameLength", { min: 2, max: 40 }));
    type(reg("firstName"), "Sam Smith");
    return short && isClean("error-firstName", reg("firstName"));
  })],
  ["Inline: leaving one field says nothing about the others", () => withForms(async () => {
    await leave(reg("firstName"));
    return isClean("error-city", reg("city")) && isClean("error-role", $("role-field"));
  })],
  ["Inline: moving from day to month does not check the date yet", () => withForms(async () => {
    toDeadline();
    await leave($("req-date"), $("req-date-month"));
    return isClean("error-req-deadlineDate", $("req-date"));
  })],
  ["Inline: Back, Leave and Close bring up no new messages", () => withForms(async () => {
    openRequest();
    await leave(req("bloodType"), $("request-leave"));
    await leave(reg("firstName"), $("register-toggle"));
    toDeadline();
    await leave(req("urgency"), $("request-form").querySelector("[data-step-back]"));
    return isClean("error-req-bloodType", req("bloodType")) && isClean("error-firstName", reg("firstName")) && isClean("error-req-urgency", req("urgency"));
  })],
  ["Inline: a message waits until the mouse button is up (so the click still lands)", () => withForms(async () => {
    document.body.dispatchEvent(new PointerEvent("pointerdown", { bubbles: true }));
    await leave(reg("firstName"));
    const waited = $("error-firstName").textContent === "";
    document.body.dispatchEvent(new PointerEvent("pointerup", { bubbles: true }));
    await tick();
    return waited && $("error-firstName").textContent !== "";
  })],
  ["Inline: the name keeps its hint linked next to the message",
    () => withForms(() => reg("firstName").getAttribute("aria-describedby") === "hint-first-name error-firstName")],
  ["Inline: a problem has a word label, an icon and its own colour; a hint does not", () => withForms(async () => {
    await leave(reg("firstName"));
    const line = $("error-firstName");
    const hint = $("hint-first-name");
    return line.querySelector("strong").textContent === "Problem:" && hint.querySelector("strong") === null &&
      getComputedStyle(line).color !== getComputedStyle(hint).color &&
      getComputedStyle(line, "::before").content !== "none" && getComputedStyle(hint, "::before").content === "none";
  })],
];

export const runTests = () => runAll(tests);
