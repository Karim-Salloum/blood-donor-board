// Automatic tests for the step logic (js/steps.js): which steps each form has
// and where Next and Back lead. Pure functions only.

import { FLOWS, stepsFor, firstStep, stepInfo, nextStep, previousStep, firstProblemStep } from "../js/steps.js";
import { validateRegistration } from "../js/validation.js";
import { validateRequest } from "../js/requests.js";
import { t } from "../js/i18n.js";

const ids = (flow) => stepsFor(flow).map((step) => step.id).join();
const allFields = (flow) => FLOWS[flow].flatMap((step) => step.fields);
const timesListed = (flow, field) => allFields(flow).filter((name) => name === field).length;

const tests = [
  ["Steps: a donor has profile basics, eligibility, review", () => ids("donor") === "basics,eligibility,review"],
  ["Steps: a recipient has profile basics, contact, review", () => ids("requester") === "basics,contact,review"],
  ["Steps: a request has place, deadline, review and post", () => ids("request") === "place,deadline,reviewPost"],
  ["Steps: before a role is chosen only the first of 3 steps is known", () => stepsFor("").length === 3 && ids("") === "basics,,"],
  ["Steps: a flow named like an object property is not a flow", () => ids("constructor") === ids("")],
  ["Steps: every form starts at its first step", () => firstStep("donor") === "basics" && firstStep("request") === "place" && firstStep("") === "basics"],
  ["Steps: the second step is number 2 of 3, not first and not last",
    () => { const info = stepInfo("donor", "eligibility"); return info.number === 2 && info.total === 3 && !info.isFirst && !info.isLast; }],
  ["Steps: an unknown step counts as the first one", () => stepInfo("donor", "contact").id === "basics" && stepInfo("donor", undefined).number === 1],
  ["Steps: Next walks a donor to the review", () => nextStep("donor", "basics") === "eligibility" && nextStep("donor", "eligibility") === "review"],
  ["Steps: Next walks a recipient to the review", () => nextStep("requester", "basics") === "contact" && nextStep("requester", "contact") === "review"],
  ["Steps: Next stays when the step's own field has a problem", () => nextStep("donor", "basics", ["city"]) === "basics"],
  ["Steps: Next ignores a problem on a later step", () => nextStep("requester", "basics", ["contactValue"]) === "contact"],
  ["Steps: a donor's contact is part of step 1, so a problem there does stop", () => nextStep("donor", "basics", ["contactValue"]) === "basics"],
  ["Steps: an unanswered self-check stops a donor", () => nextStep("donor", "eligibility", ["selfCheck"]) === "eligibility"],
  ["Steps: Next stays on the last step", () => nextStep("donor", "review") === "review"],
  ["Steps: Next without a role stays on step 1, even with no problems listed", () => nextStep("", "basics") === "basics"],
  ["Steps: Back walks to the start and stays there",
    () => previousStep("donor", "review") === "eligibility" && previousStep("donor", "eligibility") === "basics" && previousStep("donor", "basics") === "basics"],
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
  ["Steps: every step has a name in i18n.js",
    () => Object.values(FLOWS).flat().every(({ id }) => t(`step_${id}`) !== `step_${id}`)],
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
