// Automatic tests for the self-check (js/eligibility.js with the rules file).
// "Today" is fixed so the dates never drift. Nothing is saved.

import { eligibilityRules as rules } from "../js/eligibility-rules.js";
import { validateAnswers, evaluate, currentEligibility, savedFields, monthChoices } from "../js/eligibility.js";

const TODAY = new Date(2026, 11, 16); // 16 December 2026

// Answers that lead to "may donate"; each test changes what it needs.
const SAFE = {
  age: "yes", weight: "yes", tattoo: "no", recentEvent: "no",
  longTermCondition: "no", medication: "no", advisedNotToDonate: "no", lastDonation: "",
};

const check = (changes = {}, used = rules) => evaluate({ ...SAFE, ...changes }, TODAY, used);
const problems = (changes) => validateAnswers({ ...SAFE, ...changes }, TODAY);
const outcome = (changes) => check(changes).eligibility.outcome;
const waitUntil = (changes) => check(changes).eligibility.waitUntil;
const tattoo = (month) => ({ tattoo: "yes", tattooMonth: month });
const event = (month) => ({ recentEvent: "yes", recentEventMonth: month });
const gives = (changes, text) => outcome(changes) === "not-eligible" && check(changes).advice.join(" ").includes(text);

export const tests = [
  ["Self-check: all safe answers give 'may donate'", () => outcome() === "may-donate"],
  ["Age rule: 'No' is not eligible, ask the blood bank", () => gives({ age: "no" }, "18–60 should ask the blood bank")],
  ["Weight rule: 'No' is not eligible", () => outcome({ weight: "no" }) === "not-eligible"],
  ["Tattoo rule: 3 months ago waits until the end of that month + 12", () => waitUntil(tattoo("2026-09")) === "2027-10-01"],
  ["Tattoo rule: 12 months ago still waits to the end of this month", () => waitUntil(tattoo("2025-12")) === "2027-01-01"],
  ["Tattoo rule: 13 months ago causes no wait", () => outcome(tattoo("2025-11")) === "may-donate"],
  ["Surgery/transfusion/pregnancy rule: 5 months ago waits", () => waitUntil(event("2026-07")) === "2027-08-01"],
  ["Surgery/transfusion/pregnancy rule: 13 months ago causes no wait", () => outcome(event("2025-11")) === "may-donate"],
  ["Surgery/transfusion/pregnancy rule: still ongoing is not eligible, check again later",
    () => gives(event("ongoing"), "take this check again later") && Object.keys(problems(event("ongoing"))).length === 0],
  ["Donation interval: 2 weeks ago waits until the date + 8 weeks", () => waitUntil({ lastDonation: "2026-12-02" }) === "2027-01-27"],
  ["Donation interval: 9 weeks ago causes no wait", () => outcome({ lastDonation: "2026-10-14" }) === "may-donate"],
  ["Donation interval: exactly 8 weeks ago causes no wait", () => outcome({ lastDonation: "2026-10-21" }) === "may-donate"],
  ["Donation interval: no date causes no wait", () => outcome({ lastDonation: "" }) === "may-donate"],
  ["Donation interval: the number comes from the rules file (12 weeks)",
    () => check({ lastDonation: "2026-10-14" }, { ...rules, wholeBloodIntervalWeeks: 12 }).eligibility.outcome === "wait"],
  ["Long-term condition rule: 'Yes' is not eligible", () => gives({ longTermCondition: "yes" }, "can still donate")],
  ["Medication rule: 'Yes' is not eligible", () => gives({ medication: "yes" }, "ask the blood bank")],
  ["Previously advised rule: 'Yes' is not eligible, may be temporary", () => gives({ advisedNotToDonate: "yes" }, "only temporary")],

  ["Combining: tattoo + recent donation waits until the later date",
    () => waitUntil({ ...tattoo("2026-09"), lastDonation: "2026-12-02" }) === "2027-10-01"],
  ["Combining: surgery + tattoo waits until the later date",
    () => waitUntil({ ...event("2026-07"), ...tattoo("2026-09") }) === "2027-10-01"],
  ["Combining: 'not eligible' beats a wait", () => outcome({ ...tattoo("2026-09"), weight: "no" }) === "not-eligible"],

  ["Wait expires: a date of yesterday counts as 'may donate'",
    () => currentEligibility({ outcome: "wait", waitUntil: "2026-12-15" }, TODAY).outcome === "may-donate"],
  ["Wait expires: a date of tomorrow is still a wait",
    () => currentEligibility({ outcome: "wait", waitUntil: "2026-12-17" }, TODAY).outcome === "wait"],

  ["Privacy: only the outcome, wait date, last donation date and availability are saved",
    () => {
      const saved = savedFields(check({ ...tattoo("2026-09"), ...event("2026-07") }));
      return Object.keys(saved).sort().join() === "available,eligibility,lastDonated" &&
        Object.keys(saved.eligibility).sort().join() === "outcome,waitUntil";
    }],
  ["Privacy: a 'not eligible' result saves no reason",
    () => JSON.stringify(check({ medication: "yes" }).eligibility) === '{"outcome":"not-eligible"}'],
  ["Availability: it is switched off when the donor may not donate",
    () => savedFields(check({ weight: "no" }), true).available === false && savedFields(check(), true).available === true],

  ["Checking: every yes/no question must be answered",
    () => Object.keys(validateAnswers({}, TODAY)).length === rules.questions.filter((q) => q.type === "yesNo").length],
  ["Checking: 'Yes' without a month asks for one", () => "tattooMonth" in problems(tattoo("")) && "recentEventMonth" in problems(event(""))],
  ["Checking: a future month is rejected", () => "tattooMonth" in problems(tattoo("2027-01")) && "recentEventMonth" in problems(event("2027-01"))],
  ["Checking: a future donation date is rejected", () => "lastDonation" in problems({ lastDonation: "2026-12-17" })],
  ["Checking: an impossible date is rejected", () => "lastDonation" in problems({ lastDonation: "2026-02-30" })],
  ["Checking: today's date is accepted", () => Object.keys(problems({ lastDonation: "2026-12-16" })).length === 0],
  ["Months offered: this month back to 13 months ago",
    () => {
      const months = monthChoices(rules.questions.find((q) => q.id === "tattoo"), TODAY);
      return months.length === 14 && months[0] === "2026-12" && months.at(-1) === "2025-11";
    }],

  ["Source: title, code, date, version, links and a note for every rule are recorded",
    () => Boolean(rules.source.title && rules.source.documentCode && rules.source.date && rules.source.version &&
      rules.source.urls.length && rules.source.lastChecked) && rules.questions.every((q) => rules.source.status[q.id])],
];

// Runs every test and returns [{ name, passed }]. A test that crashes counts as failed.
export function runTests() {
  return tests.map(([name, test]) => {
    let passed = false;
    try {
      passed = test() === true;
    } catch (error) {
      console.error(`Test crashed: ${name}`, error);
    }
    return { name, passed };
  });
}
