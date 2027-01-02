// Loads and saves data in localStorage, loads the seed data and resets the demo.
//
// Everything is kept as ONE JSON text under one localStorage key:
//   { version, users: [...], requests: [...], acceptances: [...], notices: [...] }
// localStorage can only hold text, so we turn the object into text with
// JSON.stringify when saving and back into an object with JSON.parse when loading.

import { createSeedData } from "./seed.js";
import { parseStoredData } from "./data-check.js";
import { canCancel, withoutRequest, withoutExpired } from "./requests.js";
import { withCancelNotice, withGenericNotices, withoutNameInNotices, withoutNotice, withoutOldNotices, withWithdrawNotice, noticeOwnerId } from "./notices.js";
import { withAcceptance, withWithdrawal } from "./acceptance.js";
import { withoutUser, profileAfterDelete } from "./profiles.js";

const STORAGE_KEY = "bloodDonorBoard.data";
const DATA_VERSION = 5; // bump this if the data shape changes (and add an upgrade in data-check.js, or old data is reseeded)

// The data currently in use. Filled by loadData().
let data = null;

// A fresh copy of the fake data. The fake users are marked here (isSeed) so
// the app never shows "Viewing as" one of them: only a registered profile can be.
function freshSeed() {
  const seed = createSeedData();
  seed.version = DATA_VERSION;
  for (const user of seed.users) {
    user.isSeed = true;
  }
  return seed;
}

// Reads the data from localStorage. On the first visit (nothing stored yet),
// or if the stored data is damaged or fails the checks in data-check.js, it
// starts from the fake seed data instead.
export function loadData() {
  let text = null;
  try {
    text = localStorage.getItem(STORAGE_KEY);
  } catch (error) {
    console.warn("Could not read the saved demo data.", error);
  }

  const stored = parseStoredData(text, DATA_VERSION);
  if (stored) {
    data = stored;
    if (JSON.stringify(stored) !== text) {
      saveData(); // older saved data was upgraded (e.g. version 3 got its notices list)
    }
  } else {
    if (text !== null) {
      console.warn("The saved demo data was damaged or out of date, so the original fake data was restored.");
    }
    data = freshSeed();
    saveData();
    setCurrentUser(null); // the remembered profile no longer exists
  }
  removeExpiredRequests(); // requests whose deadline passed while the page was closed
  removeOldNotices(); // notices nobody dismissed within a week
  return data;
}

// Removes notices that are 7 days old or older, and saves only if something was
// removed. Returns how many were removed.
export function removeOldNotices(now = new Date()) {
  const before = data.notices.length;
  data.notices = withoutOldNotices(data, now).notices;
  const removed = before - data.notices.length;
  if (removed > 0) {
    saveData();
  }
  return removed;
}

// "Got it": removes one notice, but only if it is for the person being viewed.
// Returns true if it was removed.
export function dismissNotice(noticeId, user) {
  const notice = data.notices.find((candidate) => candidate.id === noticeId);
  if (!notice || !user || noticeOwnerId(notice) !== user.id) {
    return false;
  }
  data.notices = withoutNotice(data, noticeId).notices;
  saveData();
  return true;
}

// Removes requests whose deadline has passed (and their acceptances), from the
// board and from saved data. Saves only if something was removed. Returns how
// many requests were removed.
export function removeExpiredRequests(now = new Date()) {
  const before = data.requests.length;
  const kept = withoutExpired(data, now);
  data.requests = kept.requests;
  data.acceptances = kept.acceptances;
  const removed = before - data.requests.length;
  if (removed > 0) {
    saveData();
  }
  return removed;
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
  data = freshSeed();
  removeExpiredRequests(); // the seed's already-expired request is cleaned up like any other
  saveData();
  setCurrentUser(null); // registered profiles are gone, so nobody is "viewed as"
  return data;
}

// The data currently in use (call loadData() first).
export function getData() {
  return data;
}

// Adds a new user (from registration) and saves. It gives the user the next
// free id: "u9" if the highest existing id is "u8". Returns the saved user.
export function addUser(fields) {
  const highest = data.users.reduce((max, user) => Math.max(max, Number(user.id.slice(1)) || 0), 0);
  const user = { id: `u${highest + 1}`, ...fields };
  data.users.push(user);
  saveData();
  return user;
}

// Adds a new blood request and saves. It gets the next free id ("r4" if the
// highest is "r3"). The caller supplies the requester's id. Returns the saved request.
export function addRequest(fields) {
  const highest = data.requests.reduce((max, request) => Math.max(max, Number(request.id.slice(1)) || 0), 0);
  const request = { id: `r${highest + 1}`, ...fields };
  data.requests.push(request);
  saveData();
  return request;
}

// Cancels a request: removes it and every acceptance linked to it, and saves.
// Only the recipient who posted it may do this (`user` is who is asking).
// Returns true if it was removed.
export function cancelRequest(requestId, user, now = new Date()) {
  const request = data.requests.find((candidate) => candidate.id === requestId);
  if (!request || !canCancel(request, user)) {
    return false;
  }
  // The donor who accepted it (if any) gets a notice, made before the acceptance is removed.
  const { requests, acceptances, notices } = withoutRequest(withCancelNotice(data, requestId, now), requestId);
  data.requests = requests;
  data.acceptances = acceptances;
  data.notices = notices;
  saveData();
  return true;
}

// A donor accepts a request (step 11). `donor` is the profile being viewed.
// Returns { ok: true } after saving, or { ok: false, reason } (see
// acceptance.js) and changes nothing.
export function acceptRequest(requestId, donor, now = new Date()) {
  const result = withAcceptance(data, requestId, donor, now);
  if (result.ok) {
    data.acceptances = result.data.acceptances;
    saveData();
  }
  return { ok: result.ok, reason: result.reason };
}

// The donor withdraws from a request they accepted (step 11c). `withdrawReason` must
// be one of WITHDRAW_REASONS. The acceptance goes and the recipient's notice comes in
// one save. Returns { ok: true }, or { ok: false, reason } (see acceptance.js) and
// changes nothing.
export function withdrawAcceptance(requestId, donor, withdrawReason, now = new Date()) {
  const result = withWithdrawal(data, requestId, donor, withdrawReason, now);
  if (result.ok) {
    // The notice is made from the data that still has the acceptance.
    data.notices = withWithdrawNotice(data, requestId, withdrawReason, now).notices;
    data.acceptances = result.data.acceptances;
    saveData();
  }
  return { ok: result.ok, reason: result.reason };
}

// "Delete my data" (step 12): removes one registered profile and everything
// linked to it in one go (see withoutUser in profiles.js), saves, and then
// points "Viewing as" at the most recently registered remaining profile, or at
// nobody. The remembered id is replaced or removed in the same step, so no
// trace of the deleted id is left. Fake seed users can't be deleted.
// Returns { ok: false } (and changes nothing), or { ok: true, nextUser } where
// nextUser is the profile now being viewed, or null.
export function deleteMyData(userId, now = new Date()) {
  const result = withoutUser(data, userId, now);
  if (!result) {
    return { ok: false, nextUser: null };
  }
  data.users = result.users;
  data.requests = result.requests;
  data.acceptances = result.acceptances;
  data.notices = result.notices;
  saveData();
  const nextUser = profileAfterDelete(data.users, userId);
  setCurrentUser(nextUser ? nextUser.id : null);
  return { ok: true, nextUser };
}

// Changes some fields of one user (used when a donor retakes the self-check).
export function updateUser(id, changes) {
  const user = data.users.find((candidate) => candidate.id === id);
  if (user) {
    Object.assign(user, changes);
    saveData();
  }
  return user;
}

// --- "Viewing as" (the profile you registered) ---
// Only the registered user's id is remembered, under its own key, so a refresh
// keeps the same profile. It is not a login: there is no password.
// The fake seed users (isSeed: true) are background data for the board and
// matching; you can never view as one of them.
const CURRENT_USER_KEY = "bloodDonorBoard.currentUserId";

// The user we are viewing as, or null if nobody has registered yet (or that
// user no longer exists, e.g. after "Reset demo data").
export function getCurrentUser() {
  let id = null;
  try {
    id = localStorage.getItem(CURRENT_USER_KEY);
  } catch (error) {
    console.warn("Could not read the chosen demo user.", error);
  }
  return data.users.find((user) => user.id === id && !user.isSeed) ?? null;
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
