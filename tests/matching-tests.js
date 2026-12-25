// Automatic tests for matching (step 10): the compatibility chart, who matches a
// request, and the count shown on the owner's card. Every test passes a fixed
// "now" and made-up donors, and never touches saved data.

import { BLOOD_TYPES, COMPATIBLE_DONORS, canGiveTo, matchingDonors } from "../js/matching.js";
import { createRequestCard, renderBoard } from "../js/board.js";
import { createSeedData } from "../js/seed.js";
import { t } from "../js/i18n.js";

const NOW = new Date(2026, 11, 20, 12, 0); // 20 Dec 2026, 12:00 (the visitor's own time)
const DAY = 24 * 60 * 60 * 1000;
const deadlineAfter = (ms) => new Date(NOW.getTime() + ms).toISOString();

// One donor: "may donate" and available now, in Beirut, unless changed.
let counter = 0;
const donor = (bloodType, changes = {}) => {
  counter += 1;
  return {
    id: `d${counter}`, role: "donor", firstName: "Test", bloodType, city: "Beirut",
    contactMethod: "phone", contactValue: "+961 00 000 999",
    available: true, eligibility: { outcome: "may-donate" }, lastDonated: "", ...changes,
  };
};
const request = (bloodType, changes = {}) => ({
  id: "r1", requesterId: "u7", bloodType, hospital: "Cedar Demo Hospital", city: "Beirut",
  urgency: "high", deadline: deadlineAfter(2 * DAY), createdAt: NOW.toISOString(), ...changes,
});
const everyType = () => BLOOD_TYPES.map((type) => donor(type));
const typesFor = (users, req, now = NOW) => matchingDonors(users, req, now).map((user) => user.bloodType).sort().join(" ");
const sorted = (types) => [...types].sort().join(" ");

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
const boardText = (user, countMatches) =>
  withBoardElements(() => {
    renderBoard(createSeedData().requests.slice(0, 3), { user, countMatches });
    return document.querySelector("#board-positive").textContent + document.querySelector("#board-negative").textContent;
  });

export const tests = [
  // --- The chart ---
  ["Chart: it covers all eight blood types", () => sorted(Object.keys(COMPATIBLE_DONORS)) === sorted(BLOOD_TYPES)],
  ["Chart: O− can give to every type", () => BLOOD_TYPES.every((type) => canGiveTo("O-", type))],
  ["Chart: AB+ can receive from every type", () => BLOOD_TYPES.every((type) => canGiveTo(type, "AB+"))],
  ["Chart: O− only receives from O−", () => sorted(COMPATIBLE_DONORS["O-"]) === "O-"],
  ["Chart: O+ receives from O− and O+", () => sorted(COMPATIBLE_DONORS["O+"]) === sorted(["O-", "O+"])],
  ["Chart: A− receives from O− and A−", () => sorted(COMPATIBLE_DONORS["A-"]) === sorted(["O-", "A-"])],
  ["Chart: A+ receives from O−, O+, A− and A+", () => sorted(COMPATIBLE_DONORS["A+"]) === sorted(["O-", "O+", "A-", "A+"])],
  ["Chart: B− receives from O− and B−", () => sorted(COMPATIBLE_DONORS["B-"]) === sorted(["O-", "B-"])],
  ["Chart: B+ receives from O−, O+, B− and B+", () => sorted(COMPATIBLE_DONORS["B+"]) === sorted(["O-", "O+", "B-", "B+"])],
  ["Chart: AB− receives from O−, A−, B− and AB−", () => sorted(COMPATIBLE_DONORS["AB-"]) === sorted(["O-", "A-", "B-", "AB-"])],
  ["Chart: an A+ donor can't give to O−, and a B+ donor can't give to A+",
    () => canGiveTo("A+", "O-") === false && canGiveTo("B+", "A+") === false],
  ["Chart: a positive donor can never give to a negative recipient",
    () => BLOOD_TYPES.filter((type) => type.endsWith("+")).every((from) => BLOOD_TYPES.filter((to) => to.endsWith("-")).every((to) => !canGiveTo(from, to)))],
  ["Chart: an unknown blood type never matches", () => canGiveTo("O-", "Z+") === false && canGiveTo("Z+", "O-") === false && canGiveTo("O-", "toString") === false],

  // --- Who matches ---
  ["Matching: an A+ request shows O+, O−, A+ and A− donors, but not B or AB donors",
    () => typesFor(everyType(), request("A+")) === sorted(["O-", "O+", "A-", "A+"])],
  ["Matching: an O− donor matches every request", () => BLOOD_TYPES.every((type) => matchingDonors([donor("O-")], request(type), NOW).length === 1)],
  ["Matching: an A+ donor does not match an O− request", () => matchingDonors([donor("A+")], request("O-"), NOW).length === 0],
  ["Matching: an AB+ request is matched by everyone", () => matchingDonors(everyType(), request("AB+"), NOW).length === 8],
  ["Matching: a donor in another city is not shown", () => matchingDonors([donor("O-", { city: "Tripoli" })], request("A+"), NOW).length === 0],
  ["Matching: a donor who is not available now is not shown", () => matchingDonors([donor("O-", { available: false })], request("A+"), NOW).length === 0],
  ["Matching: the person who posted the request is never matched with it",
    () => matchingDonors([donor("O-", { id: "u7" })], request("A+", { requesterId: "u7" }), NOW).length === 0],
  ["Matching: recipients are never matches", () => matchingDonors([{ ...donor("O-"), role: "requester" }], request("A+"), NOW).length === 0],
  ["Matching: a request with no donors has zero matches", () => matchingDonors([], request("A+"), NOW).length === 0],
  ["Matching: the donors found are returned as donor objects (step 11 needs them)",
    () => { const users = [donor("O-")]; return matchingDonors(users, request("A+"), NOW)[0] === users[0]; }],
  ["Matching: the donors passed in are not changed",
    () => { const users = everyType(); const copy = JSON.stringify(users); matchingDonors(users, request("A+"), NOW); return JSON.stringify(users) === copy; }],
  ["Matching: a missing request has no matches", () => matchingDonors([donor("O-")], undefined, NOW).length === 0],

  // --- Eligibility ---
  ["Eligibility: 'not eligible' with a matching type is not shown",
    () => matchingDonors([donor("O-", { eligibility: { outcome: "not-eligible" } })], request("A+"), NOW).length === 0],
  ["Eligibility: a donor still waiting is not shown",
    () => matchingDonors([donor("O-", { eligibility: { outcome: "wait", waitUntil: "2026-12-21" } })], request("A+"), NOW).length === 0],
  ["Eligibility: once the wait date has passed the donor is shown",
    () => matchingDonors([donor("O-", { eligibility: { outcome: "wait", waitUntil: "2026-12-19" } })], request("A+"), NOW).length === 1],
  ["Eligibility: the same waiting donor is shown when 'now' is after the wait date",
    () => { const waiting = [donor("O-", { eligibility: { outcome: "wait", waitUntil: "2026-12-21" } })]; return matchingDonors(waiting, request("A+"), NOW).length === 0 && matchingDonors(waiting, request("A+"), new Date(2026, 11, 22)).length === 1; }],
  ["Eligibility: a wait that ended but carries 'ask a blood bank' is not shown",
    () => matchingDonors([donor("O-", { eligibility: { outcome: "wait", waitUntil: "2026-12-19", askBloodBank: true } })], request("A+"), NOW).length === 0],
  ["Eligibility: 'ask a blood bank' is not shown",
    () => matchingDonors([donor("O-", { eligibility: { outcome: "ask-blood-bank" } })], request("A+"), NOW).length === 0],
  ["Eligibility: no self-check taken is not shown", () => matchingDonors([donor("O-", { eligibility: null })], request("A+"), NOW).length === 0],

  // --- Expired requests ---
  ["Expired: a request one millisecond before its deadline still has matches", () => matchingDonors([donor("O-")], request("A+", { deadline: deadlineAfter(1) }), NOW).length === 1],
  ["Expired: a request exactly at its deadline has none", () => matchingDonors([donor("O-")], request("A+", { deadline: deadlineAfter(0) }), NOW).length === 0],
  ["Expired: a request past its deadline has none", () => matchingDonors([donor("O-")], request("A+", { deadline: deadlineAfter(-DAY) }), NOW).length === 0],

  // --- The count on the board: owner only, a number and nothing else ---
  ["Count: the owner's card shows '2 matching donors'", () => createRequestCard(request("A+"), { canCancel: true, matchCount: 2 }).textContent.includes("2 matching donors")],
  ["Count: one match reads '1 matching donor'", () => createRequestCard(request("A+"), { matchCount: 1 }).textContent.includes("1 matching donor") && !createRequestCard(request("A+"), { matchCount: 1 }).textContent.includes("donors")],
  ["Count: zero reads '0 matching donors'", () => createRequestCard(request("A+"), { matchCount: 0 }).textContent.includes("0 matching donors")],
  ["Count: a card with no count shows no 'matching' line", () => !createRequestCard(request("A+")).textContent.includes("matching")],
  ["Count: the owner sees it on their own requests only (u7 posted 2 of the 3)",
    () => (boardText({ id: "u7", role: "requester" }, () => 3).match(/3 matching donors/g) ?? []).length === 2],
  ["Count: another recipient sees it only on their own request (u8 posted 1 of the 3)",
    () => (boardText({ id: "u8", role: "requester" }, () => 3).match(/3 matching donors/g) ?? []).length === 1],
  ["Count: a donor sees no count", () => !boardText({ id: "u1", role: "donor" }, () => 3).includes("matching")],
  ["Count: nobody being viewed sees no count", () => !boardText(null, () => 3).includes("matching")],
  ["Count: the card shows the number only, never a donor's name, blood type or contact",
    () => {
      const donors = [donor("O-", { firstName: "Zorro", contactValue: "+961 00 000 777" })];
      const card = createRequestCard(request("A+"), { canCancel: true, matchCount: matchingDonors(donors, request("A+"), NOW).length });
      return card.textContent.includes("1 matching donor") && !card.textContent.includes("Zorro") && !card.textContent.includes("+961") && !card.textContent.includes("O−");
    }],
  ["Count: its text exists in i18n.js", () => t("matchCountOne") === "1 matching donor" && t("matchCountMany") === "{count} matching donors"],

  // --- The seed shows both cases ---
  ["Seed: at least one request has matches (r1 has 2) and one has none (r6)",
    () => { const seed = createSeedData(); const count = (id) => matchingDonors(seed.users, seed.requests.find((item) => item.id === id), new Date()).length; return count("r1") === 2 && count("r6") === 0; }],
  ["Seed: the other requests have the matches described (r2: 1, r3: 1)",
    () => { const seed = createSeedData(); const count = (id) => matchingDonors(seed.users, seed.requests.find((item) => item.id === id), new Date()).length; return count("r2") === 1 && count("r3") === 1; }],
  ["Seed: the 'wait' donor (u5) and the 'not eligible' donor (u6) never match anything",
    () => { const seed = createSeedData(); return seed.requests.every((item) => matchingDonors(seed.users, item, new Date()).every((user) => !["u5", "u6"].includes(user.id))); }],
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
