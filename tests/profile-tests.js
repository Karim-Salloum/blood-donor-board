// Automatic tests for the "Switch profile" dropdown rules in js/profiles.js.
// They use made-up users and never touch localStorage.

import { myProfiles, shouldShowProfileSwitcher } from "../js/profiles.js";
import { t } from "../js/i18n.js";

// Two fake background users (isSeed) and two profiles the visitor registered.
const seedDonor = { id: "u1", role: "donor", firstName: "Rami", isSeed: true };
const seedRecipient = { id: "u7", role: "requester", firstName: "Sara", isSeed: true };
const mySam = { id: "u9", role: "donor", firstName: "Sam Smith" };
const myDana = { id: "u10", role: "requester", firstName: "Dana Demo" };

const ids = (users) => users.map((user) => user.id).join(",");

export const tests = [
  ["Profiles: the fake users are never listed", () => myProfiles([seedDonor, seedRecipient]).length === 0],
  ["Profiles: only the visitor's own profiles are listed", () => ids(myProfiles([seedDonor, mySam, seedRecipient, myDana])) === "u9,u10"],
  ["Profiles: they keep the order they were registered in", () => ids(myProfiles([seedDonor, myDana, mySam])) === "u10,u9"],
  ["Profiles: a profile with no isSeed flag counts as the visitor's own", () => myProfiles([{ id: "u11", role: "donor" }]).length === 1],
  ["Profiles: an empty user list gives an empty list", () => myProfiles([]).length === 0],
  ["Profiles: the user list itself is not changed",
    () => {
      const users = [seedDonor, mySam];
      myProfiles(users);
      return users.length === 2 && users[0] === seedDonor;
    }],

  ["Switcher: hidden when nobody has registered", () => shouldShowProfileSwitcher([seedDonor, seedRecipient], null) === false],
  ["Switcher: hidden with only one registered profile that is being viewed", () => shouldShowProfileSwitcher([seedDonor, mySam], mySam) === false],
  ["Switcher: shown once two profiles are registered (viewing one of them)", () => shouldShowProfileSwitcher([seedDonor, mySam, myDana], myDana) === true],
  ["Switcher: shown with two profiles even if nobody is being viewed", () => shouldShowProfileSwitcher([mySam, myDana], null) === true],
  ["Switcher: shown with one profile if nobody is being viewed (a way back)", () => shouldShowProfileSwitcher([seedDonor, mySam], null) === true],
  ["Switcher: the fake users alone never make it appear", () => shouldShowProfileSwitcher([seedDonor, seedRecipient], seedDonor) === false],

  ["Switcher: the dropdown text exists in i18n.js",
    () => ["switchProfileLabel", "chooseProfile", "profileOption", "roleNameDonor", "roleNameRequester"].every((key) => t(key) !== key)],
  ["Switcher: each profile label fills in all its placeholders",
    () => !t("profileOption", { name: "Sam Smith", role: t("roleNameDonor"), bloodType: "A+", city: "Beirut" }).includes("{")],
  ["Switcher: a recipient is labelled 'recipient', not 'requester'", () => t("roleNameRequester") === "recipient"],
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
