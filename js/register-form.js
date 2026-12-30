// The registration form (donors and recipients), one step at a time.
//
// It reads the typed values, lets js/validation.js and js/eligibility.js decide
// what is valid, and hands a finished profile to `onRegister`. It never saves
// anything itself, and it never passes on a self-check answer: only the result.

import { t } from "./i18n.js";
import { BLOOD_TYPES, formatBloodType } from "./matching.js";
import { CITIES, PHONE_DIGITS, validateRegistration, buildUser } from "./validation.js";
import { validateAnswers, evaluate, savedFields } from "./eligibility.js";
import { createSelfCheck } from "./self-check-form.js";
import { createFieldErrors, writeProblem } from "./field-errors.js";
import { createStepper, drawReview } from "./step-view.js";
import { firstProblemStep } from "./steps.js";
import { rollDown, rollUp } from "./expand.js";
import { setShown } from "./fold.js";
import { focusQuietly, goToMistake, keepInPlace, keepSection } from "./scroll.js";

const byId = (id) => document.getElementById(id);

function fillSelect(select, placeholder, options) {
  select.replaceChildren(new Option(placeholder, ""));
  for (const [label, value] of options) {
    select.append(new Option(label, value));
  }
}

// `hasProfile()` says whether the visitor already registered a profile.
// `onRegister(user, check)` saves the profile; `check` is the self-check result
// (null for a recipient). Returns { show(open), reset }.
export function setUpRegisterForm({ hasProfile, onRegister }) {
  const form = byId("register-form");
  const body = byId("register-body");
  const toggle = byId("register-toggle");
  const section = body.closest("section");
  const summary = byId("register-summary");
  const review = byId("register-review");
  const inputs = form.elements;
  const isDonor = () => inputs.role.value === "donor";

  fillSelect(inputs.bloodType, t("bloodTypePlaceholder"), BLOOD_TYPES.map((type) => [formatBloodType(type), type]));
  fillSelect(inputs.city, t("cityPlaceholder"), CITIES.map((city) => [city, city]));
  fillSelect(inputs.contactMethod, t("contactMethodPlaceholder"),
    [[t("contactMethodPhone"), "phone"], [t("contactMethodEmail"), "email"]]);

  // --- Reading and checking ---

  function read() {
    return {
      role: inputs.role.value, // the chosen radio button, or "" if none
      firstName: inputs.firstName.value,
      bloodType: inputs.bloodType.value,
      city: inputs.city.value,
      contactMethod: inputs.contactMethod.value,
      contactValue: inputs.contactValue.value,
    };
  }

  function profileErrors() {
    const { errors } = validateRegistration(read());
    return Object.fromEntries(Object.entries(errors).map(([field, { key, values }]) => [field, t(key, values)]));
  }

  // The names of every field with a problem, the self-check's questions included.
  function problemFields() {
    const names = Object.keys(profileErrors());
    if (isDonor()) {
      names.push(...Object.keys(validateAnswers(selfCheck.read())));
    }
    return names;
  }

  const field = (name) => ({ line: byId(`error-${name}`), marks: [inputs[name]], focus: inputs[name] });
  const errors = createFieldErrors({
    root: form,
    getErrors: profileErrors,
    fields: {
      role: { line: byId("error-role"), marks: [byId("role-field")], focus: inputs.role[0] },
      firstName: field("firstName"),
      bloodType: field("bloodType"),
      city: field("city"),
      contactMethod: field("contactMethod"),
      contactValue: field("contactValue"),
    },
  });
  const selfCheck = createSelfCheck(byId("register-self-check"), "reg", {
    review: byId("register-check-review"),
    titleId: "register-step-title",
    onEdit: (id) => stepper.show(id, { returnTo: "checkReview" }),
  });

  // Shows the problems of the current step and moves focus to the first one.
  function showProblems() {
    const { fields, question } = stepper.step();
    const first = question ? selfCheck.showErrors(fields) : errors.show(fields);
    writeProblem(summary, t("errSummary"));
    goToMistake(first);
  }

  function clearProblems() {
    errors.clear();
    selfCheck.clearErrors();
    writeProblem(summary, "");
  }

  // --- Steps ---

  // The visitor's own typed contact is written on the page here and nowhere
  // else, before anything is saved. It goes away as soon as this step does.
  function fillReview() {
    const { values } = validateRegistration(read());
    const basicRows = [
      [t("reviewRoleLabel"), t(isDonor() ? "registerRoleDonor" : "registerRoleRequester")],
      [t("reviewNameLabel"), values.firstName],
      [t("bloodTypeLabel"), formatBloodType(values.bloodType)],
      [t("cityLabel"), values.city],
    ];
    const contactRows = [
      [t("contactMethodLabel"), t(values.contactMethod === "phone" ? "contactMethodPhone" : "contactMethodEmail")],
      [t("contactValueLabel"), values.contactValue],
    ];
    const sections = isDonor()
      ? [
        { step: "basics", rows: [...basicRows, ...contactRows] },
        { step: "checkReview", title: t("step_eligibility"), rows: [[t("reviewCheckLabel"), t("reviewCheckDone")]] },
      ]
      : [{ step: "basics", rows: basicRows }, { step: "contact", rows: contactRows }];
    drawReview(review, sections, (step) => stepper.show(step));
  }

  const stepper = createStepper({
    root: body,
    getFlow: () => inputs.role.value,
    lastLabel: t("registerButton"),
    titleFor: selfCheck.titleFor,
    isReady: ({ fields }) => !problemFields().some((name) => fields.includes(name)),
    onShow(step) {
      writeProblem(summary, "");
      selfCheck.showStep(step);
      if (step.id === "review") {
        fillReview();
      } else {
        review.replaceChildren();
      }
    },
  });

  // --- Fields that depend on other fields ---

  // Donors and recipients both give a blood type, so the field shows once a role is chosen.
  // `animate`: the visitor just chose it.
  function updateRoleFields(animate = false) {
    setShown(byId("blood-type-field"), inputs.role.value !== "", { animate });
    byId("contact-note").textContent = t(isDonor() ? "contactHiddenNote" : "contactHiddenNoteRecipient");
  }

  // The contact box depends on phone or email: phone shows "+961" in front and
  // takes 8 digits; email takes up to 60 characters.
  function updateContactField(animate = false) {
    const method = inputs.contactMethod.value;
    const input = inputs.contactValue;
    const hints = { phone: "contactHintPhone", email: "contactHintEmail" };
    const showField = () => setShown(byId("contact-value-field"), Boolean(method), { animate }); // only after choosing a method
    if (!method) {
      showField(); // before its texts go, so it folds from its full height
    }
    byId("hint-contact-value").textContent = method ? t(hints[method]) : "";

    const prefix = byId("phone-prefix");
    prefix.hidden = method !== "phone";
    prefix.textContent = t("phonePrefix");
    input.maxLength = method === "phone" ? PHONE_DIGITS : 60;
    input.inputMode = method === "phone" ? "numeric" : method === "email" ? "email" : "text";
    input.placeholder = method === "phone" ? "00000123" : method === "email" ? "sam@example.com" : "";
    showField();
  }

  for (const radio of inputs.role) {
    radio.addEventListener("change", () => {
      if (!isDonor()) {
        selfCheck.reset(); // a recipient has no self-check: forget the answers at once
      }
      errors.clear(["contactMethod", "contactValue"]); // they may be on another step now
      updateRoleFields(true);
      stepper.refresh();
    });
  }
  // Choosing phone or email changes the contact box, and the old text is cleared.
  inputs.contactMethod.addEventListener("change", () => {
    inputs.contactValue.value = "";
    errors.clear(["contactValue"]);
    updateContactField(true);
  });
  // For a phone, only digits can be typed or pasted.
  inputs.contactValue.addEventListener("input", () => {
    if (inputs.contactMethod.value === "phone") {
      inputs.contactValue.value = inputs.contactValue.value.replace(/\D/g, "").slice(0, PHONE_DIGITS);
    }
  });

  // "Some fields need fixing" goes away with the last message.
  const updateSummary = () => {
    if (!errors.hasProblems() && !selfCheck.hasProblems()) {
      writeProblem(summary, "");
    }
    stepper.updateReady();
  };
  form.addEventListener("input", updateSummary);
  form.addEventListener("change", updateSummary);

  // Browsers can restore old form values after a refresh or the Back button.
  // Re-sync the form with whatever was restored so nothing shows by mistake.
  window.addEventListener("pageshow", (event) => {
    if (event.persisted) {
      selfCheck.reset(); // Back button: don't bring old answers back
    }
    updateRoleFields();
    updateContactField();
    stepper.restart();
  });

  // --- Opening, closing and submitting ---

  // The form is open until a profile exists. After that it is closed behind a
  // button, so the page stays short, and can be reopened to add another profile.
  // Closing keeps the step and what was typed (until a refresh).
  function show(open) {
    const expanded = open || !hasProfile();
    body.hidden = !expanded;
    toggle.hidden = !hasProfile();
    toggle.textContent = t(expanded ? "closeRegisterButton" : "registerAnotherButton");
    toggle.setAttribute("aria-expanded", String(expanded));
    if (expanded) {
      stepper.refresh(); // draws the review again if that step was open
    } else {
      review.replaceChildren(); // a closed form never leaves the contact in the page
      selfCheck.clearReview(); // or the answers
    }
  }

  function reset() {
    form.reset();
    selfCheck.reset();
    clearProblems();
    updateRoleFields();
    updateContactField();
    stepper.restart();
  }

  toggle.addEventListener("click", () => {
    const change = () => keepInPlace(toggle, () => { // the message above the button goes away
      byId("register-message").textContent = "";
      show(body.hidden);
    });
    if (body.hidden) {
      change();
      rollDown(body);
    } else {
      rollUp(toggle, body, change);
    }
  });

  form.addEventListener("submit", (event) => {
    event.preventDefault(); // don't reload the page
    byId("register-message").textContent = "";
    clearProblems();
    const problems = problemFields();

    if (!stepper.step().isLast) {
      if (!stepper.next(problems)) {
        showProblems();
      }
      return;
    }

    // The last step checks the whole form again.
    const problemStep = firstProblemStep(inputs.role.value, problems);
    if (problemStep) {
      stepper.show(problemStep, { focus: false });
      showProblems();
      return;
    }
    // A donor gets the self-check's outcome and last donation date; the answers
    // themselves are not passed on.
    const { values } = validateRegistration(read());
    const check = isDonor() ? evaluate(selfCheck.read()) : null;
    // The visitor stays at this section, although the form closes and the board
    // and the panels above it change.
    rollUp(toggle, body, () => keepSection(section, () => {
      onRegister({ ...buildUser(values), ...(check && savedFields(check)) }, check);
      reset();
      show(false);
    }));
    focusQuietly(byId("register-title"));
  });

  reset();
  show(false);

  return { show, reset };
}
