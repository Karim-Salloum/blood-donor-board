// Runs the eligibility self-check using eligibility-rules.js.
// It has no rules, numbers or question text of its own.
//
// Pure functions only (no page or storage code), so tests.html can test them.
// `answers` looks like { age: "yes", tattoo: "yes", tattooMonth: "2026-09",
// lastDonation: "2026-11-30", ... } and is never saved anywhere.

import { eligibilityRules } from "./eligibility-rules.js";

export const ONGOING = "ongoing";

// The only outcomes that can be saved on a donor.
export const OUTCOMES = ["may-donate", "wait", "ask-blood-bank", "not-eligible"];

// Anything older is treated as a typing mistake.
export const EARLIEST_DAY = "1970-01-01";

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
export function isRealDay(text) {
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

// The months offered for a "wait" question, January to December. Each name
// means its most recent occurrence: in December 2026, "March" is March 2026.
// (This works for waits of up to 12 months.)
export function monthChoices(today = new Date()) {
  return Array.from({ length: 12 }, (_, month) => {
    const year = month > today.getMonth() ? today.getFullYear() - 1 : today.getFullYear();
    return toMonth(new Date(year, month, 1));
  });
}

// "25/09/2026" (or "25092026") -> "2026-09-25". Empty stays empty; anything
// else is returned as typed, so validateAnswers() rejects it.
export function parseDay(text) {
  const typed = text.trim();
  const match = typed.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/) ?? typed.match(/^(\d{2})(\d{2})(\d{4})$/);
  if (!match) {
    return typed;
  }
  const [, day, month, year] = match;
  return `${year}-${pad(Number(month))}-${pad(Number(day))}`;
}

// "2026-09-25" -> "25/09/2026"
export function formatDayInput(day) {
  return day ? day.split("-").reverse().join("/") : "";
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
      if (answer !== "" && (!isRealDay(answer) || answer < EARLIEST_DAY)) {
        errors[question.id] = messages.errDateInvalid;
      } else if (answer > toDay(today)) {
        errors[question.id] = messages.errDateFuture;
      }
      continue;
    }

    const allowed = question.options?.map((option) => option.value) ?? ["yes", "no"];
    if (!allowed.includes(answer)) {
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
// Returns { eligibility, lastDonated, reasons, advice }:
//   eligibility and lastDonated are what gets saved;
//   reasons and advice are only for showing on screen right after the check.
export function evaluate(answers, today = new Date(), rules = eligibilityRules) {
  const blocks = []; // reasons for "not eligible"
  const waits = []; // { until, reason }
  const advice = new Set(); // for "ask the blood bank"; a Set drops repeats
  const laterAdvice = []; // the only advice a "not eligible" result keeps
  const fill = (text) => fillText(text, rules);
  let askBloodBank = false;
  let lastDonated = "";

  // `source` is a question, or one option of a "choice" question.
  function apply(source) {
    if (source.result === "not-eligible") {
      blocks.push(fill(source.reason));
    } else if (source.result === "ask-blood-bank") {
      askBloodBank = true;
      advice.add(fill(source.advice));
    }
  }

  for (const question of rules.questions) {
    const answer = answers[question.id] ?? "";

    if (question.type === "date") {
      if (answer !== "") {
        lastDonated = answer;
        waits.push({ until: addWeeks(answer, rules[question.intervalSetting]), reason: fill(question.reason) });
      }
    } else if (question.type === "choice") {
      apply(question.options.find((option) => option.value === answer) ?? {});
    } else if (answer === question.failAnswer) {
      if (question.result !== "wait") {
        apply(question);
      } else if (answers[`${question.id}Month`] === ONGOING) {
        blocks.push(fill(question.ongoingReason));
        laterAdvice.push(fill(question.ongoingAdvice));
      } else {
        const until = endOfMonthWait(answers[`${question.id}Month`], rules[question.waitSetting]);
        waits.push({ until, reason: fill(question.reason) });
      }
    }
  }

  // Not eligible beats waiting (latest date wins), which beats asking the bank.
  const active = waits.filter((wait) => wait.until > toDay(today));
  if (blocks.length > 0) {
    // Someone who is not eligible is never told to ask the blood bank.
    return { eligibility: { outcome: "not-eligible" }, lastDonated, reasons: blocks, advice: laterAdvice };
  }
  let eligibility = { outcome: askBloodBank ? "ask-blood-bank" : "may-donate" };
  if (active.length > 0) {
    eligibility = { outcome: "wait", waitUntil: active.map((wait) => wait.until).sort().at(-1) };
    if (askBloodBank) {
      eligibility.askBloodBank = true; // still applies once the wait is over
    }
  }
  return { eligibility, lastDonated, reasons: active.map((wait) => wait.reason), advice: [...advice] };
}

// The outcome as it stands today: a "wait" whose date has arrived becomes
// "may donate" (or "ask the blood bank") without a new check. Returns null if never checked.
export function currentEligibility(eligibility, today = new Date()) {
  if (eligibility?.outcome === "wait" && eligibility.waitUntil <= toDay(today)) {
    return { outcome: eligibility.askBloodBank ? "ask-blood-bank" : "may-donate" };
  }
  return eligibility ?? null;
}

// Can this donor switch "Available now" on? Only "may donate" can. The reason
// comes from today's outcome alone (a wait that has ended counts as over), so
// nothing extra is stored. Returns { enabled, reason, waitUntil? } where reason
// is null, "wait", "ask-blood-bank", "not-eligible" or "not-taken".
export function availabilityControl(eligibility, today = new Date()) {
  const current = currentEligibility(eligibility, today);
  if (!current) {
    return { enabled: false, reason: "not-taken" };
  }
  if (current.outcome === "may-donate") {
    return { enabled: true, reason: null };
  }
  return { enabled: false, reason: current.outcome, waitUntil: current.waitUntil };
}

// Is this donor really "available now"? The saved switch only counts while the
// outcome still allows it, so an old "on" can never show someone who may not donate.
export function isAvailableNow(user, today = new Date()) {
  return user?.role === "donor" && user.available === true && availabilityControl(user.eligibility, today).enabled;
}

// Everything the "Available now" switch shows for this profile. It is hidden for
// recipients and for a donor who can't donate at all, and disabled (with a
// reason) for every other donor who may not donate today.
export function switchState(user, today = new Date()) {
  const { enabled, reason, waitUntil } = availabilityControl(user?.eligibility, today);
  return {
    hidden: user?.role !== "donor" || reason === "not-eligible",
    on: isAvailableNow(user, today),
    disabled: !enabled,
    reason,
    waitUntil,
  };
}

// What pressing the switch saves as `available`: true or false, or null when this
// profile may not use it (then nothing changes).
export function pressSwitch(user, today = new Date()) {
  const { hidden, disabled, on } = switchState(user, today);
  return hidden || disabled ? null : !on;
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
