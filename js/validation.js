// Checks the registration form (donor and requester) and builds the new user.
//
// This file does NOT touch the page or localStorage: it only takes the typed
// values, checks them and returns the result. That makes it easy to test
// (see tests.html) and keeps the rules in one place.
//
// Errors come back as { key, values }: `key` is a text key in i18n.js (the
// friendly message) and `values` fills in its {placeholders}.

import { BLOOD_TYPES } from "./matching.js";

export const ROLES = ["donor", "requester"];
export const CONTACT_METHODS = ["phone", "email"];

// Cities offered in the form. A list (not free text) keeps people from
// typing real addresses, and makes "same city" matching reliable in step 10.
export const CITIES = ["Beirut", "Tripoli", "Saida", "Tyre", "Zahle", "Jounieh"];

export const LIMITS = {
  nameMin: 2,
  nameMax: 40,
  emailMax: 60,
};

// FAKE-ONLY contact details: the demo refuses anything that could be real.
//   phone: the visitor types exactly 8 digits (a Lebanese number) and the app
//          adds +961 itself. The 8 digits must start with 00000, which can never
//          be a real number, e.g. 00000123 is saved as "+961 00 000 123".
//   email: a well-formed address whose domain is example.com (reserved for examples)
export const PHONE_DIGITS = 8;
const PHONE_FAKE_START = /^00000\d{3}$/;
const EMAIL_SHAPE = /^[a-z0-9]+(?:[._+-][a-z0-9]+)*@[a-z0-9-]+(?:\.[a-z0-9-]+)+$/i;
const FAKE_EMAIL_DOMAIN = "example.com";

// "00000123" -> "+961 00 000 123"
function formatPhone(digits) {
  return `+961 ${digits.slice(0, 2)} ${digits.slice(2, 5)} ${digits.slice(5)}`;
}

// A made-up full name (at least two words, checked below): words of letters, separated by single
// spaces. Hyphens and apostrophes are allowed only between letters
// (Jean-Paul, D'Arcy). \p{L} matches a letter in any language, so Arabic
// names work later too. Digits, "@" and other symbols are rejected.
const WORD = "\\p{L}+(?:['’-]\\p{L}+)*";
const FULL_NAME = new RegExp(`^${WORD}(?: ${WORD})*$`, "u");

function error(key, values = {}) {
  return { key, values };
}

// Checks one form. `input` has the typed values (all strings):
//   { role, firstName, bloodType, city, contactMethod, contactValue }
// Returns { ok, errors, values }:
//   errors: { fieldName: { key, values } } - empty when everything is fine
//   values: the cleaned-up values (trimmed).
//           A phone is saved in full (+961 ...); an email is saved in lowercase.
export function validateRegistration(input) {
  const errors = {};
  const role = String(input.role ?? "");
  const firstName = String(input.firstName ?? "").trim();
  const bloodType = String(input.bloodType ?? "");
  const city = String(input.city ?? "");
  const contactMethod = String(input.contactMethod ?? "");
  const contactValue = String(input.contactValue ?? "").trim();

  if (!ROLES.includes(role)) {
    errors.role = error("errRoleRequired");
  }

  // Name: required, 2-40 characters, words of letters (the field is still called firstName in the data).
  if (firstName === "") {
    errors.firstName = error("errNameRequired");
  } else if (firstName.length < LIMITS.nameMin || firstName.length > LIMITS.nameMax) {
    errors.firstName = error("errNameLength", { min: LIMITS.nameMin, max: LIMITS.nameMax });
  } else if (!FULL_NAME.test(firstName)) {
    errors.firstName = error("errNameLetters");
  } else if (!firstName.includes(" ")) {
    errors.firstName = error("errNameFull");
  }

  // Blood type: donors and recipients both give one. (Each blood request in
  // step 8 still has its own blood type, because a request may be for someone else.)
  if (!BLOOD_TYPES.includes(bloodType)) {
    errors.bloodType = error("errBloodTypeRequired");
  }

  if (!CITIES.includes(city)) {
    errors.city = error("errCityRequired");
  }

  // Contact method and its value (the value must be fake, see above).
  let savedContact = contactValue;
  if (!CONTACT_METHODS.includes(contactMethod)) {
    errors.contactMethod = error("errContactMethodRequired");
  } else if (contactValue === "") {
    errors.contactValue = error(contactMethod === "phone" ? "errPhoneRequired" : "errEmailRequired");
  } else if (contactMethod === "phone") {
    if (!/^\d+$/.test(contactValue) || contactValue.length !== PHONE_DIGITS) {
      errors.contactValue = error("errPhoneDigits", { count: PHONE_DIGITS });
    } else if (!PHONE_FAKE_START.test(contactValue)) {
      errors.contactValue = error("errPhoneFake");
    } else {
      savedContact = formatPhone(contactValue);
    }
  } else {
    if (contactValue.length > LIMITS.emailMax) {
      errors.contactValue = error("errEmailLength", { max: LIMITS.emailMax });
    } else if (!EMAIL_SHAPE.test(contactValue)) {
      errors.contactValue = error("errEmailInvalid");
    } else if (contactValue.split("@")[1].toLowerCase() !== FAKE_EMAIL_DOMAIN) {
      errors.contactValue = error("errEmailFake");
    } else {
      savedContact = contactValue.toLowerCase();
    }
  }

  return {
    ok: Object.keys(errors).length === 0,
    errors,
    values: {
      role,
      firstName,
      bloodType,
      city,
      contactMethod,
      contactValue: savedContact,
    },
  };
}

// Turns checked values into a user (without an id: the store adds that).
// New profiles start "not available". A new donor has no eligibility outcome
// yet (the self-check comes in step 6), so they can't appear in matches.
export function buildUser(values) {
  return {
    role: values.role,
    firstName: values.firstName,
    bloodType: values.bloodType,
    city: values.city,
    contactMethod: values.contactMethod,
    contactValue: values.contactValue,
    available: false,
    eligibility: null,
    lastDonated: "",
  };
}
