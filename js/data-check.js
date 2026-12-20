// Checks the data read back from localStorage before the app uses it.
//
// Saved text can be damaged or edited by hand in dev tools, and the rest of
// the app assumes the data has the shape we saved. So every user is checked
// field by field against the allowed values, and anything unexpected makes the
// whole data count as bad (store.js then restores the seed data).
//
// It also acts as a privacy guard: a user may only have the fields listed
// below, and an eligibility may only hold the outcome, a wait-until date and
// `askBloodBank: true`. A saved "reason" or answer would be refused.
//
// Pure functions only (no page or storage code), so tests.html can test them.

import { BLOOD_TYPES } from "./matching.js";
import { ROLES, CONTACT_METHODS, CITIES, LIMITS } from "./validation.js";
import { OUTCOMES } from "./eligibility.js";

const USER_FIELDS = [
  "id", "role", "firstName", "bloodType", "city", "contactMethod", "contactValue",
  "available", "eligibility", "lastDonated", "isSeed",
];
const ELIGIBILITY_FIELDS = ["outcome", "waitUntil", "askBloodBank"];
const DAY = /^\d{4}-\d{2}-\d{2}$/;
const USER_ID = /^u\d+$/;

const isObject = (value) => value !== null && typeof value === "object" && !Array.isArray(value);
const isText = (value, max) => typeof value === "string" && value.length >= 1 && value.length <= max;
const isDay = (value) => typeof value === "string" && DAY.test(value);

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

// Users are checked in full. Requests and acceptances are only checked to be
// lists of objects for now: their fields get checked when steps 8 and 11 add them.
export function isValidData(data) {
  if (!isObject(data) || !Array.isArray(data.users) || !Array.isArray(data.requests) || !Array.isArray(data.acceptances)) {
    return false;
  }
  const ids = new Set(data.users.map((user) => user?.id));
  return (
    data.users.every(isValidUser) &&
    ids.size === data.users.length && // no two users share an id
    data.requests.every(isObject) &&
    data.acceptances.every(isObject)
  );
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
  return isObject(data) && data.version === version && isValidData(data) ? data : null;
}
