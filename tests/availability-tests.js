// Automatic tests for the "Available now" switch rules (availabilityControl and
// isAvailableNow in js/eligibility.js). "Today" is fixed. Nothing is saved.

import { availabilityControl, isAvailableNow, switchState, pressSwitch } from "../js/eligibility.js";
import { t } from "../js/i18n.js";

const TODAY = new Date(2026, 11, 16); // 16 December 2026

const mayDonate = { outcome: "may-donate" };
const waitLater = { outcome: "wait", waitUntil: "2027-01-10" };
const waitOver = { outcome: "wait", waitUntil: "2026-12-15" }; // ended yesterday
const waitOverAsk = { outcome: "wait", waitUntil: "2026-12-15", askBloodBank: true };
const ask = { outcome: "ask-blood-bank" };
const notEligible = { outcome: "not-eligible" };

const control = (eligibility) => availabilityControl(eligibility, TODAY);
const donor = (eligibility, available) => ({ role: "donor", eligibility, available });

export const tests = [
  ["Availability: 'may donate' can switch it on", () => control(mayDonate).enabled === true],
  ["Availability: a wait that has not ended is disabled, with its date",
    () => control(waitLater).enabled === false && control(waitLater).reason === "wait" && control(waitLater).waitUntil === "2027-01-10"],
  ["Availability: a wait whose date has passed can switch it on", () => control(waitOver).enabled === true],
  ["Availability: a wait that ended with an 'ask' rule is disabled and says to ask",
    () => control(waitOverAsk).enabled === false && control(waitOverAsk).reason === "ask-blood-bank"],
  ["Availability: 'ask a blood bank' is disabled", () => control(ask).enabled === false && control(ask).reason === "ask-blood-bank"],
  ["Availability: 'not eligible' is disabled", () => control(notEligible).enabled === false && control(notEligible).reason === "not-eligible"],
  ["Availability: no self-check yet is disabled", () => control(null).enabled === false && control(null).reason === "not-taken"],
  ["Availability: a missing outcome is disabled too", () => control(undefined).enabled === false],

  ["Available now: a may-donate donor with the switch on is available", () => isAvailableNow(donor(mayDonate, true), TODAY) === true],
  ["Available now: the switch off means not available", () => isAvailableNow(donor(mayDonate, false), TODAY) === false],
  ["Available now: an old 'on' does not count for a wait donor", () => isAvailableNow(donor(waitLater, true), TODAY) === false],
  ["Available now: an old 'on' does not count for an ask-a-blood-bank donor", () => isAvailableNow(donor(ask, true), TODAY) === false],
  ["Available now: an old 'on' does not count for a not-eligible donor", () => isAvailableNow(donor(notEligible, true), TODAY) === false],
  ["Available now: an old 'on' does not count with no self-check", () => isAvailableNow(donor(null, true), TODAY) === false],
  ["Available now: a donor whose wait has ended counts again", () => isAvailableNow(donor(waitOver, true), TODAY) === true],
  ["Available now: a recipient is never available", () => isAvailableNow({ role: "requester", eligibility: null, available: true }, TODAY) === false],
  ["Available now: nobody viewed is never available", () => isAvailableNow(null, TODAY) === false],

  ["Switch: hidden for a recipient, for nobody and for a not-eligible donor",
    () => [{ role: "requester", eligibility: null }, null, donor(notEligible, false)].every((user) => switchState(user, TODAY).hidden)],
  ["Switch: a donor in a wait period sees it, off and disabled, with the date", () => {
    const state = switchState(donor(waitLater, true), TODAY);
    return !state.hidden && state.disabled && !state.on && state.reason === "wait" && state.waitUntil === "2027-01-10";
  }],
  ["Switch: shown but disabled for 'ask a blood bank' and for no self-check yet",
    () => [ask, waitOverAsk, null].every((eligibility) => { const state = switchState(donor(eligibility, false), TODAY); return !state.hidden && state.disabled; })],
  ["Switch: a may-donate donor can use it, on or off", () => {
    const states = [true, false].map((available) => switchState(donor(mayDonate, available), TODAY));
    return states.every((state) => !state.disabled && !state.hidden) && states[0].on && !states[1].on;
  }],
  ["Switch: pressing it turns off to on and on to off",
    () => pressSwitch(donor(mayDonate, false), TODAY) === true && pressSwitch(donor(mayDonate, true), TODAY) === false],
  ["Switch: pressing it changes nothing in a wait, for 'ask', not eligible, or no self-check",
    () => [waitLater, ask, notEligible, null].every((eligibility) => pressSwitch(donor(eligibility, false), TODAY) === null)],
  ["Switch: pressing it works again on the day the wait is over", () => pressSwitch(donor(waitOver, false), TODAY) === true],
  ["Switch: a recipient or nobody can't press it",
    () => pressSwitch({ role: "requester", eligibility: mayDonate, available: false }, TODAY) === null && pressSwitch(null, TODAY) === null],

  ["Availability: the switch text exists in i18n.js",
    () => ["availabilityTitle", "availabilityLabel", "availabilityOn", "availabilityOff", "availabilityWait",
      "availabilityAsk", "availabilityNotTaken"].every((key) => t(key) !== key)],
  ["Availability: the wait note says 'You can donate again from [date]'",
    () => t("availabilityWait", { date: "10 January 2027" }) === "You can donate again from 10 January 2027."],
  ["Availability: the ask note tells the donor to ask a blood bank", () => t("availabilityAsk").includes("ask a blood bank")],
  ["Availability: no note mentions the switch itself (only why it can't be used)",
    () => ["availabilityWait", "availabilityAsk", "availabilityNotTaken"].every((key) => !t(key).toLowerCase().includes("switch"))],
  ["Availability: only the ask note mentions asking a blood bank",
    () => !t("availabilityWait").includes("ask") && !t("availabilityNotTaken").includes("ask a blood bank")],
  ["Availability: a not-eligible donor has no text for this section (it is hidden completely)", () => t("availabilityNotEligible") === "availabilityNotEligible"],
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
