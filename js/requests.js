// Blood requests: the allowed values, the form's rules, and which board column
// a request goes in. Pure functions only (no page or storage code), so
// tests.html can test them.
//
// A request holds only: blood type, a FAKE hospital from a fixed list, city,
// urgency, deadline and who posted it. There is deliberately no field for a
// patient name or any medical detail.

import { BLOOD_TYPES } from "./matching.js";
import { CITIES } from "./validation.js";
import { parseDay, isRealDay } from "./eligibility.js";

// Clearly fake hospitals, chosen from a list so nobody can type a real one.
// Each hospital belongs to one city (1 to 3 per city), and a request's hospital
// must be one of the hospitals in the request's city. These must stay the same
// cities as CITIES in validation.js (tests.html checks this).
export const HOSPITALS_BY_CITY = {
  Beirut: ["Cedar Demo Hospital", "Harbor Demo Clinic", "Sunrise Demo Medical Center"],
  Tripoli: ["North Example Medical Center", "Qadisha Demo Hospital"],
  Saida: ["Citrus Grove Demo Hospital", "Old Port Example Clinic"],
  Tyre: ["Coastal Example Hospital"],
  Zahle: ["Bekaa Valley Demo Hospital", "Vineyard Example Clinic"],
  Jounieh: ["Bay View Demo Hospital", "Hillside Example Medical Center"],
};

// Every fake hospital, in one list.
export const HOSPITALS = Object.values(HOSPITALS_BY_CITY).flat();

// The hospitals in one city (an empty list for anything that isn't a city on the list).
export function hospitalsIn(city) {
  return Object.hasOwn(HOSPITALS_BY_CITY, city) ? HOSPITALS_BY_CITY[city] : [];
}

// From least to most urgent (the board shows the most urgent first).
export const URGENCIES = ["low", "medium", "high", "critical"];

export const DEADLINE_MAX_DAYS = 30;
const DAY_MS = 24 * 60 * 60 * 1000;
const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;

function error(key, values = {}) {
  return { key, values };
}

// The blood type a request is for. Unless it is for someone else, that is always the
// recipient's own type, whatever the list says.
export function requestBloodType({ ownType, forSomeoneElse, chosen }) {
  return forSomeoneElse ? chosen : ownType;
}

// Did the visitor fill in anything? The own blood type is there by itself, so it
// doesn't count. `fields` are the typed values, as for validateRequest().
export function hasDraft({ bloodType, ...others }, forSomeoneElse) {
  return forSomeoneElse || Object.values(others).some((value) => value !== "");
}

// Checks the request form. `input` has the typed values (all strings):
//   { bloodType, hospital, city, urgency, deadlineDate: "dd/mm/yyyy", deadlineTime: "HH:MM" }
// Returns { ok, errors, values } like validateRegistration(). The deadline is
// saved as a UTC text (ISO), e.g. "2026-12-25T12:30:00.000Z".
export function validateRequest(input, now = new Date()) {
  const errors = {};
  const bloodType = String(input.bloodType ?? "");
  const hospital = String(input.hospital ?? "");
  const city = String(input.city ?? "");
  const urgency = String(input.urgency ?? "");
  const dateText = String(input.deadlineDate ?? "").trim();
  const time = String(input.deadlineTime ?? "").trim();

  if (!BLOOD_TYPES.includes(bloodType)) {
    errors.bloodType = error("errBloodTypeRequired");
  }
  if (!CITIES.includes(city)) {
    errors.city = error("errCityRequired");
  }
  // The hospital must be one of the hospitals in the chosen city.
  if (!HOSPITALS.includes(hospital)) {
    errors.hospital = error("errHospitalRequired");
  } else if (CITIES.includes(city) && !hospitalsIn(city).includes(hospital)) {
    errors.hospital = error("errHospitalCity", { city });
  }
  if (!URGENCIES.includes(urgency)) {
    errors.urgency = error("errUrgencyRequired");
  }

  // Deadline: a real date and a real time, in the future, at most 30 days away.
  const day = parseDay(dateText);
  if (dateText === "") {
    errors.deadlineDate = error("errDeadlineDateRequired");
  } else if (!isRealDay(day)) {
    errors.deadlineDate = error("errDeadlineDateInvalid");
  }
  if (time === "") {
    errors.deadlineTime = error("errDeadlineTimeRequired");
  } else if (!TIME.test(time)) {
    errors.deadlineTime = error("errDeadlineTimeInvalid");
  }

  let deadline = "";
  if (!errors.deadlineDate && !errors.deadlineTime) {
    const [year, month, date] = day.split("-").map(Number);
    const [hours, minutes] = time.split(":").map(Number);
    const moment = new Date(year, month - 1, date, hours, minutes);
    if (moment <= now) {
      errors.deadlineDate = error("errDeadlinePast");
    } else if (moment > new Date(now.getTime() + DEADLINE_MAX_DAYS * DAY_MS)) {
      errors.deadlineDate = error("errDeadlineTooFar", { days: DEADLINE_MAX_DAYS });
    } else {
      deadline = moment.toISOString();
    }
  }

  return {
    ok: Object.keys(errors).length === 0,
    errors,
    values: { bloodType, hospital, city, urgency, deadline },
  };
}

// Turns checked values into a request (without an id: the store adds that).
export function buildRequest(values, requesterId, now = new Date()) {
  return {
    requesterId,
    bloodType: values.bloodType,
    hospital: values.hospital,
    city: values.city,
    urgency: values.urgency,
    deadline: values.deadline,
    createdAt: now.toISOString(),
  };
}

// Requests for positive blood types go in one column, negative in the other.
export function columnFor(bloodType) {
  return bloodType.endsWith("+") ? "positive" : "negative";
}

// Most urgent first, then the soonest deadline. Returns a new list.
export function sortRequests(requests) {
  return [...requests].sort(
    (a, b) => URGENCIES.indexOf(b.urgency) - URGENCIES.indexOf(a.urgency) || a.deadline.localeCompare(b.deadline),
  );
}

// Only the recipient who posted a request may cancel it. Donors, other
// recipients and nobody-viewed may not.
export function canCancel(request, user) {
  return user?.role === "requester" && request?.requesterId === user.id;
}

// --- Auto-expiry (step 9) ---
// "now" is always passed in, so tests can use fixed dates. Nothing here reads
// the clock or runs a timer: the page decides when to ask.

export const EXPIRY_CHECK_SECONDS = 60;

// True once the deadline has been reached (exactly at the deadline counts).
// A deadline that isn't a readable date never expires here: the saved-data
// check refuses such data before it gets this far.
export function isExpired(request, now) {
  return Date.parse(request?.deadline) <= now.getTime();
}

// Every request expires at its deadline, accepted or not (decision for step 11:
// contact details should not outlive the need). The acceptance goes with it.
export function canExpire(request, now) {
  return isExpired(request, now);
}

// The data without its expired requests AND without their acceptances. Returns
// a new object: the data passed in is not changed. Users are not touched.
export function withoutExpired(data, now) {
  const expiredIds = new Set(data.requests.filter((request) => canExpire(request, now)).map((request) => request.id));
  return {
    ...data,
    requests: data.requests.filter((request) => !expiredIds.has(request.id)),
    acceptances: data.acceptances.filter((acceptance) => !expiredIds.has(acceptance.requestId)),
  };
}

// Asks `remove` (which drops expired requests and says how many it dropped) and
// calls `onExpired` ONLY if something was dropped. The 60-second check uses
// this, so it never redraws the page (and never wipes a form being typed in or
// an open question box) when nothing expired.
export function checkExpiry(remove, onExpired, now = new Date()) {
  const removed = remove(now);
  if (removed > 0) {
    onExpired(removed);
  }
  return removed;
}

// The data without one request and without any acceptances linked to it.
// Returns a new object: the data passed in is not changed.
export function withoutRequest(data, requestId) {
  return {
    ...data,
    requests: data.requests.filter((request) => request.id !== requestId),
    acceptances: data.acceptances.filter((acceptance) => acceptance.requestId !== requestId),
  };
}
