// Page setup: fills the page with text from i18n.js, loads the saved data
// and wires up the buttons. Later steps will add more wiring here.

import { t, getLanguage } from "./i18n.js";
import { loadData, getData, resetDemoData, getCurrentUser, setCurrentUser, addUser } from "./store.js";
import { BLOOD_TYPES } from "./matching.js";
import { myProfiles, shouldShowProfileSwitcher } from "./profiles.js";
import { CITIES, PHONE_DIGITS, validateRegistration, buildUser } from "./validation.js";

// Blood types are stored as "O-", but shown with a real minus sign: "O−".
function formatBloodType(bloodType) {
  return bloodType.replace("-", "−");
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
  });
}

// --- Registration form (donors and recipients) ---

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
}

// Shows each friendly message under its field and moves focus to the first one.
function showRegisterErrors(form, errors) {
  for (const [field, { key, values }] of Object.entries(errors)) {
    document.getElementById(`error-${field}`).textContent = t(key, values);
    if (field !== "role") {
      form.elements[field].setAttribute("aria-invalid", "true");
    }
  }
  document.getElementById("register-summary").textContent = t("errSummary");
  const firstField = FIELD_ORDER.find((field) => field in errors);
  const firstInput = form.elements[firstField];
  (firstField === "role" ? firstInput[0] : firstInput).focus();
}

function setUpRegisterForm() {
  const form = document.getElementById("register-form");
  const message = document.getElementById("register-message");

  fillRegisterLists();
  updateBloodTypeField(form);
  updateContactField(form);

  form.addEventListener("change", () => {
    updateBloodTypeField(form);
    updateContactField(form);
  });

  // Browsers can restore old form values after a refresh or the Back button.
  // Re-sync the form with whatever was restored so nothing shows by mistake.
  window.addEventListener("pageshow", () => {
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

  form.addEventListener("submit", (event) => {
    event.preventDefault(); // don't reload the page
    message.textContent = "";
    clearRegisterErrors(form);

    const result = validateRegistration(readRegisterForm(form));
    if (!result.ok) {
      showRegisterErrors(form, result.errors);
      return;
    }

    // Save the new profile, then view as it. The success message shows the
    // name only: the contact is never shown here.
    const user = addUser(buildUser(result.values));
    setCurrentUser(user.id);
    form.reset();
    updateBloodTypeField(form);
    updateContactField(form);
    renderDataSummary();
    renderViewingAs();
    message.textContent = t("registerDone", { name: user.firstName });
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

function setUpResetButton() {
  const button = document.getElementById("reset-demo-button");
  const message = document.getElementById("reset-message");

  button.addEventListener("click", () => {
    // confirm() shows the browser's OK/Cancel box; Cancel means do nothing.
    if (!confirm(t("resetConfirm"))) {
      return;
    }
    resetDemoData();
    renderDataSummary();
    renderViewingAs(); // the registered profile is gone after a reset
    message.textContent = t("resetDone");
  });
}

applyTranslations();
loadData();
renderDataSummary();
renderViewingAs();
setUpProfileSwitcher();
setUpRegisterForm();
setUpResetButton();
