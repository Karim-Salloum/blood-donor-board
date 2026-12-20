// Automatic tests for checking saved data (js/data-check.js): good data is
// accepted, and damaged or hand-edited data is refused. They use made-up data
// and never touch localStorage, so your saved demo data is safe.

import { isValidEligibility, isValidUser, isValidData, parseStoredData } from "../js/data-check.js";
import { createSeedData } from "../js/seed.js";
import { t } from "../js/i18n.js";

const VERSION = 3;

// Data shaped like what the app saves: the fake seed users (marked isSeed)
// plus one profile the visitor registered.
function goodData() {
  const data = createSeedData();
  data.version = VERSION;
  for (const user of data.users) {
    user.isSeed = true;
  }
  data.users.push({
    id: "u9", role: "donor", firstName: "Sam Smith", bloodType: "A+", city: "Beirut",
    contactMethod: "phone", contactValue: "+961 00 000 123",
    available: true, eligibility: { outcome: "may-donate" }, lastDonated: "",
  });
  return data;
}

// A copy of the good data with one thing broken (change receives the registered user).
const broken = (change) => {
  const data = goodData();
  change(data.users.at(-1), data);
  return data;
};
const userWith = (changes) => ({ ...goodData().users.at(-1), ...changes });
const without = (field) => {
  const user = goodData().users.at(-1);
  delete user[field];
  return user;
};
const eligible = (eligibility) => isValidEligibility(eligibility);

export const tests = [
  // --- Good data is accepted ---
  ["Saved data: the seed data plus a registered profile is accepted", () => isValidData(goodData()) === true],
  ["Saved data: a wait with the 'ask a blood bank' note is accepted", () => eligible({ outcome: "wait", waitUntil: "2027-10-01", askBloodBank: true })],
  ["Saved data: a plain wait, an ask outcome and a not-eligible outcome are accepted",
    () => eligible({ outcome: "wait", waitUntil: "2027-10-01" }) && eligible({ outcome: "ask-blood-bank" }) && eligible({ outcome: "not-eligible" })],
  ["Saved data: a donor who has not taken the self-check (eligibility null) is accepted", () => isValidUser(userWith({ eligibility: null })) === true],
  ["Saved data: a recipient with no eligibility is accepted", () => isValidUser(userWith({ role: "requester", eligibility: null })) === true],
  ["Saved data: a last donation date is accepted", () => isValidUser(userWith({ lastDonated: "2026-11-30" })) === true],

  // --- Fields with a fixed list of allowed values ---
  ["Corrupted: an unknown role is refused", () => isValidUser(userWith({ role: "admin" })) === false],
  ["Corrupted: an unknown blood type is refused", () => isValidUser(userWith({ bloodType: "C+" })) === false],
  ["Corrupted: a city that is not in the list is refused", () => isValidUser(userWith({ city: "Atlantis" })) === false],
  ["Corrupted: an unknown contact method is refused", () => isValidUser(userWith({ contactMethod: "fax" })) === false],
  ["Corrupted: an unknown outcome is refused", () => isValidEligibility({ outcome: "super-eligible" }) === false],
  ["Corrupted: an outcome named like an object property is refused", () => isValidEligibility({ outcome: "constructor" }) === false],

  // --- Types ---
  ["Corrupted: a missing blood type is refused", () => isValidUser(without("bloodType")) === false],
  ["Corrupted: a missing role is refused", () => isValidUser(without("role")) === false],
  ["Corrupted: a name that is not text is refused", () => isValidUser(userWith({ firstName: 42 })) === false],
  ["Corrupted: an empty name is refused", () => isValidUser(userWith({ firstName: "" })) === false],
  ["Corrupted: a very long name is refused", () => isValidUser(userWith({ firstName: "A".repeat(41) })) === false],
  ["Corrupted: a contact that is not text is refused", () => isValidUser(userWith({ contactValue: { a: 1 } })) === false],
  ["Corrupted: a very long contact is refused", () => isValidUser(userWith({ contactValue: "a".repeat(61) })) === false],
  ["Corrupted: an id that is not 'u' plus a number is refused", () => isValidUser(userWith({ id: "<b>x</b>" })) === false && isValidUser(userWith({ id: 9 })) === false],
  ["Corrupted: available as the text 'true' is refused", () => isValidUser(userWith({ available: "true" })) === false],
  ["Corrupted: a missing available flag is refused", () => isValidUser(without("available")) === false],
  ["Corrupted: available as 1 is refused", () => isValidUser(userWith({ available: 1 })) === false],
  ["Corrupted: a last donation date that is not a date is refused", () => isValidUser(userWith({ lastDonated: "yesterday" })) === false],
  ["Corrupted: a last donation date given as a list is refused", () => isValidUser(userWith({ lastDonated: ["2026-11-30"] })) === false],
  ["Corrupted: isSeed set to anything but true is refused", () => isValidUser(userWith({ isSeed: "yes" })) === false && isValidUser(userWith({ isSeed: false })) === false],
  ["Corrupted: a user that is null or text is refused", () => isValidUser(null) === false && isValidUser("u9") === false],

  // --- Eligibility shape (also protects the privacy rules) ---
  ["Corrupted: a saved reason on the outcome is refused", () => isValidEligibility({ outcome: "not-eligible", reason: "tattoo" }) === false],
  ["Corrupted: a saved answer on the outcome is refused", () => isValidEligibility({ outcome: "may-donate", answers: { age: "within" } }) === false],
  ["Corrupted: a wait without a date is refused", () => isValidEligibility({ outcome: "wait" }) === false],
  ["Corrupted: a wait with a date that is not a date is refused", () => isValidEligibility({ outcome: "wait", waitUntil: "soon" }) === false],
  ["Corrupted: a wait date given as a list is refused", () => isValidEligibility({ outcome: "wait", waitUntil: ["2027-10-01"] }) === false],
  ["Corrupted: a date on an outcome that is not a wait is refused", () => isValidEligibility({ outcome: "may-donate", waitUntil: "2027-10-01" }) === false],
  ["Corrupted: the ask note on an outcome that is not a wait is refused", () => isValidEligibility({ outcome: "ask-blood-bank", askBloodBank: true }) === false],
  ["Corrupted: the ask note set to false or text is refused",
    () => isValidEligibility({ outcome: "wait", waitUntil: "2027-10-01", askBloodBank: false }) === false &&
      isValidEligibility({ outcome: "wait", waitUntil: "2027-10-01", askBloodBank: "true" }) === false],
  ["Corrupted: eligibility as text, a list or undefined is refused",
    () => isValidEligibility("may-donate") === false && isValidEligibility([]) === false && isValidEligibility(undefined) === false],
  ["Corrupted: a recipient with a self-check outcome is refused", () => isValidUser(userWith({ role: "requester", eligibility: { outcome: "may-donate" } })) === false],
  ["Corrupted: an extra field on a user is refused", () => isValidUser(userWith({ medicalNotes: "private" })) === false],

  // --- The whole data ---
  ["Corrupted: one bad user makes the whole data bad", () => isValidData(broken((user) => { user.role = "admin"; })) === false],
  ["Corrupted: two users with the same id are refused", () => isValidData(broken((user, data) => { user.id = data.users[0].id; })) === false],
  ["Corrupted: users that are not a list are refused", () => isValidData(broken((user, data) => { data.users = "none"; })) === false],
  ["Corrupted: a missing requests list is refused", () => isValidData(broken((user, data) => { delete data.requests; })) === false],
  ["Corrupted: a request that is not an object is refused", () => isValidData(broken((user, data) => { data.requests.push(7); })) === false],
  ["Corrupted: an acceptance that is not an object is refused", () => isValidData(broken((user, data) => { data.acceptances.push("x"); })) === false],
  ["Corrupted: a null inside the users list is refused", () => isValidData(broken((user, data) => { data.users.push(null); })) === false],

  // --- Reading the saved text ---
  ["Reading: good saved text is read back unchanged",
    () => { const data = goodData(); return JSON.stringify(parseStoredData(JSON.stringify(data), VERSION)) === JSON.stringify(data); }],
  ["Reading: nothing saved gives null (the seed is used)", () => parseStoredData(null, VERSION) === null],
  ["Reading: empty text gives null", () => parseStoredData("", VERSION) === null],
  ["Reading: text that is not JSON gives null", () => parseStoredData("{not json", VERSION) === null],
  ["Reading: JSON that is not an object gives null",
    () => ["[]", "null", "42", "\"text\"", "true"].every((text) => parseStoredData(text, VERSION) === null)],
  ["Reading: data from another version gives null", () => parseStoredData(JSON.stringify({ ...goodData(), version: 2 }), VERSION) === null],
  ["Reading: data with a corrupted user gives null",
    () => parseStoredData(JSON.stringify(broken((user) => { user.bloodType = "Z"; })), VERSION) === null],
  ["Reading: damaged saved text is never turned into an object", () => parseStoredData(JSON.stringify(goodData()).slice(0, 200), VERSION) === null],

  ["Start-up: the 'page could not be drawn' text exists", () => t("startupError") !== "startupError"],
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
