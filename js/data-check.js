// Checks the data read back from localStorage before the app uses it.
//
// Saved text can be damaged or edited by hand in dev tools, and the rest of
// the app assumes the data has the shape we saved. So every user is checked
// field by field against the allowed values, and anything unexpected makes the
// whole data count as bad (store.js then restores the seed data).
//
// It also acts as a privacy guard: a user may only have the fields listed
// below, and an eligibility may only hold the outcome, a wait-until date and
// `askBloodBank: true`. A saved "reason" or answer would be refused. The only reason
// that may be saved is a withdrawal's, from a fixed list, inside the recipient's notice.
//
// Pure functions only (no page or storage code), so tests.html can test them.

import { BLOOD_TYPES } from "./matching.js";
import { ROLES, CONTACT_METHODS, CITIES, LIMITS } from "./validation.js";
import { OUTCOMES } from "./eligibility.js";
import { hospitalsIn, URGENCIES } from "./requests.js";
import { WITHDRAW_REASONS } from "./acceptance.js";

const USER_FIELDS = [
  "id", "role", "firstName", "bloodType", "city", "contactMethod", "contactValue",
  "available", "eligibility", "lastDonated", "isSeed",
];
const ELIGIBILITY_FIELDS = ["outcome", "waitUntil", "askBloodBank"];
const REQUEST_FIELDS = ["id", "requesterId", "bloodType", "hospital", "city", "urgency", "deadline", "createdAt"];
const ACCEPTANCE_FIELDS = ["requestId", "donorId", "acceptedAt"];
const NOTICE_ID = /^n\d+$/;
const NOTICE_FIELDS = { // for each kind of notice
  cancelled: ["id", "donorId", "kind", "requesterName", "bloodType", "hospital", "city", "createdAt"],
  generic: ["id", "donorId", "kind", "createdAt"],
  withdrawn: ["id", "recipientId", "donorId", "kind", "bloodType", "hospital", "city", "reason", "createdAt"],
};
const DAY = /^\d{4}-\d{2}-\d{2}$/;
const USER_ID = /^u\d+$/;
const REQUEST_ID = /^r\d+$/;
const TIMESTAMP = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d{1,3})?Z$/;

const isObject = (value) => value !== null && typeof value === "object" && !Array.isArray(value);
const isText = (value, max) => typeof value === "string" && value.length >= 1 && value.length <= max;
const isDay = (value) => typeof value === "string" && DAY.test(value);
const isTimestamp = (value) => typeof value === "string" && TIMESTAMP.test(value) && !Number.isNaN(Date.parse(value));

// null (no self-check yet), or { outcome } plus, only where it belongs,
// `waitUntil` (a wait) and `askBloodBank: true` (a wait).
export function isValidEligibility(eligibility) {
  if (eligibility === null) {
    return true;
  }
  if (!isObject(eligibility) || !OUTCOMES.includes(eligibility.outcome)) {
    return false;
  }
  if (Object.keys(eligibility).some((field) => !ELIGIBILITY_FIELDS.includes(field))) {
    return false;
  }
  const isWait = eligibility.outcome === "wait";
  if (isWait !== ("waitUntil" in eligibility) || (isWait && !isDay(eligibility.waitUntil))) {
    return false;
  }
  return !("askBloodBank" in eligibility) || (isWait && eligibility.askBloodBank === true);
}

export function isValidUser(user) {
  if (!isObject(user) || Object.keys(user).some((field) => !USER_FIELDS.includes(field))) {
    return false;
  }
  return (
    typeof user.id === "string" && USER_ID.test(user.id) &&
    ROLES.includes(user.role) &&
    isText(user.firstName, LIMITS.nameMax) &&
    BLOOD_TYPES.includes(user.bloodType) &&
    CITIES.includes(user.city) &&
    CONTACT_METHODS.includes(user.contactMethod) &&
    isText(user.contactValue, LIMITS.emailMax) &&
    typeof user.available === "boolean" &&
    isValidEligibility(user.eligibility) &&
    (user.role === "donor" || user.eligibility === null) && // recipients have no self-check
    (user.lastDonated === "" || isDay(user.lastDonated)) &&
    (!("isSeed" in user) || user.isSeed === true)
  );
}

// A request has exactly these fields, with allowed values only. `recipientIds`
// are the ids of the recipients (role "requester") it may belong to.
export function isValidRequest(request, recipientIds = new Set()) {
  return (
    isObject(request) &&
    Object.keys(request).length === REQUEST_FIELDS.length &&
    Object.keys(request).every((field) => REQUEST_FIELDS.includes(field)) &&
    typeof request.id === "string" && REQUEST_ID.test(request.id) &&
    typeof request.requesterId === "string" && recipientIds.has(request.requesterId) &&
    BLOOD_TYPES.includes(request.bloodType) &&
    CITIES.includes(request.city) &&
    hospitalsIn(request.city).includes(request.hospital) && // a hospital in the request's own city
    URGENCIES.includes(request.urgency) &&
    isTimestamp(request.deadline) &&
    isTimestamp(request.createdAt)
  );
}

// An acceptance is { requestId, donorId, acceptedAt } and must point at a request
// and a donor that exist. So an acceptance left behind after its request was
// cancelled counts as damaged data.
export function isValidAcceptance(acceptance, requestIds = new Set(), donorIds = new Set()) {
  return (
    isObject(acceptance) &&
    Object.keys(acceptance).length === ACCEPTANCE_FIELDS.length &&
    Object.keys(acceptance).every((field) => ACCEPTANCE_FIELDS.includes(field)) &&
    typeof acceptance.requestId === "string" && requestIds.has(acceptance.requestId) &&
    typeof acceptance.donorId === "string" && donorIds.has(acceptance.donorId) &&
    isTimestamp(acceptance.acceptedAt)
  );
}

// A notice is exactly the fields of its kind (see notices.js) and must point at a
// donor that exists. A generic notice has no name and no request details. A withdrawn
// one must also point at a recipient that exists and have a reason from the fixed list.
export function isValidNotice(notice, donorIds = new Set(), recipientIds = new Set()) {
  if (!isObject(notice) || typeof notice.kind !== "string" || !Object.hasOwn(NOTICE_FIELDS, notice.kind)) {
    return false;
  }
  const fields = NOTICE_FIELDS[notice.kind];
  if (Object.keys(notice).length !== fields.length || !Object.keys(notice).every((field) => fields.includes(field))) {
    return false;
  }
  const basics =
    typeof notice.id === "string" && NOTICE_ID.test(notice.id) &&
    typeof notice.donorId === "string" && donorIds.has(notice.donorId) &&
    isTimestamp(notice.createdAt);
  if (notice.kind === "generic") {
    return basics;
  }
  const ownFields = notice.kind === "withdrawn"
    ? typeof notice.recipientId === "string" && recipientIds.has(notice.recipientId) && WITHDRAW_REASONS.includes(notice.reason)
    : isText(notice.requesterName, LIMITS.nameMax);
  return (
    basics &&
    ownFields &&
    BLOOD_TYPES.includes(notice.bloodType) &&
    CITIES.includes(notice.city) &&
    hospitalsIn(notice.city).includes(notice.hospital)
  );
}

// Users, requests, acceptances and notices are all checked in full.
export function isValidData(data) {
  if (!isObject(data) || !Array.isArray(data.users) || !Array.isArray(data.requests) || !Array.isArray(data.acceptances) || !Array.isArray(data.notices)) {
    return false;
  }
  const ids = new Set(data.users.map((user) => user?.id));
  const recipientIds = new Set(data.users.filter((user) => user?.role === "requester").map((user) => user.id));
  const requestIds = new Set(data.requests.map((request) => request?.id));
  const donorIds = new Set(data.users.filter((user) => user?.role === "donor").map((user) => user.id));
  const acceptedRequests = data.acceptances.map((acceptance) => acceptance?.requestId);
  return (
    data.users.every(isValidUser) &&
    ids.size === data.users.length && // no two users share an id
    data.requests.every((request) => isValidRequest(request, recipientIds)) &&
    requestIds.size === data.requests.length && // no two requests share an id
    data.acceptances.every((acceptance) => isValidAcceptance(acceptance, requestIds, donorIds)) &&
    new Set(acceptedRequests).size === acceptedRequests.length && // a request is accepted by one donor only
    data.notices.every((notice) => isValidNotice(notice, donorIds, recipientIds)) &&
    new Set(data.notices.map((notice) => notice?.id)).size === data.notices.length // no two notices share an id
  );
}

// Data saved by an older version of the app is upgraded instead of thrown away,
// so visitors keep their profiles and requests. Version 3 had no notices list:
// it gets an empty one. Version 4 had no withdrawal notices: only the number changes.
// Anything else is returned unchanged.
export function upgradeSavedData(data, version) {
  let result = data;
  if (isObject(result) && version >= 4 && result.version === 3 && !("notices" in result)) {
    result = { ...result, version: 4, notices: [] };
  }
  if (isObject(result) && version >= 5 && result.version === 4) {
    result = { ...result, version: 5 };
  }
  return result;
}

// Turns the saved text into data, or returns null if it is missing, not JSON,
// from another data version, or fails the checks above.
export function parseStoredData(text, version) {
  if (typeof text !== "string") {
    return null;
  }
  let data;
  try {
    data = JSON.parse(text);
  } catch {
    return null;
  }
  data = upgradeSavedData(data, version);
  return isObject(data) && data.version === version && isValidData(data) ? data : null;
}
