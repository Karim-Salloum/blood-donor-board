// Page setup: fills the page with text from i18n.js, loads the saved data
// and wires up the buttons. Later steps will add more wiring here.

import { t, getLanguage } from "./i18n.js";
import { loadData, getData, resetDemoData, getCurrentUser, setCurrentUser } from "./store.js";

// Blood types are stored as "O-", but shown with a real minus sign: "O−".
function formatBloodType(bloodType) {
  return bloodType.replace("-", "−");
}

// --- Demo user switcher ---

// Fills the "View as" list with the fake profiles for one role.
// With no role chosen, the list is disabled and says "Choose a role first".
function fillUserSelect(role) {
  const userSelect = document.getElementById("user-select");
  userSelect.replaceChildren(); // remove the old options

  if (!role) {
    userSelect.append(new Option(t("userPlaceholder"), ""));
    userSelect.disabled = true;
    return;
  }

  for (const user of getData().users.filter((u) => u.role === role)) {
    const label =
      role === "donor"
        ? t("donorOption", { name: user.firstName, bloodType: formatBloodType(user.bloodType), city: user.city })
        : t("requesterOption", { name: user.firstName, city: user.city });
    userSelect.append(new Option(label, user.id));
  }
  userSelect.disabled = false;
}

// Shows "Viewing as: …" for the current user (no contact details here).
function renderViewingAs() {
  const user = getCurrentUser();
  let text;
  if (!user) {
    text = t("viewingAsNobody");
  } else if (user.role === "donor") {
    text = t("viewingAsDonor", { name: user.firstName, bloodType: formatBloodType(user.bloodType), city: user.city });
  } else {
    text = t("viewingAsRequester", { name: user.firstName, city: user.city });
  }
  document.getElementById("viewing-as").textContent = text;
}

// Makes both dropdowns and the "Viewing as" line match the saved current user.
function renderSwitcher() {
  const user = getCurrentUser();
  const role = user ? user.role : "";
  document.getElementById("role-select").value = role;
  fillUserSelect(role);
  if (user) {
    document.getElementById("user-select").value = user.id;
  }
  renderViewingAs();
}

function setUpSwitcher() {
  const roleSelect = document.getElementById("role-select");
  const userSelect = document.getElementById("user-select");

  // Picking a role gives you the first fake profile for that role straight away.
  roleSelect.addEventListener("change", () => {
    const role = roleSelect.value;
    fillUserSelect(role);
    setCurrentUser(role ? userSelect.value : null);
    renderViewingAs();
  });

  // Picking another profile of the same role.
  userSelect.addEventListener("change", () => {
    setCurrentUser(userSelect.value);
    renderViewingAs();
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
    renderSwitcher(); // the profile lists come from the data, so refresh them
    message.textContent = t("resetDone");
  });
}

applyTranslations();
loadData();
renderDataSummary();
renderSwitcher();
setUpSwitcher();
setUpResetButton();
