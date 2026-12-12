// Page setup: fills the page with text from i18n.js, loads the saved data
// and wires up the buttons. Later steps will add more wiring here.

import { t, getLanguage } from "./i18n.js";
import { loadData, getData, resetDemoData } from "./store.js";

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
    message.textContent = t("resetDone");
  });
}

applyTranslations();
loadData();
renderDataSummary();
setUpResetButton();
