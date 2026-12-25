// Automatic tests for auto-expiry (step 9). Every test passes a fixed "now", so
// they give the same answer on any day. They use made-up data and never touch
// localStorage or the clock.

import { isExpired, canExpire, withoutExpired, withoutRequest, checkExpiry, EXPIRY_CHECK_SECONDS } from "../js/requests.js";
import { isValidData, parseStoredData } from "../js/data-check.js";
import { createSeedData } from "../js/seed.js";

const VERSION = 4;
const NOW = new Date("2026-12-20T12:00:00.000Z");
const at = (offsetMs) => new Date(NOW.getTime() + offsetMs).toISOString();

// Seed users, plus four requests with deadlines around "now":
//   r1: 1 ms BEFORE the deadline, r2: exactly AT it, r3: 1 ms AFTER it, r4: a day after it.
function dataWith(acceptances = []) {
  const seed = createSeedData();
  seed.version = VERSION;
  for (const user of seed.users) {
    user.isSeed = true;
  }
  const base = seed.requests[0];
  seed.requests = [
    { ...base, id: "r1", deadline: at(1) },
    { ...base, id: "r2", deadline: at(0) },
    { ...base, id: "r3", deadline: at(-1) },
    { ...base, id: "r4", deadline: at(24 * 60 * 60 * 1000) },
  ];
  seed.acceptances = acceptances;
  return seed;
}

const idsAfter = (data, now = NOW) => withoutExpired(data, now).requests.map((request) => request.id).join();
const accepted = (requestId) => ({ requestId, donorId: "u1", acceptedAt: at(-60000) });

export const tests = [
  // --- The limit itself ---
  ["Expiry: just before the deadline (1 ms) the request stays", () => isExpired({ deadline: at(1) }, NOW) === false],
  ["Expiry: exactly at the deadline the request expires", () => isExpired({ deadline: at(0) }, NOW) === true],
  ["Expiry: just after the deadline (1 ms) the request has expired", () => isExpired({ deadline: at(-1) }, NOW) === true],
  ["Expiry: a deadline far in the future stays", () => isExpired({ deadline: at(30 * 24 * 60 * 60 * 1000) }, NOW) === false],
  ["Expiry: the same data gives different answers for different 'now' values",
    () => idsAfter(dataWith(), new Date(NOW.getTime() - 1)) === "r1,r2,r4" && idsAfter(dataWith(), new Date(NOW.getTime() + 2)) === "r4"],

  // --- What is removed ---
  ["Expiry: only requests at or past their deadline are removed (r1 and r4 stay)", () => idsAfter(dataWith()) === "r1,r4"],
  ["Expiry: the removed ones are gone from the returned list for good, not just hidden",
    () => withoutExpired(dataWith(), NOW).requests.length === 2],
  ["Expiry: nothing expired means nothing changes", () => idsAfter(dataWith(), new Date(NOW.getTime() - 60000)) === "r1,r2,r3,r4"],
  ["Expiry: running it twice gives the same result (already-expired requests don't change anything)",
    () => { const once = withoutExpired(dataWith(), NOW); return JSON.stringify(withoutExpired(once, NOW)) === JSON.stringify(once); }],
  ["Expiry: the data passed in is not changed",
    () => { const data = dataWith(); withoutExpired(data, NOW); return data.requests.length === 4; }],
  ["Expiry: users are not touched, and acceptances of requests that stay are kept",
    () => { const data = dataWith([accepted("r1")]); const result = withoutExpired(data, NOW); return result.users === data.users && result.acceptances.length === 1; }],
  ["Expiry: the data is still valid saved data afterwards", () => isValidData(withoutExpired(dataWith(), NOW)) === true],

  // --- Accepted and cancelled requests (accepted requests expire too, with their acceptance) ---
  ["Accepted: a past-deadline request that someone accepted expires too", () => idsAfter(dataWith([accepted("r3")])) === "r1,r4"],
  ["Accepted: canExpire gives the same answer with or without an acceptance (it only looks at the deadline)",
    () => canExpire(dataWith().requests[2], NOW) === true && canExpire(dataWith().requests[0], NOW) === false],
  ["Accepted: expiry removes the acceptance of the expired request and keeps the other",
    () => { const result = withoutExpired(dataWith([accepted("r3"), accepted("r1")]), NOW); return result.acceptances.map((item) => item.requestId).join() === "r1"; }],
  ["Accepted: after expiry no acceptance points at a missing request, so the data is still valid",
    () => isValidData(withoutExpired(dataWith([accepted("r3"), accepted("r2")]), NOW)) === true],
  ["Accepted: an hour later the accepted request is gone too, with its acceptance",
    () => { const result = withoutExpired(dataWith([accepted("r1")]), new Date(NOW.getTime() + 3600000)); return result.requests.map((item) => item.id).join() === "r4" && result.acceptances.length === 0; }],
  ["Accepted: the data passed in is not changed by expiry",
    () => { const data = dataWith([accepted("r3")]); withoutExpired(data, NOW); return data.acceptances.length === 1 && data.requests.length === 4; }],
  ["Cancelled: a cancelled request is gone and expiry does not bring it back or change the others",
    () => idsAfter(withoutRequest(dataWith(), "r4")) === "r1"],
  ["Cancelled: cancelling an accepted request removes it and its acceptance, and expiry leaves the rest alone",
    () => { const data = withoutRequest(dataWith([accepted("r3"), accepted("r1")]), "r3"); const result = withoutExpired(data, NOW); return result.acceptances.length === 1 && result.requests.map((request) => request.id).join() === "r1,r4"; }],

  // --- The 60-second check only redraws when something expired ---
  ["Check: it runs every 60 seconds", () => EXPIRY_CHECK_SECONDS === 60],
  ["Check: nothing expired means the page is not redrawn",
    () => { let redraws = 0; const removed = checkExpiry(() => 0, () => { redraws += 1; }, NOW); return removed === 0 && redraws === 0; }],
  ["Check: something expired means exactly one redraw",
    () => { const calls = []; const removed = checkExpiry(() => 2, (count) => calls.push(count), NOW); return removed === 2 && calls.join() === "2"; }],
  ["Check: the clock it was given is passed to the remover",
    () => { let seen; checkExpiry((now) => { seen = now; return 0; }, () => {}, NOW); return seen === NOW; }],
  ["Check: with real data and nothing past its deadline there is no redraw",
    () => {
      const data = dataWith();
      let redraws = 0;
      const early = new Date(NOW.getTime() - 60000);
      checkExpiry(() => { const before = data.requests.length; data.requests = withoutExpired(data, early).requests; return before - data.requests.length; }, () => { redraws += 1; }, early);
      return redraws === 0 && data.requests.length === 4;
    }],
  ["Check: a form being typed in keeps its text when nothing expired",
    () => {
      const input = Object.assign(document.createElement("input"), { value: "half-typed text" });
      document.body.append(input);
      try {
        checkExpiry(() => 0, () => input.remove(), NOW); // the redraw would remove it
        return input.isConnected && input.value === "half-typed text";
      } finally {
        input.remove();
      }
    }],

  // --- Corrupted saved data still recovers ---
  ["Recovery: saved text that is not JSON is refused (the app then restores the seed)", () => parseStoredData("{not json", VERSION) === null],
  ["Recovery: a request with an unreadable deadline is refused as saved data",
    () => { const data = dataWith(); data.requests[0].deadline = "soon"; return parseStoredData(JSON.stringify(data), VERSION) === null; }],
  ["Recovery: an unreadable deadline never counts as expired", () => isExpired({ deadline: "soon" }, NOW) === false && isExpired({}, NOW) === false && isExpired(null, NOW) === false],
  ["Recovery: a missing requests list is refused", () => { const data = dataWith(); delete data.requests; return parseStoredData(JSON.stringify(data), VERSION) === null; }],
  ["Recovery: saved data that holds expired requests is valid, and expiry then cleans it",
    () => { const data = parseStoredData(JSON.stringify(dataWith()), VERSION); return data !== null && withoutExpired(data, NOW).requests.length === 2; }],

  // --- The demo seed shows both cases ---
  ["Seed: it holds a request that is already expired", () => createSeedData().requests.some((request) => isExpired(request, new Date()))],
  ["Seed: it holds a request that is close to expiring (within the hour, not yet expired)",
    () => createSeedData().requests.some((request) => !isExpired(request, new Date()) && Date.parse(request.deadline) - Date.now() < 60 * 60 * 1000)],
  ["Seed: after expiry the original three, the almost-expired one, the no-match one and the accepted one are left",
    () => withoutExpired(createSeedData(), new Date()).requests.map((request) => request.id).join() === "r1,r2,r3,r5,r6,r7"],
  ["Seed: the seed data is valid before and after expiry",
    () => { const seed = createSeedData(); seed.version = VERSION; for (const user of seed.users) { user.isSeed = true; } return isValidData(seed) && isValidData(withoutExpired(seed, new Date())); }],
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
