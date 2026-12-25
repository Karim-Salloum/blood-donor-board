// Automatic tests for the self-check with one question per screen, inside the
// registration form and in "Retake the self-check" (js/retake-form.js). They use
// the real forms from index.html with a pretend "save" (see form-fixture.js).

import { t } from "../js/i18n.js";
import { eligibilityRules } from "../js/eligibility-rules.js";
import { setUpRetakeForm } from "../js/retake-form.js";
import {
  $, DONOR, SAFE, answerCheck, back, choose, dayFromNow, fillProfile, finishCheck, goToQuestion, loadIndexPage, next, runAll, titleOf, type, typeDate, withForms,
} from "./form-fixture.js";

const REG = "register-form";
const RET = "retake-form";
const QUESTIONS = eligibilityRules.questions;
const NOTICE = eligibilityRules.bloodBankNotice;
const submit = (form = REG) => $(form).querySelector("[data-step-submit]");
const looksOff = (form = REG) => submit(form).getAttribute("aria-disabled") === "true";
const visible = (element) => element.closest("[hidden]") === null;
const shownQuestions = (form = REG) => [...$(form).querySelectorAll(".question")].filter(visible);
const answers = (form = REG) => $(form).querySelector(".answer-review");
const editButton = (form, text) => [...answers(form).querySelectorAll("button")].find((item) => item.getAttribute("aria-label") === t("editAria", { step: text }));
const toCheck = () => { fillProfile(DONOR); next(); };
const toQuestion = (id) => { toCheck(); goToQuestion(id); };
const toAnswers = (changes = {}) => {
  toCheck();
  answerCheck({ ...SAFE, ...changes });
  QUESTIONS.forEach(() => next());
};
const pickMonth = (id) => { const month = $(id); type(month, month.options[1].value); return month.options[1].textContent; };

// The retake form on its own, open at the first question.
async function withRetake(test) {
  const page = await loadIndexPage();
  const section = document.importNode(page.getElementById(RET).closest("section"), true);
  section.hidden = false;
  document.body.append(section);
  try {
    const saved = [];
    const retake = setUpRetakeForm({ onSave: (result) => saved.push(result) });
    $("retake-button").click();
    return await test({ saved, retake });
  } finally {
    section.remove();
  }
}
const retakeTitle = () => $("retake-step-title").textContent;
const answerRetake = (values) => Object.entries(values).forEach(([name, value]) => choose(RET, name, value));

const tests = [
  // --- One question per screen ---
  ["Self-check: every screen shows exactly one question, its number and the notice", () => withForms(() => {
    toCheck();
    return QUESTIONS.every((question, index) => {
      const good = shownQuestions().length === 1 && $("register-step-count").textContent === `Step 2 of 3, question ${index + 1} of ${QUESTIONS.length}` &&
        $("register-self-check").textContent.includes(NOTICE) && document.activeElement === $("register-step-title");
      if (question.id in SAFE) {
        answerCheck({ [question.id]: SAFE[question.id] });
      }
      next();
      return good;
    });
  })],
  ["Self-check: the heading is the question and names the group of answers", () => withForms(() => {
    toQuestion("medication");
    const group = shownQuestions()[0].querySelector("fieldset");
    return titleOf() === "Do you currently take any regular medication?" && document.getElementById(group.getAttribute("aria-labelledby")).textContent === titleOf();
  })],
  ["Self-check: every answer is at least 44 px tall", () => withForms(() => {
    toCheck();
    return [...shownQuestions()[0].querySelectorAll(".choice")].every((choice) => choice.getBoundingClientRect().height >= 44);
  })],
  ["Self-check: 'Under 18' doesn't skip the other questions", () => withForms(() => {
    toCheck();
    answerCheck({ age: "under" });
    next();
    return $("register-step-count").textContent.endsWith("question 2 of 8");
  })],

  // --- Next ---
  ["Self-check: Next looks switched off until there is an answer", () => withForms(() => {
    toCheck();
    const before = looksOff();
    answerCheck({ age: "within" });
    return before && !looksOff();
  })],
  ["Self-check: pressing it too early says what is missing and moves to the answers", () => withForms(() => {
    toCheck();
    next();
    return titleOf() === "How old are you?" && $("reg-error-age").textContent.includes(eligibilityRules.messages.errAnswerRequired) && document.activeElement.name === "age";
  })],
  ["Self-check: after 'Yes', Next waits for the month, which is on the same screen", () => withForms(() => {
    toQuestion("tattoo");
    const hiddenFirst = !visible($("reg-tattoo-month"));
    answerCheck({ tattoo: "yes" });
    const waits = visible($("reg-tattoo-month")) && looksOff();
    pickMonth("reg-tattoo-month");
    return hiddenFirst && waits && !looksOff();
  })],
  ["Self-check: the last donation date is optional, and only a wrong date stops Next", () => withForms(() => {
    toQuestion("lastDonation");
    const empty = !looksOff();
    typeDate("reg-lastDonation", dayFromNow(5));
    const wrong = looksOff();
    typeDate("reg-lastDonation", dayFromNow(-100));
    return empty && wrong && !looksOff();
  })],
  ["Self-check: the other steps never have a switched-off Next", () => withForms(() => {
    const first = looksOff();
    toAnswers();
    const second = looksOff();
    next();
    return !first && !second && !looksOff();
  })],

  // --- The review of the answers ---
  ["Answers: every question and answer is listed, with the month and the empty date", () => withForms(() => {
    toCheck();
    answerCheck({ ...SAFE, age: "over", tattoo: "yes" });
    const month = pickMonth("reg-tattoo-month");
    QUESTIONS.forEach(() => next());
    const text = answers().textContent;
    return titleOf() === "Check your answers" && answers().querySelectorAll(".review-section").length === QUESTIONS.length &&
      ["Over 60", month, t("reviewNotGiven"), "Do you weigh at least 50 kg?", NOTICE].every((part) => text.includes(part));
  })],
  ["Answers: it gives no result and no advice yet", () => withForms(() => {
    toAnswers({ age: "under", medication: "yes" });
    return !/eligible|may donate|please ask|you are under/i.test(answers().textContent);
  })],
  ["Answers: Edit opens one question, and Next goes straight back", () => withForms(() => {
    toAnswers();
    editButton(REG, "Do you weigh at least 50 kg?").click();
    const opened = titleOf() === "Do you weigh at least 50 kg?" && submit().textContent === t("backToReviewButton");
    answerCheck({ weight: "no" });
    next();
    const card = answers().querySelectorAll(".review-section")[1].textContent;
    return opened && titleOf() === "Check your answers" && card.includes("No") && submit().textContent === t("nextButton");
  })],
  ["Answers: Edit can't return with a question left open (a month is missing)", () => withForms(() => {
    toAnswers();
    editButton(REG, "Have you had a tattoo, piercing or acupuncture in the last 12 months?").click();
    answerCheck({ tattoo: "yes" });
    next();
    const stays = titleOf().startsWith("Have you had a tattoo") && $("reg-error-tattooMonth").textContent !== "";
    pickMonth("reg-tattoo-month");
    next();
    return stays && titleOf() === "Check your answers";
  })],
  ["Answers: they are removed from the page on Back, on Next and when the form is closed", () => withForms((app) => {
    toAnswers();
    back();
    const afterBack = answers().textContent === "";
    next();
    const again = answers().textContent !== "";
    next();
    const afterNext = answers().textContent === "" && titleOf() === "Review";
    back();
    app.registered.push({}); // a profile exists, so the form can be closed
    app.register.show(false);
    return afterBack && again && afterNext && answers().textContent === "";
  })],
  ["Answers: walking through them saves nothing in the browser", () => withForms(() => {
    const stored = () => JSON.stringify([{ ...localStorage }, { ...sessionStorage }]);
    const before = stored();
    toAnswers({ longTermCondition: "yes" });
    return stored() === before;
  })],

  // --- Retake ---
  ["Retake: it opens at question 1 of 8 with the focus on it", () => withRetake(() =>
    visible($(RET)) && !visible($("retake-button")) && retakeTitle() === "How old are you?" &&
      $("retake-step-count").textContent === "Question 1 of 8" && document.activeElement === $("retake-step-title"))],
  ["Retake: questions, answers, then 'Save my result' passes on only the result", () => withRetake(({ saved }) => {
    answerRetake({ ...SAFE, medication: "yes" });
    QUESTIONS.forEach(() => next(RET));
    const review = retakeTitle() === "Check your answers" && submit(RET).textContent === t("saveCheckButton") && saved.length === 0;
    next(RET);
    return review && saved.length === 1 && saved[0].eligibility.outcome === "ask-blood-bank" &&
      Object.keys(saved[0]).sort().join() === "advice,eligibility,lastDonated,reasons" && !visible($(RET));
  })],
  ["Retake: 'Close without saving' works halfway, forgets the answers and gives the focus back", () => withRetake(({ saved }) => {
    answerRetake({ age: "under" });
    next(RET);
    $("retake-cancel").click();
    const closed = !visible($(RET)) && document.activeElement === $("retake-button") && $(RET).querySelectorAll("input:checked").length === 0;
    $("retake-button").click();
    return closed && saved.length === 0 && retakeTitle() === "How old are you?" && looksOff(RET);
  })],
  ["Retake: closing on the review removes the answers from the page", () => withRetake(({ retake }) => {
    answerRetake(SAFE);
    QUESTIONS.forEach(() => next(RET));
    const shown = answers(RET).textContent !== "";
    retake.close(); // as when another profile is viewed
    return shown && answers(RET).textContent === "";
  })],
  ["Retake: Back is hidden on the first question and keeps an earlier answer", () => withRetake(() => {
    const backButton = $(RET).querySelector("[data-step-back]");
    const hiddenFirst = backButton.hidden;
    answerRetake({ age: "over" });
    next(RET);
    back(RET);
    return hiddenFirst && retakeTitle() === "How old are you?" && $(RET).querySelector("input[name=age]:checked").value === "over";
  })],
];

export const runTests = () => runAll(tests);
