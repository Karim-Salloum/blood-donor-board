// Automatic tests for "Delete my data" (step 12): what is removed, what stays,
// who can't be deleted, and that nothing of the deleted person is left in the
// saved text. The rule tests use made-up data and never touch localStorage.
// The last group tests the real store function, so it briefly writes test data
// to localStorage and ALWAYS puts your saved demo data back afterwards.

import { withoutUser, profileAfterDelete, myProfiles } from "../js/profiles.js";
import { isValidData, parseStoredData } from "../js/data-check.js";
import { loadData, getData, deleteMyData, getCurrentUser, setCurrentUser } from "../js/store.js";
import { createSeedData } from "../js/seed.js";
import { t } from "../js/i18n.js";

const DATA_KEY = "bloodDonorBoard.data";
const USER_KEY = "bloodDonorBoard.currentUserId";
const DAY_MS = 24 * 60 * 60 * 1000;
const later = (days) => new Date(Date.now() + days * DAY_MS).toISOString();
const stamp = new Date().toISOString();

// Fake seed users and requests (r1, r2, r3, r7; r7 is accepted by seed donor u1),
// plus four made-up profiles the visitor "registered", in this order:
//   u9  Sam Smith (donor)     accepted r8 and r3
//   u10 Dana Demo (recipient) posted r8 (accepted by u9) and r9 (accepted by u11)
//   u11 Lee Demo (donor)      accepted r9
//   u12 Eve Demo (recipient)  posted nothing
function makeData() {
  const seed = createSeedData();
  const users = seed.users.map((user) => ({ ...user, isSeed: true }));
  const mine = (fields) => ({ available: false, eligibility: null, lastDonated: "", ...fields });
  users.push(
    mine({ id: "u9", role: "donor", firstName: "Sam Smith", bloodType: "A+", city: "Beirut", contactMethod: "phone", contactValue: "+961 00 000 901",
      available: true, eligibility: { outcome: "wait", waitUntil: "2031-02-09" }, lastDonated: "2026-10-03" }),
    mine({ id: "u10", role: "requester", firstName: "Dana Demo", bloodType: "B+", city: "Beirut", contactMethod: "email", contactValue: "dana.demo@example.com" }),
    mine({ id: "u11", role: "donor", firstName: "Lee Demo", bloodType: "B+", city: "Tripoli", contactMethod: "email", contactValue: "lee.demo@example.com" }),
    mine({ id: "u12", role: "requester", firstName: "Eve Demo", bloodType: "O+", city: "Saida", contactMethod: "phone", contactValue: "+961 00 000 912" }),
  );
  const requests = seed.requests.filter((request) => ["r1", "r2", "r3", "r7"].includes(request.id));
  requests.push(
    { id: "r8", requesterId: "u10", bloodType: "A+", hospital: "Cedar Demo Hospital", city: "Beirut", urgency: "high", deadline: later(2), createdAt: stamp },
    { id: "r9", requesterId: "u10", bloodType: "B+", hospital: "North Example Medical Center", city: "Tripoli", urgency: "low", deadline: later(3), createdAt: stamp },
  );
  const acceptances = [
    ...seed.acceptances, // r7 by u1
    { requestId: "r8", donorId: "u9", acceptedAt: stamp },
    { requestId: "r3", donorId: "u9", acceptedAt: stamp },
    { requestId: "r9", donorId: "u11", acceptedAt: stamp },
  ];
  return { version: 4, users, requests, acceptances, notices: [] };
}

const ids = (list, field = "id") => list.map((item) => item[field]).join(",");
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const without = (list, field, values) => list.filter((item) => !values.includes(item[field]));

// Runs `run` with the real localStorage holding `data`, then puts back what was there.
function withStorage(data, currentId, run) {
  const savedData = localStorage.getItem(DATA_KEY);
  const savedUser = localStorage.getItem(USER_KEY);
  try {
    localStorage.setItem(DATA_KEY, JSON.stringify(data));
    localStorage.setItem(USER_KEY, currentId);
    loadData();
    return run();
  } finally {
    for (const [key, value] of [[DATA_KEY, savedData], [USER_KEY, savedUser]]) {
      if (value === null) {
        localStorage.removeItem(key);
      } else {
        localStorage.setItem(key, value);
      }
    }
  }
}

export const tests = [
  // --- Deleting a donor ---
  ["Delete donor: the profile is gone, the other profiles stay",
    () => ids(withoutUser(makeData(), "u9").users) === ids(without(makeData().users, "id", ["u9"]))],
  ["Delete donor: their acceptances (as the donor) are gone, every other acceptance stays",
    () => ids(withoutUser(makeData(), "u9").acceptances, "requestId") === "r7,r9"],
  ["Delete donor: the requests they accepted stay on the board, open again",
    () => ids(withoutUser(makeData(), "u9").requests) === ids(makeData().requests)],
  ["Delete donor: the data still passes the saved-data check", () => isValidData(withoutUser(makeData(), "u9"))],
  ["Delete donor: a donor who accepted nothing loses only their profile",
    () => { const result = withoutUser(makeData(), "u11"); return ids(result.acceptances, "requestId") === "r7,r8,r3" && result.users.length === makeData().users.length - 1; }],

  // --- Deleting a recipient ---
  ["Delete recipient with requests: their requests are gone, other requests stay",
    () => ids(withoutUser(makeData(), "u10").requests) === "r1,r2,r3,r7"],
  ["Delete recipient with requests: acceptances on their requests are gone, others stay",
    () => ids(withoutUser(makeData(), "u10").acceptances, "requestId") === "r7,r3"],
  ["Delete recipient with requests: the donors who accepted keep their profiles",
    () => { const users = withoutUser(makeData(), "u10").users; return users.some((user) => user.id === "u9") && users.some((user) => user.id === "u11"); }],
  ["Delete recipient with requests: the data still passes the saved-data check", () => isValidData(withoutUser(makeData(), "u10"))],
  ["Delete recipient with requests: no request points to a missing user",
    () => { const result = withoutUser(makeData(), "u10"); return result.requests.every((request) => result.users.some((user) => user.id === request.requesterId)); }],
  ["Delete recipient without requests: only the profile is removed, nothing else changes",
    () => { const before = makeData(); const after = withoutUser(before, "u12");
      return same(after.users, without(before.users, "id", ["u12"])) && same(after.requests, before.requests) && same(after.acceptances, before.acceptances); }],
  ["Delete recipient without requests: the data still passes the saved-data check", () => isValidData(withoutUser(makeData(), "u12"))],

  // --- Nothing else changes, nothing dangling ---
  ["Delete: no acceptance mentions the deleted donor or points at a missing request or donor",
    () => { const result = withoutUser(makeData(), "u9");
      return result.acceptances.every((a) => a.donorId !== "u9" && result.requests.some((r) => r.id === a.requestId) && result.users.some((u) => u.id === a.donorId)); }],
  ["Delete: the other registered profiles are not changed",
    () => { const before = makeData(); const after = withoutUser(before, "u9");
      return same(after.users.filter((u) => !u.isSeed), before.users.filter((u) => !u.isSeed && u.id !== "u9")); }],
  ["Delete: the fake seed users and the seed acceptance are not changed",
    () => { const before = makeData(); const after = withoutUser(before, "u10");
      return same(after.users.filter((u) => u.isSeed), before.users.filter((u) => u.isSeed)) && after.acceptances.some((a) => a.requestId === "r7" && a.donorId === "u1"); }],
  ["Delete: the data passed in is not changed",
    () => { const before = makeData(); const copy = JSON.stringify(before); withoutUser(before, "u10"); return JSON.stringify(before) === copy; }],
  ["Delete: the deleted person's name, contact, last donation date and wait date are not in the result",
    () => { const text = JSON.stringify(withoutUser(makeData(), "u9"));
      return !["Sam Smith", "+961 00 000 901", "2026-10-03", "2031-02-09", '"u9"'].some((piece) => text.includes(piece)); }],

  // --- Who can't be deleted ---
  ["Delete: a fake seed user can't be deleted", () => ["u1", "u2", "u7", "u8"].every((id) => withoutUser(makeData(), id) === null)],
  ["Delete: an id nobody has can't be deleted", () => withoutUser(makeData(), "u99") === null && withoutUser(makeData(), "") === null],
  ["Delete: removing every registered profile one by one leaves valid data with only the fake users",
    () => { let data = makeData(); for (const id of ["u12", "u11", "u10", "u9"]) { data = withoutUser(data, id); }
      return isValidData(data) && myProfiles(data.users).length === 0 && data.users.length === createSeedData().users.length; }],

  // --- Which profile is viewed afterwards ---
  ["After delete: the most recently registered remaining profile is chosen", () => profileAfterDelete(makeData().users, "u12").id === "u11"],
  ["After delete: deleting an older profile keeps the newest", () => profileAfterDelete(makeData().users, "u9").id === "u12"],
  ["After delete: with no profile left, nobody is chosen (never a fake user)",
    () => profileAfterDelete(makeData().users.filter((u) => u.isSeed || u.id === "u9"), "u9") === null],

  // --- The real store function (restores your saved data afterwards) ---
  ["Store: deleting a profile leaves no trace of it in the saved text",
    () => withStorage(makeData(), "u9", () => {
      const result = deleteMyData("u9");
      const raw = localStorage.getItem(DATA_KEY);
      return result.ok && !["Sam Smith", "+961 00 000 901", "2026-10-03", "2031-02-09", '"u9"'].some((piece) => raw.includes(piece)) && parseStoredData(raw, 4) !== null;
    })],
  ["Store: deleting a recipient leaves no trace of their name or contact in the saved text",
    () => withStorage(makeData(), "u10", () => {
      deleteMyData("u10");
      const raw = localStorage.getItem(DATA_KEY);
      return !["Dana Demo", "dana.demo@example.com", '"u10"'].some((piece) => raw.includes(piece)) && !raw.includes('"r8"') && !raw.includes('"r9"');
    })],
  ["Store: the remembered profile (currentUserId) no longer holds the deleted id",
    () => withStorage(makeData(), "u9", () => { deleteMyData("u9"); return localStorage.getItem(USER_KEY) !== "u9"; })],
  ["Store: the remembered profile becomes the newest remaining one",
    () => withStorage(makeData(), "u12", () => { const result = deleteMyData("u12"); return result.nextUser.id === "u11" && localStorage.getItem(USER_KEY) === "u11" && getCurrentUser().id === "u11"; })],
  ["Store: deleting the last registered profile removes currentUserId and shows nobody",
    () => withStorage(makeData(), "u9", () => {
      for (const id of ["u12", "u11", "u10", "u9"]) { setCurrentUser(id); deleteMyData(id); }
      return localStorage.getItem(USER_KEY) === null && getCurrentUser() === null && getData().users.every((u) => u.isSeed);
    })],
  ["Store: a fake seed user can't be deleted, and nothing is saved or changed",
    () => withStorage(makeData(), "u9", () => {
      const before = localStorage.getItem(DATA_KEY);
      const result = deleteMyData("u1");
      return result.ok === false && localStorage.getItem(DATA_KEY) === before && localStorage.getItem(USER_KEY) === "u9";
    })],
  ["Store: the data still passes the saved-data check after every deletion in a row",
    () => withStorage(makeData(), "u9", () => ["u10", "u9", "u12", "u11"].every((id) => { deleteMyData(id); return parseStoredData(localStorage.getItem(DATA_KEY), 4) !== null; }))],
  ["Store: after deleting the newest profile, the next registered profile gets a free id and no old link",
    () => withStorage(makeData(), "u12", () => { deleteMyData("u12"); return !getData().users.some((u) => u.id === "u12") && !getData().requests.some((r) => r.requesterId === "u12"); })],

  // --- Text ---
  ["Delete text: the button, question, answers and messages all come from i18n.js",
    () => t("deleteMyDataButton") === "Delete my data" && t("deleteConfirmYes") === "Yes, delete my data" && t("deleteConfirmKeep") === "Keep my data" &&
      t("deleteConfirm").startsWith("Delete your profile") && t("deleteDoneNow", { name: "Sam Smith" }) === "Profile deleted. Now viewing Sam Smith." && t("deleteDoneNone") === "Profile deleted."],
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
