// Page setup: fills the page with text from i18n.js, loads the saved data
// and wires up the buttons. Later steps will add more wiring here.

import { t, getLanguage } from "./i18n.js";
import { loadData, getData, resetDemoData, getCurrentUser, setCurrentUser, addUser, updateUser, cancelRequest, acceptRequest, deleteMyData, removeExpiredRequests, removeOldNotices, dismissNotice } from "./store.js";
import { checkExpiry, EXPIRY_CHECK_SECONDS } from "./requests.js";
import { BLOOD_TYPES, formatBloodType, matchingDonors } from "./matching.js";
import { acceptanceView, myAcceptedRequests } from "./acceptance.js";
import { renderBoard, renderAccepted } from "./board.js";
import { slideTo } from "./scroll.js";
import { renderNotices } from "./notice-banner.js";
import { noticesFor } from "./notices.js";
import { createConfirmBox } from "./confirm-box.js";
import { setUpRequestForm, renderRequestPanel } from "./request-form.js";
import { myProfiles, shouldShowProfileSwitcher } from "./profiles.js";
import { CITIES, PHONE_DIGITS, validateRegistration, buildUser } from "./validation.js";
import { eligibilityRules } from "./eligibility-rules.js";
import { validateAnswers, evaluate, currentEligibility, savedFields, availabilityControl, isAvailableNow } from "./eligibility.js";
import { createSelfCheck } from "./self-check-form.js";

// --- Green success messages ("Registered!", "Demo data has been reset.") ---

const NOTICE_SECONDS = 6;
let noticeTimer;

// Shows a success message, replaces any other one, and removes it by itself
// after a few seconds so it doesn't stay on the page until a refresh.
function showNotice(elementId, text) {
  clearTimeout(noticeTimer);
  for (const id of ["register-message", "reset-message", "request-message", "accept-message", "delete-message"]) {
    document.getElementById(id).textContent = "";
  }
  document.getElementById(elementId).textContent = text;
  noticeTimer = setTimeout(() => {
    document.getElementById(elementId).textContent = "";
  }, NOTICE_SECONDS * 1000);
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
  renderAccepted(accepted, { user, onCancel: cancelOwnRequest, viewOf });
  document.getElementById("accepted-section").hidden = accepted.length === 0;
  renderBoard(open, {
    user,
    onCancel: cancelOwnRequest,
    countMatches: (request) => matchingDonors(getData().users, request, new Date()).length,
    viewOf,
    onAccept: acceptOnBoard,
  });
}

// Called only after the visitor pressed "Yes, accept request" in the in-page question.
function acceptOnBoard(requestId) {
  const result = acceptRequest(requestId, getCurrentUser());
  drawBoard(); // shows the real state, also when the accept was refused
  renderDataSummary();
  document.getElementById("accept-message").className = result.ok ? "form-success" : "field-error";
  showNotice("accept-message", result.ok ? t("requestAccepted") : t(`acceptRefused_${result.reason}`));
  // The button that had focus is gone: move focus to the "Accepted requests"
  // heading without jumping, then slide up to it slowly.
  const heading = document.getElementById("accepted-title");
  heading.focus({ preventScroll: true });
  slideTo(heading);
}

// Called only after the visitor pressed "Yes, cancel request" in the in-page question.
function cancelOwnRequest(requestId) {
  if (!cancelRequest(requestId, getCurrentUser())) {
    drawBoard(); // not theirs, or already gone: just show the real board
    return;
  }
  drawBoard();
  renderDataSummary();
  showNotice("request-message", t("requestCancelled"));
  document.getElementById("board-title").focus(); // the card that had focus is gone
}

// --- Cancel notices (donors only) ---

// Shows the notices of the donor being viewed (nothing for anybody else).
function drawNotices() {
  const user = getCurrentUser();
  const container = document.getElementById("notices");
  container.setAttribute("aria-label", t("noticesLabel"));
  renderNotices(container, user?.role === "donor" ? noticesFor(getData(), user.id) : [], dismissOwnNotice);
}

// Called when the donor presses "Got it": the notice (and the name in it) is removed from saved data.
function dismissOwnNotice(noticeId) {
  dismissNotice(noticeId, getCurrentUser());
  drawNotices();
  // The button that had focus is gone: focus the notices, or the board when none are left.
  const notices = document.getElementById("notices");
  (notices.hidden ? document.getElementById("board-title") : notices).focus({ preventScroll: true });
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
  renderRequestPanel(user); // only recipients see the "Post a request" form
  drawBoard(); // and only the owner of a request sees its cancel button
  drawNotices(); // and only a donor sees the notices about their cancelled requests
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

let retakeCheck; // the questions inside "Retake the self-check"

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
  closeRetake(); // answers never carry over to another profile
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
// unless the outcome is "may donate". Recipients and nobody-viewed see nothing.
function renderAvailability(user) {
  const panel = document.getElementById("availability-panel");
  const control = availabilityControl(user?.eligibility);
  // Nothing to show for recipients, or for a donor who can't donate at all.
  panel.hidden = user?.role !== "donor" || control.reason === "not-eligible";
  if (panel.hidden) {
    return;
  }

  const on = isAvailableNow(user);
  // The switch only exists when it can be used; otherwise only a message shows.
  document.getElementById("available-toggle").checked = on;
  document.getElementById("available-choice").hidden = !control.enabled;
  document.getElementById("availability-status").hidden = !control.enabled;

  const values = control.waitUntil ? { date: formatDay(control.waitUntil) } : {};
  const noteKeys = {
    wait: "availabilityWait",
    "ask-blood-bank": "availabilityAsk",
    "not-taken": "availabilityNotTaken",
  };
  document.getElementById("availability-note").textContent = control.reason ? t(noteKeys[control.reason], values) : "";
  document.getElementById("availability-status").textContent = t(on ? "availabilityOn" : "availabilityOff");
}

function setUpAvailability() {
  document.getElementById("available-toggle").addEventListener("change", (event) => {
    const user = getCurrentUser();
    // Only "may donate" can switch on. This also guards against a stale page.
    const allowed = user?.role === "donor" && availabilityControl(user.eligibility).enabled;
    if (user?.role === "donor") {
      updateUser(user.id, { available: allowed && event.target.checked });
    }
    renderAvailability(getCurrentUser());
    drawBoard(); // being available (or not) changes which requests show "Accept this request"
  });
}

function closeRetake() {
  document.getElementById("retake-form").hidden = true;
  document.getElementById("retake-button").hidden = false;
  document.getElementById("retake-summary").textContent = "";
  retakeCheck?.reset(); // not made yet if the page failed to draw
}

// Brings the result into view and moves focus to it.
function showEligibility(check) {
  renderEligibility(check);
  const panel = document.getElementById("eligibility-panel");
  if (!panel.hidden) {
    panel.focus();
  }
}

function setUpRetake() {
  const form = document.getElementById("retake-form");
  const button = document.getElementById("retake-button");
  retakeCheck = createSelfCheck(document.getElementById("retake-self-check"), "retake");

  button.addEventListener("click", () => {
    retakeCheck.reset(); // a retake starts blank: nothing carries over
    form.hidden = false;
    button.hidden = true;
  });
  document.getElementById("retake-cancel").addEventListener("click", closeRetake);

  // A message disappears as soon as its field is fixed.
  const refresh = () => {
    if (!retakeCheck.refreshErrors(validateAnswers(retakeCheck.read()))) {
      document.getElementById("retake-summary").textContent = "";
    }
  };
  form.addEventListener("input", refresh);
  form.addEventListener("change", refresh);

  form.addEventListener("submit", (event) => {
    event.preventDefault();
    retakeCheck.clearErrors();
    const answers = retakeCheck.read();
    const firstProblem = retakeCheck.showErrors(validateAnswers(answers));
    document.getElementById("retake-summary").textContent = firstProblem ? t("errSummary") : "";
    if (firstProblem) {
      firstProblem.focus();
      return;
    }
    const user = getCurrentUser();
    const result = evaluate(answers);
    updateUser(user.id, savedFields(result, user.available));
    showEligibility(result); // also forgets the answers
    drawBoard(); // a new outcome can change which requests the donor may accept
  });
}

// --- Registration form (donors and recipients) ---

let registerCheck; // the self-check shown to donors while registering

// The order the fields appear in, used to move focus to the first problem.
const FIELD_ORDER = ["role", "firstName", "bloodType", "city", "contactMethod", "contactValue"];

// Fills the three dropdowns from the lists in matching.js and validation.js.
function fillRegisterLists() {
  const bloodTypeSelect = document.getElementById("reg-blood-type");
  bloodTypeSelect.replaceChildren(new Option(t("bloodTypePlaceholder"), ""));
  for (const bloodType of BLOOD_TYPES) {
    bloodTypeSelect.append(new Option(formatBloodType(bloodType), bloodType));
  }

  const citySelect = document.getElementById("reg-city");
  citySelect.replaceChildren(new Option(t("cityPlaceholder"), ""));
  for (const city of CITIES) {
    citySelect.append(new Option(city, city));
  }

  const methodSelect = document.getElementById("reg-contact-method");
  methodSelect.replaceChildren(new Option(t("contactMethodPlaceholder"), ""));
  methodSelect.append(new Option(t("contactMethodPhone"), "phone"));
  methodSelect.append(new Option(t("contactMethodEmail"), "email"));
}

// Reads what the visitor typed into the form (all as text).
function readRegisterForm(form) {
  const fields = form.elements;
  return {
    role: fields.role.value, // the chosen radio button, or "" if none
    firstName: fields.firstName.value,
    bloodType: fields.bloodType.value,
    city: fields.city.value,
    contactMethod: fields.contactMethod.value,
    contactValue: fields.contactValue.value,
  };
}

// Donors and recipients both give a blood type, so the field shows once a role is chosen.
function updateBloodTypeField(form) {
  document.getElementById("blood-type-field").hidden = form.elements.role.value === "";
  // Only donors take the self-check.
  document.getElementById("register-self-check").hidden = form.elements.role.value !== "donor";
}

// The contact box depends on phone or email: phone shows "+961" in front and
// takes 8 digits; email takes up to 60 characters.
function updateContactField(form) {
  const method = form.elements.contactMethod.value;
  const input = form.elements.contactValue;
  const hints = { phone: "contactHintPhone", email: "contactHintEmail" };
  document.getElementById("contact-value-field").hidden = !method; // only after choosing a method
  document.getElementById("hint-contact-value").textContent = method ? t(hints[method]) : "";

  const prefix = document.getElementById("phone-prefix");
  prefix.hidden = method !== "phone";
  prefix.textContent = t("phonePrefix");
  input.maxLength = method === "phone" ? PHONE_DIGITS : 60;
  input.inputMode = method === "phone" ? "numeric" : method === "email" ? "email" : "text";
  input.placeholder = method === "phone" ? "00000123" : method === "email" ? "sam@example.com" : "";
}

function clearRegisterErrors(form) {
  for (const element of form.querySelectorAll(".field-error")) { // also clears the summary
    element.textContent = "";
  }
  for (const element of form.querySelectorAll("[aria-invalid]")) {
    element.removeAttribute("aria-invalid");
  }
  registerCheck.clearErrors();
}

// Shows each friendly message under its field and moves focus to the first one.
function showRegisterErrors(form, errors, checkErrors) {
  const firstCheckProblem = registerCheck.showErrors(checkErrors);
  for (const [field, { key, values }] of Object.entries(errors)) {
    document.getElementById(`error-${field}`).textContent = t(key, values);
    if (field !== "role") {
      form.elements[field].setAttribute("aria-invalid", "true");
    }
  }
  document.getElementById("register-summary").textContent = t("errSummary");
  const firstField = FIELD_ORDER.find((field) => field in errors);
  if (!firstField) {
    firstCheckProblem.focus(); // only the self-check has problems
    return;
  }
  const firstInput = form.elements[firstField];
  (firstField === "role" ? firstInput[0] : firstInput).focus();
}

// The form is open until a profile exists. After that it is closed behind a
// button, so the page stays short, and can be reopened to add another profile.
function showRegisterForm(open) {
  const hasProfile = myProfiles(getData().users).length > 0;
  const toggle = document.getElementById("register-toggle");
  const expanded = open || !hasProfile;

  document.getElementById("register-body").hidden = !expanded;
  toggle.hidden = !hasProfile;
  toggle.textContent = t(expanded ? "closeRegisterButton" : "registerAnotherButton");
  toggle.setAttribute("aria-expanded", String(expanded));
}

// Updates the messages already on screen as the visitor fixes each field.
function refreshRegisterErrors(form) {
  const input = readRegisterForm(form);
  const { errors } = validateRegistration(input);
  let remaining = false;

  for (const field of FIELD_ORDER) {
    const line = document.getElementById(`error-${field}`);
    if (line.textContent === "") {
      continue;
    }
    if (field in errors) {
      line.textContent = t(errors[field].key, errors[field].values);
      remaining = true;
    } else {
      line.textContent = "";
      if (field !== "role") {
        form.elements[field].removeAttribute("aria-invalid");
      }
    }
  }

  const checkRemaining = registerCheck.refreshErrors(validateAnswers(registerCheck.read()));
  if (!remaining && !(input.role === "donor" && checkRemaining)) {
    document.getElementById("register-summary").textContent = "";
  }
}

function setUpRegisterForm() {
  const form = document.getElementById("register-form");
  const message = document.getElementById("register-message");

  fillRegisterLists();
  registerCheck = createSelfCheck(document.getElementById("register-self-check"), "reg");
  updateBloodTypeField(form);
  updateContactField(form);

  form.addEventListener("change", () => {
    updateBloodTypeField(form);
    updateContactField(form);
  });

  // Browsers can restore old form values after a refresh or the Back button.
  // Re-sync the form with whatever was restored so nothing shows by mistake.
  window.addEventListener("pageshow", (event) => {
    if (event.persisted) {
      registerCheck.reset(); // Back button: don't bring old answers back
      retakeCheck.reset();
    }
    updateBloodTypeField(form);
    updateContactField(form);
  });
  // Choosing phone or email changes the contact box, and the old text is cleared.
  form.elements.contactMethod.addEventListener("change", () => {
    form.elements.contactValue.value = "";
    updateContactField(form);
  });

  // For a phone, only digits can be typed or pasted.
  form.elements.contactValue.addEventListener("input", (event) => {
    if (form.elements.contactMethod.value === "phone") {
      event.target.value = event.target.value.replace(/\D/g, "").slice(0, PHONE_DIGITS);
    }
  });

  // Added after the listeners above, so it sees the form as they leave it.
  form.addEventListener("input", () => refreshRegisterErrors(form));
  form.addEventListener("change", () => refreshRegisterErrors(form));

  const toggle = document.getElementById("register-toggle");
  toggle.addEventListener("click", () => {
    message.textContent = "";
    showRegisterForm(document.getElementById("register-body").hidden);
  });
  showRegisterForm(false);

  form.addEventListener("submit", (event) => {
    event.preventDefault(); // don't reload the page
    message.textContent = "";
    clearRegisterErrors(form);

    const result = validateRegistration(readRegisterForm(form));
    const isDonor = result.values.role === "donor";
    const answers = isDonor ? registerCheck.read() : null;
    const checkErrors = isDonor ? validateAnswers(answers) : {};
    if (!result.ok || Object.keys(checkErrors).length > 0) {
      showRegisterErrors(form, result.errors, checkErrors);
      return;
    }

    // Save the new profile, then view as it. A donor gets the self-check's
    // outcome and last donation date; the answers themselves are not saved.
    // The success message shows the name only: the contact is never shown here.
    const check = isDonor ? evaluate(answers) : null;
    const user = addUser({ ...buildUser(result.values), ...(check && savedFields(check)) });
    setCurrentUser(user.id);
    form.reset();
    registerCheck.reset();
    updateBloodTypeField(form);
    updateContactField(form);
    renderDataSummary();
    renderViewingAs();
    showNotice("register-message", t("registerDone", { name: user.firstName }));
    showRegisterForm(false);
    if (isDonor) {
      showEligibility(check);
    } else {
      renderEligibility(); // hides the donor panel
      toggle.focus(); // the form that had focus is now closed
    }
  });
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
    onConfirm() {
      const user = getCurrentUser();
      const result = user ? deleteMyData(user.id) : { ok: false };
      renderDataSummary();
      renderViewingAs(); // switches to the next profile, or empties the header
      renderEligibility();
      showRegisterForm(false); // opens the form again if no profile is left
      if (result.ok) {
        showNotice("delete-message", result.nextUser ? t("deleteDoneNow", { name: result.nextUser.firstName }) : t("deleteDoneNone"));
      }
      document.getElementById("board-title").focus(); // the button that had focus may be hidden now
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
    onConfirm() {
      resetDemoData();
      renderDataSummary();
      renderViewingAs(); // the registered profile is gone after a reset
      renderEligibility();
      showRegisterForm(false); // no profiles left, so this opens it
      showNotice("reset-message", t("resetDone"));
      button.focus();
    },
  });
  button.after(box.element);
}

applyTranslations();
loadData(); // damaged saved data is replaced by the seed here
setUpResetButton(); // wired before anything is drawn, so it works even if drawing fails

try {
  renderDataSummary();
  setUpRequestForm({
    getUser: getCurrentUser,
    onPosted() {
      drawBoard();
      renderDataSummary();
      showNotice("request-message", t("requestPosted"));
    },
  });
  setUpDeleteButton();
  renderViewingAs();
  setUpProfileSwitcher();
  setUpRetake();
  setUpAvailability();
  renderEligibility();
  setUpRegisterForm();
  // Every minute: redraw the board only if a request actually expired, so a
  // form being typed in or an open question box is left alone otherwise.
  const expiryCheck = () => {
    checkExpiry(removeExpiredRequests, () => {
      drawBoard();
      renderDataSummary();
    });
    if (removeOldNotices() > 0) { // notices left unread for a week
      drawNotices();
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
