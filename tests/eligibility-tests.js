// Automatic tests for the self-check (js/eligibility.js with the rules file).
// "Today" is fixed so the dates never drift. Nothing is saved.

import { eligibilityRules as rules } from "../js/eligibility-rules.js";
import { validateAnswers, evaluate, currentEligibility, savedFields, monthChoices, parseDay, formatDayInput } from "../js/eligibility.js";
import { cleanSegment } from "../js/date-field.js";

const TODAY = new Date(2026, 11, 16); // 16 December 2026

// Answers that lead to "may donate"; each test changes what it needs.
const SAFE = {
  age: "within", weight: "yes", tattoo: "no", recentEvent: "no",
  longTermCondition: "no", medication: "no", advisedNotToDonate: "no", lastDonation: "",
};

const check = (changes = {}, used = rules) => evaluate({ ...SAFE, ...changes }, TODAY, used);
const problems = (changes) => validateAnswers({ ...SAFE, ...changes }, TODAY);
const outcome = (changes) => check(changes).eligibility.outcome;
const waitUntil = (changes) => check(changes).eligibility.waitUntil;
const tattoo = (month) => ({ tattoo: "yes", tattooMonth: month });
const event = (month) => ({ recentEvent: "yes", recentEventMonth: month });
const asks = (changes, text) => outcome(changes) === "ask-blood-bank" && check(changes).advice.join(" ").includes(text);

export const tests = [
  ["Self-check: all safe answers give 'may donate'", () => outcome() === "may-donate"],
  ["Age rule: under 18 is not eligible, with the reason",
    () => outcome({ age: "under" }) === "not-eligible" && check({ age: "under" }).reasons.join() === "You are under 18."],
  ["Age rule: over 60 is possibly eligible, at a physician's discretion", () => asks({ age: "over" }, "physician")],
  ["Weight rule: 'No' is not eligible", () => outcome({ weight: "no" }) === "not-eligible"],
  ["Tattoo rule: 3 months ago waits until the end of that month + 12", () => waitUntil(tattoo("2026-09")) === "2027-10-01"],
  ["Tattoo rule: 12 months ago still waits to the end of this month", () => waitUntil(tattoo("2025-12")) === "2027-01-01"],
  ["Surgery/transfusion/pregnancy rule: 5 months ago waits", () => waitUntil(event("2026-07")) === "2027-08-01"],
  ["Surgery/transfusion/pregnancy rule: still ongoing is not eligible, check again later",
    () => outcome(event("ongoing")) === "not-eligible" && check(event("ongoing")).advice.join().includes("again later") && Object.keys(problems(event("ongoing"))).length === 0],
  ["Donation interval: 2 weeks ago waits until the date + 8 weeks", () => waitUntil({ lastDonation: "2026-12-02" }) === "2027-01-27"],
  ["Donation interval: 9 weeks ago causes no wait", () => outcome({ lastDonation: "2026-10-14" }) === "may-donate"],
  ["Donation interval: exactly 8 weeks ago causes no wait", () => outcome({ lastDonation: "2026-10-21" }) === "may-donate"],
  ["Donation interval: no date causes no wait", () => outcome({ lastDonation: "" }) === "may-donate"],
  ["Donation interval: the number comes from the rules file (12 weeks)",
    () => check({ lastDonation: "2026-10-14" }, { ...rules, wholeBloodIntervalWeeks: 12 }).eligibility.outcome === "wait"],
  ["Long-term condition rule: 'Yes' means ask the blood bank", () => asks({ longTermCondition: "yes" }, "can still donate")],
  ["Medication rule: 'Yes' means ask the blood bank", () => asks({ medication: "yes" }, "depends on the medicine")],
  ["Previously advised rule: 'Yes' means ask, may be temporary", () => asks({ advisedNotToDonate: "yes" }, "only temporary")],

  ["Combining: tattoo + recent donation waits until the later date",
    () => waitUntil({ ...tattoo("2026-09"), lastDonation: "2026-12-02" }) === "2027-10-01"],
  ["Combining: surgery + tattoo waits until the later date",
    () => waitUntil({ ...event("2026-07"), ...tattoo("2026-09") }) === "2027-10-01"],
  ["Combining: 'not eligible' beats a wait", () => outcome({ ...tattoo("2026-09"), weight: "no" }) === "not-eligible"],
  ["Combining: 'not eligible' beats 'ask the blood bank'", () => outcome({ age: "under", medication: "yes" }) === "not-eligible"],
  ["Combining: a 'not eligible' result never says to ask the blood bank", () => check({ age: "under", longTermCondition: "yes" }).advice.length === 0],
  ["Combining: a wait plus 'ask' still asks after the wait ends",
    () => {
      const saved = check({ ...tattoo("2026-09"), longTermCondition: "yes" }).eligibility;
      return saved.outcome === "wait" && currentEligibility(saved, new Date(2027, 9, 1)).outcome === "ask-blood-bank";
    }],

  ["Combining: a wait plus medication saves only the flag, not which rule",
    () => JSON.stringify(check({ ...tattoo("2026-09"), medication: "yes" }).eligibility) === '{"outcome":"wait","waitUntil":"2027-10-01","askBloodBank":true}'],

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
    () => JSON.stringify(check({ weight: "no" }).eligibility) === '{"outcome":"not-eligible"}'],
  ["Privacy: an 'ask the blood bank' result saves no reason",
    () => JSON.stringify(check({ longTermCondition: "yes" }).eligibility) === '{"outcome":"ask-blood-bank"}'],
  ["Availability: it is switched off when the donor may not donate",
    () => savedFields(check({ weight: "no" }), true).available === false && savedFields(check(), true).available === true],

  ["Reasons: a wait says why, and only for waits still running",
    () => check({ ...tattoo("2026-09"), lastDonation: "2026-01-01" }).reasons.join().startsWith("You had a tattoo") &&
      check({ ...tattoo("2026-09"), lastDonation: "2026-01-01" }).reasons.length === 1],
  ["Reasons: every rule that can stop a donation has one",
    () => check({ age: "under", weight: "no", ...event("ongoing") }).reasons.length === 3],

  ["Checking: every yes/no question must be answered",
    () => Object.keys(validateAnswers({}, TODAY)).length === rules.questions.filter((q) => q.type !== "date").length],
  ["Checking: 'Yes' without a month asks for one", () => "tattooMonth" in problems(tattoo("")) && "recentEventMonth" in problems(event(""))],
  ["Checking: a future month is rejected", () => "tattooMonth" in problems(tattoo("2027-01")) && "recentEventMonth" in problems(event("2027-01"))],
  ["Checking: a future donation date is rejected", () => "lastDonation" in problems({ lastDonation: "2026-12-17" })],
  ["Checking: an impossible date is rejected", () => "lastDonation" in problems({ lastDonation: "2026-02-30" })],
  ["Checking: today's date is accepted", () => Object.keys(problems({ lastDonation: "2026-12-16" })).length === 0],
  ["Months offered: January to December, in order, no duplicates",
    () => monthChoices(TODAY).map((month) => Number(month.slice(5))).join() === "1,2,3,4,5,6,7,8,9,10,11,12"],
  ["Months offered: a later month than today's means last year",
    () => monthChoices(new Date(2026, 2, 10))[2] === "2026-03" && monthChoices(new Date(2026, 2, 10))[3] === "2025-04"],
  ["Date: dd/mm/yyyy is read day first", () => parseDay("05/09/2026") === "2026-09-05" && parseDay("25092026") === "2026-09-25"],
  ["Date: mm/dd/yyyy and half-typed dates are rejected",
    () => ["09/25/2026", "25/09", "abc"].every((text) => "lastDonation" in problems({ lastDonation: parseDay(text) }))],
  ["Date: a saved date is shown as dd/mm/yyyy", () => formatDayInput("2026-09-05") === "05/09/2026" && formatDayInput("") === ""],

  ["Date box: only digits are kept", () => cleanSegment("day", "a1-").value === "1" && cleanSegment("year", "20x6").value === "206"],
  ["Date box: a day can't pass 31 or be 00", () => cleanSegment("day", "32").value === "3" && cleanSegment("day", "00").value === "0" && cleanSegment("day", "31").done],
  ["Date box: a month can't pass 12", () => cleanSegment("month", "13").value === "1" && cleanSegment("month", "12").done],
  ["Date box: a first digit that fits only one way is completed", () => cleanSegment("day", "4").value === "04" && cleanSegment("month", "2").value === "02"],
  ["Date: an impossible year is rejected", () => "lastDonation" in problems({ lastDonation: "0202-05-05" })],

  ["Date: 1 January 1970 is the earliest accepted",
    () => !("lastDonation" in problems({ lastDonation: "1970-01-01" })) && "lastDonation" in problems({ lastDonation: "1969-12-31" })],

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
