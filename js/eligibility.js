// Runs the eligibility self-check using eligibility-rules.js.
// It has no rules, numbers or question text of its own.
//
// Pure functions only (no page or storage code), so tests.html can test them.
// `answers` looks like { age: "yes", tattoo: "yes", tattooMonth: "2026-09",
// lastDonation: "2026-11-30", ... } and is never saved anywhere.

import { eligibilityRules } from "./eligibility-rules.js";

export const ONGOING = "ongoing";

// --- Dates, written as "YYYY-MM-DD" and months as "YYYY-MM" ---

function pad(number) {
  return String(number).padStart(2, "0");
}

export function toDay(date) {
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

export function toMonth(date) {
  return toDay(date).slice(0, 7);
}

// Is this a date that exists? ("2026-02-30" does not.)
function isRealDay(text) {
  const [year, month, day] = text.split("-").map(Number);
  return /^\d{4}-\d{2}-\d{2}$/.test(text) && toDay(new Date(year, month - 1, day)) === text;
}

// The wait ends once the whole of "that month + N months" is over, because we
// only know the month, not the day. So it is the 1st of the month after that.
function endOfMonthWait(month, waitMonths) {
  const [year, monthNumber] = month.split("-").map(Number);
  return toDay(new Date(year, monthNumber - 1 + waitMonths + 1, 1));
}

function addWeeks(day, weeks) {
  const [year, month, date] = day.split("-").map(Number);
  return toDay(new Date(year, month - 1, date + weeks * 7));
}

// The months offered for a "wait" question: this month, then going back far
// enough to include one that is already old enough not to cause a wait.
export function monthChoices(question, today = new Date(), rules = eligibilityRules) {
  const months = [];
  for (let back = 0; back <= rules[question.waitSetting] + 1; back += 1) {
    months.push(toMonth(new Date(today.getFullYear(), today.getMonth() - back, 1)));
  }
  return months;
}

// Fills {minAge} and friends in a text from the rules file.
export function fillText(text, rules = eligibilityRules) {
  return text.replace(/\{(\w+)\}/g, (match, name) => (name in rules ? rules[name] : match));
}

// Returns { fieldName: message } for every problem ({} when all is fine).
export function validateAnswers(answers, today = new Date(), rules = eligibilityRules) {
  const errors = {};
  const { messages } = rules;

  for (const question of rules.questions) {
    const answer = answers[question.id] ?? "";

    if (question.type === "date") {
      if (answer !== "" && !isRealDay(answer)) {
        errors[question.id] = messages.errDateInvalid;
      } else if (answer > toDay(today)) {
        errors[question.id] = messages.errDateFuture;
      }
      continue;
    }

    if (answer !== "yes" && answer !== "no") {
      errors[question.id] = messages.errAnswerRequired;
    } else if (question.result === "wait" && answer === question.failAnswer) {
      const field = `${question.id}Month`;
      const month = answers[field] ?? "";
      if (month === ONGOING && question.ongoingLabel) {
        continue;
      }
      if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(month)) {
        errors[field] = messages.errMonthRequired;
      } else if (month > toMonth(today)) {
        errors[field] = messages.errMonthFuture;
      }
    }
  }
  return errors;
}

// Works out the outcome of answers that passed validateAnswers().
// Returns { eligibility, lastDonated, advice }:
//   eligibility and lastDonated are what gets saved;
//   advice is only for showing on screen right after the check.
export function evaluate(answers, today = new Date(), rules = eligibilityRules) {
  const advice = new Set(); // a Set drops repeated sentences
  const waits = [];
  let notEligible = false;
  let lastDonated = "";

  for (const question of rules.questions) {
    const answer = answers[question.id] ?? "";

    if (question.type === "date") {
      if (answer !== "") {
        lastDonated = answer;
        waits.push(addWeeks(answer, rules[question.intervalSetting]));
      }
      continue;
    }

    if (answer !== question.failAnswer) {
      continue;
    }
    if (question.result === "not-eligible") {
      notEligible = true;
      advice.add(fillText(question.advice, rules));
    } else if (answers[`${question.id}Month`] === ONGOING) {
      notEligible = true;
      advice.add(fillText(question.ongoingAdvice, rules));
    } else {
      waits.push(endOfMonthWait(answers[`${question.id}Month`], rules[question.waitSetting]));
    }
  }

  // Not eligible beats waiting; otherwise the latest wait date wins.
  const latest = waits.sort().at(-1);
  let eligibility = { outcome: "may-donate" };
  if (notEligible) {
    eligibility = { outcome: "not-eligible" };
  } else if (latest && latest > toDay(today)) {
    eligibility = { outcome: "wait", waitUntil: latest };
  }
  return { eligibility, lastDonated, advice: [...advice] };
}

// The outcome as it stands today: a "wait" whose date has arrived becomes
// "may donate" without a new check. Returns null if never checked.
export function currentEligibility(eligibility, today = new Date()) {
  if (eligibility?.outcome === "wait" && eligibility.waitUntil <= toDay(today)) {
    return { outcome: "may-donate" };
  }
  return eligibility ?? null;
}

// The only fields a self-check changes on a user. A donor who may not donate
// right now can't stay "available".
export function savedFields(result, wasAvailable = false) {
  return {
    eligibility: result.eligibility,
    lastDonated: result.lastDonated,
    available: wasAvailable && result.eligibility.outcome === "may-donate",
  };
}
