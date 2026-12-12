// The ONLY place for eligibility rules, the donation interval, the source note
// and the blood bank notice. The full rules are filled in at step 6, after the
// MoPH criteria PDF has been checked in a normal browser.

export const eligibilityRules = {
  // Verified: LCBT 2015 criteria, "an interval of 8 weeks is required before
  // the next whole blood, red cell or platelet donation."
  // (Added early at step 3 because the seed data needs it for its "wait" donor.)
  wholeBloodIntervalWeeks: 8,
};
