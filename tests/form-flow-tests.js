// Automatic tests for the step-by-step forms: moving between steps, keeping what
// was typed, what is (not) saved, and the contact that shows only on the review.
// They use the real forms with a pretend "save" (form-fixture.js).

import { t } from "../js/i18n.js";
import { parseStoredData } from "../js/data-check.js";
import { createSeedData } from "../js/seed.js";
import { renderRequestPanel } from "../js/request-form.js";
import {
  $, DONOR, RECIPIENT, SAFE, answerCheck, back, choose, dayFromNow, fillProfile, finishCheck, fillRequest, loadIndexPage, next, runAll, setForOther, titleOf, type, typeDate, withForms,
} from "./form-fixture.js";

const REG = "register-form";
const REQ = "request-form";
const reg = (name) => $(REG).elements[name];
const req = (name) => $(REQ).elements[name];
const title = () => $("register-body").querySelector("[data-step-title]");
const requestTitle = () => titleOf("request-body");
const review = () => $("register-review");
const checkedAnswers = () => $("register-self-check").querySelectorAll("input:checked").length;
const visible = (element) => element.closest("[hidden]") === null;
const button = (root, text) => [...root.querySelectorAll("button")].find((item) => item.textContent === text);
const edit = (root, step) => [...root.querySelectorAll("button")].find((item) => item.getAttribute("aria-label") === t("editAria", { step: t(`step_${step}`) }));
const stepNames = () => [...$("register-body").querySelectorAll("[data-step-list] li")].map((item) => item.textContent).join("|");

const donorToCheck = () => { fillProfile(DONOR); next(); };
const donorToReview = (answers = SAFE) => { donorToCheck(); answerCheck(answers); finishCheck(); };
const recipientToReview = () => { fillProfile(RECIPIENT); next(); next(); };
const typeIs = (value, { locked }) => req("bloodType").value === value && req("bloodType").disabled === locked && $("hint-req-bloodType").classList.contains("is-locked") === locked;

// The WCAG contrast of two "rgb(r, g, b)" colours.
function contrast(...colours) {
  const [light, dark] = colours.map((colour) => {
    const [r, g, b] = colour.match(/[\d.]+/g).map((part) => part / 255).map((part) => (part <= 0.04045 ? part / 12.92 : ((part + 0.055) / 1.055) ** 2.4));
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
  }).sort((one, two) => two - one);
  return (light + 0.05) / (dark + 0.05);
}
const requestToReview = () => { $("request-open").click(); fillRequest(); next(REQ); next(REQ); };

// Fake data shaped like what the app saves.
function savedData() {
  const data = createSeedData();
  data.version = 4;
  data.users.forEach((user) => { user.isSeed = true; });
  return data;
}

// --- Looking for the contact in the page ---
// Everything that can be read from the page itself: all text, every attribute
// (titles, aria labels, data-..., value="..."), comments and the page title.
const wholePage = () => document.documentElement.outerHTML + document.title;
// The contact as typed and as shown, also without spaces and URL-encoded.
const contactForms = (typed, shown) => [typed, shown, shown.replaceAll(" ", ""), encodeURIComponent(typed), encodeURIComponent(shown)];
const PHONE = contactForms("00000777", "+961 00 000 777");
const EMAIL = contactForms("dana.review@example.com", "dana.review@example.com");
const inPage = (texts) => { const page = wholePage(); return texts.some((text) => page.includes(text)); };
// What is typed in a box is not part of the page's text or attributes, so it is checked apart.
const inBoxes = (texts) => [...document.querySelectorAll("input, select, textarea")].some((box) => texts.includes(box.value));

// The contact is on the page on the review step, and nowhere after `leaveIt`.
const contactGone = (name, toReview, texts, leaveIt, { alsoBoxes = false } = {}) =>
  [`Contact: ${name}`, () => withForms(async (app) => {
    toReview();
    const shown = visible(review()) && inPage(texts);
    await leaveIt(app);
    return shown && !inPage(texts) && !(alsoBoxes && inBoxes(texts));
  })];

const tests = [
  // --- The progress indicator ---
  ["Progress: 'Step 1 of 3', and no other step names before a role is chosen", () => withForms(() =>
    $("register-step-count").textContent === "Step 1 of 3" && stepNames() === "Profile basics||")],
  ["Progress: the names follow the role", () => withForms(() => {
    choose(REG, "role", "donor");
    const donor = stepNames();
    choose(REG, "role", "requester");
    return donor === "Profile basics|Eligibility questions|Review" && stepNames() === "Profile basics|Contact|Review";
  })],
  ["Progress: aria-current marks exactly the current step", () => withForms(() => {
    donorToCheck();
    const current = $("register-body").querySelectorAll("[aria-current='step']");
    return current.length === 1 && current[0].textContent === "Eligibility questions" && $("register-step-count").textContent === "Step 2 of 3, question 1 of 8";
  })],
  ["Progress: no element has an inline style (the page's security policy blocks them)", () => withForms(async (app) => {
    donorToReview();
    return app.holder.querySelector("[style]") === null && (await loadIndexPage()).querySelector("[style]") === null;
  })],

  // --- Donor steps ---
  ["Donor steps: basics, eligibility, review, and the heading gets the focus each time", () => withForms(() => {
    donorToCheck();
    const second = titleOf() === "How old are you?" && document.activeElement === title();
    answerCheck(SAFE);
    finishCheck();
    return second && titleOf() === "Review" && document.activeElement === title();
  })],
  ["Donor steps: only the current step's fields are visible", () => withForms(() => {
    choose(REG, "role", "donor");
    const first = visible(reg("firstName")) && visible(reg("contactMethod")) && !visible($("register-self-check"));
    donorToCheck();
    return first && !visible(reg("firstName")) && !visible(reg("contactMethod")) && visible($("register-self-check"));
  })],
  ["Donor steps: the blood bank notice is on the eligibility step", () => withForms(() => {
    donorToCheck();
    return $("register-self-check").textContent.includes("The final decision belongs to the blood bank.");
  })],
  ["Donor steps: Next stops at the first invalid field and focuses it", () => withForms(() => {
    fillProfile({ ...DONOR, city: "" });
    next();
    return titleOf() === "Profile basics" && document.activeElement === reg("city") && $("register-summary").textContent !== "";
  })],
  ["Donor steps: Next stops at the first unanswered question and focuses it", () => withForms(() => {
    donorToCheck();
    answerCheck({ age: "within" });
    next();
    next();
    return titleOf() === "Do you weigh at least 50 kg?" && document.activeElement.name === "weight";
  })],
  ["Donor steps: with no role, Next asks for the role and checks nothing hidden", () => withForms(() => {
    next();
    return document.activeElement === reg("role")[0] && $("error-role").textContent !== "" && $("error-bloodType").textContent === "";
  })],
  ["Donor steps: Back keeps the values and the answers", () => withForms(() => {
    donorToReview();
    back();
    const answers = checkedAnswers() === Object.keys(SAFE).length;
    for (let screen = 0; screen < 9; screen += 1) { // the answers' review and 8 questions
      back();
    }
    return answers && titleOf() === "Profile basics" && reg("firstName").value === "Sam Smith" && reg("contactValue").value === "00000777" && reg("city").value === "Beirut";
  })],
  ["Donor steps: Back works with a problem on the page", () => withForms(() => {
    donorToCheck();
    next();
    const problem = $("register-summary").textContent !== "";
    back();
    return problem && titleOf() === "Profile basics" && $("register-summary").textContent === "";
  })],
  ["Donor steps: Back is hidden on the first step only", () => withForms(() => {
    const backButton = $(REG).querySelector("[data-step-back]");
    const first = backButton.hidden;
    donorToCheck();
    return first && !backButton.hidden;
  })],
  ["Donor steps: the second click of a double-click does nothing", () => withForms((app) => {
    donorToReview();
    $(REG).querySelector("[data-step-submit]").dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true, detail: 2 }));
    return app.registered.length === 0 && titleOf() === "Review";
  })],
  ["Donor steps: changing to recipient forgets the self-check answers at once", () => withForms(() => {
    donorToReview();
    edit(review(), "basics").click();
    const before = checkedAnswers();
    choose(REG, "role", "requester");
    return before > 0 && checkedAnswers() === 0;
  })],

  // --- Recipient steps ---
  ["Recipient steps: basics, contact, review", () => withForms(() => {
    fillProfile(RECIPIENT);
    const first = !visible(reg("contactMethod"));
    next();
    const second = titleOf() === "Contact" && visible(reg("contactMethod")) && !visible(reg("firstName"));
    next();
    return first && second && titleOf() === "Review";
  })],
  ["Recipient steps: Next stops at a bad contact", () => withForms(() => {
    fillProfile({ ...RECIPIENT, contactValue: "dana@gmail.com" });
    next();
    next();
    return titleOf() === "Contact" && document.activeElement === reg("contactValue");
  })],
  ["Recipient steps: Back keeps the values", () => withForms(() => {
    recipientToReview();
    back();
    const contact = titleOf() === "Contact" && reg("contactValue").value === "dana.review@example.com";
    back();
    return contact && reg("firstName").value === "Dana Demo" && reg("bloodType").value === "B+";
  })],
  ["Recipient steps: the contact note doesn't talk about accepting requests", () => withForms(() => {
    choose(REG, "role", "requester");
    const recipient = $("contact-note").textContent === t("contactHiddenNoteRecipient");
    choose(REG, "role", "donor");
    return recipient && $("contact-note").textContent === t("contactHiddenNote");
  })],

  // --- Review, and what is saved ---
  ["Review: a donor sees the profile, and only that the questions are answered", () => withForms(() => {
    donorToReview({ ...SAFE, medication: "yes" });
    const text = review().textContent;
    return ["Donor", "Sam Smith", "A+", "Beirut", "+961 00 000 777", t("reviewCheckDone")].every((part) => text.includes(part)) &&
      !/blood bank|eligible|may donate|medication/i.test(text);
  })],
  ["Review: Edit goes to that step", () => withForms(() => {
    donorToReview();
    edit(review(), "eligibility").click();
    return titleOf() === "Check your answers" && document.activeElement === title();
  })],
  ["Review: nothing is saved until the last button", () => withForms((app) => {
    donorToReview();
    const before = app.registered.length;
    next();
    return before === 0 && app.registered.length === 1;
  })],
  ["Review: the last button checks everything again and goes to the problem", () => withForms((app) => {
    donorToReview();
    reg("firstName").value = ""; // changed behind the form's back
    next();
    return app.registered.length === 0 && titleOf() === "Profile basics" && document.activeElement === reg("firstName") && $("error-firstName").textContent !== "";
  })],
  ["Saved: only the outcome and the last donation date, never an answer or a reason", () => withForms((app) => {
    donorToCheck();
    answerCheck({ ...SAFE, tattoo: "yes", medication: "yes" });
    const month = $("reg-tattoo-month");
    type(month, month.options[new Date().getMonth() + 1].value);
    typeDate("reg-lastDonation", dayFromNow(-200));
    finishCheck();
    next();
    const [user] = app.registered;
    return Object.keys(user).sort().join() === "available,bloodType,city,contactMethod,contactValue,eligibility,firstName,lastDonated,role" &&
      Object.keys(user.eligibility).sort().join() === "askBloodBank,outcome,waitUntil" && user.eligibility.outcome === "wait" &&
      !/tattoo|medication|reason|advice|answer|yes/i.test(JSON.stringify(user));
  })],
  ["Saved: a recipient has no eligibility and no result to show", () => withForms((app) => {
    recipientToReview();
    next();
    return app.registered[0].eligibility === null && app.registered[0].role === "requester" && app.checks[0] === null;
  })],
  ["Saved: going through the steps writes nothing to localStorage or sessionStorage", () => withForms(() => {
    const stored = () => JSON.stringify([{ ...localStorage }, { ...sessionStorage }]);
    const before = stored();
    donorToReview({ ...SAFE, longTermCondition: "yes" });
    back();
    back();
    return stored() === before;
  })],
  ["Saved: after registering the form is closed, empty and back at step 1", () => withForms(() => {
    donorToReview();
    next();
    const closed = $("register-body").hidden && !$("register-toggle").hidden;
    $("register-toggle").click();
    return closed && titleOf() === "Profile basics" && reg("firstName").value === "" && reg("role").value === "" && checkedAnswers() === 0;
  })],
  ["Closing: the registration form keeps the step and the values, as before", () => withForms((app) => {
    app.registered.push({}); // a profile exists, so the form can be closed
    app.register.show(true);
    recipientToReview();
    $("register-toggle").click();
    const closed = $("register-body").hidden;
    $("register-toggle").click();
    return closed && titleOf() === "Review" && review().textContent.includes("Dana Demo") && reg("firstName").value === "Dana Demo";
  })],

  // --- The typed contact shows on the review step only ---
  ["Contact: before the review step it is not in the page's text or attributes", () => withForms(() => { donorToCheck(); return !inPage(PHONE); })],
  contactGone("after Back from the review it is nowhere in the page: text, attributes, titles (phone)", donorToReview, PHONE, () => back()),
  contactGone("after Back from the review it is nowhere in the page: text, attributes, titles (email)", recipientToReview, EMAIL, () => back()),
  contactGone("after Edit it is nowhere in the page", recipientToReview, EMAIL, () => edit(review(), "contact").click()),
  contactGone("after registering it is nowhere in the page, nor in any box (donor)", donorToReview, PHONE, () => next(), { alsoBoxes: true }),
  contactGone("after registering it is nowhere in the page, nor in any box (recipient)", recipientToReview, EMAIL, () => next(), { alsoBoxes: true }),
  contactGone("after closing the form it is nowhere in the page", recipientToReview, EMAIL, (app) => { app.registered.push({}); app.register.show(false); }),
  contactGone("after a reset it is nowhere in the page, nor in any box", donorToReview, PHONE, (app) => app.register.reset(), { alsoBoxes: true }),

  // --- Posting a request ---
  ["Request: a recipient sees one big button first, and it opens step 1 in the same place", () => withForms(() => {
    const open = $("request-open");
    const before = visible(open) && open.textContent === "Post blood request" && open.classList.contains("primary-button") && $("request-body").hidden;
    open.click();
    return before && open.hidden && visible(req("bloodType")) && requestTitle() === "Blood type and place" && document.activeElement.textContent === "Blood type and place";
  })],
  ["Request: a donor doesn't see it", () => withForms(() => { renderRequestPanel({ id: "u1", role: "donor" }); return !visible($("request-open")); })],
  ["Request: place, deadline, review and post", () => withForms(() => {
    $("request-open").click();
    fillRequest();
    next(REQ);
    const second = requestTitle() === "Deadline" && visible(req("urgency")) && !visible(req("city"));
    next(REQ);
    const text = $("request-review").textContent;
    return second && requestTitle() === "Review and post" && ["O+", "Beirut", "Cedar Demo Hospital", "High"].every((part) => text.includes(part));
  })],
  ["Request: Next stops at the first invalid field and focuses it", () => withForms(() => {
    $("request-open").click();
    fillRequest({ hospital: "" });
    next(REQ);
    return requestTitle() === "Blood type and place" && document.activeElement === req("hospital");
  })],
  ["Request: Back keeps the values", () => withForms(() => {
    requestToReview();
    back(REQ);
    const time = req("deadlineTime").value === "12:30" && $("req-date-year").value.length === 4;
    back(REQ);
    return time && req("hospital").value === "Cedar Demo Hospital" && req("bloodType").value === "O+";
  })],
  ["Request: it is posted once, by the viewed recipient, only from the last step", () => withForms((app) => {
    requestToReview();
    const before = app.posted.length;
    next(REQ);
    const [request] = app.posted;
    return before === 0 && app.posted.length === 1 && request.requesterId === "u9" && request.hospital === "Cedar Demo Hospital" &&
      Object.keys(request).sort().join() === "bloodType,city,createdAt,deadline,hospital,requesterId,urgency";
  })],
  ["Request: after posting the form is closed and empty, and the button has the focus", () => withForms(() => {
    requestToReview();
    next(REQ);
    return $("request-body").hidden && document.activeElement === $("request-open") && req("bloodType").value === "" && $("req-date").value === "";
  })],
  ["Request: a deadline that passed during the review goes back to the date", () => withForms((app) => {
    requestToReview();
    ["req-date", "req-date-month", "req-date-year"].forEach((id, index) => { $(id).value = dayFromNow(-1).split("/")[index]; });
    next(REQ);
    return app.posted.length === 0 && requestTitle() === "Deadline" && document.activeElement === $("req-date") && $("error-req-deadlineDate").textContent.includes(t("errDeadlinePast"));
  })],
  ["Leave: with nothing filled in it closes at once", () => withForms(() => {
    $("request-open").click();
    $("request-leave").click();
    return $("request-body").hidden && document.activeElement === $("request-open");
  })],
  ["Leave: with something filled in it asks, and 'Keep editing' has the focus", () => withForms(() => {
    $("request-open").click();
    setForOther(true);
    type(req("bloodType"), "O+");
    $("request-leave").click();
    return !$("request-body").hidden && document.activeElement.textContent === "Keep editing" && req("bloodType").value === "O+";
  })],
  ["Leave: 'Keep editing' and Escape keep everything", () => withForms(() => {
    $("request-open").click();
    setForOther(true);
    type(req("bloodType"), "O+");
    $("request-leave").click();
    button($(REQ), "Keep editing").click();
    $("request-leave").click();
    document.body.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
    return !$("request-body").hidden && req("bloodType").value === "O+" && document.activeElement === $("request-leave");
  })],
  ["Leave: 'Leave without posting' clears the form and posts nothing", () => withForms((app) => {
    requestToReview();
    $("request-leave").click();
    button($(REQ).querySelector(".confirm-box"), "Leave without posting").click();
    return app.posted.length === 0 && $("request-body").hidden && req("bloodType").value === "" && $("request-review").textContent === "";
  })],
  ["Request: viewing another profile closes the form and clears the draft", () => withForms((app) => {
    requestToReview();
    app.user = { id: "u10", role: "requester" };
    renderRequestPanel(app.user);
    return $("request-body").hidden && req("bloodType").value === "" && visible($("request-open"));
  })],
  ["Request: redrawing the same profile leaves a half-filled form alone", () => withForms((app) => {
    $("request-open").click();
    setForOther(true);
    type(req("bloodType"), "O+");
    renderRequestPanel(app.user);
    return !$("request-body").hidden && req("bloodType").value === "O+";
  })],

  // --- The blood type is the recipient's own, unless the request is for someone else ---
  ["Own type: the form opens with it, locked, and says why", () => withForms(() => {
    $("request-open").click();
    return typeIs("B+", { locked: true }) && !req("forSomeoneElse").checked && $("hint-req-bloodType").textContent === "This is your profile's blood type.";
  })],
  ["Own type: the locked list is linked to its hint and its message", () => withForms(() => {
    const linked = req("bloodType").getAttribute("aria-describedby").split(" ");
    return linked.includes("hint-req-bloodType") && linked.includes("error-req-bloodType");
  })],
  ["Own type: it is a real checkbox with a label, right before the list", () => withForms(() => {
    const box = req("forSomeoneElse");
    const order = [...$(REQ).elements];
    return box.type === "checkbox" && box.labels[0].textContent.trim() === "This request is for someone else" && order.indexOf(req("bloodType")) === order.indexOf(box) + 1;
  })],
  ["Own type: the locked list stays readable (at least 4.5:1) and is not faded, in both themes", () => withForms(() => {
    $("request-open").click();
    const root = document.documentElement;
    const theme = root.dataset.theme;
    const readable = ["light", "dark"].every((name) => {
      root.dataset.theme = name;
      req("bloodType").getAnimations().forEach((animation) => animation.finish());
      const { color, backgroundColor, opacity } = getComputedStyle(req("bloodType"));
      return opacity === "1" && contrast(color, backgroundColor) >= 4.5;
    });
    root.dataset.theme = theme;
    return readable;
  })],
  ["For someone else: ticking unlocks it, and the own type is still selected", () => withForms(() => {
    $("request-open").click();
    setForOther(true);
    return typeIs("B+", { locked: false }) && $("hint-req-bloodType").textContent === "Choose the blood type that is needed.";
  })],
  ["For someone else: unticking puts the own type back and locks it", () => withForms(() => {
    $("request-open").click();
    setForOther(true);
    type(req("bloodType"), "O-");
    setForOther(false);
    return typeIs("B+", { locked: true });
  })],
  ["For someone else: ticking moves neither the focus nor the page", () => withForms(() => {
    $("request-open").click();
    req("forSomeoneElse").focus();
    const before = [window.scrollY, req("city").getBoundingClientRect().top];
    setForOther(true);
    return document.activeElement === req("forSomeoneElse") && window.scrollY === before[0] && Math.abs(req("city").getBoundingClientRect().top - before[1]) < 1;
  })],
  ["For someone else: an empty blood type is refused, and unticking takes the message away", () => withForms(() => {
    $("request-open").click();
    fillRequest({ bloodType: "" });
    next(REQ);
    const refused = requestTitle() === "Blood type and place" && document.activeElement === req("bloodType") && $("error-req-bloodType").textContent === t("errBloodTypeRequired");
    setForOther(false);
    return refused && $("error-req-bloodType").textContent === "" && !req("bloodType").hasAttribute("aria-invalid");
  })],
  ["Own type: without the box, the review and the posted request have it", () => withForms((app) => {
    $("request-open").click();
    fillRequest({ bloodType: "B+" });
    const locked = !req("forSomeoneElse").checked;
    next(REQ);
    next(REQ);
    const review = $("request-review").textContent.includes("B+");
    next(REQ);
    return locked && review && app.posted[0].bloodType === "B+";
  })],
  ["Own type: a list changed behind the lock is ignored", () => withForms((app) => {
    $("request-open").click();
    fillRequest({ bloodType: "B+" });
    req("bloodType").value = "O-";
    next(REQ);
    next(REQ);
    next(REQ);
    return app.posted[0].bloodType === "B+";
  })],
  ["For someone else: the chosen type is posted, and nothing says it was for someone else", () => withForms((app) => {
    $("request-open").click();
    fillRequest({ bloodType: "O-" });
    next(REQ);
    next(REQ);
    const review = $("request-review").textContent.includes("O\u2212");
    next(REQ);
    const [request] = app.posted;
    return review && request.bloodType === "O-" && Object.keys(request).sort().join() === "bloodType,city,createdAt,deadline,hospital,requesterId,urgency";
  })],
  ["For someone else: Back keeps the choice", () => withForms(() => {
    requestToReview();
    back(REQ);
    back(REQ);
    return req("forSomeoneElse").checked && typeIs("O+", { locked: false });
  })],
  ["Own type: closing and opening again starts over", () => withForms(() => {
    $("request-open").click();
    setForOther(true);
    type(req("bloodType"), "O-");
    $("request-leave").click();
    button($(REQ).querySelector(".confirm-box"), "Leave without posting").click();
    $("request-open").click();
    return !req("forSomeoneElse").checked && typeIs("B+", { locked: true });
  })],
  ["Own type: another profile gets its own type, and the box is unticked", () => withForms((app) => {
    $("request-open").click();
    setForOther(true);
    app.user = { id: "u10", role: "requester", bloodType: "A-" };
    renderRequestPanel(app.user);
    $("request-open").click();
    return !req("forSomeoneElse").checked && typeIs("A-", { locked: true });
  })],
  ["Leave: ticking the box counts as filled in, the own type alone doesn't", () => withForms(() => {
    $("request-open").click();
    setForOther(true);
    $("request-leave").click();
    return !$("request-body").hidden && document.activeElement.textContent === "Keep editing"; // "alone" is the first Leave test
  })],

  // --- Saved data keeps its shape ---
  ["Corrupted: saved data with self-check answers in it, or cut off halfway, is refused (the app then restores the fake data)", () => {
    const withAnswers = savedData();
    withAnswers.users[0].answers = { tattoo: "yes" };
    return parseStoredData(JSON.stringify(withAnswers), 4) === null &&
      parseStoredData(JSON.stringify(savedData()).slice(0, -20), 4) === null && parseStoredData(JSON.stringify(savedData()), 4) !== null;
  }],
  ["Saved: a profile and a request made with the steps pass the saved-data check", () => withForms((app) => {
    donorToReview();
    next();
    recipientToReview();
    next();
    requestToReview();
    next(REQ);
    const data = savedData();
    data.users.push({ id: "u101", ...app.registered[0] }, { id: "u102", ...app.registered[1] });
    data.requests.push({ id: "r101", ...app.posted[0], requesterId: "u102" });
    return parseStoredData(JSON.stringify(data), 4) !== null;
  })],
];

export const runTests = () => runAll(tests);
