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
    switchProfileLabel: "Switch profile:",
    chooseProfile: "Choose a profile",
    profileOption: "{name} ({role}, {bloodType}, {city})",
    roleNameDonor: "donor",
    roleNameRequester: "recipient",
    viewingAsDonor: "Viewing as: {name}, donor, blood type {bloodType}, {city}",
    viewingAsRequester: "Viewing as: {name}, recipient, blood type {bloodType}, {city}",
    boardTitle: "Open requests",
    boardEmpty: "No requests yet.",
    positiveColumnTitle: "Positive blood types (O+, A+, B+, AB+)",
    negativeColumnTitle: "Negative blood types (O−, A−, B−, AB−)",
    demoToolsTitle: "Demo data",
    dataSummary:
      "Saved in this browser: {donors} donors, {requesters} recipients, {requests} requests, {acceptances} acceptances.",
    resetDemoButton: "Reset demo data",
    resetConfirm:
      "Reset demo data? This removes every profile and request you added and restores the original fake data.",
    resetConfirmYes: "Yes, reset",
    resetConfirmKeep: "Keep my data",
    resetDone: "Demo data has been reset.",
    startupError: "Something went wrong while drawing the page. Press “Reset demo data”, then refresh the page.",

    // Self-check (the questions and outcomes are in eligibility-rules.js)
    dayLabel: "Day",
    monthLabel: "Month",
    yearLabel: "Year",
    dayPlaceholder: "dd",
    monthPlaceholder: "mm",
    yearPlaceholder: "yyyy",
    answerYes: "Yes",
    answerNo: "No",
    eligibilityTitle: "Your self-check result",
    takeButton: "Take the self-check",
    retakeButton: "Retake the self-check",
    saveCheckButton: "Save result",
    cancelButton: "Cancel",

    // Post a request (recipients only) and the request cards on the board
    requestTitle: "Post a blood request",
    requestNotice:
      "This is a demo. There is no space for patient names or medical details, on purpose: do not add any real information.",
    requestBloodTypeLabel: "Blood type needed",
    hospitalLabel: "Hospital (fake names only)",
    hospitalPlaceholder: "Choose a hospital",
    hospitalNeedsCity: "Choose a city first",
    errHospitalCity: "That hospital is not in {city}. Please choose a hospital in the city you selected.",
    urgencyLabel: "Urgency",
    urgencyPlaceholder: "Choose an urgency",
    urgency_low: "Low",
    urgency_medium: "Medium",
    urgency_high: "High",
    urgency_critical: "Critical",
    deadlineDateLabel: "Deadline date",
    deadlineTimeLabel: "Deadline time",
    deadlineHint: "Type the date as dd/mm/yyyy. It must be in the future and at most {days} days from now.",
    deadlineCalendarLabel: "Choose the deadline date from a calendar",
    postRequestButton: "Post request",
    requestPosted: "Request posted. It is now on the board.",
    errHospitalRequired: "Please choose a hospital from the list.",
    errUrgencyRequired: "Please choose an urgency from the list.",
    errDeadlineDateRequired: "Please enter the deadline date.",
    errDeadlineDateInvalid: "Please enter a real date as dd/mm/yyyy.",
    errDeadlineTimeRequired: "Please enter the deadline time.",
    errDeadlineTimeInvalid: "Please enter a real time, like 14:30.",
    errDeadlinePast: "The deadline must be in the future.",
    errDeadlineTooFar: "The deadline can be at most {days} days from now.",
    cancelRequestButton: "Cancel request",
    cancelRequestAria: "Cancel the request for {bloodType} at {hospital}",
    cancelConfirmText: "Cancel this request? This can't be undone.",
    cancelConfirmYes: "Yes, cancel request",
    cancelConfirmKeep: "Keep it",
    requestCancelled: "Request cancelled and removed.",
    requestCardTitle: "Needs {bloodType}",
    urgencyBadge: "Urgency: {level}",
    requestHospital: "Hospital: {hospital}",
    requestCity: "City: {city}",
    requestDeadline: "Deadline: {deadline}",
    matchCountOne: "1 matching donor",
    matchCountMany: "{count} matching donors",
    acceptButton: "Accept this request",
    acceptAria: "Accept the request for {bloodType} at {hospital}",
    acceptConfirmText: "Accept this request? The recipient who posted it will then see your contact.",
    acceptConfirmYes: "Yes, accept request",
    acceptConfirmKeep: "Not now",
    acceptedByYou: "You accepted this request. The recipient can now see your contact.",
    acceptedByOther: "Already accepted by a donor.",
    acceptedOwner: "Accepted by {name}.",
    acceptedContact: "Contact ({method}): {value}",
    requestAccepted: "Request accepted. The recipient can now see your contact.",
    acceptRefused_notDonor: "Problem: Only donors can accept a request.",
    acceptRefused_noRequest: "Problem: That request is no longer on the board.",
    acceptRefused_expired: "Problem: That request has passed its deadline, so it can't be accepted.",
    acceptRefused_alreadyYours: "Problem: You have already accepted this request.",
    acceptRefused_taken: "Problem: Another donor has already accepted this request.",
    acceptRefused_notMatching: "Problem: You no longer match this request, so it can't be accepted.",

    // "Available now" switch (donors only)
    availabilityTitle: "Availability",
    availabilityLabel: "Available now",
    availabilityOn: "You are shown as available.",
    availabilityOff: "You are not shown as available.",
    availabilityWait: "You can donate again from {date}.",
    availabilityAsk: "Possibly eligible: please ask a blood bank before you donate.",
    availabilityNotTaken: "Take the self-check first.",

    // Registration form
    registerTitle: "Register",
    registerNotice:
      "This is a demo, do not enter any personal information.",
    registerRoleLegend: "I want to register as a:",
    registerRoleDonor: "Donor",
    registerRoleRequester: "Recipient",
    firstNameLabel: "Full name (do not use real name)",
    firstNameHint: "Letters only. A made-up first name and family name.",
    bloodTypeLabel: "Blood type",
    bloodTypePlaceholder: "Choose a blood type",
    cityLabel: "City",
    cityPlaceholder: "Choose a city",
    contactMethodLabel: "Contact method",
    contactMethodPlaceholder: "Choose a contact method",
    contactMethodPhone: "Phone",
    contactMethodEmail: "Email",
    contactValueLabel: "Contact (fake)",
    contactHintPhone: "Type the 8 digits after +961. Fake numbers only: they must start with 00000, like 00000123.",
    contactHintEmail: "Fake email only, ending in @example.com, like sam@example.com.",
    phonePrefix: "+961",
    contactHiddenNote:
      "Your contact stays hidden. It is only shown to a recipient after you accept their request.",
    registerButton: "Register",
    registerAnotherButton: "Register another profile",
    closeRegisterButton: "Close",
    registerDone: "Registered! You are now viewing as {name}.",
    errSummary: "Some fields need fixing. Please check the messages below.",
    errRoleRequired: "Please choose whether you are a donor or a recipient.",
    errNameRequired: "Please enter a made-up full name.",
    errNameLength: "A name needs {min} to {max} characters.",
    errNameFull: "Please enter both a first name and a family name.",
    errNameLetters: "Use letters only (single spaces, hyphens and apostrophes are fine), with no numbers or symbols.",
    errBloodTypeRequired: "Please choose a blood type from the list.",
    errCityRequired: "Please choose a city from the list.",
    errContactMethodRequired: "Please choose how you can be contacted: phone or email.",
    errPhoneRequired: "Please enter the 8 digits of a fake phone number.",
    errPhoneDigits: "A Lebanese number has exactly {count} digits. Please type only digits, with no spaces or +961.",
    errPhoneFake: "For this demo the number must be fake: it must start with 00000, like 00000123.",
    errEmailRequired: "Please enter a fake email address.",
    errEmailLength: "An email can have at most {max} characters.",
    errEmailInvalid: "That doesn't look like an email address. Try something like sam@example.com.",
    errEmailFake: "For this demo the email must be fake and end in @example.com, like sam@example.com.",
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
