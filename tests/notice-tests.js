// Automatic tests for cancel notices (step 11b): who is told, what a notice may
// hold, when it goes away, the saved-data check, and the upgrade from version 3.
// The rule tests use made-up data and never touch localStorage. The store tests
// briefly write test data to localStorage and ALWAYS put your saved demo data back.

import {
  NOTICE_DAYS, noticesFor, withCancelNotice, withGenericNotices, withoutNameInNotices,
  withoutNotice, withoutDonorNotices, isOldNotice, withoutOldNotices,
} from "../js/notices.js";
import { withoutUser } from "../js/profiles.js";
import { withoutRequest, withoutExpired } from "../js/requests.js";
import { isValidData, isValidNotice, parseStoredData } from "../js/data-check.js";
import { renderNotices } from "../js/notice-banner.js";
import { loadData, getData, cancelRequest, deleteMyData, dismissNotice, removeOldNotices, resetDemoData, getCurrentUser } from "../js/store.js";
import { createSeedData } from "../js/seed.js";
import { t } from "../js/i18n.js";

const DATA_KEY = "bloodDonorBoard.data";
const USER_KEY = "bloodDonorBoard.currentUserId";
const DAY_MS = 24 * 60 * 60 * 1000;
const NOW = new Date();
const later = (days) => new Date(NOW.getTime() + days * DAY_MS).toISOString();
const ago = (days) => new Date(NOW.getTime() - days * DAY_MS).toISOString();

// Fake seed users and r7 (accepted by seed donor u1), plus made-up profiles:
//   u9  Sam Smith (donor)     accepted r8 and r11
//   u10 Dana Demo (recipient) posted r8 (accepted by u9), r9 (accepted by u11), r10 (not accepted)
//   u11 Lee Demo (donor)      accepted r9
//   u12 Eve Demo (recipient)  posted r11 (accepted by u9)
function makeData(notices = []) {
  const seed = createSeedData();
  const users = seed.users.map((user) => ({ ...user, isSeed: true }));
  const mine = (fields) => ({ available: false, eligibility: null, lastDonated: "", ...fields });
  users.push(
    mine({ id: "u9", role: "donor", firstName: "Sam Smith", bloodType: "A+", city: "Beirut", contactMethod: "phone", contactValue: "+961 00 000 901" }),
    mine({ id: "u10", role: "requester", firstName: "Dana Demo", bloodType: "B+", city: "Beirut", contactMethod: "email", contactValue: "dana.demo@example.com" }),
    mine({ id: "u11", role: "donor", firstName: "Lee Demo", bloodType: "B+", city: "Tripoli", contactMethod: "email", contactValue: "lee.demo@example.com" }),
    mine({ id: "u12", role: "requester", firstName: "Eve Demo", bloodType: "O+", city: "Saida", contactMethod: "phone", contactValue: "+961 00 000 912" }),
  );
  const requests = seed.requests.filter((request) => request.id === "r7");
  const request = (id, requesterId, bloodType, hospital, city) =>
    ({ id, requesterId, bloodType, hospital, city, urgency: "high", deadline: later(2), createdAt: ago(0) });
  requests.push(
    request("r8", "u10", "A+", "Cedar Demo Hospital", "Beirut"),
    request("r9", "u10", "B+", "North Example Medical Center", "Tripoli"),
    request("r10", "u10", "O+", "Harbor Demo Clinic", "Beirut"),
    request("r11", "u12", "A-", "Citrus Grove Demo Hospital", "Saida"),
  );
  const acceptances = [
    ...seed.acceptances,
    { requestId: "r8", donorId: "u9", acceptedAt: ago(0) },
    { requestId: "r9", donorId: "u11", acceptedAt: ago(0) },
    { requestId: "r11", donorId: "u9", acceptedAt: ago(0) },
  ];
  return { version: 4, users, requests, acceptances, notices };
}

const full = (id, donorId, createdAt = ago(0), name = "Dana Demo") =>
  ({ id, donorId, kind: "cancelled", requesterName: name, bloodType: "A+", hospital: "Cedar Demo Hospital", city: "Beirut", createdAt });
const generic = (id, donorId, createdAt = ago(0)) => ({ id, donorId, kind: "generic", createdAt });

const ids = (list) => list.map((item) => item.id).join(",");
const keys = (object) => Object.keys(object).sort().join(",");

function withStorage(text, currentId, run) {
  const savedData = localStorage.getItem(DATA_KEY);
  const savedUser = localStorage.getItem(USER_KEY);
  try {
    localStorage.setItem(DATA_KEY, text);
    if (currentId) {
      localStorage.setItem(USER_KEY, currentId);
    }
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
const json = (data) => JSON.stringify(data);
const user = (id) => getData().users.find((candidate) => candidate.id === id);

export const tests = [
  // --- Cancel creates a notice for the donor who accepted, and nobody else ---
  ["Cancel notice: the donor who accepted gets one, with the recipient's name and the request",
    () => { const [n] = withCancelNotice(makeData(), "r8", NOW).notices;
      return n.donorId === "u9" && n.kind === "cancelled" && n.requesterName === "Dana Demo" && n.bloodType === "A+" && n.hospital === "Cedar Demo Hospital" && n.city === "Beirut" && n.createdAt === NOW.toISOString(); }],
  ["Cancel notice: exactly one notice, and nobody else (no other donor, no seed donor) gets one",
    () => { const result = withCancelNotice(makeData(), "r8", NOW); return result.notices.length === 1 && ["u1", "u11"].every((id) => noticesFor(result, id).length === 0); }],
  ["Cancel notice: a request nobody accepted creates none", () => withCancelNotice(makeData(), "r10", NOW).notices.length === 0],
  ["Cancel notice: a request that doesn't exist creates none", () => withCancelNotice(makeData(), "r99", NOW).notices.length === 0],
  ["Cancel notice: it holds only the allowed fields (no contact, no reason)",
    () => { const [n] = withCancelNotice(makeData(), "r8", NOW).notices; return keys(n) === "bloodType,city,createdAt,donorId,hospital,id,kind,requesterName"
      && !json(n).includes("dana.demo@example.com") && !json(n).includes("+961"); }],
  ["Cancel notice: the data passed in is not changed", () => { const data = makeData(); const copy = json(data); withCancelNotice(data, "r8", NOW); return json(data) === copy; }],
  ["Cancel notice: new notices get new ids", () => ids(withCancelNotice(makeData([full("n4", "u11")]), "r8", NOW).notices) === "n4,n5"],
  ["Cancel notice: cancelling then removing the request leaves a notice and valid data",
    () => { const data = withoutRequest(withCancelNotice(makeData(), "r8", NOW), "r8"); return data.notices.length === 1 && data.acceptances.every((a) => a.requestId !== "r8") && isValidData(data); }],
  ["Expiry: an expired request does not create a notice",
    () => { const result = withoutExpired(makeData(), new Date(NOW.getTime() + 10 * DAY_MS)); return result.requests.length === 0 && result.notices.length === 0; }],

  // --- A recipient deleting their profile: generic notices only ---
  ["Recipient deletion: each donor who had accepted gets a generic notice (and nobody else)",
    () => { const result = withoutUser(makeData(), "u10", NOW); return result.notices.length === 2 && ids(noticesFor(result, "u9")) !== "" && noticesFor(result, "u11").length === 1 && noticesFor(result, "u1").length === 0; }],
  ["Recipient deletion: the notice is generic, with only id, donorId, kind and createdAt",
    () => withoutUser(makeData(), "u10", NOW).notices.every((n) => n.kind === "generic" && keys(n) === "createdAt,donorId,id,kind")],
  ["Recipient deletion: no name, hospital or city of the deleted recipient is in the data",
    () => { const text = json(withoutUser(makeData(), "u10", NOW)); return !["Dana Demo", "dana.demo@example.com", "Cedar Demo Hospital", '"u10"'].some((p) => text.includes(p)); }],
  ["Recipient deletion: a recipient with no accepted requests creates no notice",
    () => { const data = makeData(); data.acceptances = data.acceptances.filter((a) => a.requestId === "r7"); return withoutUser(data, "u10", NOW).notices.length === 0; }],
  ["Recipient deletion: a donor who accepted two of their requests gets two generic notices",
    () => { const data = makeData(); data.acceptances.push({ requestId: "r10", donorId: "u9", acceptedAt: ago(0) }); return noticesFor(withoutUser(data, "u10", NOW), "u9").length === 2; }],
  ["Recipient deletion: the donors' profiles and the data stay valid",
    () => { const result = withoutUser(makeData(), "u10", NOW); return result.users.some((u) => u.id === "u9") && result.users.some((u) => u.id === "u11") && isValidData(result); }],
  ["Recipient deletion: an earlier full notice naming them becomes generic (their name does not stay behind)",
    () => { const result = withoutUser(makeData([full("n1", "u9")]), "u10", NOW); return !json(result).includes("Dana Demo") && result.notices.find((n) => n.id === "n1").kind === "generic" && isValidData(result); }],
  ["Recipient deletion: a notice naming a different recipient is left alone",
    () => { const result = withoutUser(makeData([full("n1", "u9", ago(0), "Eve Demo")]), "u10", NOW); return result.notices.find((n) => n.id === "n1").requesterName === "Eve Demo"; }],
  ["Recipient deletion: withoutNameInNotices keeps ids, donors and times",
    () => { const [n] = withoutNameInNotices(makeData([full("n7", "u11", "2026-12-01T10:00:00.000Z")]), "Dana Demo").notices; return n.id === "n7" && n.donorId === "u11" && n.createdAt === "2026-12-01T10:00:00.000Z" && n.kind === "generic"; }],

  // --- A donor deleting their profile ---
  ["Donor deletion: their notices are removed, other donors' notices stay",
    () => { const result = withoutUser(makeData([full("n1", "u9"), full("n2", "u11")]), "u9", NOW); return ids(result.notices) === "n2" && isValidData(result); }],
  ["Donor deletion: deleting a donor creates no notices",
    () => withoutUser(makeData(), "u9", NOW).notices.length === 0],

  // --- Dismiss notice, and seven days ---
  ["Dismiss notice: removes that one notice only", () => ids(withoutNotice(makeData([full("n1", "u9"), full("n2", "u9")]), "n1").notices) === "n2"],
  ["Dismiss notice: an unknown id changes nothing", () => withoutNotice(makeData([full("n1", "u9")]), "n9").notices.length === 1],
  ["Dismiss notice: noticesFor lists only that donor's notices", () => ids(noticesFor(makeData([full("n1", "u9"), full("n2", "u11")]), "u11")) === "n2"],
  ["Seven days: the limit is 7", () => NOTICE_DAYS === 7],
  ["Seven days: a notice 6 days 23 hours old is kept", () => !isOldNotice(full("n1", "u9", new Date(NOW.getTime() - 6.99 * DAY_MS).toISOString()), NOW)],
  ["Seven days: a notice exactly 7 days old is removed", () => isOldNotice(full("n1", "u9", ago(7)), NOW)],
  ["Seven days: older notices are removed, newer ones stay",
    () => ids(withoutOldNotices(makeData([full("n1", "u9", ago(9)), full("n2", "u9", ago(1)), generic("n3", "u11", ago(30))]), NOW).notices) === "n2"],
  ["Seven days: nothing to remove changes nothing", () => withoutOldNotices(makeData([full("n1", "u9", ago(1))]), NOW).notices.length === 1],
  ["Seven days: the data passed in is not changed", () => { const data = makeData([full("n1", "u9", ago(9))]); withoutOldNotices(data, NOW); return data.notices.length === 1; }],

  // --- The saved-data check ---
  ["Check: valid full and generic notices are accepted", () => isValidData(makeData([full("n1", "u9"), generic("n2", "u11")]))],
  ["Check: data with no notices is accepted", () => isValidData(makeData())],
  ["Check: a missing notices list is refused", () => { const data = makeData(); delete data.notices; return isValidData(data) === false; }],
  ["Check: a notices list that is not a list is refused", () => { const data = makeData(); data.notices = {}; return isValidData(data) === false; }],
  ["Check: a notice that points at a missing donor is refused", () => isValidData(makeData([full("n1", "u99")])) === false],
  ["Check: a notice that points at a recipient (not a donor) is refused", () => isValidData(makeData([full("n1", "u10")])) === false],
  ["Check: a notice with an extra field (contact or reason) is refused",
    () => isValidData(makeData([{ ...full("n1", "u9"), contact: "+961 00 000 901" }])) === false && isValidData(makeData([{ ...full("n1", "u9"), reason: "x" }])) === false],
  ["Check: a generic notice that carries a name is refused", () => isValidData(makeData([{ ...generic("n1", "u9"), requesterName: "Dana Demo" }])) === false],
  ["Check: a full notice with a missing field is refused", () => { const n = full("n1", "u9"); delete n.hospital; return isValidData(makeData([n])) === false; }],
  ["Check: a notice with an unknown kind, a bad id or a bad time is refused",
    () => [{ ...full("n1", "u9"), kind: "other" }, { ...full("x1", "u9") }, { ...full("n1", "u9"), createdAt: "yesterday" }].every((n) => isValidData(makeData([n])) === false)],
  ["Check: a hospital that isn't in the notice's city, a bad blood type or an empty name is refused",
    () => [{ ...full("n1", "u9"), city: "Tripoli" }, { ...full("n1", "u9"), bloodType: "Z" }, { ...full("n1", "u9"), requesterName: "" }].every((n) => isValidData(makeData([n])) === false)],
  ["Check: two notices with the same id are refused", () => isValidData(makeData([full("n1", "u9"), generic("n1", "u11")])) === false],
  ["Check: a notice that isn't an object is refused", () => isValidData(makeData(["x"])) === false && isValidNotice(null) === false],

  // --- Upgrading saved version 3 data ---
  ["Upgrade: version 3 data keeps its profiles, requests and acceptances, and gets an empty notices list",
    () => { const old = makeData(); old.version = 3; delete old.notices; const upgraded = parseStoredData(json(old), 4);
      return upgraded !== null && upgraded.version === 4 && Array.isArray(upgraded.notices) && upgraded.notices.length === 0 &&
        json(upgraded.users) === json(old.users) && json(upgraded.requests) === json(old.requests) && json(upgraded.acceptances) === json(old.acceptances); }],
  ["Upgrade: damaged version 3 data is still refused", () => { const old = makeData(); old.version = 3; delete old.notices; old.users[0].bloodType = "Z"; return parseStoredData(json(old), 4) === null; }],
  ["Upgrade: version 3 data that already has a notices list is refused (it isn't a real version 3)", () => { const old = makeData(); old.version = 3; return parseStoredData(json(old), 4) === null; }],
  ["Upgrade: version 2 data is still refused", () => { const old = makeData(); old.version = 2; delete old.notices; return parseStoredData(json(old), 4) === null; }],
  ["Upgrade: the app keeps a visitor's registered profiles when it loads version 3 saved data",
    () => { const old = makeData(); old.version = 3; delete old.notices;
      return withStorage(json(old), "u9", () => getData().version === 4 && user("u9") !== undefined && user("u10") !== undefined && getCurrentUser()?.id === "u9" &&
        JSON.parse(localStorage.getItem(DATA_KEY)).version === 4 && JSON.parse(localStorage.getItem(DATA_KEY)).notices.length === 0); }],

  // --- The real store (restores your saved data afterwards) ---
  ["Store: cancelling a request saves a notice for the donor who accepted",
    () => withStorage(json(makeData()), "u10", () => { const ok = cancelRequest("r8", user("u10"), NOW); const saved = JSON.parse(localStorage.getItem(DATA_KEY));
      return ok && saved.notices.length === 1 && saved.notices[0].donorId === "u9" && saved.requests.every((r) => r.id !== "r8"); })],
  ["Store: a recipient who isn't the owner can't cancel, so no notice is made",
    () => withStorage(json(makeData()), "u12", () => cancelRequest("r8", user("u12"), NOW) === false && getData().notices.length === 0)],
  ["Store: only the donor it belongs to can press Dismiss notice",
    () => withStorage(json(makeData([full("n1", "u9")])), "u9", () => dismissNotice("n1", user("u11")) === false && dismissNotice("n1", user("u10")) === false && getData().notices.length === 1 && dismissNotice("n1", user("u9")) === true && getData().notices.length === 0)],
  ["Store: after Dismiss notice, no notice and no recipient name field is left in the saved text",
    () => withStorage(json(makeData()), "u10", () => { cancelRequest("r8", user("u10"), NOW); dismissNotice(getData().notices[0].id, user("u9"));
      const raw = localStorage.getItem(DATA_KEY); return !raw.includes("requesterName") && JSON.parse(raw).notices.length === 0; })],
  ["Store: the recipient's name is not in a notice after they delete their profile",
    () => withStorage(json(makeData()), "u10", () => { cancelRequest("r8", user("u10"), NOW); deleteMyData("u10", NOW);
      const raw = localStorage.getItem(DATA_KEY); return !raw.includes("Dana Demo") && !raw.includes("requesterName") && parseStoredData(raw, 4) !== null; })],
  ["Store: deleting a recipient saves generic notices for the donors",
    () => withStorage(json(makeData()), "u10", () => { deleteMyData("u10", NOW); const { notices } = JSON.parse(localStorage.getItem(DATA_KEY)); return notices.length === 2 && notices.every((n) => n.kind === "generic"); })],
  ["Store: deleting a donor removes their notices from saved data",
    () => withStorage(json(makeData([full("n1", "u9"), full("n2", "u11")])), "u9", () => { deleteMyData("u9", NOW); return ids(JSON.parse(localStorage.getItem(DATA_KEY)).notices) === "n2"; })],
  ["Store: notices older than 7 days are removed on load",
    () => withStorage(json(makeData([full("n1", "u9", ago(8)), full("n2", "u9", ago(2))])), "u9", () => ids(getData().notices) === "n2" && ids(JSON.parse(localStorage.getItem(DATA_KEY)).notices) === "n2")],
  ["Store: removeOldNotices removes them while the page is open, and says how many",
    () => withStorage(json(makeData([full("n1", "u9", ago(2))])), "u9", () => removeOldNotices(NOW) === 0 && removeOldNotices(new Date(NOW.getTime() + 6 * DAY_MS)) === 1 && getData().notices.length === 0)],
  ["Store: Reset demo data clears notices",
    () => withStorage(json(makeData([full("n1", "u9")])), "u9", () => { resetDemoData(); return getData().notices.length === 0 && JSON.parse(localStorage.getItem(DATA_KEY)).notices.length === 0; })],

  // --- The banner ---
  ["Banner: one banner per notice, each with a Dismiss notice button; a full notice names the recipient and request",
    () => { const box = document.createElement("div"); document.body.append(box);
      try { renderNotices(box, [full("n1", "u9"), generic("n2", "u9")]);
        return box.children.length === 2 && box.hidden === false && box.querySelectorAll("button").length === 2 &&
          box.children[0].textContent.includes("Dana Demo cancelled the request for A+ blood at Cedar Demo Hospital, Beirut"); } finally { box.remove(); } }],
  ["Banner: a generic notice says only that a request was cancelled",
    () => { const box = document.createElement("div"); document.body.append(box);
      try { renderNotices(box, [generic("n2", "u9")]); return box.textContent.includes("A request you accepted was cancelled.") && !box.textContent.includes("Dana"); } finally { box.remove(); } }],
  ["Banner: Dismiss notice passes the notice id on", () => { const box = document.createElement("div"); const got = [];
    renderNotices(box, [full("n1", "u9"), generic("n2", "u9")], (id) => got.push(id)); box.querySelectorAll("button")[1].click(); return got.join() === "n2"; }],
  ["Banner: with no notices it is empty and hidden", () => { const box = document.createElement("div"); renderNotices(box, []); return box.hidden === true && box.children.length === 0; }],
  ["Banner: a name is shown as plain text, never as HTML",
    () => { const box = document.createElement("div"); renderNotices(box, [full("n1", "u9", ago(0), "<b>Sam</b>")]); return box.querySelector("b") === null && box.textContent.includes("<b>Sam</b>"); }],
  ["Banner text: comes from i18n.js",
    () => t("noticeGotIt") === "Dismiss notice" && t("noticeGeneric").startsWith("A request you accepted was cancelled.") && t("noticeCancelled", { name: "A", bloodType: "B", hospital: "C", city: "D" }).startsWith("Request cancelled: A cancelled")],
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
