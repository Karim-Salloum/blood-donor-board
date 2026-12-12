// All interface text lives here, so the app can be translated later
// (Arabic is optional step 13). Eligibility question text does NOT go here:
// it lives in eligibility-rules.js.

const translations = {
  en: {
    dir: "ltr",
    appTitle: "Blood Donor Matching Board",
    demoBanner: "Demo – fake data only. All names, contacts and requests are invented.",
    disclaimerLabel: "Important:",
    disclaimer:
      "This app does not replace a hospital or blood bank. In an emergency, contact them directly.",
    boardTitle: "Open requests",
    boardEmpty: "No requests yet.",
    positiveColumnTitle: "Positive blood types (O+, A+, B+, AB+)",
    negativeColumnTitle: "Negative blood types (O−, A−, B−, AB−)",
    demoToolsTitle: "Demo data",
    dataSummary:
      "Saved in this browser: {donors} donors, {requesters} requesters, {requests} requests, {acceptances} acceptances.",
    resetDemoButton: "Reset demo data",
    resetConfirm:
      "Reset demo data? Everything saved in this browser will be replaced with the original fake data.",
    resetDone: "Demo data has been reset.",
  },
};

let currentLanguage = "en";

// Returns the text for a key in the current language.
// If a key is missing, it returns the key itself so the mistake is easy to spot.
// Placeholders like {donors} are filled from `values`, e.g.
//   t("dataSummary", { donors: 6, ... })
export function t(key, values = {}) {
  const text = translations[currentLanguage][key] ?? key;
  return text.replace(/\{(\w+)\}/g, (match, name) => (name in values ? values[name] : match));
}

export function getLanguage() {
  return currentLanguage;
}
