// Automatic tests for accepting a request and revealing the contact (step 11).
// They use made-up data, never touch localStorage, and draw only into temporary
// board elements that are removed afterwards.

import { checkAccept, withAcceptance, acceptanceView, acceptanceFor, myAcceptedRequests } from "../js/acceptance.js";
import { withoutRequest, withoutExpired } from "../js/requests.js";
import { createRequestCard, renderBoard, renderAccepted } from "../js/board.js";
import { isValidData, parseStoredData } from "../js/data-check.js";
import { createSeedData } from "../js/seed.js";
import { runAll } from "./form-fixture.js";

const VERSION = 4;
const NOW = new Date();

// Seed data (with r4 already expired) and no acceptances, unless given.
function dataWith(acceptances = []) {
  const data = createSeedData();
  data.version = VERSION;
  for (const user of data.users) {
    user.isSeed = true;
  }
  data.acceptances = acceptances;
  return data;
}

const user = (data, id) => data.users.find((candidate) => candidate.id === id);
const accept = (data, requestId, donorId) => withAcceptance(data, requestId, user(data, donorId), NOW);
// Rami (u1, O-, Beirut) accepts r1 (A+, Beirut, posted by Sara, u7).
const afterAccept = () => { const data = dataWith(); return accept(data, "r1", "u1").data; };
const RAMI_PHONE = "+961 00 000 001";
const SARA_PHONE = "+961 00 000 007";

const contactBox = (contact) => createRequestCard(createSeedData().requests[0], { view: { state: "owner", contact } }).querySelector(".contact-line");

// Replaces the clipboard for one test. `run` gets the list of what was copied.
async function withClipboard(run, { refuse = false, missing = false } = {}) {
  const copied = [];
  const writeText = async (text) => {
    if (refuse) {
      throw new Error("refused");
    }
    copied.push(text);
  };
  Object.defineProperty(navigator, "clipboard", { value: missing ? undefined : { writeText }, configurable: true });
  try {
    return await run(copied);
  } finally {
    delete navigator.clipboard;
  }
}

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

// Draws the board for one viewer. Returns everything the page holds (text and
// markup, so attributes count too) and the accepts that were asked for.
function drawFor(data, viewer) {
  return withBoardElements(() => {
    const accepted = [];
    renderBoard(data.requests, {
      user: viewer,
      viewOf: (request) => acceptanceView(data, request, viewer, NOW),
      onAccept: (id) => accepted.push(id),
    });
    const html = document.getElementById("board-positive").outerHTML + document.getElementById("board-negative").outerHTML;
    const buttons = [...document.querySelectorAll("#board-positive button, #board-negative button")];
    return { html, buttons, accepted };
  });
}

const allContacts = (data) => data.users.map((item) => item.contactValue);

export const tests = [
  // --- Accepting: success ---
  ["Accept: a matching donor can accept an open request", () => checkAccept(dataWith(), "r1", user(dataWith(), "u1"), NOW).ok === true],
  ["Accept: it adds exactly { requestId, donorId, acceptedAt }",
    () => { const [item] = afterAccept().acceptances; return Object.keys(item).sort().join() === "acceptedAt,donorId,requestId" && item.requestId === "r1" && item.donorId === "u1" && !Number.isNaN(Date.parse(item.acceptedAt)); }],
  ["Accept: the data passed in is not changed", () => { const data = dataWith(); accept(data, "r1", "u1"); return data.acceptances.length === 0; }],
  ["Accept: the data is still valid saved data afterwards", () => isValidData(afterAccept()) === true],

  // --- Accepting: refused ---
  ["Accept refused: a donor in another city does not match", () => accept(dataWith(), "r1", "u3").reason === "notMatching"],
  ["Accept refused: a donor with the wrong blood type does not match (B+ for A+ in Tripoli)", () => accept(dataWith(), "r6", "u3").reason === "notMatching"],
  ["Accept refused: a donor who is not available now does not match", () => accept(dataWith(), "r1", "u4").reason === "notMatching" && accept(dataWith(), "r5", "u5").reason === "notMatching"],
  ["Accept refused: a donor who is not eligible does not match", () => accept(dataWith(), "r6", "u6").reason === "notMatching"],
  ["Accept refused: a recipient can't accept", () => accept(dataWith(), "r1", "u8").reason === "notDonor"],
  ["Accept refused: nobody being viewed can't accept", () => withAcceptance(dataWith(), "r1", null, NOW).reason === "notDonor"],
  ["Accept refused: a made-up donor object is checked against the saved users",
    () => withAcceptance(dataWith(), "r1", { id: "u99", role: "donor" }, NOW).reason === "notMatching"],
  ["Accept refused: an expired request can't be accepted (r4 is past its deadline)", () => accept(dataWith(), "r4", "u3").reason === "expired"],
  ["Accept refused: a deadline reached exactly now counts as expired",
    () => { const data = dataWith(); data.requests[0].deadline = NOW.toISOString(); return accept(data, "r1", "u1").reason === "expired"; }],
  ["Accept refused: a request that doesn't exist", () => accept(dataWith(), "r99", "u1").reason === "noRequest"],
  ["Accept refused: a refusal changes nothing", () => { const data = dataWith(); const result = accept(data, "r1", "u3"); return result.data === undefined && data.acceptances.length === 0; }],

  // --- Double accept ---
  ["Double accept: the same donor twice is refused", () => accept(afterAccept(), "r1", "u1").reason === "alreadyYours"],
  ["Double accept: a second donor is refused (one donor per request)", () => accept(afterAccept(), "r1", "u2").reason === "taken"],
  ["Double accept: a refused second accept leaves exactly one acceptance", () => { const data = afterAccept(); accept(data, "r1", "u2"); return data.acceptances.length === 1; }],
  ["Double accept: the same donor can accept a different request", () => accept(afterAccept(), "r2", "u1").ok === true],
  ["Double accept: data with two acceptances for one request is refused as saved data",
    () => { const data = dataWith([{ requestId: "r1", donorId: "u1", acceptedAt: NOW.toISOString() }, { requestId: "r1", donorId: "u2", acceptedAt: NOW.toISOString() }]); return isValidData(data) === false; }],

  // --- Who may know what (the view each person gets) ---
  ["Hidden before accepting: the recipient's view of an open request holds no contact", () => { const view = acceptanceView(dataWith(), dataWith().requests[0], user(dataWith(), "u7"), NOW); return view.state === "open" && !("contact" in view); }],
  ["Hidden before accepting: no view for anyone contains any user's contact",
    () => { const data = dataWith(); return ["u1", "u2", "u7", "u8", null].every((id) => data.requests.every((request) => { const text = JSON.stringify(acceptanceView(data, request, id && user(data, id), NOW)); return allContacts(data).every((value) => !text.includes(value)); })); }],
  ["Contact: the recipient who posted the request gets the donor's contact",
    () => { const data = afterAccept(); const view = acceptanceView(data, data.requests[0], user(data, "u7"), NOW); return view.state === "owner" && view.contact.value === RAMI_PHONE && view.contact.name === "Rami" && view.contact.method === "phone"; }],
  ["Contact: the accepting donor gets no contact, not even their own, and not the recipient's",
    () => { const data = afterAccept(); const view = acceptanceView(data, data.requests[0], user(data, "u1"), NOW); const text = JSON.stringify(view); return view.state === "mine" && !text.includes(SARA_PHONE) && !text.includes(RAMI_PHONE); }],
  ["Contact: another donor gets nothing", () => { const data = afterAccept(); const view = acceptanceView(data, data.requests[0], user(data, "u2"), NOW); return view.state === "taken" && JSON.stringify(view) === '{"state":"taken"}'; }],
  ["Contact: another recipient gets nothing", () => { const data = afterAccept(); const view = acceptanceView(data, data.requests[0], user(data, "u8"), NOW); return JSON.stringify(view) === '{"state":"taken"}'; }],
  ["Contact: nobody being viewed gets nothing", () => { const data = afterAccept(); return JSON.stringify(acceptanceView(data, data.requests[0], null, NOW)) === '{"state":"taken"}'; }],
  ["Contact: a donor with the owner's id (wrong role) gets nothing",
    () => { const data = afterAccept(); return acceptanceView(data, data.requests[0], { id: "u7", role: "donor" }, NOW).state === "taken"; }],
  ["Contact: the accepted request is the other recipient's, so Sara sees nothing there (r3 belongs to Hadi)",
    () => { const data = dataWith(); data.acceptances = [{ requestId: "r3", donorId: "u3", acceptedAt: NOW.toISOString() }]; return acceptanceView(data, data.requests.find((item) => item.id === "r3"), user(data, "u7"), NOW).state === "taken"; }],

  // --- What the page holds (nothing hidden in the markup either) ---
  ["Page: the owner's board shows the donor's name and contact",
    () => { const data = afterAccept(); const { html } = drawFor(data, user(data, "u7")); return html.includes("Accepted by Rami.") && html.includes(RAMI_PHONE); }],
  ["Page: the accepting donor's page holds no contact of anyone (checked in text, attributes and hidden elements)",
    () => { const data = afterAccept(); const { html } = drawFor(data, user(data, "u1")); return allContacts(data).every((value) => !html.includes(value)) && html.includes("You accepted this request"); }],
  ["Page: another donor's page holds no contact of anyone", () => { const data = afterAccept(); const { html } = drawFor(data, user(data, "u2")); return allContacts(data).every((value) => !html.includes(value)); }],
  ["Page: another recipient's page holds no contact of anyone", () => { const data = afterAccept(); const { html } = drawFor(data, user(data, "u8")); return allContacts(data).every((value) => !html.includes(value)); }],
  ["Page: with nobody viewed the page holds no contact of anyone", () => { const data = afterAccept(); const { html } = drawFor(data, null); return allContacts(data).every((value) => !html.includes(value)); }],
  ["Page: before anyone accepts, even the owner's page holds no contact", () => { const data = dataWith(); const { html } = drawFor(data, user(data, "u7")); return allContacts(data).every((value) => !html.includes(value)); }],
  ["Page: the owner's page holds only that donor's contact, not other users'",
    () => { const data = afterAccept(); const { html } = drawFor(data, user(data, "u7")); return allContacts(data).filter((value) => value !== RAMI_PHONE).every((value) => !html.includes(value)); }],
  ["Page: the seed's accepted request shows 'already accepted' to a donor, with no contact",
    () => { const data = dataWith(createSeedData().acceptances); const { html } = drawFor(data, user(data, "u2")); return html.includes("Already accepted by a donor.") && allContacts(data).every((value) => !html.includes(value)); }],

  // --- The contact box ---
  ["Contact box: a label, the whole value, and no link", () => {
    const box = contactBox({ name: "Rami", method: "phone", value: RAMI_PHONE });
    return box.querySelector(".contact-label").textContent === "Phone" && box.querySelector(".contact-value").textContent === RAMI_PHONE && box.querySelector("a") === null;
  }],
  ["Contact box: an email is labelled Email, and shown as plain text", () => {
    const box = contactBox({ name: "Rami", method: "email", value: "<b>x</b>@example.com" });
    return box.querySelector(".contact-label").textContent === "Email" && box.querySelector("b") === null && box.textContent.includes("<b>x</b>@example.com");
  }],
  ["Contact box: the value is in no attribute, also not of the Copy button",
    () => [...contactBox({ name: "Rami", method: "phone", value: RAMI_PHONE }).querySelectorAll("*")].every((element) => [...element.attributes].every(({ value }) => !value.includes(RAMI_PHONE)))],
  ["Contact box: Copy copies exactly the value, only when pressed, and says so", () => withClipboard(async (copied) => {
    const box = contactBox({ name: "Rami", method: "phone", value: RAMI_PHONE });
    const button = box.querySelector(".contact-copy");
    const before = copied.length === 0 && button.textContent === "Copy" && button.getAttribute("aria-label") === "Copy phone";
    button.click();
    await new Promise((resolve) => setTimeout(resolve, 20));
    return before && copied.join() === RAMI_PHONE && button.textContent === "Copied" && box.querySelector("[role=status]").textContent === "Copied";
  })],
  ["Contact box: a refused copy says so", () => withClipboard(async () => {
    const button = contactBox({ name: "Rami", method: "phone", value: RAMI_PHONE }).querySelector(".contact-copy");
    button.click();
    await new Promise((resolve) => setTimeout(resolve, 20));
    return button.textContent === "Not copied";
  }, { refuse: true })],
  ["Contact box: without clipboard access there is no Copy button", () => withClipboard(
    () => contactBox({ name: "Rami", method: "phone", value: RAMI_PHONE }).querySelector("button") === null, { missing: true })],
  ["Contact box: nobody but the owner gets one, or a Copy button", () => {
    const data = afterAccept();
    return ["u1", "u2", "u8", null].every((id) => !drawFor(data, id && user(data, id)).html.includes("contact-"));
  }],

  // --- The Accept button ---
  ["Button: Rami (matches r1, r2 and r5) gets 3 Accept buttons; the expired r4 and accepted r7 get none",
    () => { const data = dataWith(createSeedData().acceptances); return drawFor(data, user(data, "u1")).buttons.filter((button) => button.textContent === "Accept this request").length === 3; }],
  ["Button: Omar (matches only r3) gets 1", () => { const data = dataWith(); return drawFor(data, user(data, "u3")).buttons.filter((button) => button.textContent === "Accept this request").length === 1; }],
  ["Button: a donor who isn't available (Nour) gets none", () => { const data = dataWith(); return drawFor(data, user(data, "u4")).buttons.length === 0; }],
  ["Button: a recipient gets none for accepting", () => { const data = dataWith(); return drawFor(data, user(data, "u7")).buttons.filter((button) => button.textContent === "Accept this request").length === 0; }],
  ["Button: nobody being viewed gets none", () => { const data = dataWith(); return drawFor(data, null).buttons.length === 0; }],
  ["Button: once accepted, no donor gets an Accept button for that request",
    () => { const data = afterAccept(); const { buttons } = drawFor(data, user(data, "u2")); return buttons.filter((button) => button.textContent === "Accept this request").length === 0; }],
  ["Question: pressing Accept opens the in-page question with 'Not now' focused, and nothing is accepted yet",
    () => { const data = dataWith(); return withBoardElements(() => {
      const viewer = user(data, "u3");
      const accepted = [];
      renderBoard(data.requests.filter((item) => item.id === "r3"), { user: viewer, viewOf: (request) => acceptanceView(data, request, viewer, NOW), onAccept: (id) => accepted.push(id) });
      const button = [...document.querySelectorAll("#board-positive button")].find((item) => item.textContent === "Accept this request");
      button.click();
      const box = document.querySelector("#board-positive .confirm-box");
      return box.hidden === false && document.activeElement.textContent === "Not now" && accepted.length === 0;
    }); }],
  ["Question: 'Accept and share my contact' accepts, and 'Not now' does not",
    () => { const data = dataWith(); return withBoardElements(() => {
      const viewer = user(data, "u3");
      const accepted = [];
      renderBoard(data.requests.filter((item) => item.id === "r3"), { user: viewer, viewOf: (request) => acceptanceView(data, request, viewer, NOW), onAccept: (id) => accepted.push(id) });
      const find = (text) => [...document.querySelectorAll("#board-positive button")].find((item) => item.textContent === text);
      find("Accept this request").click();
      find("Not now").click();
      const keptOut = accepted.length === 0;
      find("Accept this request").click();
      find("Accept and share my contact").click();
      return keptOut && accepted.join() === "r3";
    }); }],

  // --- Removal with the request ---
  ["Removing: cancelling an accepted request removes its acceptance, so the contact is gone for the recipient",
    () => { const data = withoutRequest(afterAccept(), "r1"); return data.acceptances.length === 0 && acceptanceFor(data.acceptances, "r1") === undefined && isValidData(data); }],
  ["Removing: cancelling one accepted request keeps another's acceptance",
    () => { let data = afterAccept(); data = accept(data, "r2", "u1").data; data = withoutRequest(data, "r1"); return data.acceptances.map((item) => item.requestId).join() === "r2"; }],
  ["Expiry: an accepted request that reaches its deadline is removed with its acceptance",
    () => { const data = afterAccept(); const later = new Date(Date.parse(data.requests[0].deadline) + 1); const result = withoutExpired(data, later); return !result.requests.some((item) => item.id === "r1") && result.acceptances.length === 0 && isValidData(result); }],
  ["Expiry: before the deadline the accepted request and its acceptance stay",
    () => { const result = withoutExpired(afterAccept(), NOW); return result.requests.some((item) => item.id === "r1") && result.acceptances.length === 1; }],

  // --- Corrupted saved data still recovers ---
  ["Corrupted: an acceptance for a request that doesn't exist is refused (the app then restores the seed)",
    () => parseStoredData(JSON.stringify(dataWith([{ requestId: "r99", donorId: "u1", acceptedAt: NOW.toISOString() }])), VERSION) === null],
  ["Corrupted: an acceptance by a donor that doesn't exist is refused",
    () => parseStoredData(JSON.stringify(dataWith([{ requestId: "r1", donorId: "u99", acceptedAt: NOW.toISOString() }])), VERSION) === null],
  ["Corrupted: an acceptance with a missing field is refused",
    () => parseStoredData(JSON.stringify(dataWith([{ requestId: "r1", acceptedAt: NOW.toISOString() }])), VERSION) === null],
  ["Corrupted: an acceptance that carries extra information (like a contact) is refused",
    () => parseStoredData(JSON.stringify(dataWith([{ requestId: "r1", donorId: "u1", acceptedAt: NOW.toISOString(), contact: RAMI_PHONE }])), VERSION) === null],
  ["Corrupted: valid saved data with a real acceptance is accepted",
    () => parseStoredData(JSON.stringify(afterAccept()), VERSION) !== null],

  // --- The "Accepted requests" section above the open board ---
  ["Accepted section: it lists the accepted requests, shows no accept button, and hides the 'empty' line",
    () => { const data = afterAccept(); const sara = user(data, "u7");
      const list = Object.assign(document.createElement("ul"), { id: "board-accepted" });
      const empty = Object.assign(document.createElement("p"), { id: "board-accepted-empty" });
      document.body.append(list, empty);
      try {
        renderAccepted(data.requests.filter((item) => item.id === "r1"), { user: sara, viewOf: (request) => acceptanceView(data, request, sara, NOW) });
        return list.children.length === 1 && empty.hidden === true && list.textContent.includes(RAMI_PHONE) && !list.textContent.includes("Accept this request");
      } finally { list.remove(); empty.remove(); } }],
  ["Accepted section: another viewer gets no contact there",
    () => { const data = afterAccept(); const lina = user(data, "u2");
      const list = Object.assign(document.createElement("ul"), { id: "board-accepted" });
      const empty = Object.assign(document.createElement("p"), { id: "board-accepted-empty" });
      document.body.append(list, empty);
      try {
        renderAccepted(data.requests.filter((item) => item.id === "r1"), { user: lina, viewOf: (request) => acceptanceView(data, request, lina, NOW) });
        return !list.outerHTML.includes(RAMI_PHONE) && list.textContent.includes("Already accepted by a donor.");
      } finally { list.remove(); empty.remove(); } }],
  ["Accepted section: with nothing accepted the list is empty and the 'empty' line shows",
    () => { const list = Object.assign(document.createElement("ul"), { id: "board-accepted" });
      const empty = Object.assign(document.createElement("p"), { id: "board-accepted-empty", hidden: true });
      document.body.append(list, empty);
      try { renderAccepted([]); return list.children.length === 0 && empty.hidden === false; } finally { list.remove(); empty.remove(); } }],

  ["Accepted section: the donor who accepted sees only their own accepted request",
    () => { const data = afterAccept(); return myAcceptedRequests(data, user(data, "u1"), NOW).map((r) => r.id).join() === "r1"; }],
  ["Accepted section: the recipient who posted it sees it",
    () => { const data = afterAccept(); return myAcceptedRequests(data, user(data, "u7"), NOW).map((r) => r.id).join() === "r1"; }],
  ["Accepted section: another donor, another recipient and nobody viewed see nothing there",
    () => { const data = afterAccept(); return [user(data, "u2"), user(data, "u8"), null].every((viewer) => myAcceptedRequests(data, viewer, NOW).length === 0); }],

  // --- The seed ---
  ["Seed: it holds one already accepted request (r7, accepted by Rami)",
    () => { const seed = createSeedData(); return seed.acceptances.length === 1 && seed.acceptances[0].requestId === "r7" && seed.acceptances[0].donorId === "u1"; }],
  ["Seed: the seed data with its acceptance is valid saved data",
    () => { const seed = createSeedData(); seed.version = VERSION; for (const item of seed.users) { item.isSeed = true; } return isValidData(seed); }],
];

// Runs every test and returns [{ name, passed }]. A test that crashes counts as failed.
export const runTests = () => runAll(tests);
