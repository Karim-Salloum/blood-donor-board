// The ONLY place for eligibility rules, the donation interval, the source note,
// the blood bank notice, and the text of the self-check questions and outcomes.
// js/eligibility.js runs whatever is written here.
//
// {minAge}, {tattooPiercingWaitMonths} and so on inside a text are filled in
// with the settings below, so changing a number also changes the wording.

export const eligibilityRules = {
  // --- Settings ---
  minAge: 18,
  maxAge: 60,
  minWeightKg: 50,
  tattooPiercingWaitMonths: 12, // tattoo, piercing or acupuncture
  recentMedicalEventWaitMonths: 12, // major surgery, transfusion, pregnancy or delivery
  wholeBloodIntervalWeeks: 8,

  // --- Where the rules come from ---
  source: {
    title: "Criteria for Blood Donors, Lebanese Committee of Blood Transfusion (LCBT), Ministry of Public Health",
    documentCode: "LCBT-COLL 001",
    date: "October 2015",
    version: "1",
    urls: [
      "https://www.moph.gov.lb/userfiles/files/Quality%26Safety/BloodTransfusion/DonorCriteriaEn%5B4%5D%5B3%5D.pdf",
      "https://www.moph.gov.lb/userfiles/files/Quality&Safety/BloodTransfusion/BrochureGeneral_en.pdf",
      "https://www.moph.gov.lb/userfiles/files/Quality%26Safety/BloodTransfusion/questionary%20english%20vfinale%20022018.pdf",
    ],
    lastChecked: "2026-12-16",
    status: {
      age: "Verified 2026-12-16 by the project author in the October 2015 criteria (version 1). The MoPH brochure says 18–65.",
      weight: "Verified 2026-12-11 against the MoPH donor brochure.",
      tattoo: "Verified 2026-12-16 by the project author in the October 2015 criteria (version 1): 12 months after tattoo, piercing or acupuncture.",
      recentEvent: "Verified 2026-12-16 by the project author in the October 2015 criteria (version 1): 12 months after major surgery, blood transfusion, or pregnancy/delivery.",
      lastDonation: "Verified 2026-12-11: LCBT 2015 criteria, 8 weeks before the next whole blood donation.",
      longTermCondition: "General approach only, not a specific rule from the source.",
      medication: "General approach only, not a specific rule from the source.",
      advisedNotToDonate: "General approach only, not a specific rule from the source.",
    },
  },

  bloodBankNotice: "This is only a self-check. The final decision belongs to the blood bank.",

  // --- Questions, in the order they are shown ---
  // yes/no question: `failAnswer` is the answer that has a consequence.
  //   result "not-eligible": `advice` is shown with the outcome (never saved).
  //   result "wait": asks for a month, and waits `waitSetting` months after it.
  // date question: waits `intervalSetting` weeks after the date (optional).
  questions: [
    {
      id: "age", type: "yesNo", failAnswer: "no", result: "not-eligible",
      text: "Are you between {minAge} and {maxAge} years old?",
      advice: "Donors outside {minAge}–{maxAge} should ask the blood bank directly.",
    },
    {
      id: "weight", type: "yesNo", failAnswer: "no", result: "not-eligible",
      text: "Do you weigh at least {minWeightKg} kg?",
      advice: "Please ask the blood bank about the minimum weight.",
    },
    {
      id: "tattoo", type: "yesNo", failAnswer: "yes", result: "wait",
      waitSetting: "tattooPiercingWaitMonths",
      text: "Have you had a tattoo, piercing or acupuncture in the last {tattooPiercingWaitMonths} months?",
      monthText: "In which month was the most recent one?",
    },
    {
      id: "recentEvent", type: "yesNo", failAnswer: "yes", result: "wait",
      waitSetting: "recentMedicalEventWaitMonths",
      text: "In the last {recentMedicalEventWaitMonths} months, have you had major surgery, received a blood transfusion, been pregnant or given birth?",
      monthText: "In which month was the most recent one? (For a pregnancy, the month it ended.)",
      // A pregnancy that has not ended has no month to count from.
      ongoingLabel: "It is still ongoing",
      ongoingAdvice: "Please ask the blood bank when you can donate, and take this check again later.",
    },
    {
      id: "longTermCondition", type: "yesNo", failAnswer: "yes", result: "not-eligible",
      text: "Do you have a long-term health condition?",
      advice: "Please ask the blood bank. Many people with long-term conditions can still donate.",
    },
    {
      id: "medication", type: "yesNo", failAnswer: "yes", result: "not-eligible",
      text: "Do you currently take any regular medication?",
      advice: "Please ask the blood bank. Many people with long-term conditions can still donate.",
    },
    {
      id: "advisedNotToDonate", type: "yesNo", failAnswer: "yes", result: "not-eligible",
      text: "Have you ever been told by a doctor or blood bank not to donate blood?",
      advice: "Please ask the blood bank. Some advice is only temporary.",
    },
    {
      id: "lastDonation", type: "date", result: "wait",
      intervalSetting: "wholeBloodIntervalWeeks",
      text: "When did you last donate whole blood? (optional)",
    },
  ],

  // --- Other self-check wording ---
  messages: {
    heading: "Eligibility self-check",
    privacy: "Your answers are not saved. Only the result and your last donation date are kept in this browser.",
    monthPlaceholder: "Choose a month",
    errAnswerRequired: "Please answer this question.",
    errMonthRequired: "Please choose a month.",
    errDateInvalid: "Please enter a complete, real date, or leave it empty.",
    errDateFuture: "This date is in the future. Please choose today or earlier.",
    errMonthFuture: "This month is in the future. Please choose this month or earlier.",
    outcomeMayDonate: "May donate",
    outcomeWait: "Wait until {date}",
    outcomeNotEligible: "Not eligible through this self-check",
    notEligibleGeneral: "Please ask the blood bank.",
    notTaken: "You haven't taken the self-check yet.",
  },
};
