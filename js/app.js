// Page setup: fills the page with text from i18n.js, loads the saved data
// and wires up the buttons. Later steps will add more wiring here.

import { t, getLanguage } from "./i18n.js";
import { loadData, getData, resetDemoData, getCurrentUser, setCurrentUser, addUser, addRequest, updateUser, cancelRequest, acceptRequest, withdrawAcceptance, deleteMyData, removeExpiredRequests, removeOldNotices, dismissNotice } from "./store.js";
import { checkExpiry, EXPIRY_CHECK_SECONDS } from "./requests.js";
import { formatBloodType, matchingDonors } from "./matching.js";
import { acceptanceView, myAcceptedRequests } from "./acceptance.js";
import { renderBoard, renderAccepted, showRefusal } from "./board.js";
import { firstOnScreen, focusQuietly, keepInPlace, placeAt, scrollFor } from "./scroll.js";
import { renderNotices } from "./notice-banner.js";
import { noticesFor } from "./notices.js";
import { createConfirmBox } from "./confirm-box.js";
import { bareCopy, foldAway, unfold } from "./fold.js";
import { setUpRequestForm, renderRequestPanel } from "./request-form.js";
import { myProfiles, shouldShowProfileSwitcher } from "./profiles.js";
import { setUpRegisterForm } from "./register-form.js";
import { setUpThemeToggle } from "./theme.js";
import { prepareFade } from "./motion.js";
import { noteCards, foldCards, noteNotice, foldNotice } from "./ghost.js";
import { showSuccess } from "./tick.js";
import { decodeHeadline } from "./decode.js";
import { setUpPress } from "./press.js";
import { setSwitch } from "./switch.js";
import { eligibilityRules } from "./eligibility-rules.js";
import { currentEligibility, savedFields, switchState, pressSwitch } from "./eligibility.js";
import { setUpRetakeForm } from "./retake-form.js";

// --- Green success messages ("Registered!", "Demo data has been reset.") ---

const NOTICE_SECONDS = 6;
let noticeTimer;

// These messages say the name of a profile, so their ghost is empty.
const MESSAGES_WITH_NAME = ["register-message", "delete-message"];

// Takes a message away and lets it fold. `anchor` is what must stay where it is on
// the screen: if that comes after the message, folding would move it, so the
// message goes at once.
function foldMessage(message, anchor, hide) {
  const anchorIsBelow = anchor && (message.compareDocumentPosition(anchor) & Node.DOCUMENT_POSITION_FOLLOWING);
  if (message.textContent === "" || anchorIsBelow) {
    hide();
    return;
  }
  const inList = message.parentElement.matches(".request-list") && message.parentElement.children.length > 1;
  foldAway(message, hide, {
    copy: MESSAGES_WITH_NAME.includes(message.id) ? undefined : bareCopy(message, { withText: true }),
    marginTo: inList ? "calc(-1 * var(--space-3))" : undefined,
  });
}

// Takes a line away after the time every message has.
function removeLater(line) {
  setTimeout(() => {
    const anchor = firstOnScreen();
    keepInPlace(anchor, () => foldMessage(line, anchor, () => line.remove()));
  }, NOTICE_SECONDS * 1000);
}

// Shows a success message, replaces any other one, and removes it by itself
// after a few seconds so it doesn't stay on the page until a refresh.
// With `drawTick`, a checkmark draws itself in front of it (js/tick.js).
function showNotice(elementId, text, { drawTick = false } = {}) {
  clearTimeout(noticeTimer);
  const anchor = firstOnScreen();
  keepInPlace(anchor, () => {
    for (const id of ["register-message", "reset-message", "request-message", "accept-message", "withdraw-message", "delete-message"]) {
      const message = document.getElementById(id);
      const clear = () => { message.textContent = ""; };
      if (id === elementId) {
        clear(); // the new text takes its place
      } else {
        foldMessage(message, anchor, clear);
      }
    }
  });
  prepareFade(document.getElementById(elementId));
  if (drawTick) {
    showSuccess(document.getElementById(elementId), text);
  } else {
    document.getElementById(elementId).textContent = text;
  }
  noticeTimer = setTimeout(() => {
    const message = document.getElementById(elementId);
    const first = firstOnScreen();
    keepInPlace(first, () => foldMessage(message, first, () => { message.textContent = ""; }));
  }, NOTICE_SECONDS * 1000);
}

// A posted request: the page slides to its new card. The message under "Post a
// blood request" is left behind, so the card shows it too for a few seconds.
// Screen readers already get the first one, so the copy is hidden from them.
function showPostedCard(request) {
  const card = document.querySelector(`.request-card[data-request-id="${request.id}"]`);
  if (!card) {
    return; // it expired in the meantime
  }
  const line = document.createElement("p");
  line.className = "form-success card-success";
  line.setAttribute("aria-hidden", "true");
  prepareFade(line);
  showSuccess(line, t("requestPosted"));
  keepInPlace(firstOnScreen(), () => card.prepend(line));
  removeLater(line);
  card.tabIndex = -1;
  focusQuietly(card);
  scrollFor("request-posted", card);
}

// --- The board and cancelling a request ---

// Draws the board for the profile being viewed: only the recipient who posted a
// request gets a "Cancel request" button on it.
function drawBoard() {
  if (removeExpiredRequests() > 0) { // reading the requests also clears expired ones
    renderDataSummary();
  }
  const user = getCurrentUser();
  const now = new Date();
  // "Accepted requests" shows only the viewer's own: the ones this donor accepted,
  // or this recipient's accepted ones. It is hidden when there are none.
  const accepted = myAcceptedRequests(getData(), user, now);
  const open = getData().requests.filter((request) => !accepted.includes(request));
  const viewOf = (request) => acceptanceView(getData(), request, user, now);
  renderAccepted(accepted, { user, onCancel: cancelOwnRequest, viewOf, onWithdraw: withdrawOwnAcceptance });
  document.getElementById("accepted-section").hidden = accepted.length === 0;
  renderBoard(open, {
    user,
    onCancel: cancelOwnRequest,
    countMatches: (request) => matchingDonors(getData().users, request, new Date()).length,
    viewOf,
    onAccept: acceptOnBoard,
  });
}

// Where a card is now, so a refusal can be shown there after the board is drawn again.
function placeOfCard(requestId) {
  const card = document.querySelector(`.request-card:not(.ghost)[data-request-id="${requestId}"]`);
  const list = card.parentElement;
  return { place: { list, index: [...list.children].indexOf(card), id: requestId }, cardTop: card.getBoundingClientRect().top };
}

// Called only after the visitor pressed "Yes, accept request" in the in-page question.
function acceptOnBoard(requestId) {
  const { place, cardTop } = placeOfCard(requestId);
  const boardTitle = document.getElementById("board-title");

  const result = acceptRequest(requestId, getCurrentUser());
  // Shows the real state, also when the accept was refused. The "Accepted requests"
  // section can appear above the board, so the board is kept where it is.
  keepInPlace(boardTitle, () => {
    drawBoard();
    if (result.ok) {
      showNotice("accept-message", t("requestAccepted"), { drawTick: true });
    }
  });
  renderDataSummary();
  if (!result.ok) {
    showRefusalAt(place, cardTop, t(`acceptRefused_${result.reason}`));
    return;
  }
  // The button that had focus is gone: move focus to the "Accepted requests"
  // heading without jumping, then slide up to it slowly.
  const heading = document.getElementById("accepted-title");
  focusQuietly(heading);
  scrollFor("request-accepted", heading);
}

// The message stays where the visitor pressed, for a few seconds. Nothing slides.
function showRefusalAt(place, cardTop, text) {
  const status = document.getElementById("refused-status");
  const message = showRefusal(place, text);
  if (!message.closest(".request-card")) { // the card is gone, for example expired
    placeAt(message, cardTop);
  }
  unfold(message);
  status.textContent = text;
  focusQuietly(document.getElementById("board-title"));
  setTimeout(() => { status.textContent = ""; }, NOTICE_SECONDS * 1000);
  removeLater(message);
}

// Called only after the visitor pressed "Yes, cancel request" in the in-page question.
function cancelOwnRequest(requestId) {
  const cards = noteCards();
  if (!cancelRequest(requestId, getCurrentUser())) {
    drawBoard(); // not theirs, or already gone: just show the real board
    return;
  }
  drawBoard();
  foldCards(cards, [requestId]); // the real card is gone: only a copy folds away
  renderDataSummary();
  showNotice("request-message", t("requestCancelled"));
  focusQuietly(document.getElementById("board-title")); // the card that had focus is gone
}

// Called only after the donor picked a reason and pressed "Withdraw my acceptance" in
// the in-page question. The store checks the reason again.
function withdrawOwnAcceptance(requestId, reason) {
  const { place, cardTop } = placeOfCard(requestId);
  const cards = noteCards();
  const result = withdrawAcceptance(requestId, getCurrentUser(), reason);
  drawBoard(); // the real state, also when it was refused
  renderDataSummary();
  if (!result.ok) {
    showRefusalAt(place, cardTop, t(`withdrawRefused_${result.reason}`));
    return;
  }
  foldCards(cards, [requestId]); // the real card is back on the open board or gone: only a copy folds away
  showNotice("withdraw-message", t("withdrawDone"), { drawTick: true });
  focusQuietly(document.getElementById("board-title")); // the card that had focus is gone
}

// --- Notices (cancelled requests for donors, withdrawals for recipients) ---

// Shows the notices of the person being viewed (each person sees only their own).
function drawNotices() {
  const user = getCurrentUser();
  const container = document.getElementById("notices");
  container.setAttribute("aria-label", t("noticesLabel"));
  renderNotices(container, user ? noticesFor(getData(), user.id) : [], dismissOwnNotice);
}

// Called when "Dismiss notice" is pressed: the notice (and a name or reason in it) is removed from saved data.
function dismissOwnNotice(noticeId) {
  const user = getCurrentUser();
  const container = document.getElementById("notices");
  const noted = noteNotice(container, noticesFor(getData(), user.id).findIndex((notice) => notice.id === noticeId));
  dismissNotice(noticeId, user);
  drawNotices();
  foldNotice(container, noted);
  // The button that had focus is gone: focus the notices, or the board when none are left.
  focusQuietly(container.hidden ? document.getElementById("board-title") : container);
}

// --- "Viewing as" line in the header ---

// Shows "Viewing as: …" for the current user (no contact details here).
function renderViewingAs() {
  const user = getCurrentUser();
  const line = document.getElementById("viewing-as");
  let text = "";
  if (!user) {
    // Nobody has registered yet: show nothing at all in the header.
  } else if (user.role === "donor") {
    text = t("viewingAsDonor", { name: user.firstName, bloodType: formatBloodType(user.bloodType), city: user.city });
  } else {
    text = t("viewingAsRequester", { name: user.firstName, bloodType: formatBloodType(user.bloodType), city: user.city });
  }
  line.textContent = text;
  line.hidden = text === "";
  renderProfileSwitcher(user);
  document.getElementById("delete-area").hidden = !user; // only a viewed profile can be deleted
  renderRequestPanel(user); // only recipients see "Post blood request"
  drawBoard(); // and only the owner of a request sees its cancel button
  drawNotices(); // and everybody sees only their own notices
}

// The "Switch profile" dropdown lists only the profiles this visitor registered.
function renderProfileSwitcher(currentUser) {
  const users = getData().users;
  const wrapper = document.getElementById("profile-switcher");
  const select = document.getElementById("profile-select");

  wrapper.hidden = !shouldShowProfileSwitcher(users, currentUser);
  select.replaceChildren();
  if (!currentUser) {
    // Nobody is being viewed: the placeholder can't be picked again once you choose.
    const placeholder = new Option(t("chooseProfile"), "", true, true);
    placeholder.disabled = true;
    select.append(placeholder);
  }
  for (const user of myProfiles(users)) {
    const label = t("profileOption", {
      name: user.firstName,
      role: t(user.role === "donor" ? "roleNameDonor" : "roleNameRequester"),
      bloodType: formatBloodType(user.bloodType),
      city: user.city,
    });
    select.append(new Option(label, user.id));
  }
  if (currentUser) {
    select.value = currentUser.id;
  }
}

function setUpProfileSwitcher() {
  document.getElementById("profile-select").addEventListener("change", (event) => {
    setCurrentUser(event.target.value);
    renderViewingAs(); // updates the "Viewing as" line and the dropdown
    renderEligibility();
  });
}

// --- Self-check result (donors only) and "Retake" ---

let retakeForm; // "Retake the self-check" (js/retake-form.js)

function formatDay(day) {
  const [year, month, date] = day.split("-").map(Number);
  return new Date(year, month - 1, date).toLocaleDateString("en-GB", { dateStyle: "long" });
}

// Shows the current donor's result. `check` (the reasons and advice) is only
// passed right after a check: it is never saved, so it is gone after a refresh.
function renderEligibility(check) {
  const user = getCurrentUser();
  const panel = document.getElementById("eligibility-panel");
  panel.hidden = user?.role !== "donor";
  renderAvailability(user);
  retakeForm?.close(); // answers never carry over to another profile
  if (panel.hidden) {
    return;
  }

  const { messages, bloodBankNotice } = eligibilityRules;
  const eligibility = currentEligibility(user.eligibility);
  const texts = {
    "ask-blood-bank": messages.outcomeAskBloodBank,
    "may-donate": messages.outcomeMayDonate,
    wait: eligibility?.waitUntil && messages.outcomeWait.replace("{date}", formatDay(eligibility.waitUntil)),
    "not-eligible": messages.outcomeNotEligible,
  };
  const outcomeLabel = document.getElementById("eligibility-outcome");
  outcomeLabel.textContent = eligibility ? texts[eligibility.outcome] : messages.notTaken;
  outcomeLabel.dataset.outcome = eligibility?.outcome ?? ""; // only for the colour in style.css

  // One "Reason:" message holding every reason from this check only.
  const reasons = check?.reasons ?? [];
  const lines = reasons.length > 0 ? [`${messages.reasonLabel} ${reasons.join(" ")}`] : [];
  if (!check && ["not-eligible", "wait"].includes(eligibility?.outcome)) {
    lines.push(messages.reasonNotSaved);
  }
  if (eligibility?.askBloodBank) {
    lines.push(messages.askAfterWait);
  }
  lines.push(...(check?.advice ?? []));
  document.getElementById("eligibility-advice").replaceChildren(
    ...lines.map((line) => Object.assign(document.createElement("p"), { textContent: line })),
  );
  document.getElementById("eligibility-notice").textContent = bloodBankNotice;
  document.getElementById("retake-button").textContent = t(eligibility ? "retakeButton" : "takeButton");
}

// --- "Available now" switch (donors only) ---

// Shows the switch for the current donor: on or off, and disabled with a note
// unless the outcome is "may donate" (see switchState in eligibility.js).
function renderAvailability(user) {
  const panel = document.getElementById("availability-panel");
  const { hidden, on, disabled, reason, waitUntil } = switchState(user);
  panel.hidden = hidden;
  if (panel.hidden) {
    return;
  }

  // aria-disabled (not "disabled") keeps the switch reachable with Tab, so a
  // screen reader also reads the reason: it is linked with aria-describedby.
  const toggle = document.getElementById("available-toggle");
  setSwitch(toggle, on);
  toggle.setAttribute("aria-disabled", String(disabled));

  const values = waitUntil ? { date: formatDay(waitUntil) } : {};
  const noteKeys = {
    wait: "availabilityWait",
    "ask-blood-bank": "availabilityAsk",
    "not-taken": "availabilityNotTaken",
  };
  document.getElementById("availability-note").textContent = reason ? t(noteKeys[reason], values) : "";
  document.getElementById("availability-status").textContent = disabled ? "" : t(on ? "availabilityOn" : "availabilityOff");
}

function setUpAvailability() {
  // A button already answers to a click, Space and Enter.
  document.getElementById("available-toggle").addEventListener("click", () => {
    const user = getCurrentUser();
    // Checked again here, because the page may be out of date.
    const available = pressSwitch(user);
    if (available === null) {
      renderAvailability(user);
      document.getElementById("availability-status").textContent = t("availabilityBlocked");
      return;
    }
    updateUser(user.id, { available });
    // Being available (or not) changes which requests show "Accept this request".
    // Those cards are above the switch, so the switch is kept where it is.
    keepInPlace(document.getElementById("available-toggle"), () => {
      renderAvailability(getCurrentUser());
      drawBoard();
    });
  });
}

// Shows the result and moves focus to it (without scrolling).
function showEligibility(check) {
  renderEligibility(check);
  const panel = document.getElementById("eligibility-panel");
  if (!panel.hidden) {
    focusQuietly(panel);
  }
}

function setUpRetake() {
  retakeForm = setUpRetakeForm({
    onSave(result) {
      const user = getCurrentUser();
      updateUser(user.id, savedFields(result, user.available));
      showEligibility(result);
      drawBoard(); // a new outcome can change which requests the donor may accept
    },
  });
}

// --- Registration form (js/register-form.js) ---

let registerForm;

// Saves the new profile, then views as it. The success message shows the name
// only: the contact is never shown here.
function registerProfile(fields, check) {
  const user = addUser(fields);
  setCurrentUser(user.id);
  renderDataSummary();
  renderViewingAs();
  renderEligibility(check); // a donor's result, in its panel above the form; hidden for a recipient
  showNotice("register-message", t(check ? "registerDoneDonor" : "registerDone", { name: user.firstName }), { drawTick: true });
}

// Every element with data-i18n="someKey" gets the text for "someKey".
function applyTranslations() {
  document.documentElement.lang = getLanguage();
  document.documentElement.dir = t("dir");
  document.title = t("appTitle");

  for (const element of document.querySelectorAll("[data-i18n]")) {
    element.textContent = t(element.dataset.i18n);
  }
}

// Shows how much data is saved in this browser.
function renderDataSummary() {
  const { users, requests, acceptances } = getData();
  document.getElementById("data-summary").textContent = t("dataSummary", {
    donors: users.filter((user) => user.role === "donor").length,
    requesters: users.filter((user) => user.role === "requester").length,
    requests: requests.length,
    acceptances: acceptances.length,
  });
}

// "Delete my data" asks first with the shared in-page box. Only the profile being
// viewed can be deleted. "Keep my data" (the default), Escape or a click outside
// the box keep everything.
function setUpDeleteButton() {
  const button = document.getElementById("delete-my-data-button");

  const box = createConfirmBox({
    trigger: button,
    message: t("deleteConfirm"),
    confirmLabel: t("deleteConfirmYes"),
    keepLabel: t("deleteConfirmKeep"),
    hold: true,
    onConfirm() {
      const user = getCurrentUser();
      const cards = noteCards();
      const ownRequests = getData().requests.filter((request) => request.requesterId === user?.id).map((request) => request.id);
      const result = user ? deleteMyData(user.id) : { ok: false };
      renderDataSummary();
      renderViewingAs(); // switches to the next profile, or empties the header
      renderEligibility();
      registerForm.show(false); // opens the form again if no profile is left
      if (result.ok) {
        foldCards(cards, ownRequests);
        showNotice("delete-message", result.nextUser ? t("deleteDoneNow", { name: result.nextUser.firstName }) : t("deleteDoneNone"), { drawTick: true });
      }
      focusQuietly(document.getElementById("board-title")); // the button that had focus may be hidden now
    },
  });
  button.after(box.element);
}

// "Reset demo data" asks first with the shared in-page box (not a browser
// popup). Escape, "Keep my data" or clicking outside the box all keep the data.
function setUpResetButton() {
  const button = document.getElementById("reset-demo-button");

  const box = createConfirmBox({
    trigger: button,
    message: t("resetConfirm"),
    confirmLabel: t("resetConfirmYes"),
    keepLabel: t("resetConfirmKeep"),
    hold: true,
    onConfirm() {
      resetDemoData();
      keepInPlace(button, () => { // nearly everything above the button changes
        renderDataSummary();
        renderViewingAs(); // the registered profile is gone after a reset
        renderEligibility();
        registerForm?.reset(); // not made yet if the page failed to draw
        registerForm?.show(false); // no profiles left, so this opens it
      });
      showNotice("reset-message", t("resetDone"));
      focusQuietly(button);
    },
  });
  button.after(box.element);
}

applyTranslations();
setUpPress();
setUpThemeToggle(document.getElementById("theme-toggle"));
decodeHeadline(document.querySelector(".site-header h1"));
loadData(); // damaged saved data is replaced by the seed here
setUpResetButton(); // wired before anything is drawn, so it works even if drawing fails

try {
  renderDataSummary();
  setUpRequestForm({
    getUser: getCurrentUser,
    save: addRequest,
    onPosted(request) {
      keepInPlace(document.getElementById("request-panel"), drawBoard);
      renderDataSummary();
      showNotice("request-message", t("requestPosted"), { drawTick: true });
    },
    showCard: showPostedCard,
  });
  setUpDeleteButton();
  renderViewingAs();
  setUpProfileSwitcher();
  setUpRetake();
  setUpAvailability();
  renderEligibility();
  registerForm = setUpRegisterForm({
    hasProfile: () => myProfiles(getData().users).length > 0,
    onRegister: registerProfile,
  });
  // Every minute: redraw the board only if a request actually expired, so a
  // form being typed in or an open question box is left alone otherwise.
  const expiryCheck = () => {
    checkExpiry(removeExpiredRequests, () => {
      keepInPlace(firstOnScreen(), drawBoard);
      renderDataSummary();
    });
    if (removeOldNotices() > 0) { // notices left unread for a week
      keepInPlace(firstOnScreen(), drawNotices);
    }
  };
  setInterval(expiryCheck, EXPIRY_CHECK_SECONDS * 1000);
  // Browsers slow down or pause timers in a hidden tab or while the computer
  // sleeps, so also check the moment the visitor comes back to this tab.
  document.addEventListener("visibilitychange", () => {
    if (!document.hidden) {
      expiryCheck();
    }
  });
} catch (error) {
  console.error("The page could not be drawn.", error);
  const startup = document.getElementById("reset-message");
  startup.className = "field-error"; // an error must not look like a success
  startup.textContent = t("startupError");
}
