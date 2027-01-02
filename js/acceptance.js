// Accepting a request and revealing the donor's contact (step 11).
// Pure functions only (no page or storage code, no hidden clock): the data and
// the current time are always passed in, so tests.html can test them.
//
// The rules:
//   - Only a donor who matches the request right now (matchingDonors) can accept.
//   - A request that has expired cannot be accepted.
//   - One request is accepted by ONE donor. A second accept is refused.
//   - Only the recipient who posted the request ever gets the accepting donor's
//     contact, and only through contactFor() below. Every other viewer gets no
//     contact at all, so none is ever put in the page for them.
//
//   - The donor who accepted can withdraw before the deadline (step 11c), with a
//     reason from WITHDRAW_REASONS. The request is then open again.
//
// "Hidden" means hidden in the interface: the data in localStorage is not secret.

import { matchingDonors } from "./matching.js";

// Why a donor withdraws: only these values are ever accepted or saved (the words are
// in i18n.js, as withdrawReason_...). Never free text, and nothing about health.
export const WITHDRAW_REASONS = ["cant-get-there", "no-longer-available", "by-mistake", "other"];

// The acceptance for one request, or undefined.
export function acceptanceFor(acceptances, requestId) {
  return acceptances.find((acceptance) => acceptance.requestId === requestId);
}

// Can this donor accept this request right now? Returns { ok: true } or
// { ok: false, reason } where reason is one of:
//   "notDonor", "noRequest", "expired", "alreadyYours", "taken", "notMatching"
export function checkAccept(data, requestId, donor, now) {
  const request = data.requests.find((candidate) => candidate.id === requestId);
  if (!request) {
    return { ok: false, reason: "noRequest" };
  }
  if (donor?.role !== "donor") {
    return { ok: false, reason: "notDonor" };
  }
  if (Date.parse(request.deadline) <= now.getTime()) {
    return { ok: false, reason: "expired" };
  }
  const existing = acceptanceFor(data.acceptances, requestId);
  if (existing) {
    return { ok: false, reason: existing.donorId === donor.id ? "alreadyYours" : "taken" };
  }
  // The donor object passed in is not trusted: the match is checked against the saved users.
  const matches = matchingDonors(data.users, request, now);
  if (!matches.some((user) => user.id === donor.id)) {
    return { ok: false, reason: "notMatching" };
  }
  return { ok: true };
}

// The data with the new acceptance added, or the reason it was refused.
// Returns { ok: true, data } or { ok: false, reason }. The data passed in is not changed.
export function withAcceptance(data, requestId, donor, now) {
  const check = checkAccept(data, requestId, donor, now);
  if (!check.ok) {
    return check;
  }
  const acceptance = { requestId, donorId: donor.id, acceptedAt: now.toISOString() };
  return { ok: true, data: { ...data, acceptances: [...data.acceptances, acceptance] } };
}

// Can this donor withdraw from this request now, for this reason? Returns { ok: true }
// or { ok: false, reason } where reason is one of:
//   "badReason", "notDonor", "noRequest", "expired", "notYours"
export function checkWithdraw(data, requestId, donor, withdrawReason, now) {
  if (!WITHDRAW_REASONS.includes(withdrawReason)) {
    return { ok: false, reason: "badReason" };
  }
  if (donor?.role !== "donor") {
    return { ok: false, reason: "notDonor" };
  }
  const request = data.requests.find((candidate) => candidate.id === requestId);
  if (!request) {
    return { ok: false, reason: "noRequest" };
  }
  if (Date.parse(request.deadline) <= now.getTime()) {
    return { ok: false, reason: "expired" };
  }
  if (acceptanceFor(data.acceptances, requestId)?.donorId !== donor.id) {
    return { ok: false, reason: "notYours" };
  }
  return { ok: true };
}

// The data without that acceptance, or why it was refused. The request itself is
// untouched, so it is open again with the same deadline. The reason is not in the
// result: it goes only into the recipient's notice (withWithdrawNotice in notices.js).
// Returns { ok: true, data } or { ok: false, reason }. The data passed in is not changed.
export function withWithdrawal(data, requestId, donor, withdrawReason, now) {
  const check = checkWithdraw(data, requestId, donor, withdrawReason, now);
  if (!check.ok) {
    return check;
  }
  return { ok: true, data: { ...data, acceptances: data.acceptances.filter((acceptance) => acceptance.requestId !== requestId) } };
}

// What one viewer may know about one request's acceptance. The board uses only
// this, so the page never receives more than the viewer is allowed to see.
//   { state: "open", canAccept }   nobody has accepted yet
//   { state: "owner", contact }    the viewer posted it and a donor accepted: contact is
//                                  { name, method, value }
//   { state: "mine" }              the viewer is the donor who accepted (no contact)
//   { state: "taken" }             someone accepted; the viewer is told nothing more
export function acceptanceView(data, request, viewer, now) {
  const acceptance = acceptanceFor(data.acceptances, request.id);
  if (!acceptance) {
    return { state: "open", canAccept: checkAccept(data, request.id, viewer, now).ok };
  }
  if (viewer?.role === "requester" && viewer.id === request.requesterId) {
    const donor = data.users.find((user) => user.id === acceptance.donorId);
    if (donor) {
      return { state: "owner", contact: { name: donor.firstName, method: donor.contactMethod, value: donor.contactValue } };
    }
  }
  if (viewer?.role === "donor" && viewer.id === acceptance.donorId) {
    return { state: "mine" };
  }
  return { state: "taken" };
}

// The requests that belong in this viewer's "Accepted requests" section: the
// ones a donor accepted (if the viewer is that donor) and the accepted ones the
// viewer posted (if the viewer is that recipient). Requests accepted by or for
// somebody else are not here: they stay on the open board as "Already accepted".
export function myAcceptedRequests(data, viewer, now) {
  return data.requests.filter((request) => {
    const state = acceptanceView(data, request, viewer, now).state;
    return state === "mine" || state === "owner";
  });
}
