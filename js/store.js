// Loads and saves data in localStorage, loads the seed data and resets the demo.
//
// Everything is kept as ONE JSON text under one localStorage key:
//   { version, users: [...], requests: [...], acceptances: [...] }
// localStorage can only hold text, so we turn the object into text with
// JSON.stringify when saving and back into an object with JSON.parse when loading.

import { createSeedData } from "./seed.js";

const STORAGE_KEY = "bloodDonorBoard.data";
const DATA_VERSION = 1; // bump this if the data shape changes, to reseed old data

// The data currently in use. Filled by loadData().
let data = null;

// Checks that stored data has the shape we expect.
function looksValid(candidate) {
  return (
    candidate !== null &&
    typeof candidate === "object" &&
    candidate.version === DATA_VERSION &&
    Array.isArray(candidate.users) &&
    Array.isArray(candidate.requests) &&
    Array.isArray(candidate.acceptances)
  );
}

// Reads the data from localStorage. On the first visit (nothing stored yet),
// or if the stored text is broken, it starts from the fake seed data.
export function loadData() {
  let stored = null;
  try {
    const text = localStorage.getItem(STORAGE_KEY);
    stored = text === null ? null : JSON.parse(text);
  } catch (error) {
    console.warn("Stored demo data could not be read, so it was replaced with the seed.", error);
  }

  if (looksValid(stored)) {
    data = stored;
  } else {
    data = createSeedData();
    saveData();
  }
  return data;
}

// Writes the current data to localStorage.
export function saveData() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
  } catch (error) {
    // For example, storage is full or blocked by the browser's privacy settings.
    // The app keeps working for this visit, but changes won't survive a refresh.
    console.warn("Could not save demo data in this browser.", error);
  }
}

// Throws away all current data and puts the original fake data back.
export function resetDemoData() {
  data = createSeedData();
  saveData();
  return data;
}

// The data currently in use (call loadData() first).
export function getData() {
  return data;
}

// --- Demo user switcher ("View as") ---
// Only the chosen user's id is remembered, under its own key, so a refresh
// keeps the same fake profile. It is not a login: there is no password.
const CURRENT_USER_KEY = "bloodDonorBoard.currentUserId";

// The user we are viewing as, or null if none is chosen (or that user
// no longer exists, e.g. after "Reset demo data").
export function getCurrentUser() {
  let id = null;
  try {
    id = localStorage.getItem(CURRENT_USER_KEY);
  } catch (error) {
    console.warn("Could not read the chosen demo user.", error);
  }
  return data.users.find((user) => user.id === id) ?? null;
}

// Remembers which user we are viewing as. Pass null to choose nobody.
export function setCurrentUser(id) {
  try {
    if (id) {
      localStorage.setItem(CURRENT_USER_KEY, id);
    } else {
      localStorage.removeItem(CURRENT_USER_KEY);
    }
  } catch (error) {
    console.warn("Could not save the chosen demo user.", error);
  }
}
