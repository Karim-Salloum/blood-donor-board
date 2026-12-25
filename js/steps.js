// Which steps each form has, which fields belong to each step, and where Next
// and Back lead. Pure functions only: nothing here touches the page or storage,
// so tests.html can test it.
//
// `errorFields` is always a list of the field names that have a problem right
// now. The rules that decide this live elsewhere (validation.js, requests.js
// and eligibility.js).

const PROFILE = ["role", "firstName", "bloodType", "city"];
const CONTACT = ["contactMethod", "contactValue"];

// parts: the blocks of the form shown on that step (data-part in index.html).
// "selfCheck" as a field stands for all the self-check questions together.
export const FLOWS = {
  donor: [
    { id: "basics", parts: ["profile", "contact"], fields: [...PROFILE, ...CONTACT] },
    { id: "eligibility", parts: ["selfCheck"], fields: ["selfCheck"] },
    { id: "review", parts: ["review"], fields: [] },
  ],
  requester: [
    { id: "basics", parts: ["profile"], fields: PROFILE },
    { id: "contact", parts: ["contact"], fields: CONTACT },
    { id: "review", parts: ["review"], fields: [] },
  ],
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

// { id, parts, fields, number, total, isFirst, isLast }. An unknown step counts as the first one.
export function stepInfo(flow, stepId) {
  const steps = stepsFor(flow);
  const index = stepId ? Math.max(0, steps.findIndex((step) => step.id === stepId)) : 0;
  return { ...steps[index], number: index + 1, total: steps.length, isFirst: index === 0, isLast: index === steps.length - 1 };
}

// The step after this one, or the same step while one of its own fields has a
// problem (or when there is nowhere to go).
export function nextStep(flow, stepId, errorFields = []) {
  const { id, fields, number } = stepInfo(flow, stepId);
  if (fields.some((field) => errorFields.includes(field))) {
    return id;
  }
  return stepsFor(flow)[number]?.id ?? id;
}

// Going back is always allowed, also with problems on the page.
export function previousStep(flow, stepId) {
  const { id, number } = stepInfo(flow, stepId);
  return stepsFor(flow)[number - 2]?.id ?? id;
}

// The earliest step with a problem, or null when the whole form is fine.
export function firstProblemStep(flow, errorFields) {
  return stepsFor(flow).find((step) => step.fields.some((field) => errorFields.includes(field)))?.id ?? null;
}
