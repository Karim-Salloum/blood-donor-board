// Automatic tests for a donor withdrawing an accepted request (step 11c): the fixed
// reasons, the state afterwards, the recipient's notice, its clean-up, the saved-data
// check, the upgrade from versions 3 and 4, the box and the folding card. The store
// tests briefly write to localStorage and ALWAYS put your saved demo data back.

import { WITHDRAW_REASONS, checkWithdraw, withWithdrawal, checkAccept, withAcceptance, acceptanceView, myAcceptedRequests } from "../js/acceptance.js";
import { noticesFor, noticeOwnerId, withWithdrawNotice, withoutNotice, withoutOldNotices, withoutUserNotices } from "../js/notices.js";
import { withoutUser } from "../js/profiles.js";
import { withoutExpired, withoutRequest } from "../js/requests.js";
import { isValidData, isValidNotice, parseStoredData } from "../js/data-check.js";
import { createRequestCard, renderAccepted, renderBoard, showRefusal } from "../js/board.js";
import { createConfirmBox } from "../js/confirm-box.js";
import { renderNotices } from "../js/notice-banner.js";
import { noteCards, foldCards } from "../js/ghost.js";
import { canAnimate } from "../js/motion.js";
import { loadData, getData, withdrawAcceptance, acceptRequest, cancelRequest, deleteMyData, dismissNotice, removeExpiredRequests, resetDemoData, getCurrentUser } from "../js/store.js";
import { createSeedData } from "../js/seed.js";
import { t } from "../js/i18n.js";
import { loadIndexPage, runAll } from "./form-fixture.js";

const DATA_KEY = "bloodDonorBoard.data";
const USER_KEY = "bloodDonorBoard.currentUserId";
const DAY_MS = 24 * 60 * 60 * 1000;
const NOW = new Date();
const later = (days) => new Date(NOW.getTime() + days * DAY_MS);
const REASON = "cant-get-there";

// Fake seed users (r7 belongs to seed recipient u7), plus made-up profiles:
//   u9  Sam Smith (donor)     accepted r8 and r7
//   u10 Dana Demo (recipient) posted r8 (accepted by u9) and r9 (open)
//   u11 Lee Demo (donor)      accepted nothing, matches r8 too
function makeData(notices = []) {
  const seed = createSeedData();
  const users = seed.users.map((user) => ({ ...user, isSeed: true }));
  const mine = (fields) => ({ available: false, eligibility: null, lastDonated: "", ...fields });
  const ready = { available: true, eligibility: { outcome: "may-donate" } };
  users.push(
    mine({ id: "u9", role: "donor", firstName: "Sam Smith", bloodType: "O-", city: "Beirut", contactMethod: "phone", contactValue: "+961 00 000 901", ...ready }),
    mine({ id: "u10", role: "requester", firstName: "Dana Demo", bloodType: "B+", city: "Beirut", contactMethod: "email", contactValue: "dana.demo@example.com" }),
    mine({ id: "u11", role: "donor", firstName: "Lee Demo", bloodType: "O-", city: "Beirut", contactMethod: "email", contactValue: "lee.demo@example.com", ...ready }),
  );
  const request = (id, bloodType) => ({ id, requesterId: "u10", bloodType, hospital: "Cedar Demo Hospital", city: "Beirut",
    urgency: "high", deadline: later(2).toISOString(), createdAt: NOW.toISOString() });
  return {
    version: 5,
    users,
    requests: [...seed.requests.filter((item) => item.id === "r7"), request("r8", "B+"), request("r9", "A+")],
    acceptances: [
      { requestId: "r7", donorId: "u9", acceptedAt: NOW.toISOString() },
      { requestId: "r8", donorId: "u9", acceptedAt: NOW.toISOString() },
    ],
    notices,
  };
}

const withdrawn = (changes = {}) => ({ id: "n1", recipientId: "u10", donorId: "u9", kind: "withdrawn", bloodType: "B+",
  hospital: "Cedar Demo Hospital", city: "Beirut", reason: REASON, createdAt: NOW.toISOString(), ...changes });
const without = (notice, field) => { const copy = { ...notice }; delete copy[field]; return copy; };

const json = JSON.stringify;
const who = (data, id) => data.users.find((user) => user.id === id);
const requestOf = (data, id) => data.requests.find((request) => request.id === id);
const check = (data, requestId, donorId, reason = REASON, now = NOW) => checkWithdraw(data, requestId, who(data, donorId), reason, now);
const withdraw = (data = makeData()) => withWithdrawal(data, "r8", who(data, "u9"), REASON, NOW).data;
const noticeAfter = () => withWithdrawNotice(makeData(), "r8", REASON, NOW).notices[0];
const DONOR_DETAILS = ["Sam", "Smith", "901", "+961", "@example.com", "phone", "O-"];

function withStorage(data, currentId, run) {
  const saved = [DATA_KEY, USER_KEY].map((key) => [key, localStorage.getItem(key)]);
  try {
    localStorage.setItem(DATA_KEY, typeof data === "string" ? data : json(data));
    localStorage.setItem(USER_KEY, currentId);
    loadData();
    return run();
  } finally {
    for (const [key, value] of saved) {
      if (value === null) {
        localStorage.removeItem(key);
      } else {
        localStorage.setItem(key, value);
      }
    }
  }
}
const savedText = () => localStorage.getItem(DATA_KEY);
const savedData = () => JSON.parse(savedText());

// The card of the donor who accepted, on the page, with its box.
function withCard(run) {
  const log = [];
  const card = createRequestCard(requestOf(makeData(), "r8"), { view: { state: "mine" }, onWithdraw: (...args) => log.push(args) });
  document.body.append(card);
  const part = {
    card, log,
    trigger: card.querySelector(".danger-outline-button"),
    box: card.querySelector(".confirm-box"),
    confirm: card.querySelector(".danger-button"),
    keep: card.querySelector(".secondary-button"),
    radios: [...card.querySelectorAll("input[type=radio]")],
    error: card.querySelector(".field-error"),
  };
  try {
    return run(part);
  } finally {
    document.body.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true })); // closes it, so no listener stays
    card.remove();
  }
}

// The real board of index.html, drawn for the donor.
async function withBoard(run) {
  const page = await loadIndexPage();
  const holder = document.createElement("div");
  for (const id of ["accepted-section", "board-title"]) {
    holder.append(document.importNode(page.getElementById(id).closest("section"), true));
  }
  document.body.append(holder);
  const draw = (data) => {
    const donor = who(data, "u9");
    const viewOf = (request) => acceptanceView(data, request, donor, NOW);
    const accepted = myAcceptedRequests(data, donor, NOW);
    renderAccepted(accepted, { user: donor, viewOf });
    document.getElementById("accepted-section").hidden = accepted.length === 0;
    renderBoard(data.requests.filter((request) => !accepted.includes(request)), { user: donor, viewOf });
  };
  try {
    return await run(draw);
  } finally {
    holder.remove();
  }
}

const tests = [
  // --- The reason ---
  ["Reason: the fixed list has exactly the four values", () => WITHDRAW_REASONS.join() === "cant-get-there,no-longer-available,by-mistake,other"],
  ["Reason: every value has its own words", () => new Set(WITHDRAW_REASONS.map((value) => t(`withdrawReason_${value}`))).size === 4 &&
    WITHDRAW_REASONS.every((value) => !t(`withdrawReason_${value}`).includes("withdrawReason"))],
  ["Reason: every value on the list is accepted", () => WITHDRAW_REASONS.every((value) => check(makeData(), "r8", "u9", value).ok)],
  ["Reason: anything else is refused (unknown, empty, missing, other case, the words, a list, an inherited name)",
    () => ["ill", "", null, "Other", " other", "I accepted by mistake", ["other"], "toString", 0].every((value) => check(makeData(), "r8", "u9", value).reason === "badReason") &&
      checkWithdraw(makeData(), "r8", who(makeData(), "u9"), undefined, NOW).reason === "badReason"],
  ["Reason: a refused reason changes nothing", () => { const data = makeData(); const before = json(data);
    const result = withWithdrawal(data, "r8", who(data, "u9"), "ill", NOW); return !result.ok && result.data === undefined && json(data) === before; }],

  // --- Who and when ---
  ["Withdraw refused: another donor, or a request nobody accepted", () => check(makeData(), "r8", "u11").reason === "notYours" && check(makeData(), "r9", "u9").reason === "notYours"],
  ["Withdraw refused: a recipient, or nobody being viewed", () => check(makeData(), "r8", "u10").reason === "notDonor" && check(makeData(), "r8", "u99").reason === "notDonor"],
  ["Withdraw refused: a request that doesn't exist", () => check(makeData(), "r99", "u9").reason === "noRequest"],
  ["Withdraw refused: at the deadline and after it, but not just before", () => {
    const deadline = later(2).getTime();
    return check(makeData(), "r8", "u9", REASON, new Date(deadline)).reason === "expired" && check(makeData(), "r8", "u9", REASON, new Date(deadline + 1)).reason === "expired" &&
      check(makeData(), "r8", "u9", REASON, new Date(deadline - 1)).ok;
  }],
  ["Withdraw: a donor who no longer matches (not available now) can still withdraw", () => { const data = makeData(); who(data, "u9").available = false; return check(data, "r8", "u9").ok; }],
  ["Withdraw refused: every refusal has its own message", () => ["badReason", "notDonor", "noRequest", "expired", "notYours"].every((reason) => t(`withdrawRefused_${reason}`).length > 20)],

  // --- The state afterwards ---
  ["After: only that acceptance is gone, and the data is valid", () => { const data = withdraw(); return data.acceptances.map((item) => item.requestId).join() === "r7" && isValidData(data); }],
  ["After: the request is unchanged, with the same deadline", () => { const data = makeData(); return json(withdraw(data).requests) === json(data.requests); }],
  ["After: the data passed in is not changed", () => { const data = makeData(); const before = json(data); withdraw(data); withWithdrawNotice(data, "r8", REASON, NOW); return json(data) === before; }],
  ["After: the recipient no longer gets the donor's name or contact", () => { const data = withdraw(); const view = acceptanceView(data, requestOf(data, "r8"), who(data, "u10"), NOW); return view.state === "open" && !("contact" in view); }],
  ["After: another matching donor can accept", () => { const data = withdraw(); return withAcceptance(data, "r8", who(data, "u11"), NOW).ok; }],
  ["After: the same donor can accept again, and withdraw again", () => { const data = withdraw(); const again = withAcceptance(data, "r8", who(data, "u9"), NOW); return again.ok && check(again.data, "r8", "u9").ok; }],
  ["After: a second withdrawal is refused", () => check(withdraw(), "r8", "u9").reason === "notYours"],
  ["After: a donor who no longer matches can't accept again", () => { const data = withdraw(); who(data, "u9").available = false; return checkAccept(data, "r8", who(data, "u9"), NOW).reason === "notMatching"; }],

  // --- The notice ---
  ["Withdraw notice: it holds exactly the request's details, the two ids, the reason and the time", () => json(noticeAfter()) === json(withdrawn())],
  ["Withdraw notice: it never holds the donor's name, contact or blood type", () => !DONOR_DETAILS.some((detail) => json(noticeAfter()).includes(detail))],
  ["Withdraw notice: only the recipient sees it, not the donor who withdrew", () => { const data = makeData([withdrawn()]);
    return noticeOwnerId(withdrawn()) === "u10" && noticesFor(data, "u10").length === 1 && noticesFor(data, "u9").length === 0 && noticesFor(data, "u11").length === 0; }],
  ["Withdraw notice: a fake recipient gets none", () => withWithdrawNotice(makeData(), "r7", REASON, NOW).notices.length === 0],
  ["Withdraw notice: none for a request nobody accepted or that doesn't exist", () => withWithdrawNotice(makeData(), "r9", REASON, NOW).notices.length === 0 && withWithdrawNotice(makeData(), "r99", REASON, NOW).notices.length === 0],
  ["Withdraw notice: it gets the next free id", () => withWithdrawNotice(makeData([withdrawn({ id: "n4" })]), "r8", REASON, NOW).notices[1].id === "n5"],
  ["Withdraw banner: it says what happened and why, with a Dismiss notice button", () => { const box = document.createElement("div"); renderNotices(box, [withdrawn()]);
    return box.querySelector("p").textContent === "Your request for B+ blood at Cedar Demo Hospital, Beirut is open again, because the donor withdrew. Reason given: I can't get there in time." && box.querySelector("button").textContent === "Dismiss notice"; }],
  ["Withdraw banner: no donor name, contact or id in its text or markup", () => { const box = document.createElement("div"); renderNotices(box, [withdrawn()]); return !["Sam", "Smith", "+961", "@example.com", "u9"].some((detail) => box.outerHTML.includes(detail)); }],

  // --- Clean-up ---
  ["Withdraw notice: dismissing removes it", () => withoutNotice(makeData([withdrawn()]), "n1").notices.length === 0],
  ["Withdraw notice: kept for just under 7 days, removed at 7", () => { const data = makeData([withdrawn()]); return withoutOldNotices(data, later(6.99)).notices.length === 1 && withoutOldNotices(data, later(7)).notices.length === 0; }],
  ["Withdraw notice: removed when the donor deletes their data, with no trace of their id", () => { const result = withoutUser(makeData([withdrawn()]), "u9", NOW); return result.notices.length === 0 && !json(result).includes('"u9"') && isValidData(result); }],
  ["Withdraw notice: removed when the recipient deletes their data", () => { const result = withoutUser(makeData([withdrawn()]), "u10", NOW); return result.notices.every((notice) => notice.kind === "generic") && !json(result).includes('"u10"') && isValidData(result); }],
  ["Withdraw notice: somebody else's deletion leaves it alone", () => withoutUserNotices(makeData([withdrawn()]), "u11").notices.length === 1],
  ["No withdraw notice: expiry", () => withoutExpired(makeData(), later(10)).notices.length === 0],
  ["No withdraw notice: a donor or a recipient deleting their profile", () => ["u9", "u10"].every((id) => withoutUser(makeData(), id, NOW).notices.every((notice) => notice.kind !== "withdrawn"))],
  ["Withdraw notice: it may stay when its request is gone, and the data is still valid", () => isValidData(withoutRequest(makeData([withdrawn()]), "r8"))],

  // --- The saved-data check ---
  ["Check: a withdraw notice with each reason is accepted", () => WITHDRAW_REASONS.every((reason) => isValidData(makeData([withdrawn({ reason })])))],
  ["Check: an unknown, empty or missing reason is refused", () => ["ill", "", null, ["other"]].every((reason) => !isValidData(makeData([withdrawn({ reason })]))) && !isValidData(makeData([without(withdrawn(), "reason")]))],
  ["Check: a donor name, contact or any other extra field is refused", () => [{ donorName: "Sam Smith" }, { requesterName: "Dana Demo" }, { contactValue: "+961 00 000 901" }, { note: "x" }].every((extra) => !isValidData(makeData([withdrawn(extra)])))],
  ["Check: every field is needed", () => Object.keys(withdrawn()).every((field) => !isValidNotice(without(withdrawn(), field), new Set(["u9"]), new Set(["u10"])))],
  ["Check: a missing or wrong recipient or donor is refused", () => [{ recipientId: "u99" }, { recipientId: "u9" }, { donorId: "u99" }, { donorId: "u10" }].every((change) => !isValidData(makeData([withdrawn(change)])))],
  ["Check: a wrong blood type, city, hospital, time or kind is refused", () => [{ bloodType: "Z" }, { city: "Paris" }, { city: "Tripoli" }, { hospital: "x" }, { createdAt: "today" }, { kind: "toString" }, { kind: ["withdrawn"] }].every((change) => !isValidData(makeData([withdrawn(change)])))],
  ["Check: a reason in an acceptance, a request or a user is refused", () => ["acceptances", "requests", "users"].every((list) => { const data = makeData(); data[list].at(-1).reason = REASON; return !isValidData(data); })],

  // --- Upgrading saved data ---
  ["Upgrade: version 4 data keeps everything, notices included; only the number changes", () => {
    const old = { ...makeData([{ id: "n1", donorId: "u9", kind: "generic", createdAt: NOW.toISOString() }]), version: 4 };
    return json(parseStoredData(json(old), 5)) === json({ ...old, version: 5 });
  }],
  ["Upgrade: version 3 data goes all the way to 5 and keeps its profiles", () => { const old = { ...without(makeData(), "notices"), version: 3 }; const now = parseStoredData(json(old), 5);
    return now.version === 5 && now.notices.length === 0 && json(now.users) === json(old.users) && json(now.acceptances) === json(old.acceptances); }],
  ["Upgrade: damaged version 4 data, version 2 and a future version are refused", () => { const bad = { ...makeData(), version: 4 }; bad.users[0].city = "Paris";
    return [bad, { ...makeData(), version: 2 }, { ...makeData(), version: 6 }].every((data) => parseStoredData(json(data), 5) === null); }],
  ["Upgrade: the app keeps the registered profiles and who is being viewed", () => withStorage({ ...makeData(), version: 4 }, "u9", () => getCurrentUser()?.id === "u9" && savedData().version === 5 && savedData().users.some((user) => user.id === "u10"))],
  ["Damaged: saved data with an unknown reason falls back to the fake data", () => withStorage(makeData([withdrawn({ reason: "ill" })]), "u9", () => getCurrentUser() === null && getData().notices.length === 0 && getData().users.every((user) => user.isSeed))],

  // --- The real store ---
  ["Store: withdrawing saves the notice and removes the acceptance", () => withStorage(makeData(), "u9", () => withdrawAcceptance("r8", getCurrentUser(), REASON, NOW).ok &&
    savedData().acceptances.every((item) => item.requestId !== "r8") && json(savedData().notices) === json([withdrawn()]) && parseStoredData(savedText(), 5) !== null)],
  ["Store: the reason is saved once, in the notice, and gone after Dismiss notice", () => withStorage(makeData(), "u9", () => { withdrawAcceptance("r8", getCurrentUser(), REASON, NOW);
    const once = savedText().split(REASON).length === 2; return once && dismissNotice("n1", who(getData(), "u10")) && !savedText().includes(REASON) && !savedText().includes('"reason"'); })],
  ["Store: a refused withdrawal leaves the saved text exactly as it was", () => withStorage(makeData(), "u9", () => { const before = savedText();
    return !withdrawAcceptance("r8", getCurrentUser(), "ill", NOW).ok && !withdrawAcceptance("r8", who(getData(), "u11"), REASON, NOW).ok && !withdrawAcceptance("r8", getCurrentUser(), REASON, later(3)).ok && savedText() === before; })],
  ["Store: only the recipient can dismiss it", () => withStorage(makeData([withdrawn()]), "u10", () => !dismissNotice("n1", who(getData(), "u9")) && !dismissNotice("n1", who(getData(), "u11")) && !dismissNotice("n1", null) && dismissNotice("n1", getCurrentUser()))],
  ["Store: accept, withdraw and accept again", () => withStorage(makeData(), "u9", () => withdrawAcceptance("r8", getCurrentUser(), "other", NOW).ok && acceptRequest("r8", getCurrentUser(), NOW).ok && savedData().acceptances.length === 2)],
  ["Store: Reset demo data, and either person's Delete my data, remove the notice", () => withStorage(makeData([withdrawn()]), "u9", () => { resetDemoData(); return !savedText().includes(REASON); }) &&
    ["u9", "u10"].every((id) => withStorage(makeData([withdrawn()]), id, () => { deleteMyData(id, NOW); return !savedText().includes(REASON); }))],
  ["Store: after a withdrawal, cancelling tells no donor", () => withStorage(makeData(), "u10", () => { withdrawAcceptance("r8", who(getData(), "u9"), REASON, NOW); cancelRequest("r8", getCurrentUser(), NOW); return getData().notices.every((notice) => notice.kind === "withdrawn"); })],
  ["Store: a request that expired is removed without a notice", () => withStorage(makeData(), "u9", () => { removeExpiredRequests(later(3)); return getData().notices.length === 0 && withdrawAcceptance("r8", getCurrentUser(), REASON, later(3)).reason === "noRequest"; })],

  // --- The card and its box ---
  ["Card: only the donor who accepted gets the button", () => { const request = requestOf(makeData(), "r8"); const text = (view) => createRequestCard(request, { view }).textContent;
    return text({ state: "mine" }).includes("Withdraw my acceptance") && [{ state: "taken" }, { state: "open", canAccept: true }, { state: "owner", contact: { name: "A", method: "email", value: "a@example.com" } }].every((view) => !text(view).includes("Withdraw")); }],
  ["Box: outlined button with an icon and words, and no hold", () => withCard(({ trigger, confirm }) => trigger.querySelector("svg") !== null && trigger.textContent === "Withdraw my acceptance" && !confirm.classList.contains("hold-button"))],
  ["Box: 'Keep my acceptance' has the focus, nothing is picked, and the confirm button looks switched off", () => withCard(({ trigger, keep, confirm, radios }) => { trigger.click();
    return document.activeElement === keep && keep.textContent === "Keep my acceptance" && radios.length === 4 && radios.every((radio) => !radio.checked) && confirm.getAttribute("aria-disabled") === "true"; })],
  ["Box: confirming without a reason does nothing but say what is missing", () => withCard(({ trigger, confirm, error, log, box, radios, card }) => { trigger.click(); confirm.click();
    return log.length === 0 && !box.hidden && error.textContent === "Please choose a reason." && card.querySelector("fieldset").getAttribute("aria-invalid") === "true" && document.activeElement === radios[0]; })],
  ["Box: picking a reason clears the message, and confirming passes the value on once", () => withCard(({ trigger, confirm, error, log, radios, box }) => { trigger.click(); confirm.click(); radios[2].click();
    const ready = error.textContent === "" && confirm.getAttribute("aria-disabled") === "false"; confirm.click(); return ready && json(log) === json([["r8", "by-mistake"]]) && box.hidden; })],
  ["Box: 'Keep my acceptance' and Escape change nothing and forget the choice", () => withCard(({ trigger, keep, confirm, radios, log, box }) => [() => keep.click(), () => document.body.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }))].every((close) => {
    trigger.click(); radios[1].click(); close(); return box.hidden && radios.every((radio) => !radio.checked) && confirm.getAttribute("aria-disabled") === "true" && log.length === 0; }))],
  ["Box: two boxes don't share their radio buttons", () => withCard((one) => withCard((two) => one.radios[0].name !== two.radios[0].name))],
  ["Box: boxes without choices work as before", () => { const trigger = document.createElement("button"); let count = 0; const box = createConfirmBox({ trigger, message: "a", confirmLabel: "b", keepLabel: "c", onConfirm: () => { count += 1; } });
    trigger.click(); box.element.querySelector(".danger-button").click(); return count === 1 && box.element.querySelector("input, fieldset") === null; }],

  // --- Folding away ---
  ["Withdraw ghost: the card folds with no name, contact, reason or control in it", () => withBoard((draw) => {
    draw(makeData());
    const noted = noteCards();
    draw(withdraw());
    foldCards(noted, ["r8"]);
    const ghosts = [...document.querySelectorAll("#accepted-section .ghost")];
    const open = document.querySelector('#board-positive .request-card:not(.ghost)[data-request-id="r8"]');
    return open !== null && open.textContent.includes("Accept this request") && (canAnimate()
      ? ghosts.length === 1 && ghosts[0].inert && !ghosts[0].querySelector("button, input, [id]") && !["Sam", "Dana", "+961", "@example.com", "I can't", "Withdraw"].some((text) => ghosts[0].outerHTML.includes(text))
      : ghosts.length === 0);
  })],
  ["Box ghost: the picture of the box doesn't hold which reason was picked", () => withCard(({ trigger, radios, keep, card }) => { const before = window.scrollY; card.scrollIntoView({ behavior: "instant", block: "center" }); trigger.click(); radios[1].click(); keep.click();
    const ghost = card.querySelector(".ghost"); window.scrollTo(0, before); return canAnimate() ? ghost !== null && ghost.querySelector("input, button, [id], [checked]") === null : ghost === null; })],
  ["Refusal: when the accepted section is hidden, the message is still visible", () => withBoard((draw) => { draw({ ...makeData(), acceptances: [] });
    const message = showRefusal({ list: document.getElementById("board-accepted"), index: 0, id: "r8" }, "x"); return message.tagName === "P" && message.closest("[hidden]") === null; })],
];

export const runTests = () => runAll(tests);
