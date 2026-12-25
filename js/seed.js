// Fake demo users and requests (invented names, @example.com emails,
// clearly fake phone numbers, invented hospital names).
//
// Dates are worked out from "now" every time the seed is created, so after
// "Reset demo data" the requests are always in the future and the "wait"
// donor is always still waiting.

import { eligibilityRules } from "./eligibility-rules.js";

const DAY_MS = 24 * 60 * 60 * 1000;

// A Date that is `days` days from now (negative = in the past).
function daysFromNow(days) {
  return new Date(Date.now() + days * DAY_MS);
}

// "YYYY-MM-DD" in the visitor's own time zone (used for plain dates like
// lastDonated and waitUntil, where the time of day doesn't matter).
export function toDateString(date) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

export function createSeedData() {
  // The "wait" donor gave blood 3 weeks ago, so they wait until that date
  // plus the interval from eligibility-rules.js.
  const recentDonation = daysFromNow(-21);
  const waitUntil = new Date(
    recentDonation.getTime() + eligibilityRules.wholeBloodIntervalWeeks * 7 * DAY_MS
  );

  const users = [
    // --- Donors who may donate ---
    {
      id: "u1", role: "donor", firstName: "Rami", bloodType: "O-", city: "Beirut",
      contactMethod: "phone", contactValue: "+961 00 000 001",
      available: true, eligibility: { outcome: "may-donate" },
      lastDonated: toDateString(daysFromNow(-120)),
    },
    {
      id: "u2", role: "donor", firstName: "Lina", bloodType: "A+", city: "Beirut",
      contactMethod: "email", contactValue: "lina@example.com",
      available: true, eligibility: { outcome: "may-donate" },
      lastDonated: "",
    },
    {
      id: "u3", role: "donor", firstName: "Omar", bloodType: "B+", city: "Tripoli",
      contactMethod: "phone", contactValue: "+961 00 000 003",
      available: true, eligibility: { outcome: "may-donate" },
      lastDonated: "",
    },
    {
      id: "u4", role: "donor", firstName: "Nour", bloodType: "AB-", city: "Saida",
      contactMethod: "email", contactValue: "nour@example.com",
      available: false, eligibility: { outcome: "may-donate" },
      lastDonated: toDateString(daysFromNow(-200)),
    },
    // --- Donor who must wait (donated recently) ---
    {
      id: "u5", role: "donor", firstName: "Ziad", bloodType: "O+", city: "Beirut",
      contactMethod: "phone", contactValue: "+961 00 000 005",
      available: false,
      eligibility: { outcome: "wait", waitUntil: toDateString(waitUntil) },
      lastDonated: toDateString(recentDonation),
    },
    // --- Donor who is not eligible through the self-check ---
    {
      id: "u6", role: "donor", firstName: "Maya", bloodType: "A-", city: "Tripoli",
      contactMethod: "email", contactValue: "maya@example.com",
      available: false, eligibility: { outcome: "not-eligible" },
      lastDonated: "",
    },
    // --- Recipients (stored with the role "requester"; no eligibility of their own) ---
    {
      id: "u7", role: "requester", firstName: "Sara", bloodType: "A+", city: "Beirut",
      contactMethod: "phone", contactValue: "+961 00 000 007",
      available: false, eligibility: null, lastDonated: "",
    },
    {
      id: "u8", role: "requester", firstName: "Hadi", bloodType: "B+", city: "Tripoli",
      contactMethod: "email", contactValue: "hadi@example.com",
      available: false, eligibility: null, lastDonated: "",
    },
  ];

  const now = new Date();
  const requests = [
    {
      id: "r1", requesterId: "u7", bloodType: "A+", hospital: "Cedar Demo Hospital",
      city: "Beirut", urgency: "high",
      deadline: daysFromNow(2).toISOString(), createdAt: now.toISOString(),
    },
    {
      id: "r2", requesterId: "u7", bloodType: "O-", hospital: "Cedar Demo Hospital",
      city: "Beirut", urgency: "critical",
      deadline: daysFromNow(1).toISOString(), createdAt: now.toISOString(),
    },
    {
      id: "r3", requesterId: "u8", bloodType: "B+", hospital: "North Example Medical Center",
      city: "Tripoli", urgency: "medium",
      deadline: daysFromNow(5).toISOString(), createdAt: now.toISOString(),
    },
    // r4 is already past its deadline: the app removes it as soon as it loads
    // (step 9), so it only shows up in tests. r5 is about to expire: it is on
    // the board for the first ~10 minutes, then disappears by itself.
    {
      id: "r4", requesterId: "u8", bloodType: "O+", hospital: "North Example Medical Center",
      city: "Tripoli", urgency: "low",
      deadline: daysFromNow(-1).toISOString(), createdAt: daysFromNow(-3).toISOString(),
    },
    {
      id: "r5", requesterId: "u7", bloodType: "AB-", hospital: "Harbor Demo Clinic",
      city: "Beirut", urgency: "high",
      deadline: new Date(Date.now() + 10 * 60 * 1000).toISOString(), createdAt: now.toISOString(),
    },
    // r6 has no matching donors: the only Tripoli donors are B+ (can't give to A+)
    // and one who is not eligible. Seeing "0 matching donors" is the point.
    // (r1 has 2 matches, r2 and r3 have 1 each.)
    {
      id: "r6", requesterId: "u8", bloodType: "A+", hospital: "Qadisha Demo Hospital",
      city: "Tripoli", urgency: "medium",
      deadline: daysFromNow(4).toISOString(), createdAt: now.toISOString(),
    },
    // r7 is already accepted (by Rami), so the board shows an accepted request.
    // Nobody can view as a fake user, so its contact is never shown here.
    {
      id: "r7", requesterId: "u7", bloodType: "O+", hospital: "Sunrise Demo Medical Center",
      city: "Beirut", urgency: "medium",
      deadline: daysFromNow(3).toISOString(), createdAt: now.toISOString(),
    },
  ];

  const acceptances = [
    { requestId: "r7", donorId: "u1", acceptedAt: new Date(now.getTime() - 60 * 60 * 1000).toISOString() },
  ];

  return { version: 1, users, requests, acceptances, notices: [] };
}
