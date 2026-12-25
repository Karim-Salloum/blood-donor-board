// Automatic tests for cancelling a request (step 8b): who may cancel, what the
// in-page question does, and what is removed. The card and board tests draw into
// temporary elements that are removed afterwards. Nothing is saved.

import { canCancel, withoutRequest } from "../js/requests.js";
import { createRequestCard, renderBoard } from "../js/board.js";
import { isValidData, isValidAcceptance } from "../js/data-check.js";
import { createSeedData } from "../js/seed.js";
import { t } from "../js/i18n.js";

// People: u7 and u8 are recipients (u7 posted r1 and r2, u8 posted r3), u1 is a donor.
const owner = { id: "u7", role: "requester" };
const otherRecipient = { id: "u8", role: "requester" };
const donor = { id: "u1", role: "donor" };
const donorWithOwnersId = { id: "u7", role: "donor" }; // can't happen, but the role must still decide

const NOW = new Date(2026, 11, 20, 12, 0).toISOString();
const ACCEPTANCES = [
  { requestId: "r1", donorId: "u1", acceptedAt: NOW },
  { requestId: "r2", donorId: "u2", acceptedAt: NOW },
  { requestId: "r3", donorId: "u3", acceptedAt: NOW },
];

// The seed also has r4 (already expired) and r5 (about to expire) for step 9;
// these tests are about the first three, so they only use those.
const threeRequests = () => createSeedData().requests.filter((item) => ["r1", "r2", "r3"].includes(item.id));

function dataWithAcceptances(acceptances = ACCEPTANCES) {
  const data = createSeedData();
  data.version = 4;
  data.requests = threeRequests();
  for (const user of data.users) {
    user.isSeed = true;
  }
  data.acceptances = acceptances.map((acceptance) => ({ ...acceptance }));
  return data;
}

const request = (changes = {}) => ({ ...createSeedData().requests[0], ...changes }); // r1, posted by u7

// Puts something on the page for a moment, so focus and clicks behave for real.
function onPage(element, run) {
  document.body.append(element);
  try {
    return run();
  } finally {
    element.remove();
  }
}

const buttonsIn = (element) => [...element.querySelectorAll("button")];
const buttonText = (element, text) => buttonsIn(element).find((button) => button.textContent === text);

// A card for the owner, and a log of what the cancel callback received.
function ownerCard() {
  const cancelled = [];
  const card = createRequestCard(request(), { canCancel: true, onCancel: (id) => cancelled.push(id) });
  return { card, cancelled };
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

const cancelButtonsOnBoard = (user) =>
  withBoardElements(() => {
    renderBoard(threeRequests(), { user });
    // Each owned card has 3 buttons (Cancel request, and Yes / Keep this request inside the question): count the first kind.
    return [...document.querySelectorAll("#board-positive button, #board-negative button")].filter((button) => button.textContent === "Cancel request").length;
  });

export const tests = [
  // --- Who may cancel ---
  ["Cancel: the recipient who posted the request may cancel it", () => canCancel(request(), owner) === true],
  ["Cancel: another recipient may not", () => canCancel(request(), otherRecipient) === false],
  ["Cancel: a donor may not", () => canCancel(request(), donor) === false],
  ["Cancel: a donor with the owner's id still may not (the role decides too)", () => canCancel(request(), donorWithOwnersId) === false],
  ["Cancel: nobody being viewed may not", () => canCancel(request(), null) === false && canCancel(request(), undefined) === false],
  ["Cancel: a missing request can't be cancelled", () => canCancel(undefined, owner) === false && canCancel(null, owner) === false],

  // --- Who sees the button ---
  ["Cancel button: the owner's card has one", () => buttonText(createRequestCard(request(), { canCancel: true }), "Cancel request") !== undefined],
  ["Cancel button: a card with no permission has no buttons at all", () => buttonsIn(createRequestCard(request())).length === 0],
  ["Cancel button: the board gives the owner a button on their own requests only (u7 posted 2 of 3)", () => cancelButtonsOnBoard(owner) === 2],
  ["Cancel button: the other recipient only gets one on their own request (u8 posted 1 of 3)", () => cancelButtonsOnBoard(otherRecipient) === 1],
  ["Cancel button: a donor sees none", () => cancelButtonsOnBoard(donor) === 0],
  ["Cancel button: nobody being viewed sees none", () => cancelButtonsOnBoard(null) === 0],
  ["Cancel button: drawing the board with no options shows none", () => withBoardElements(() => { renderBoard(threeRequests()); return document.querySelectorAll("button").length === 0; })],

  // --- The in-page question ---
  ["Cancel question: it is hidden until the button is pressed",
    () => { const { card } = ownerCard(); return card.querySelector(".confirm-box").hidden === true; }],
  ["Cancel question: pressing the button shows 'Cancel this request? This can't be undone.'",
    () => onPage(ownerCard().card, () => {
      const card = document.body.lastElementChild;
      buttonText(card, "Cancel request").click();
      const box = card.querySelector(".confirm-box");
      return box.hidden === false && box.textContent.includes("Cancel this request? This can't be undone.");
    })],
  ["Cancel question: it offers exactly 'Cancel this request' and 'Keep this request'",
    () => onPage(ownerCard().card, () => {
      const card = document.body.lastElementChild;
      buttonText(card, "Cancel request").click();
      return buttonsIn(card.querySelector(".confirm-box")).map((button) => button.textContent).join("|") === "Cancel this request|Keep this request";
    })],
  ["Cancel question: 'Keep this request' has the focus when it opens (it is the default)",
    () => onPage(ownerCard().card, () => {
      const card = document.body.lastElementChild;
      buttonText(card, "Cancel request").click();
      return document.activeElement === buttonText(card, "Keep this request");
    })],
  ["Cancel question: while it is open the plain 'Cancel request' button is hidden",
    () => { const { card } = ownerCard(); buttonText(card, "Cancel request").click(); return buttonText(card, "Cancel request").hidden === true; }],

  // --- "Keep this request" changes nothing ---
  ["Keep this request: nothing is cancelled and the question closes",
    () => {
      const { card, cancelled } = ownerCard();
      return onPage(card, () => {
        buttonText(card, "Cancel request").click();
        buttonText(card, "Keep this request").click();
        return cancelled.length === 0 && card.querySelector(".confirm-box").hidden === true && buttonText(card, "Cancel request").hidden === false;
      });
    }],
  ["Keep this request: the focus goes back to the 'Cancel request' button",
    () => {
      const { card } = ownerCard();
      return onPage(card, () => {
        buttonText(card, "Cancel request").click();
        buttonText(card, "Keep this request").click();
        return document.activeElement === buttonText(card, "Cancel request");
      });
    }],
  ["Keep this request: the Escape key does the same and cancels nothing",
    () => {
      const { card, cancelled } = ownerCard();
      return onPage(card, () => {
        buttonText(card, "Cancel request").click();
        card.querySelector(".confirm-box").dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
        return cancelled.length === 0 && card.querySelector(".confirm-box").hidden === true;
      });
    }],
  ["Keep this request: opening and closing the question several times still cancels nothing",
    () => {
      const { card, cancelled } = ownerCard();
      return onPage(card, () => {
        for (let round = 0; round < 3; round += 1) {
          buttonText(card, "Cancel request").click();
          buttonText(card, "Keep this request").click();
        }
        return cancelled.length === 0;
      });
    }],
  ["Cancelling: pressing 'Cancel request' alone does not cancel anything",
    () => { const { card, cancelled } = ownerCard(); onPage(card, () => buttonText(card, "Cancel request").click()); return cancelled.length === 0; }],
  ["Cancelling: only 'Cancel this request' cancels, and it names this request",
    () => {
      const { card, cancelled } = ownerCard();
      return onPage(card, () => {
        buttonText(card, "Cancel request").click();
        buttonText(card, "Cancel this request").click();
        return cancelled.join() === "r1";
      });
    }],

  // --- Style: destructive, and different from the safe choice ---
  ["Style: 'Cancel request' and 'Cancel this request' are destructive buttons, 'Keep this request' is not",
    () => {
      const { card } = ownerCard();
      return buttonText(card, "Cancel request").classList.contains("danger-outline-button") &&
        buttonText(card, "Cancel this request").classList.contains("danger-button") &&
        !buttonText(card, "Keep this request").className.includes("danger");
    }],
  ["Style: the cancel buttons say what they do in words (not colour alone)",
    () => { const { card } = ownerCard(); return buttonsIn(card).every((button) => button.textContent.length > 4); }],

  // --- What is removed ---
  ["Removing: the request is gone from the list", () => withoutRequest(dataWithAcceptances(), "r1").requests.map((item) => item.id).join() === "r2,r3"],
  ["Removing: its acceptances are gone too", () => withoutRequest(dataWithAcceptances(), "r1").acceptances.every((item) => item.requestId !== "r1")],
  ["Removing: other requests' acceptances stay", () => withoutRequest(dataWithAcceptances(), "r1").acceptances.map((item) => item.requestId).join() === "r2,r3"],
  ["Removing: the users are untouched", () => withoutRequest(dataWithAcceptances(), "r1").users.length === 8],
  ["Removing: the data passed in is not changed",
    () => { const data = dataWithAcceptances(); withoutRequest(data, "r1"); return data.requests.length === 3 && data.acceptances.length === 3; }],
  ["Removing: an unknown request changes nothing",
    () => { const result = withoutRequest(dataWithAcceptances(), "r99"); return result.requests.length === 3 && result.acceptances.length === 3; }],
  ["Removing: a request with no acceptances is removed on its own",
    () => { const result = withoutRequest(dataWithAcceptances([]), "r2"); return result.requests.length === 2 && result.acceptances.length === 0; }],
  ["Removing: the board no longer draws a removed request",
    () => withBoardElements(() => {
      renderBoard(withoutRequest(dataWithAcceptances(), "r1").requests, { user: owner });
      return document.querySelectorAll("#board-positive li, #board-negative li").length === 2;
    })],

  // --- Saved data stays consistent ---
  ["Saved data: seed data with acceptances on real requests is accepted", () => isValidData(dataWithAcceptances()) === true],
  ["Saved data: after removing a request and its acceptances the data is still accepted", () => isValidData(withoutRequest(dataWithAcceptances(), "r1")) === true],
  ["Saved data: an acceptance left behind after its request was removed is refused",
    () => { const data = dataWithAcceptances(); data.requests = data.requests.filter((item) => item.id !== "r1"); return isValidData(data) === false; }],
  ["Saved data: an acceptance for a request that never existed is refused", () => isValidData(dataWithAcceptances([{ requestId: "r99", donorId: "u1", acceptedAt: NOW }])) === false],
  ["Saved data: an acceptance by someone who is not a donor is refused", () => isValidData(dataWithAcceptances([{ requestId: "r1", donorId: "u7", acceptedAt: NOW }])) === false],
  ["Saved data: an acceptance by a user who doesn't exist is refused", () => isValidData(dataWithAcceptances([{ requestId: "r1", donorId: "u99", acceptedAt: NOW }])) === false],
  ["Saved data: an acceptance time that isn't a timestamp is refused", () => isValidData(dataWithAcceptances([{ requestId: "r1", donorId: "u1", acceptedAt: "today" }])) === false],
  ["Saved data: an acceptance with an extra field is refused",
    () => isValidData(dataWithAcceptances([{ requestId: "r1", donorId: "u1", acceptedAt: NOW, note: "x" }])) === false],
  ["Saved data: an acceptance with a missing field is refused",
    () => isValidData(dataWithAcceptances([{ requestId: "r1", acceptedAt: NOW }])) === false],
  ["Saved data: the same donor accepting the same request twice is refused",
    () => isValidData(dataWithAcceptances([{ requestId: "r1", donorId: "u1", acceptedAt: NOW }, { requestId: "r1", donorId: "u1", acceptedAt: NOW }])) === false],
  ["Saved data: something that is not an object is refused as an acceptance",
    () => [null, "r1", 5, []].every((item) => isValidAcceptance(item, new Set(["r1"]), new Set(["u1"])) === false)],

  ["Cancel: its text exists in i18n.js",
    () => t("cancelRequestButton") === "Cancel request" && t("cancelConfirmText") === "Cancel this request? This can't be undone." &&
      t("cancelConfirmYes") === "Cancel this request" && t("cancelConfirmKeep") === "Keep this request" && t("requestCancelled") !== "requestCancelled"],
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
