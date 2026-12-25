// Which steps each form has, which fields belong to each step, and where Next
// and Back lead. Pure functions only: nothing here touches the page or storage,
// so tests.html can test it.
//
// `errorFields` is always a list of the field names that have a problem right
// now. The rules that decide this live elsewhere (validation.js, requests.js
// and eligibility.js).

import { eligibilityRules } from "./eligibility-rules.js";

const PROFILE = ["role", "firstName", "bloodType", "city"];
const CONTACT = ["contactMethod", "contactValue"];

// The self-check: one screen for each question in the rules file, in its order,
// then a review of the answers. No question is ever skipped. A month that is only
// asked after "Yes" belongs to its question's screen and is not counted.
// `group` is the piece of the progress bar these screens share.
export function checkSteps(questions = eligibilityRules.questions) {
  return [
    ...questions.map(({ id, type, result }, index) => ({
      id, group: "eligibility", parts: ["selfCheck"],
      fields: type !== "date" && result === "wait" ? [id, `${id}Month`] : [id],
      question: index + 1, questions: questions.length,
    })),
    { id: "checkReview", group: "eligibility", parts: ["checkReview"], fields: [] },
  ];
}

// parts: the blocks of the form shown on that step (data-part in index.html).
export const FLOWS = {
  donor: [
    { id: "basics", parts: ["profile", "contact"], fields: [...PROFILE, ...CONTACT] },
    ...checkSteps(),
    { id: "review", parts: ["review"], fields: [] },
  ],
  requester: [
    { id: "basics", parts: ["profile"], fields: PROFILE },
    { id: "contact", parts: ["contact"], fields: CONTACT },
    { id: "review", parts: ["review"], fields: [] },
  ],
  retake: checkSteps(),
  request: [
    { id: "place", parts: ["place"], fields: ["bloodType", "city", "hospital"] },
    { id: "deadline", parts: ["deadline"], fields: ["urgency", "deadlineDate", "deadlineTime"] },
    { id: "reviewPost", parts: ["review"], fields: [] },
  ],
};

// Before a role is chosen only the first step is known. Both roles have 3 steps.
// The blood type box is still hidden then, so it is not checked yet.
const UNDECIDED = [
  { id: "basics", parts: ["profile"], fields: ["role", "firstName", "city"] },
  { id: null, parts: [], fields: [] },
  { id: null, parts: [], fields: [] },
];

export function stepsFor(flow) {
  return Object.hasOwn(FLOWS, flow) ? FLOWS[flow] : UNDECIDED;
}

export function firstStep(flow) {
  return stepsFor(flow)[0].id;
}

// The pieces of the progress bar: screens of one group count as one step.
export function groupsFor(flow) {
  const names = stepsFor(flow).map((step) => step.group ?? step.id);
  return names.filter((name, index) => name === null || name !== names[index - 1]);
}

// { id, group, parts, fields, index, number, total, isFirst, isLast }, and for a
// self-check question also { question, questions }. `number` and `total` count the
// pieces of the progress bar. An unknown step counts as the first one.
export function stepInfo(flow, stepId) {
  const steps = stepsFor(flow);
  const index = stepId ? Math.max(0, steps.findIndex((step) => step.id === stepId)) : 0;
  const step = steps[index];
  const groups = groupsFor(flow);
  const group = step.group ?? step.id;
  return { ...step, group, index, number: groups.indexOf(group) + 1, total: groups.length, isFirst: index === 0, isLast: index === steps.length - 1 };
}

// The step after this one, or the same step while one of its own fields has a
// problem (or when there is nowhere to go).
export function nextStep(flow, stepId, errorFields = []) {
  const { id, fields, index } = stepInfo(flow, stepId);
  if (fields.some((field) => errorFields.includes(field))) {
    return id;
  }
  return stepsFor(flow)[index + 1]?.id ?? id;
}

// Going back is always allowed, also with problems on the page.
export function previousStep(flow, stepId) {
  const { id, index } = stepInfo(flow, stepId);
  return stepsFor(flow)[index - 1]?.id ?? id;
}

// The earliest step with a problem, or null when the whole form is fine.
export function firstProblemStep(flow, errorFields) {
  return stepsFor(flow).find((step) => step.fields.some((field) => errorFields.includes(field)))?.id ?? null;
}
