// Cancel notices (step 11b): telling a donor that a request they accepted was
// cancelled. Pure functions only (no page or storage code, no hidden clock): the
// data and "now" are always passed in, so tests.html can test them.
//
// A notice is saved as one of two shapes:
//   full:    { id, donorId, kind: "cancelled", requesterName, bloodType, hospital, city, createdAt }
//   generic: { id, donorId, kind: "generic", createdAt }   (no name, no request details)
// It never holds contact details and never a reason. The recipient's made-up
// name is only kept in a full notice, and only for NOTICE_DAYS days at most.
//
// Every function returns new data: the data passed in is not changed.

import { acceptanceFor } from "./acceptance.js";

export const NOTICE_DAYS = 7;
const DAY_MS = 24 * 60 * 60 * 1000;

// "n1" if there are no notices, otherwise one more than the highest id. `notices`
// are all the notices so far.
function nextId(notices) {
  const highest = notices.reduce((max, notice) => Math.max(max, Number(notice.id.slice(1)) || 0), 0);
  return `n${highest + 1}`;
}

// The notices that belong to one donor, oldest first.
export function noticesFor(data, donorId) {
  return data.notices.filter((notice) => notice.donorId === donorId);
}

// The data with a full notice added for the donor who accepted this request (if
// any). Call it BEFORE the request is removed. Nobody else gets one.
export function withCancelNotice(data, requestId, now) {
  const request = data.requests.find((candidate) => candidate.id === requestId);
  const acceptance = acceptanceFor(data.acceptances, requestId);
  const recipient = data.users.find((user) => user.id === request?.requesterId);
  if (!request || !acceptance || !recipient) {
    return data;
  }
  const notice = {
    id: nextId(data.notices),
    donorId: acceptance.donorId,
    kind: "cancelled",
    requesterName: recipient.firstName,
    bloodType: request.bloodType,
    hospital: request.hospital,
    city: request.city,
    createdAt: now.toISOString(),
  };
  return { ...data, notices: [...data.notices, notice] };
}

// The data with a generic notice added for every donor who accepted one of these
// requests. Used when a recipient deletes their profile, so it holds no name and
// no request details. Call it BEFORE the requests are removed.
export function withGenericNotices(data, requestIds, now) {
  let notices = data.notices;
  for (const requestId of requestIds) {
    const acceptance = acceptanceFor(data.acceptances, requestId);
    if (acceptance) {
      notices = [...notices, { id: nextId(notices), donorId: acceptance.donorId, kind: "generic", createdAt: now.toISOString() }];
    }
  }
  return { ...data, notices };
}

// Turns every full notice that names this person into a generic one, so a deleted
// recipient's name does not stay behind in a donor's notice. Notices are saved
// without an id for the recipient, so the made-up name is what is matched: if
// two recipients share a name, both lose their detail (the safe direction).
export function withoutNameInNotices(data, name) {
  return {
    ...data,
    notices: data.notices.map((notice) =>
      notice.kind === "cancelled" && notice.requesterName === name
        ? { id: notice.id, donorId: notice.donorId, kind: "generic", createdAt: notice.createdAt }
        : notice,
    ),
  };
}

// "Got it": the data without that one notice.
export function withoutNotice(data, noticeId) {
  return { ...data, notices: data.notices.filter((notice) => notice.id !== noticeId) };
}

// The data without a donor's notices (used when that donor deletes their profile).
export function withoutDonorNotices(data, donorId) {
  return { ...data, notices: data.notices.filter((notice) => notice.donorId !== donorId) };
}

// A notice that is NOTICE_DAYS days old (or older) is too old to keep.
export function isOldNotice(notice, now) {
  return now.getTime() - Date.parse(notice.createdAt) >= NOTICE_DAYS * DAY_MS;
}

// The data without notices that are too old, like withoutExpired does for requests.
export function withoutOldNotices(data, now) {
  return { ...data, notices: data.notices.filter((notice) => !isOldNotice(notice, now)) };
}
