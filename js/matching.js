// Blood type compatibility chart and matching logic (step 10).
// Pure functions only (no page or storage code, no hidden clock): the donors,
// the request and the current time are always passed in, so tests.html can
// test them with fixed dates.

import { isAvailableNow } from "./eligibility.js";
import { isExpired } from "./requests.js"; // requests.js also imports this file; that is fine, both only use each other inside functions

// The eight blood types, written the way they are stored ("O-", not "O−").
// The registration form and its validation use this list, so nobody can
// register with a blood type that doesn't exist.
export const BLOOD_TYPES = ["O-", "O+", "A-", "A+", "B-", "B+", "AB-", "AB+"];

// Blood types are stored as "O-", but shown with a real minus sign: "O−".
export function formatBloodType(bloodType) {
  return bloodType.replace("-", "−");
}

// The compatibility chart: for each blood type that NEEDS blood (the request),
// the blood types that can GIVE to it. O− can give to anyone, and AB+ can
// receive from anyone.
export const COMPATIBLE_DONORS = {
  "O-": ["O-"],
  "O+": ["O-", "O+"],
  "A-": ["O-", "A-"],
  "A+": ["O-", "O+", "A-", "A+"],
  "B-": ["O-", "B-"],
  "B+": ["O-", "O+", "B-", "B+"],
  "AB-": ["O-", "A-", "B-", "AB-"],
  "AB+": ["O-", "O+", "A-", "A+", "B-", "B+", "AB-", "AB+"],
};

// Can someone with `donorType` blood give to someone who needs `neededType`?
export function canGiveTo(donorType, neededType) {
  return Object.hasOwn(COMPATIBLE_DONORS, neededType) && COMPATIBLE_DONORS[neededType].includes(donorType);
}

// The donors who match a request: a compatible blood type, in the request's
// city, "available now" (which already means today's outcome is "may donate":
// a wait that has ended counts, a wait still running, "ask a blood bank" and
// "not eligible" do not), and not the person who posted the request. A request
// past its deadline has no matches. Returns the donor objects (step 11 needs
// them); the board only shows how many there are, never who, and no contact.
export function matchingDonors(users, request, now) {
  if (!request || isExpired(request, now)) {
    return [];
  }
  return users.filter(
    (user) =>
      user.role === "donor" &&
      user.id !== request.requesterId &&
      user.city === request.city &&
      canGiveTo(user.bloodType, request.bloodType) &&
      isAvailableNow(user, now),
  );
}
