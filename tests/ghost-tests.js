// Automatic tests for "ghosts" (js/ghost.js): the copy of a deleted card or notice
// that folds away. The most important ones: a ghost never holds a contact or a
// name, and it can't be clicked, focused or read out.

import { GHOST_MS, gapsToClose, noteCards, foldCards, noteNotice, foldNotice } from "../js/ghost.js";
import { canAnimate } from "../js/motion.js";
import { renderBoard, renderAccepted } from "../js/board.js";
import { renderNotices } from "../js/notice-banner.js";
import { loadIndexPage, runAll } from "./form-fixture.js";

const DONOR_NAME = "Zelda Ghostdonor";
const RECIPIENT_NAME = "Quentin Ghostrecipient";
const PHONE = "+961 00 000 987";
const EMAIL = "zelda.ghost@example.com";
// Whole values, and the parts that would still give somebody away.
const SECRETS = [DONOR_NAME, "Zelda", "Ghostdonor", RECIPIENT_NAME, "Quentin", "Ghostrecipient", PHONE, "00 000 987", "00000987", EMAIL, "zelda.ghost", "@example.com"];

const owner = { id: "u50", role: "requester", firstName: RECIPIENT_NAME };
const request = (id, bloodType = "O+") => ({
  id, requesterId: "u50", bloodType, hospital: "Cedar Demo Hospital", city: "Beirut", urgency: "high",
  createdAt: "2026-01-01T10:00:00.000Z", deadline: `2099-01-01T1${id.at(-1)}:00:00.000Z`,
});
const contact = (method) => ({ name: DONOR_NAME, method, value: method === "phone" ? PHONE : EMAIL });
const notice = (id) => ({ id, donorId: "u1", kind: "cancelled", requesterName: RECIPIENT_NAME, bloodType: "O+", hospital: "Cedar Demo Hospital", city: "Beirut" });

const $ = (id) => document.getElementById(id);
const ghosts = () => [...document.querySelectorAll(".ghost")];
const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

// Every text and every attribute (name and value) in the ghosts, titles included.
function everythingIn(ghost) {
  const elements = [ghost, ...ghost.querySelectorAll("*")];
  return [
    ghost.textContent, ghost.outerHTML,
    ...elements.flatMap((element) => [element.title, ...[...element.attributes].map(({ name, value }) => `${name}=${value}`)]),
  ].join("\n");
}
const holdsSecret = (ghost) => SECRETS.some((secret) => everythingIn(ghost).toLowerCase().includes(secret.toLowerCase()));

// Runs `test` with the real board and notices from index.html on the page.
async function withBoard(test) {
  const page = await loadIndexPage();
  const holder = document.createElement("div");
  for (const element of [page.getElementById("notices"), page.getElementById("accepted-section"), page.getElementById("board-title").closest("section")]) {
    holder.append(document.importNode(element, true));
  }
  document.body.append(holder);
  try {
    return await test(holder);
  } finally {
    holder.remove();
  }
}

function draw({ accepted = [], open = [], method = "phone" }) {
  renderAccepted(accepted, { user: owner, viewOf: () => ({ state: "owner", contact: contact(method) }) });
  $("accepted-section").hidden = accepted.length === 0;
  renderBoard(open, { user: owner, countMatches: () => 2 });
}

// Draws `before`, then `after`, and folds away what was removed.
function remove(before, after, ids) {
  draw(before);
  const noted = noteCards();
  draw(after);
  foldCards(noted, ids);
  return ghosts();
}

function dismiss(notices, index) {
  const container = $("notices");
  renderNotices(container, notices);
  const noted = noteNotice(container, index);
  renderNotices(container, notices.filter((_, position) => position !== index));
  foldNotice(container, noted);
  return ghosts();
}

const [one, two, three] = [request("r1"), request("r2"), request("r3")];

// Every kind of ghost the app makes. Each entry returns its ghosts.
const KINDS = {
  "open card": () => remove({ open: [one, two] }, { open: [two] }, ["r1"]),
  "accepted card with a phone": () => remove({ accepted: [one, two] }, { accepted: [two] }, ["r1"]),
  "accepted card with an email": () => remove({ accepted: [one, two], method: "email" }, { accepted: [two], method: "email" }, ["r1"]),
  "last accepted card (the whole section)": () => remove({ accepted: [one] }, {}, ["r1"]),
  "notice": () => dismiss([notice("n1"), notice("n2")], 0),
  "last notice": () => dismiss([notice("n1")], 0),
};

// A device that asks for less motion never gets a ghost, so there is nothing more to check.
const moving = (test) => () => withBoard((holder) => (canAnimate() ? test(holder) : noteCards() === null));

const tests = [
  ["Ghost: it takes 300 ms at most", () => GHOST_MS <= 300],
  ["Ghost: with rows left, every ghost closes one gap", () => gapsToClose(1, 3) === 1 && gapsToClose(2, 1) === 2],
  ["Ghost: with no rows left, there is one gap less than ghosts", () => gapsToClose(1, 0) === 0 && gapsToClose(3, 0) === 2 && gapsToClose(0, 0) === 0],

  // --- Privacy ---
  ["Ghost privacy: this test would notice a leak (the real card and notice do hold the names and the contact)", () => withBoard(() => {
    draw({ accepted: [one] });
    renderNotices($("notices"), [notice("n1")]);
    return holdsSecret($("board-accepted").firstElementChild) && holdsSecret($("notices").firstElementChild);
  })],
  ...Object.entries(KINDS).flatMap(([name, make]) => [
    [`Ghost privacy: no contact, donor name or recipient name in its text, attributes or titles: ${name}`,
      moving(() => { const made = make(); return made.length === 1 && !made.some(holdsSecret); })],
    [`Ghost: aria-hidden, inert, and nothing in it to press or focus: ${name}`,
      moving(() => {
        const made = make();
        return made.length === 1 && made.every((ghost) => ghost.getAttribute("aria-hidden") === "true" && ghost.inert && ghost.hasAttribute("inert") &&
          ghost.querySelector("button, a, input, select, [tabindex], [id], [aria-label], [title]") === null && getComputedStyle(ghost).pointerEvents === "none");
      })],
  ]),
  ["Ghost privacy: a notice's ghost is an empty box", moving(() => KINDS.notice()[0].textContent === "")],

  // --- Place and time ---
  ["Ghost: the real card is gone at once, and the ghost stands in its place", moving(() => {
    const [ghost] = remove({ open: [one, two, three] }, { open: [one, three] }, ["r2"]);
    const list = $("board-positive");
    return list.querySelectorAll(".request-card:not(.ghost)").length === 2 && list.children[1] === ghost && !ghost.dataset.requestId;
  })],
  ["Ghost: several removed cards get one each", moving(() => remove({ open: [one, two, three] }, { open: [two] }, ["r1", "r3"]).length === 2)],
  ["Ghost: a card that left the list for another reason gets none", moving(() => remove({ open: [one, two] }, { open: [two] }, []).length === 0)],
  ["Ghost: the last accepted card folds with its section, outside the hidden one", moving(() => {
    const [ghost] = KINDS["last accepted card (the whole section)"]();
    return $("accepted-section").hidden && ghost.nextElementSibling === $("accepted-section") && ghost.closest("[hidden]") === null;
  })],
  ["Ghost: the last notice folds outside the hidden container", moving(() => {
    const [ghost] = KINDS["last notice"]();
    return $("notices").hidden && $("notices").children.length === 0 && ghost.nextElementSibling === $("notices");
  })],
  ["Ghost: at the end the list is exactly as tall as without it (no jump)", moving(async () => {
    const list = $("board-positive");
    draw({ open: [one, three] });
    const plain = list.getBoundingClientRect().height;
    const [ghost] = remove({ open: [one, two, three] }, { open: [one, three] }, ["r2"]);
    const tall = list.getBoundingClientRect().height;
    ghost.getAnimations().forEach((animation) => animation.finish());
    return tall > plain + 50 && Math.abs(list.getBoundingClientRect().height - plain) < 1;
  })],
  ["Ghost: it is gone from the page afterwards", moving(async () => {
    KINDS["open card"]();
    await wait(GHOST_MS + 100);
    return ghosts().length === 0;
  })],
  ["Ghost: when nothing may move, nothing is made", () => withBoard(() => {
    draw({ open: [two] });
    foldCards(null, ["r1"]);
    foldNotice($("notices"), null);
    return ghosts().length === 0;
  })],
];

export const runTests = () => runAll(tests);
