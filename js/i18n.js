// All interface text lives here, so the app can be translated later
// (Arabic is optional step 13). Eligibility question text does NOT go here:
// it lives in eligibility-rules.js.

const translations = {
  en: {
    dir: "ltr",
    appTitle: "Blood Donor Matching Board",
    demoBanner: "Demo – fake data only. All names, contacts and requests are invented.",
    disclaimer:
      "This app does not replace a hospital or blood bank. In an emergency, contact them directly.",
    boardTitle: "Open requests",
    boardEmpty: "No requests yet.",
    positiveColumnTitle: "Positive blood types (O+, A+, B+, AB+)",
    negativeColumnTitle: "Negative blood types (O−, A−, B−, AB−)",
  },
};

let currentLanguage = "en";

// Returns the text for a key in the current language.
// If a key is missing, it returns the key itself so the mistake is easy to spot.
export function t(key) {
  return translations[currentLanguage][key] ?? key;
}

export function getLanguage() {
  return currentLanguage;
}
