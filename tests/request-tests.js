// Automatic tests for blood requests: the form rules (js/requests.js), the
// board's columns and cards (js/board.js) and the saved-request checks
// (js/data-check.js). "Now" is fixed. Nothing is saved: the board tests draw
// into temporary elements that are removed afterwards.

import {
  HOSPITALS, HOSPITALS_BY_CITY, hospitalsIn, URGENCIES, DEADLINE_MAX_DAYS, validateRequest, buildRequest, columnFor, sortRequests, requestBloodType, hasDraft,
} from "../js/requests.js";
import { CITIES } from "../js/validation.js";
import { createRequestCard, renderBoard } from "../js/board.js";
import { isValidRequest, isValidData } from "../js/data-check.js";
import { BLOOD_TYPES } from "../js/matching.js";
import { createSeedData } from "../js/seed.js";
import { t } from "../js/i18n.js";

const NOW = new Date(2026, 11, 20, 12, 0); // 20 December 2026, 12:00

const GOOD = {
  bloodType: "A+", hospital: "Cedar Demo Hospital", city: "Beirut", urgency: "high",
  deadlineDate: "25/12/2026", deadlineTime: "14:30",
};
const check = (changes = {}) => validateRequest({ ...GOOD, ...changes }, NOW);
const errorKey = (changes, field) => check(changes).errors[field]?.key;

// A saved request, and the ids of the recipients it may belong to.
const RECIPIENTS = new Set(["u7", "u8"]);
const savedRequest = (changes = {}) => ({ ...createSeedData().requests[0], ...changes });
const withoutField = (field) => {
  const request = savedRequest();
  delete request[field];
  return request;
};
function dataWith(change) {
  const data = createSeedData();
  data.version = 5;
  for (const user of data.users) {
    user.isSeed = true;
  }
  change(data);
  return data;
}

// Draws into temporary lists on the page, then removes them.
function withBoardElements(run) {
  const created = [];
  for (const column of ["positive", "negative"]) {
    const list = Object.assign(document.createElement("ul"), { id: `board-${column}` });
    const empty = Object.assign(document.createElement("p"), { id: `board-${column}-empty` });
    document.body.append(list, empty);
    created.push(list, empty);
  }
  try {
    return run();
  } finally {
    created.forEach((element) => element.remove());
  }
}

const request = (id, bloodType, urgency, deadline) => ({ ...savedRequest(), id, bloodType, urgency, deadline });

export const tests = [
  // --- The form ---
  ["Request form: a complete request is accepted", () => check().ok === true],
  ["Request form: the deadline is saved as a UTC timestamp", () => check().values.deadline === new Date(2026, 11, 25, 14, 30).toISOString()],
  ["Request form: all 8 blood types are accepted", () => BLOOD_TYPES.every((bloodType) => check({ bloodType }).ok)],
  ["Request form: all 4 urgencies are accepted", () => URGENCIES.every((urgency) => check({ urgency }).ok)],
  ["Request form: every hospital is accepted in its own city",
    () => Object.entries(HOSPITALS_BY_CITY).every(([city, names]) => names.every((hospital) => check({ city, hospital }).ok))],
  ["Request form: the hospital list is only clearly fake names", () => HOSPITALS.length >= 6 && HOSPITALS.every((name) => /Demo|Example/.test(name))],

  // --- Hospitals belong to cities ---
  ["Hospitals: there is a list of hospitals for exactly the cities in the registration form",
    () => Object.keys(HOSPITALS_BY_CITY).join() === CITIES.join()],
  ["Hospitals: every city has between 1 and 3 hospitals",
    () => Object.values(HOSPITALS_BY_CITY).every((names) => names.length >= 1 && names.length <= 3)],
  ["Hospitals: no hospital belongs to two cities", () => new Set(HOSPITALS).size === HOSPITALS.length],
  ["Hospitals: hospitalsIn() gives a city's own hospitals", () => hospitalsIn("Tripoli").join() === HOSPITALS_BY_CITY.Tripoli.join()],
  ["Hospitals: hospitalsIn() gives nothing for an unknown city or an object property name",
    () => hospitalsIn("Atlantis").length === 0 && hospitalsIn("").length === 0 && hospitalsIn("constructor").length === 0 &&
      hospitalsIn("__proto__").length === 0 && hospitalsIn(undefined).length === 0],
  ["Hospitals: a hospital from another city is refused, with a message naming the city",
    () => { const error = check({ city: "Tripoli", hospital: "Cedar Demo Hospital" }).errors.hospital; return error?.key === "errHospitalCity" && error.values.city === "Tripoli"; }],
  ["Hospitals: the message for a hospital in the wrong city exists",
    () => t("errHospitalCity", { city: "Tripoli" }) === "That hospital is not in Tripoli. Please choose a hospital in the city you selected."],
  ["Hospitals: a hospital with no city chosen asks for the city, not a second hospital error",
    () => { const result = check({ city: "" }); return result.errors.city?.key === "errCityRequired" && !("hospital" in result.errors); }],
  ["Hospitals: the form text for 'choose a city first' exists", () => t("hospitalNeedsCity") === "Choose a city first"],
  ["Request form: urgencies run from low to critical", () => URGENCIES.join() === "low,medium,high,critical"],

  ["Request form: no blood type is refused", () => errorKey({ bloodType: "" }, "bloodType") === "errBloodTypeRequired"],
  ["Request form: a blood type that doesn't exist is refused", () => check({ bloodType: "C+" }).ok === false],
  ["Request form: no hospital is refused", () => errorKey({ hospital: "" }, "hospital") === "errHospitalRequired"],
  ["Request form: a typed-in hospital that is not on the list is refused", () => errorKey({ hospital: "Real City Hospital" }, "hospital") === "errHospitalRequired"],
  ["Request form: a city that is not on the list is refused", () => errorKey({ city: "Atlantis" }, "city") === "errCityRequired"],
  ["Request form: no urgency is refused", () => errorKey({ urgency: "" }, "urgency") === "errUrgencyRequired"],
  ["Request form: an urgency that doesn't exist is refused", () => check({ urgency: "extreme" }).ok === false],
  ["Request form: an empty form shows an error for every field", () => Object.keys(validateRequest({}, NOW).errors).length === 6],

  ["Deadline: no date is refused", () => errorKey({ deadlineDate: "" }, "deadlineDate") === "errDeadlineDateRequired"],
  ["Deadline: a date that doesn't exist (31/02) is refused", () => errorKey({ deadlineDate: "31/02/2026" }, "deadlineDate") === "errDeadlineDateInvalid"],
  ["Deadline: text instead of a date is refused", () => errorKey({ deadlineDate: "soon" }, "deadlineDate") === "errDeadlineDateInvalid"],
  ["Deadline: a date typed without slashes (25122026) is accepted", () => check({ deadlineDate: "25122026" }).ok === true],
  ["Deadline: no time is refused", () => errorKey({ deadlineTime: "" }, "deadlineTime") === "errDeadlineTimeRequired"],
  ["Deadline: 25:00, 24:00 and 9:30 are refused as times",
    () => ["25:00", "24:00", "9:30", "12:60", "noon"].every((deadlineTime) => errorKey({ deadlineTime }, "deadlineTime") === "errDeadlineTimeInvalid")],
  ["Deadline: yesterday is refused", () => errorKey({ deadlineDate: "19/12/2026" }, "deadlineDate") === "errDeadlinePast"],
  ["Deadline: earlier today is refused", () => errorKey({ deadlineDate: "20/12/2026", deadlineTime: "11:59" }, "deadlineDate") === "errDeadlinePast"],
  ["Deadline: exactly now is refused", () => errorKey({ deadlineDate: "20/12/2026", deadlineTime: "12:00" }, "deadlineDate") === "errDeadlinePast"],
  ["Deadline: one minute from now is accepted", () => check({ deadlineDate: "20/12/2026", deadlineTime: "12:01" }).ok === true],
  ["Deadline: exactly 30 days from now is accepted", () => check({ deadlineDate: "19/01/2027", deadlineTime: "12:00" }).ok === true],
  ["Deadline: one minute past 30 days is refused", () => errorKey({ deadlineDate: "19/01/2027", deadlineTime: "12:01" }, "deadlineDate") === "errDeadlineTooFar"],
  ["Deadline: a year ahead is refused", () => errorKey({ deadlineDate: "20/12/2027" }, "deadlineDate") === "errDeadlineTooFar"],
  ["Deadline: the limit is 30 days", () => DEADLINE_MAX_DAYS === 30],
  ["Deadline: a refused deadline is never saved", () => check({ deadlineDate: "19/12/2026" }).values.deadline === ""],

  ["Privacy: the form's values hold only blood type, hospital, city, urgency and deadline",
    () => Object.keys(check({ patientName: "Real Person", diagnosis: "x" }).values).join() === "bloodType,hospital,city,urgency,deadline"],
  ["Privacy: a built request has exactly the planned fields and no id",
    () => Object.keys(buildRequest(check().values, "u7", NOW)).join() === "requesterId,bloodType,hospital,city,urgency,deadline,createdAt"],
  ["Request: it is saved with the recipient's id and the time it was posted",
    () => { const built = buildRequest(check().values, "u7", NOW); return built.requesterId === "u7" && built.createdAt === NOW.toISOString(); }],

  // --- Board columns and order ---
  ["Board: O+, A+, B+ and AB+ go in the positive column", () => ["O+", "A+", "B+", "AB+"].every((type) => columnFor(type) === "positive")],
  ["Board: O−, A−, B− and AB− go in the negative column", () => ["O-", "A-", "B-", "AB-"].every((type) => columnFor(type) === "negative")],
  ["Board: every blood type has a column", () => BLOOD_TYPES.every((type) => ["positive", "negative"].includes(columnFor(type)))],
  ["Board: the most urgent request comes first",
    () => sortRequests([request("r1", "A+", "low", "2026-12-21T10:00:00.000Z"), request("r2", "A+", "critical", "2026-12-29T10:00:00.000Z"), request("r3", "A+", "high", "2026-12-22T10:00:00.000Z")])
      .map((item) => item.id).join() === "r2,r3,r1"],
  ["Board: the same urgency is ordered by the soonest deadline",
    () => sortRequests([request("r1", "A+", "high", "2026-12-29T10:00:00.000Z"), request("r2", "A+", "high", "2026-12-21T10:00:00.000Z")])
      .map((item) => item.id).join() === "r2,r1"],
  ["Board: sorting does not change the original list",
    () => { const list = [request("r1", "A+", "low", "2026-12-21T10:00:00.000Z"), request("r2", "A+", "critical", "2026-12-21T10:00:00.000Z")]; sortRequests(list); return list[0].id === "r1"; }],
  ["Board: each request is drawn in its blood type's column, and empty columns show their message",
    () => withBoardElements(() => {
      renderBoard([request("r1", "A+", "high", "2026-12-21T10:00:00.000Z"), request("r2", "O+", "low", "2026-12-22T10:00:00.000Z"), request("r3", "O-", "low", "2026-12-22T10:00:00.000Z")]);
      const empty = (column) => document.getElementById(`board-${column}-empty`).hidden;
      return document.getElementById("board-positive").children.length === 2 &&
        document.getElementById("board-negative").children.length === 1 && empty("positive") && empty("negative");
    })],
  ["Board: with no requests, both columns show 'No requests yet.'",
    () => withBoardElements(() => {
      renderBoard([]);
      return !document.getElementById("board-positive-empty").hidden && !document.getElementById("board-negative-empty").hidden;
    })],
  ["Board: drawing again replaces the cards instead of adding more",
    () => withBoardElements(() => {
      renderBoard([request("r1", "A+", "high", "2026-12-21T10:00:00.000Z")]);
      renderBoard([request("r1", "A+", "high", "2026-12-21T10:00:00.000Z")]);
      return document.getElementById("board-positive").children.length === 1;
    })],

  // --- Cards: safe text, urgency in words ---
  ["Card: shows the blood type, hospital, city, deadline and urgency",
    () => { const text = createRequestCard(savedRequest()).textContent; return text.includes("A+") && text.includes("Cedar Demo Hospital") && text.includes("Beirut") && text.includes("Deadline:") && text.includes("Urgency: High"); }],
  ["Card: urgency is written in words for every level",
    () => URGENCIES.every((urgency) => createRequestCard(savedRequest({ urgency })).textContent.includes(`Urgency: ${t(`urgency_${urgency}`)}`))],
  ["Card: a negative blood type is shown with a real minus sign", () => createRequestCard(savedRequest({ bloodType: "O-" })).textContent.includes("O−")],
  ["Card: HTML in request text is shown as plain text, never run",
    () => {
      const card = createRequestCard(savedRequest({ hospital: "<img src=x onerror=alert(1)>", city: "<script>alert(1)</script><b>x</b>" }));
      return card.querySelector("img, script, b") === null && card.textContent.includes("<img src=x onerror=alert(1)>") && card.textContent.includes("<script>");
    }],
  ["Card: a strange urgency can't inject markup or a class",
    () => { const card = createRequestCard(savedRequest({ urgency: 'high"><b>x</b>' })); return card.querySelector("b") === null && card.querySelector(".badge-low") !== null; }],
  ["Card: shows no names and no contact details",
    () => { const text = createRequestCard(savedRequest()).textContent; return !text.includes("Sara") && !text.includes("@") && !text.includes("+961"); }],

  // --- Saved requests are checked when the page loads ---
  ["Saved requests: the fake seed requests are accepted", () => createSeedData().requests.every((item) => isValidRequest(item, RECIPIENTS))],
  ["Saved requests: a request the form just built is accepted",
    () => isValidRequest({ id: "r4", ...buildRequest(check().values, "u7", NOW) }, RECIPIENTS)],
  ["Saved requests: a hospital that is not on the list is refused", () => isValidRequest(savedRequest({ hospital: "St. Real Hospital" }), RECIPIENTS) === false],
  ["Saved requests: an unknown urgency is refused", () => isValidRequest(savedRequest({ urgency: "extreme" }), RECIPIENTS) === false],
  ["Saved requests: an unknown blood type is refused", () => isValidRequest(savedRequest({ bloodType: "Z" }), RECIPIENTS) === false],
  ["Saved requests: a city that is not on the list is refused", () => isValidRequest(savedRequest({ city: "Atlantis" }), RECIPIENTS) === false],
  ["Saved requests: a real hospital from another city is refused (Cedar Demo Hospital is in Beirut)",
    () => isValidRequest(savedRequest({ city: "Tripoli", hospital: "Cedar Demo Hospital" }), RECIPIENTS) === false],
  ["Saved requests: every hospital is accepted in its own city",
    () => Object.entries(HOSPITALS_BY_CITY).every(([city, names]) => names.every((hospital) => isValidRequest(savedRequest({ city, hospital }), RECIPIENTS)))],
  ["Saved requests: a city named like an object property is refused",
    () => ["constructor", "__proto__", "toString"].every((city) => isValidRequest(savedRequest({ city }), RECIPIENTS) === false)],
  ["Saved requests: a deadline that is not a timestamp is refused",
    () => ["tomorrow", 1767225600000, "2026-12-25", "2026-13-45T10:00:00.000Z"].every((deadline) => isValidRequest(savedRequest({ deadline }), RECIPIENTS) === false)],
  ["Saved requests: a created time that is not a timestamp is refused", () => isValidRequest(savedRequest({ createdAt: "now" }), RECIPIENTS) === false],
  ["Saved requests: every missing field is refused",
    () => ["id", "requesterId", "bloodType", "hospital", "city", "urgency", "deadline", "createdAt"].every((field) => isValidRequest(withoutField(field), RECIPIENTS) === false)],
  ["Saved requests: an extra field (like a patient name) is refused", () => isValidRequest(savedRequest({ patientName: "Real Person" }), RECIPIENTS) === false],
  ["Saved requests: a request from nobody is refused", () => isValidRequest(savedRequest({ requesterId: "u99" }), RECIPIENTS) === false],
  ["Saved requests: a request from a donor is refused", () => isValidRequest(savedRequest({ requesterId: "u1" }), RECIPIENTS) === false],
  ["Saved requests: a bad id is refused", () => isValidRequest(savedRequest({ id: "<b>" }), RECIPIENTS) === false && isValidRequest(savedRequest({ id: 3 }), RECIPIENTS) === false],
  ["Saved requests: something that is not an object is refused", () => [null, "r1", 5, []].every((item) => isValidRequest(item, RECIPIENTS) === false)],
  ["Saved data: the seed data with its requests is accepted", () => isValidData(dataWith(() => {})) === true],
  ["Saved data: one bad request makes the whole data bad", () => isValidData(dataWith((data) => { data.requests[1].urgency = "extreme"; })) === false],
  ["Saved data: two requests with the same id are refused", () => isValidData(dataWith((data) => { data.requests[1].id = data.requests[0].id; })) === false],
  ["Saved data: a request whose recipient is gone is refused", () => isValidData(dataWith((data) => { data.users = data.users.filter((user) => user.id !== "u7"); })) === false],

  // --- Whose blood type, and what counts as filled in ---
  ["Blood type: by default it is the recipient's own", () => requestBloodType({ ownType: "B+", forSomeoneElse: false, chosen: "B+" }) === "B+"],
  ["Blood type: for someone else, it is the chosen one", () => requestBloodType({ ownType: "B+", forSomeoneElse: true, chosen: "O-" }) === "O-"],
  ["Blood type: locked again, the choice no longer counts", () => requestBloodType({ ownType: "B+", forSomeoneElse: false, chosen: "O-" }) === "B+"],
  ["Blood type: for someone else, nothing chosen stays empty and is refused", () => {
    const bloodType = requestBloodType({ ownType: "B+", forSomeoneElse: true, chosen: "" });
    return bloodType === "" && errorKey({ bloodType }, "bloodType") === "errBloodTypeRequired";
  }],
  ["Draft: the own blood type alone is not a draft", () => hasDraft({ bloodType: "B+", city: "", hospital: "", urgency: "", deadlineDate: "", deadlineTime: "" }, false) === false],
  ["Draft: the ticked box or any other field is one",
    () => hasDraft({ bloodType: "B+", city: "" }, true) && ["city", "hospital", "urgency", "deadlineDate", "deadlineTime"].every((field) => hasDraft({ bloodType: "B+", [field]: "x" }, false))],
  ["Request form: a posted request never says it was for someone else",
    () => !("forSomeoneElse" in buildRequest({ ...check().values, forSomeoneElse: true }, "u7", NOW))],

  ["Request form: all its text exists in i18n.js",
    () => ["requestTitle", "requestNotice", "requestBloodTypeLabel", "requestForOtherLabel", "requestOwnTypeHint", "requestOtherTypeHint", "hospitalLabel", "hospitalPlaceholder", "urgencyLabel", "urgencyPlaceholder",
      "urgency_low", "urgency_medium", "urgency_high", "urgency_critical", "deadlineDateLabel", "deadlineTimeLabel", "deadlineHint",
      "deadlineCalendarLabel", "postRequestButton", "requestPosted", "errHospitalRequired", "errUrgencyRequired", "errDeadlineDateRequired",
      "errDeadlineDateInvalid", "errDeadlineTimeRequired", "errDeadlineTimeInvalid", "errDeadlinePast", "errDeadlineTooFar",
      "requestCardTitle", "urgencyBadge", "requestHospital", "requestCity", "requestDeadline"].every((key) => t(key) !== key)],
  ["Request form: the notice says there is no space for patient names or medical details",
    () => t("requestNotice").includes("patient names") && t("requestNotice").includes("medical details")],
];

// Runs every test and returns [{ name, passed }]. A test that crashes counts as failed.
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
