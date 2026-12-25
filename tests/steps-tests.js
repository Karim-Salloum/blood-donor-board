// Automatic tests for the step logic (js/steps.js): which steps each form has
// and where Next and Back lead. Pure functions only.

import { FLOWS, checkSteps, stepsFor, groupsFor, firstStep, stepInfo, nextStep, previousStep, firstProblemStep } from "../js/steps.js";
import { eligibilityRules } from "../js/eligibility-rules.js";
import { validateRegistration } from "../js/validation.js";
import { validateAnswers } from "../js/eligibility.js";
import { validateRequest } from "../js/requests.js";
import { t } from "../js/i18n.js";

const ids = (flow) => stepsFor(flow).map((step) => step.id).join();
const bar = (flow) => groupsFor(flow).join();
const questions = eligibilityRules.questions.map((question) => question.id);
const lastQuestion = questions.at(-1);
const allFields = (flow) => FLOWS[flow].flatMap((step) => step.fields);
const timesListed = (flow, field) => allFields(flow).filter((name) => name === field).length;

const tests = [
  ["Steps: a donor has profile basics, eligibility, review", () => bar("donor") === "basics,eligibility,review"],
  ["Steps: a recipient has profile basics, contact, review", () => ids("requester") === "basics,contact,review" && bar("requester") === ids("requester")],
  ["Steps: a request has place, deadline, review and post", () => ids("request") === "place,deadline,reviewPost"],
  ["Steps: before a role is chosen only the first of 3 steps is known", () => groupsFor("").length === 3 && ids("") === "basics,,"],
  ["Steps: a flow named like an object property is not a flow", () => ids("constructor") === ids("")],
  ["Steps: every form starts at its first step", () => firstStep("donor") === "basics" && firstStep("request") === "place" && firstStep("") === "basics"],
  ["Steps: the second step is number 2 of 3, not first and not last",
    () => { const info = stepInfo("donor", questions[0]); return info.number === 2 && info.total === 3 && !info.isFirst && !info.isLast; }],
  ["Steps: an unknown step counts as the first one", () => stepInfo("donor", "contact").id === "basics" && stepInfo("donor", undefined).number === 1],
  ["Steps: Next walks a donor to the review", () => nextStep("donor", "basics") === questions[0] && nextStep("donor", lastQuestion) === "checkReview" && nextStep("donor", "checkReview") === "review"],
  ["Steps: Next walks a recipient to the review", () => nextStep("requester", "basics") === "contact" && nextStep("requester", "contact") === "review"],
  ["Steps: Next stays when the step's own field has a problem", () => nextStep("donor", "basics", ["city"]) === "basics"],
  ["Steps: Next ignores a problem on a later step", () => nextStep("requester", "basics", ["contactValue"]) === "contact"],
  ["Steps: a donor's contact is part of step 1, so a problem there does stop", () => nextStep("donor", "basics", ["contactValue"]) === "basics"],
  ["Steps: an unanswered question stops a donor", () => nextStep("donor", "weight", ["weight"]) === "weight"],
  ["Steps: Next stays on the last step", () => nextStep("donor", "review") === "review"],
  ["Steps: Next without a role stays on step 1, even with no problems listed", () => nextStep("", "basics") === "basics"],
  ["Steps: Back walks to the start and stays there",
    () => previousStep("donor", "review") === "checkReview" && previousStep("donor", "checkReview") === lastQuestion && previousStep("donor", questions[0]) === "basics" && previousStep("donor", "basics") === "basics"],
  ["Steps: the earliest step with a problem is found",
    () => firstProblemStep("request", ["deadlineDate", "city"]) === "place" && firstProblemStep("request", ["deadlineDate"]) === "deadline"],
  ["Steps: no problems means no step to go back to", () => firstProblemStep("donor", []) === null],
  ["Steps: every registration rule belongs to exactly one step, for both roles", () => {
    const rules = new Set([
      ...Object.keys(validateRegistration({}).errors),
      ...Object.keys(validateRegistration({ contactMethod: "phone" }).errors),
    ]);
    return rules.size === 6 && ["donor", "requester"].every((flow) => [...rules].every((field) => timesListed(flow, field) === 1));
  }],
  ["Steps: every request rule belongs to exactly one step",
    () => Object.keys(validateRequest({}).errors).every((field) => timesListed("request", field) === 1)],
  ["Steps: every step has a name in i18n.js (a question is its own heading)",
    () => Object.values(FLOWS).flat().filter((step) => !step.question).every(({ id }) => t(`step_${id}`) !== `step_${id}`)],
  ["Steps: every piece of the progress bar has a name in i18n.js",
    () => Object.keys(FLOWS).flatMap(groupsFor).every((name) => t(`step_${name}`) !== `step_${name}`)],

  // --- The self-check: one screen per question ---
  ["Questions: one screen for each question in the rules file, in its order, then the answers",
    () => checkSteps().map((step) => step.id).join() === [...questions, "checkReview"].join()],
  ["Questions: counted 1 to the number in the rules file, the review not included",
    () => checkSteps().filter((step) => step.question).every((step, index) => step.question === index + 1 && step.questions === questions.length)],
  ["Questions: a question added to the rules file is counted by itself", () => {
    const steps = checkSteps([...eligibilityRules.questions, { id: "extra", type: "yesNo" }]);
    return steps.length === questions.length + 2 && steps[0].questions === questions.length + 1;
  }],
  ["Questions: a month belongs to its question's screen, and has no number of its own", () =>
    checkSteps().filter((step) => step.fields.length === 2).map((step) => step.fields.join("+")).join() === "tattoo+tattooMonth,recentEvent+recentEventMonth"],
  ["Questions: a missing month keeps the visitor on the question", () => nextStep("retake", "tattoo", ["tattooMonth"]) === "tattoo"],
  ["Questions: every self-check rule belongs to exactly one screen, in both forms", () => {
    const rules = Object.keys(validateAnswers({ tattoo: "yes", recentEvent: "yes", lastDonation: "x" }));
    return rules.length === 8 && ["donor", "retake"].every((flow) => rules.every((field) => timesListed(flow, field) === 1));
  }],
  ["Questions: all of them are step 2 of 3 for a donor", () => questions.every((id) => { const { number, total } = stepInfo("donor", id); return number === 2 && total === 3; })],
  ["Questions: the retake starts at the first and ends with the answers",
    () => firstStep("retake") === questions[0] && stepInfo("retake", "checkReview").isLast && previousStep("retake", questions[0]) === questions[0]],
];

export function runTests() {
  return tests.map(([name, test]) => {
    let passed = false;
    try {
      passed = test() === true;
    } catch (error) {
      console.error(`Test crashed: ${name}`, error);
    }
    return { name, passed };
  });
}
