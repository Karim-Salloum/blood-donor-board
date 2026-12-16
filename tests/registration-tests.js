// Automatic tests for the two registration forms (donor and recipient).
// They test the checking rules in js/validation.js with made-up input.
// They never touch localStorage, so your saved demo data is safe.
// Run them by opening http://localhost:8000/tests.html

import { validateRegistration, buildUser } from "../js/validation.js";
import { BLOOD_TYPES } from "../js/matching.js";
import { t } from "../js/i18n.js";

// Valid starting points. Each test changes one thing and checks the result.
const goodDonor = {
  role: "donor", firstName: "Sam Smith", bloodType: "A+", city: "Beirut",
  contactMethod: "email", contactValue: "sam@example.com",
};
const goodRequester = {
  role: "requester", firstName: "Dana Demo", bloodType: "B+", city: "Tripoli",
  contactMethod: "phone", contactValue: "00000123",
};

function with_(base, changes) {
  return { ...base, ...changes };
}

function fails(input, field, key) {
  const result = validateRegistration(input);
  return !result.ok && result.errors[field]?.key === key;
}

// Each test: [name, function returning true when it passes]
export const tests = [
  // ----- Donor form -----
  ["Donor: a valid donor passes", () => validateRegistration(goodDonor).ok],
  ["Donor: every blood type in the list is accepted",
    () => BLOOD_TYPES.every((bloodType) => validateRegistration(with_(goodDonor, { bloodType })).ok)],
  ["Donor: empty blood type is rejected", () => fails(with_(goodDonor, { bloodType: "" }), "bloodType", "errBloodTypeRequired")],
  ["Donor: a blood type not in the list ('C+') is rejected", () => fails(with_(goodDonor, { bloodType: "C+" }), "bloodType", "errBloodTypeRequired")],
  ["Donor: lowercase 'a+' is rejected (must be from the list)", () => fails(with_(goodDonor, { bloodType: "a+" }), "bloodType", "errBloodTypeRequired")],
  ["Donor: empty name is rejected", () => fails(with_(goodDonor, { firstName: "" }), "firstName", "errNameRequired")],
  ["Donor: spaces-only name is rejected", () => fails(with_(goodDonor, { firstName: "   " }), "firstName", "errNameRequired")],
  ["Donor: 1-letter name is too short", () => fails(with_(goodDonor, { firstName: "S" }), "firstName", "errNameLength")],
  ["Donor: 41-letter name is too long", () => fails(with_(goodDonor, { firstName: "A".repeat(41) }), "firstName", "errNameLength")],
  ["Donor: 40-letter name is allowed", () => validateRegistration(with_(goodDonor, { firstName: `${"A".repeat(20)} ${"B".repeat(19)}` })).ok],
  ["Donor: a single word (no family name) is rejected", () => fails(with_(goodDonor, { firstName: "hg" }), "firstName", "errNameFull")],
  ["Donor: name with digits is rejected", () => fails(with_(goodDonor, { firstName: "Sam2" }), "firstName", "errNameLetters")],
  ["Donor: a full name (first and last, with a space) is accepted", () => validateRegistration(with_(goodDonor, { firstName: "Sam Smith" })).ok],
  ["Donor: a three-word name with a hyphen is accepted", () => validateRegistration(with_(goodDonor, { firstName: "Mary Jean-Paul D'Arcy" })).ok],
  ["Donor: double spaces, or a space next to a hyphen, are rejected", () => ["Sam  Smith", "Sam - Smith", "Sam- Smith"].every((firstName) => fails(with_(goodDonor, { firstName }), "firstName", "errNameLetters"))],
  ["Donor: a name with digits in the second word is rejected", () => fails(with_(goodDonor, { firstName: "Sam Smith2" }), "firstName", "errNameLetters")],
  ["Donor: an email typed as the name is rejected", () => fails(with_(goodDonor, { firstName: "a@b.com" }), "firstName", "errNameLetters")],
  ["Donor: names like Jean-Paul and D'Arcy and Zeïna are allowed",
    () => ["Jean-Paul Smith", "Sam D'Arcy", "Zeïna Demo", "رامي تجربة"].every((firstName) => validateRegistration(with_(goodDonor, { firstName })).ok)],
  ["Donor: name is trimmed", () => validateRegistration(with_(goodDonor, { firstName: "  Sam Smith  " })).values.firstName === "Sam Smith"],
  ["Donor: empty city is rejected", () => fails(with_(goodDonor, { city: "" }), "city", "errCityRequired")],
  ["Donor: a city not in the list is rejected", () => fails(with_(goodDonor, { city: "12 Main Street" }), "city", "errCityRequired")],
  ["Donor: no contact method is rejected", () => fails(with_(goodDonor, { contactMethod: "" }), "contactMethod", "errContactMethodRequired")],
  ["Donor: unknown contact method ('fax') is rejected", () => fails(with_(goodDonor, { contactMethod: "fax" }), "contactMethod", "errContactMethodRequired")],
  ["Donor: empty email is rejected", () => fails(with_(goodDonor, { contactValue: "" }), "contactValue", "errEmailRequired")],
  ["Donor: a real-looking email (gmail.com) is rejected", () => fails(with_(goodDonor, { contactValue: "sam@gmail.com" }), "contactValue", "errEmailFake")],
  ["Donor: a look-alike domain (example.com.evil.com) is rejected", () => fails(with_(goodDonor, { contactValue: "sam@example.com.evil.com" }), "contactValue", "errEmailFake")],
  ["Donor: email without @ is rejected", () => fails(with_(goodDonor, { contactValue: "sam.example.com" }), "contactValue", "errEmailInvalid")],
  ["Donor: malformed emails are rejected (@@, '..', no name, spaces)",
    () => ["sam@@example.com", "sam..x@example.com", "@example.com", "sam @example.com", ".sam@example.com", "sam.@example.com"]
      .every((contactValue) => fails(with_(goodDonor, { contactValue }), "contactValue", "errEmailInvalid"))],
  ["Donor: valid fake emails are accepted (dots, plus, dash, capitals)",
    () => ["sam@example.com", "sam.smith@example.com", "sam+demo@example.com", "sam-1@example.com", "Sam@Example.com"]
      .every((contactValue) => validateRegistration(with_(goodDonor, { contactValue })).ok)],
  ["Donor: an email is saved in lowercase", () => validateRegistration(with_(goodDonor, { contactValue: "Sam@Example.com" })).values.contactValue === "sam@example.com"],
  ["Donor: email that is too long is rejected", () => fails(with_(goodDonor, { contactValue: "a".repeat(60) + "@example.com" }), "contactValue", "errEmailLength")],
  ["Donor: a fake phone (8 digits) is accepted and saved as +961 00 000 007",
    () => {
      const result = validateRegistration(with_(goodDonor, { contactMethod: "phone", contactValue: "00000007" }));
      return result.ok && result.values.contactValue === "+961 00 000 007";
    }],
  ["Donor: empty phone is rejected", () => fails(with_(goodDonor, { contactMethod: "phone", contactValue: "" }), "contactValue", "errPhoneRequired")],
  ["Donor: a phone with 7 digits is rejected", () => fails(with_(goodDonor, { contactMethod: "phone", contactValue: "0000012" }), "contactValue", "errPhoneDigits")],
  ["Donor: a phone with 9 digits is rejected", () => fails(with_(goodDonor, { contactMethod: "phone", contactValue: "000001234" }), "contactValue", "errPhoneDigits")],
  ["Donor: a phone with letters, spaces or +961 typed in is rejected",
    () => ["0000012a", "00 000 123", "+96100000123", "+961 00 000 123"]
      .every((contactValue) => fails(with_(goodDonor, { contactMethod: "phone", contactValue }), "contactValue", "errPhoneDigits"))],
  ["Donor: a real-looking 8-digit phone (70123456) is rejected", () => fails(with_(goodDonor, { contactMethod: "phone", contactValue: "70123456" }), "contactValue", "errPhoneFake")],
  ["Donor: nothing filled in gives an error for every donor field",
    () => {
      const result = validateRegistration({ role: "donor", firstName: "", bloodType: "", city: "", contactMethod: "", contactValue: "" });
      return ["firstName", "bloodType", "city", "contactMethod"].every((field) => field in result.errors);
    }],
  ["Donor: the saved profile starts unavailable, with no eligibility outcome yet",
    () => {
      const user = buildUser(validateRegistration(goodDonor).values);
      return user.role === "donor" && user.bloodType === "A+" && user.available === false && user.eligibility === null && user.lastDonated === "";
    }],

  // ----- Recipient form (stored with the role "requester") -----
  ["Recipient: a valid recipient passes", () => validateRegistration(goodRequester).ok],
  ["Recipient: empty blood type is rejected", () => fails(with_(goodRequester, { bloodType: "" }), "bloodType", "errBloodTypeRequired")],
  ["Recipient: a blood type not in the list ('Z+') is rejected", () => fails(with_(goodRequester, { bloodType: "Z+" }), "bloodType", "errBloodTypeRequired")],
  ["Recipient: every blood type in the list is accepted",
    () => BLOOD_TYPES.every((bloodType) => validateRegistration(with_(goodRequester, { bloodType })).ok)],
  ["Recipient: the blood type is saved with the profile",
    () => {
      const result = validateRegistration(with_(goodRequester, { bloodType: "AB+" }));
      return result.ok && result.values.bloodType === "AB+" && buildUser(result.values).bloodType === "AB+";
    }],
  ["Recipient: empty name is rejected", () => fails(with_(goodRequester, { firstName: "" }), "firstName", "errNameRequired")],
  ["Recipient: name with symbols is rejected", () => fails(with_(goodRequester, { firstName: "Dana!" }), "firstName", "errNameLetters")],
  ["Recipient: empty city is rejected", () => fails(with_(goodRequester, { city: "" }), "city", "errCityRequired")],
  ["Recipient: a city not in the list is rejected", () => fails(with_(goodRequester, { city: "Paris" }), "city", "errCityRequired")],
  ["Recipient: a real-looking phone is rejected", () => fails(with_(goodRequester, { contactValue: "70123456" }), "contactValue", "errPhoneFake")],
  ["Recipient: a valid phone is saved with +961 in front", () => validateRegistration(goodRequester).values.contactValue === "+961 00 000 123"],
  ["Recipient: a fake email is accepted", () => validateRegistration(with_(goodRequester, { contactMethod: "email", contactValue: "dana@example.com" })).ok],
  ["Recipient: the saved profile has a blood type but no eligibility",
    () => {
      const user = buildUser(validateRegistration(goodRequester).values);
      return user.role === "requester" && user.bloodType === "B+" && user.eligibility === null && user.available === false;
    }],

  // ----- Both forms -----
  ["Both: no role chosen is rejected", () => fails(with_(goodDonor, { role: "" }), "role", "errRoleRequired")],
  ["Both: an unknown role ('admin') is rejected", () => fails(with_(goodDonor, { role: "admin" }), "role", "errRoleRequired")],
  ["Both: every error has a friendly message in i18n.js",
    () => {
      const badInputs = [
        { role: "", firstName: "", bloodType: "x", city: "", contactMethod: "", contactValue: "" },
        with_(goodDonor, { firstName: "S" }), with_(goodDonor, { firstName: "Sam2" }),
        with_(goodDonor, { contactValue: "" }), with_(goodDonor, { contactValue: "a@b.com" }), with_(goodDonor, { contactValue: "a@@b" }),
        with_(goodDonor, { contactValue: "a".repeat(60) + "@example.com" }),
        with_(goodDonor, { contactMethod: "phone", contactValue: "" }),
        with_(goodDonor, { contactMethod: "phone", contactValue: "123" }), with_(goodDonor, { contactMethod: "phone", contactValue: "70123456" }),
      ];
      return badInputs.every((input) =>
        Object.values(validateRegistration(input).errors).every(({ key, values }) => t(key, values) !== key && !t(key, values).includes("{"))
      );
    }],
  ["Both: no error message starts with 'Problem:'", () => !/^Problem:/i.test(t("errNameRequired")) && t("errSummary") !== "errSummary" && t("errorPrefix") === "errorPrefix"],
  ["Both: the notice about not entering real information exists", () => t("registerNotice") !== "registerNotice" && /do not enter any personal information/i.test(t("registerNotice"))],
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
