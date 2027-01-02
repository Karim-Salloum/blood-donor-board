// Which profiles can the visitor switch between?
//
// There are no real accounts. Every profile that is NOT one of the fake seed
// users was registered by this visitor in this browser, so those are "my
// profiles". The fake users (isSeed: true) stay hidden background data.
//
// Pure functions only (no page or storage code), so tests.html can test them.

import { withoutRequest } from "./requests.js";
import { withGenericNotices, withoutNameInNotices, withoutUserNotices } from "./notices.js";

// The visitor's own profiles, in the order they were registered.
export function myProfiles(users) {
  return users.filter((user) => !user.isSeed);
}

// The "Switch profile" dropdown is only useful when there is a real choice:
//   - 2 or more profiles, or
//   - 1 profile while nobody is being viewed (so you can get back to it).
export function shouldShowProfileSwitcher(users, currentUser) {
  const count = myProfiles(users).length;
  return count >= 2 || (count === 1 && !currentUser);
}

// --- "Delete my data" (step 12) ---

// The profile to view after `deletedId` is gone: the most recently registered
// remaining profile of the visitor, or null if there is none. Fake users are
// never chosen (myProfiles leaves them out).
export function profileAfterDelete(users, deletedId) {
  const remaining = myProfiles(users).filter((user) => user.id !== deletedId);
  return remaining.length > 0 ? remaining[remaining.length - 1] : null;
}

// The data without one registered profile and everything linked to it:
//   - the profile itself (with its eligibility outcome and last donation date),
//   - every request they posted, together with the acceptances on those requests
//     (the same clean-up as cancelling a request: withoutRequest),
//   - every acceptance where they are the donor. The request they accepted stays
//     on the board, open again,
//   - their notices, every withdrawal notice they caused as a donor, and their name in anybody else's notices: those
//     become generic ones. The donors whose accepted request disappears because
//     this recipient was deleted get a generic notice ("A request you accepted was
//     cancelled.") with no name and no request details.
// Returns a new object (the data passed in is not changed), or null when there
// is nothing to delete: no such user, or a fake seed user, which can't be deleted.
export function withoutUser(data, userId, now = new Date()) {
  const user = data.users.find((candidate) => candidate.id === userId);
  if (!user || user.isSeed) {
    return null;
  }
  const requestIds = data.requests.filter((candidate) => candidate.requesterId === userId).map((candidate) => candidate.id);
  // Notices are made while the acceptances still exist.
  let result = withGenericNotices(data, requestIds, now);
  if (user.role === "requester") {
    result = withoutNameInNotices(result, user.firstName);
  }
  for (const requestId of requestIds) {
    result = withoutRequest(result, requestId);
  }
  result = withoutUserNotices(result, userId);
  return {
    ...result,
    users: result.users.filter((candidate) => candidate.id !== userId),
    acceptances: result.acceptances.filter((acceptance) => acceptance.donorId !== userId),
  };
}
