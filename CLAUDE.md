# Blood Donor Matching Board

A portfolio demo for LinkedIn: a board where blood donors register and recipients post needs, and the app shows matching donors. Built over about two weeks by a beginner (background: Java/C/C++, new to web development). It runs entirely in the browser with **fake data only**.

## Rules (always follow)

- **Fake data only.** Never add real names, phone numbers, emails or hospitals' private contacts. All names are made up: the registration form asks for a made-up full name (first and family name), and the seed users have invented first names only. Seed data uses `@example.com` emails and clearly fake phone numbers (e.g. `+961 00 000 001`). Never commit real personal information.
- **Demo banner and disclaimer on every page.** A visible banner says this is a demo with fake data, and the disclaimer says the app does not replace a hospital or blood bank (in an emergency, contact them directly). Both appear in every language the app supports.
- **Contact details stay hidden** until a donor accepts a specific request. Only the recipient who posted that request can then see that donor's contact method. Apart from that, contact is never shown to anyone else; the visitor's own typed value appears only on the review step, before saving, and is removed from the page when they leave that step.
- **Users can delete their data.** "Delete my data" removes the user's profile and everything linked to them (their requests, their acceptances, their notices, their eligibility outcome and last donation date, their name in anyone's cancel notice, and every withdrawal notice they caused or received). The light or dark theme (localStorage key `bloodDonorBoard.theme`) is a preference of the browser, not personal data, so neither this nor "Reset demo data" clears it.
- **A withdrawal reason is stored in one place only:** as a fixed-list value inside the recipient's temporary withdrawal notice (step 11c). It is never free text, never about health, and never saved with the donor, the request or the acceptance. It goes when the notice goes. The notice never holds the donor's name or contact, only their internal id, so that it can be removed when they delete their data.
- **Requests expire automatically** after their deadline: hide them from the board and remove them from storage.
- **Eligibility self-check rules** (see the section below):
  - Based on Lebanon's Ministry of Public Health (MoPH) donor criteria. The source and its verification status are noted in the rules file.
  - Questions about health are generic ("long-term condition", "regular medication"). Never ask for or list specific diagnoses or medicines.
  - Store **only** the outcome (with its wait-until date, if any) and the last donation date. The answers are never saved, not even temporarily in localStorage. The stored outcome never says *why* (e.g. it never records that someone had a tattoo, surgery, a transfusion or a baby, takes medication, or was advised not to donate).
    - One limited exception: a wait may also save `askBloodBank: true`. It records that an "ask a blood bank" rule applied (over 60, long-term condition, regular medication or previously advised), but not which one. Without it, the donor would become "may donate" when the wait ends, without ever being told to ask.
  - All eligibility rules and the donation interval live in **one editable file**, `js/eligibility-rules.js`. No eligibility logic, numbers or question text are hard-coded anywhere else.
  - The notice "This is only a self-check. The final decision belongs to the blood bank." is shown on the self-check and on every outcome.
  - Outcomes use neutral wording and never judge the person.
  - The reason for a result is shown on screen right after the check, and is never saved.
- **Be honest about privacy in the README.** Everything is stored in the visitor's own browser (localStorage), and "hidden" means hidden in the interface, not encrypted. It is a demo, not a secure system and not medical advice.
- **No browser popups.** The app never uses `confirm()`, `alert()` or `prompt()`. Anything that needs an "Are you sure?" (Reset demo data, Cancel request, Delete my data, and Leave without posting when something was filled in) uses the one shared in-page box in `js/confirm-box.js`: the safe choice is the default and has the focus, Escape or clicking outside the box keeps everything, and only the destructive button (styled as one, and worded as what it does) acts. For Reset, Cancel and Delete that button must be held for 1 second (`hold: true`, step 14c); "Leave without posting" is a normal click.
- **Work in small steps.** Build one plan step at a time, explain what changed in beginner-friendly terms, and give the user a way to test it before moving on.
- **After each step passes my tests, commit with a clear message.**
- **Keep it simple.** No frameworks, no build tools and no npm packages unless the user agrees.

## Tech stack

- **HTML, CSS, JavaScript (ES modules)**: no framework and no build step.
- **localStorage** for data: browser-only, with no server or database.
- **No real sign-in.** The profile you register is the one you are "viewing as". The red header shows nothing until someone registers, then shows a "Viewing as: …" line for that profile. The fake seed users stay in storage as background data (marked `isSeed`) so the board and matching have content, but nobody can view as one. Only the chosen user's id is remembered (localStorage key `bloodDonorBoard.currentUserId`), and "Reset demo data" clears it along with any registered profiles.
  - **Profile switcher:** a visitor can register several profiles (for example a donor and a recipient) and switch between them with a "Switch profile" dropdown in the red header. It appears only with 2 or more registered profiles (or with 1 profile while nobody is being viewed) and lists **only the visitor's own registered profiles, never the fake users**. This is how one visitor sees both sides of the accept-and-reveal flow (step 11).
- **Language:** English. Arabic with a right-to-left layout is an optional stretch goal (step 13). Even so, keep all interface text in `js/i18n.js` from the start (eligibility question text lives in `js/eligibility-rules.js`) and use CSS logical properties (`margin-inline-start`, etc.), so adding Arabic later is easy.
- **Run locally:** `python tools/serve.py` in this folder (it keeps the browser from using old copies), then open http://localhost:8080 (modules don't work when the file is opened directly).
- **Hosting:** GitHub Pages, published from the `main` branch (root folder).
  - Repository: https://github.com/Karim-Salloum/blood-donor-board
  - Live site: https://karim-salloum.github.io/blood-donor-board/
  - **Before each commit that changes `js/` or `style.css`, run `python tools/stamp.py`.** It writes a code for each file into `index.html` (an import map, and its hash in the security policy), so a browser never mixes old and new files. `tests/stamp-tests.js` fails if it was forgotten. It is a small helper, not a build step: the site runs without it.
  - To update the live site, commit and then run `git push` in cmd; it rebuilds in 1–2 minutes.

### Planned files

```
index.html
style.css
js/app.js                – page setup, wiring buttons and forms
js/store.js              – load/save data in localStorage, seed data, reset
js/matching.js           – BLOOD_TYPES list now; compatibility chart + matching logic in step 10
js/validation.js         – registration form rules and building the new user (no page or storage code)
js/eligibility-rules.js  – ALL eligibility rules, the donation interval, the source
                           note and the blood bank notice (the only file to edit)
js/eligibility.js        – runs the self-check using the rules file (no rules of its own)
js/self-check-form.js    – draws the self-check one question at a time, reads the answers and fills their review
js/retake-form.js        – "Retake the self-check": the same questions, step by step (hands only the result to app.js)
js/register-form.js      – the registration form, step by step (hands the finished profile to app.js)
js/request-form.js       – the "Post blood request" button and its steps
js/steps.js              – which steps each form has, and where Next and Back lead (pure functions)
js/step-view.js          – draws the progress bar, one step at a time, and the review
js/field-errors.js       – messages under fields: checked on leaving, re-checked while typing (no rules of its own)
js/date-field.js         – the day / month / year date box with its calendar button
js/i18n.js               – interface text (English; Arabic if step 13 is done)
js/seed.js               – fake demo users and requests
js/acceptance.js         – accepting a request and who may see the donor's contact (pure functions)
js/profiles.js           – which profiles the visitor can switch between, and what "Delete my data" removes (pure functions)
js/notices.js            – cancel notices for donors: creating, removing and the 7-day limit (pure functions)
js/notice-banner.js      – draws the notices as in-page banners with a "Got it" button
js/theme.js              – light or dark theme: the rule, the saved choice and the header switch
js/theme-start.js        – plain script in the page head: sets the theme before anything is drawn
js/ink.js                – the ink blot of the theme switch: its shape (pure functions) and the copy of the old page
js/motion.js             – may an animation run now, and how long is it? (reads the Timing block in style.css)
js/fold.js               – unfolds what appears and folds away what goes (boxes, notices, messages, fields)
js/ghost.js              – a deleted card or notice folds away: a copy with no names or contact
js/tick.js               – the success line with a checkmark that draws itself
js/expand.js             – the forms open from their button and close back into it
js/decode.js             – the headline scrambles once on load (Latin text only)
js/hold.js               – hold to confirm: timing, keyboard, and the countdown for reduced motion
js/scroll.js             – the only four events that may scroll the page, and keeping it in place otherwise
js/press.js              – press feedback that also shows for a quick tap on a phone
js/switch.js             – the knob of a switch: on or off, and its small stretch
js/confirm-box.js        – the shared in-page "Are you sure?" box (Reset demo data, Cancel request, Delete my data)
tests.html + tests/      – automatic tests for registration and the profile switcher (open /tests.html on the local server)
```

### Data model (draft)

- **user**: `id, role (donor|requester), firstName, bloodType, city, contactMethod, contactValue, available, eligibility, lastDonated (date or empty)`, plus `isSeed: true` on the fake background users only
  - The role value `requester` is shown to visitors as **Recipient** (and `requesterId` below keeps that name). `firstName` holds the made-up full name.
  - Both donors and recipients have a `bloodType`. A request still has its own `bloodType`, because it may be for someone else.
  - Saved phone numbers look like `+961 00 000 123`; saved emails are lowercase `@example.com` addresses.
  - A newly registered donor has `eligibility: null` and `available: false` until the self-check (step 6). Recipients keep `eligibility: null`.
  - `eligibility` = `{ outcome: "may-donate" | "wait" | "ask-blood-bank" | "not-eligible", waitUntil: date (only when outcome is "wait"), askBloodBank: true (only on a wait where an "ask" rule also applied) }`
- **request**: `id, requesterId, bloodType, hospital, city, urgency (low|medium|high|critical), deadline, createdAt`
- **acceptance**: `requestId, donorId, acceptedAt`
- **notice** (steps 11b and 11c): `id, donorId, kind ("cancelled"|"generic"|"withdrawn"), createdAt`, plus `requesterName, bloodType, hospital, city` on a `cancelled` one, or `recipientId, bloodType, hospital, city, reason` on a `withdrawn` one. `cancelled` and `generic` are for the donor, `withdrawn` is for the recipient. It is removed after 7 days at the latest.

The self-check answers (including any tattoo, piercing, surgery, transfusion or birth month) are **not** part of the data model on purpose.

### Blood type compatibility chart

Matching uses real compatibility, not an exact type match. **O− can give to anyone, and AB+ can receive from anyone.**

| Recipient (request) | Compatible donors |
|---|---|
| O− | O− |
| O+ | O−, O+ |
| A− | O−, A− |
| A+ | O−, O+, A−, A+ |
| B− | O−, B− |
| B+ | O−, O+, B−, B+ |
| AB− | O−, A−, B−, AB− |
| AB+ | everyone |

### Eligibility self-check

A short check during donor registration, based on Lebanon's MoPH donor criteria. It is a **simplified demo**, not the full official questionnaire, and the final decision always belongs to the blood bank.

#### Source (record this in `eligibility-rules.js`)

- **Main source:** Lebanese Committee of Blood Transfusion (LCBT), MoPH, *Criteria for Blood Donors*, document LCBT-COLL 001 (October 2015, version 1).
  https://www.moph.gov.lb/userfiles/files/Quality%26Safety/BloodTransfusion/DonorCriteriaEn%5B4%5D%5B3%5D.pdf
- **Supporting:** MoPH donor brochure, https://www.moph.gov.lb/userfiles/files/Quality&Safety/BloodTransfusion/BrochureGeneral_en.pdf, and the LCBT donor questionnaire (Feb 2018), https://www.moph.gov.lb/userfiles/files/Quality%26Safety/BloodTransfusion/questionary%20english%20vfinale%20022018.pdf
- **Checked for newer versions on 2026-12-11:** a web search found nothing newer than the 2015 criteria and the 2018 questionnaire. The MoPH site blocks automated reading. On 2026-12-16 the user checked the age range and both 12-month waits in the 2015 PDF. Each rule's status is in the table below.

#### Rules

| Rule | Question (generic) | Outcome | Verified? |
|---|---|---|---|
| **Age 18–60** | "How old are you?" (under 18 / 18 to 60 / over 60) | Under 18 → **not eligible**; over 60 → **possibly eligible, must ask a blood bank** (a physician's discretion) | **Yes**, 2015 criteria, checked by the user 2026-12-16. The MoPH brochure says 18–65. |
| **Weight ≥ 50 kg** | "Do you weigh at least 50 kg?" | No → **not eligible** | **Yes**, MoPH brochure. |
| **Tattoo, piercing or acupuncture in the last 12 months** | "Have you had a tattoo, piercing or acupuncture in the last 12 months?" If yes: "In which month?" | Yes → **wait until** the end of that month + 12 months | **Yes**, 2015 criteria, checked by the user 2026-12-16. |
| **8 weeks between whole blood donations** | "When did you last donate whole blood?" (optional date) | Less than 8 weeks ago → **wait until** that date + 8 weeks | **Yes**, LCBT 2015 criteria: "an interval of 8 weeks is required before the next whole blood, red cell or platelet donation." |
| **Long-term conditions** | "Do you have a long-term health condition?" | Yes → **possibly eligible, must ask a blood bank** ("Please ask the blood bank. Many people with long-term conditions can still donate.") | General approach only; specific conditions are deliberately not listed. |
| **Regular medication** | "Do you currently take any regular medication?" | Yes → **possibly eligible, must ask a blood bank** ("Please ask the blood bank. It depends on the medicine, and they can tell you.") | Project decision (user, 2026-12-16); specific medicines are deliberately not listed. |
| **Previously advised not to donate** | "Have you ever been told by a doctor or blood bank not to donate blood?" | Yes → **possibly eligible, must ask a blood bank** ("Please ask the blood bank. Some advice is only temporary.") | General approach; the reason is deliberately not asked. |
| **Major surgery, blood transfusion, or pregnancy/delivery in the last 12 months** (one combined question) | "In the last 12 months, have you had major surgery, received a blood transfusion, been pregnant or given birth?" If yes: "In which month was the most recent one?" | Yes → **wait until** the end of that month + 12 months; "still ongoing" → **not eligible** through this self-check | **Yes**, 2015 criteria, checked by the user 2026-12-16. The question deliberately does not ask *which* it was. |

#### Settings in `eligibility-rules.js`

- `minAge: 18`, `maxAge: 60`
- `minWeightKg: 50`
- `tattooPiercingWaitMonths: 12`
- `recentMedicalEventWaitMonths: 12` (major surgery, blood transfusion or giving birth)
- `wholeBloodIntervalWeeks: 8`
- `source`: title, document code, date, URLs, `lastChecked: "2026-12-16"` and a per-rule verified/unverified note
- `bloodBankNotice`: "This is only a self-check. The final decision belongs to the blood bank."
- The question text and which answer leads to which outcome.

#### How outcomes combine

1. If any rule gives **not eligible**, the outcome is **not eligible** (shown as "Not eligible").
2. Otherwise, if any rule gives **wait until**, the outcome is **wait until** the *latest* of those dates.
3. Otherwise, if any rule says to ask, the outcome is **possibly eligible, must ask a blood bank** (`ask-blood-bank`).
4. Otherwise, the outcome is **may donate**.

A wait is shown as "Not eligible: wait until [date]". If a rule also says to ask, `askBloodBank: true` is saved with the wait, so the outcome becomes "possibly eligible, must ask a blood bank" (not "may donate") once the date passes. The trade-off: this stores slightly more than the wait itself, namely that one of the "ask" rules applied, but never which one or any answer. We accept that so the advice is not lost.

- A **wait** outcome turns into **may donate** automatically once its date passes, with no re-check needed.
- Only **may donate** donors can switch on "available now" and appear in matches.
- Donors can retake the self-check at any time, for example after donating again.

## Build plan

Each step ends with a test. Don't start the next step until the current one works, then commit.

1. **Skeleton + demo banner + disclaimer (done).** Create the files above with a header, an empty board, a visible "Demo – fake data only" banner and the disclaimer, both showing on every page.
   *Test:* run the local server and see the title, banner and disclaimer.
2. **Publish early (done).** Push to GitHub and turn on GitHub Pages.
   *Test:* the public link works on your phone.
3. **Storage + fake seed data + "Reset demo data" button (done).** `store.js` saves and loads data. Visitors can mess up the demo, so a "Reset demo data" button puts the original fake data back. It first asks in the shared in-page box (never a browser popup): "Reset demo data? This removes every profile and request you added and restores the original fake data." with **"Yes, reset"** (destructive style) and **"Keep my data"** (the default, with the focus). Escape or clicking outside the box closes it without resetting. Seed data includes donors with each outcome: may donate, wait (donated recently), and not eligible.
   *Test:* add something, refresh and it's still there; press reset and the box appears with "Keep my data" focused; "Keep my data", Escape and a click outside all leave your data alone; "Yes, reset" puts the seed back.
4. **"Viewing as" line (done).** This started as a "View as" dropdown for the fake users. After step 5 it was replaced: the red header is empty until someone registers, then shows "Viewing as: …" for the registered profile (see Tech stack). The fake users are never shown. Switching between your own registered profiles was added right after step 5 (see "Step 5b").
   *Test:* before registering the header shows only the title; after registering it shows "Viewing as: [name], [role], blood type …, [city]"; a refresh keeps it; "Reset demo data" empties it again.
5. **Registration (donors and recipients) (done).** One registration form where the visitor first picks a role (**Donor** or **Recipient**). The yellow notice says "This is a demo, do not enter any personal information."
   - **Fields (both roles):** full name (made up, first and family name, 2–40 characters, letters with single spaces, hyphens or apostrophes), blood type (from the 8 types), city (from a fixed list, not free text) and contact method.
   - **Contact is fake-only and appears only after a method is chosen:** *Phone* shows a fixed "+961" and takes exactly 8 digits starting with `00000` (saved as `+961 00 000 123`); *Email* must be a well-formed `@example.com` address.
   - **Validation:** no empty fields, sensible lengths, friendly messages under each field (plus a short "Some fields need fixing" line near the button). All rules live in `js/validation.js`; the text lives in `js/i18n.js`.
   - **After registering:** the form clears, the new profile becomes the current user and the header shows "Viewing as: …". Contact is never shown to anyone else; the visitor's own typed value appears only on the review step, before saving. A new donor has no eligibility outcome yet and is not available.
   - **Tests:** `tests.html` (56 automatic checks of both forms' rules, which never touch saved data) plus the manual list used before the commit.
   - **Step 5b: profile switcher (done).** A visitor can register more than one profile, and a "Switch profile" dropdown in the red header lists only those profiles (never the fake users), next to the "Viewing as: …" line. It is hidden until there are 2 or more registered profiles (or 1 profile while nobody is being viewed, so there is always a way back). Picking a profile changes "Viewing as: …" and is remembered after a refresh. The rules live in `js/profiles.js`.
     *Test:* register a donor and a recipient → the dropdown appears with exactly those two (no fake names) and the newest is selected; switching changes the "Viewing as" line and survives a refresh; with one registered profile there is no dropdown; "Reset demo data" removes the dropdown and the "Viewing as" line; `tests.html` passes (15 profile tests).
6. **Eligibility self-check (done).** The age range and waiting periods were checked in the MoPH criteria PDF (October 2015, version 1). `eligibility-rules.js` holds all rules, intervals, source, notice and wording; `eligibility.js` runs them; the check is part of donor registration and can be retaken. Only the outcome and last donation date are saved.
   *Tests, one per rule:*
   - **Age (three choices):** "Under 18" → "Not eligible"; "18 to 60" → no effect; "Over 60" → "Possibly eligible, must ask a blood bank", with the physician's-discretion wording.
   - **Weight:** answer "No" → "Not eligible".
   - **Tattoo/piercing:** a tattoo 3 months ago → "Wait until" (that month + 12 months); a tattoo 13 months ago → no wait from this rule.
   - **Donation interval:** donated 2 weeks ago → "Wait until" donation date + 8 weeks; donated 9 weeks ago → no wait; no date entered → no wait.
   - **Long-term condition:** answer "Yes" → "Possibly eligible, must ask a blood bank", with the "can still donate" wording.
   - **Regular medication:** answer "Yes" → "Possibly eligible, must ask a blood bank", with the "it depends on the medicine" wording.
   - **Previously advised not to donate:** answer "Yes" → "Possibly eligible, must ask a blood bank", with the "some advice is only temporary" wording; answer "No" → no effect.
   - **Surgery / transfusion / birth:** an event 5 months ago → "Wait until" (that month + 12 months); an event 13 months ago → no wait from this rule; answering "Yes" without choosing a month → asked to pick a month.
   - **Combining:** tattoo 3 months ago **and** donated 2 weeks ago → "Wait until" the later of the two dates; a surgery/transfusion/birth 5 months ago plus a tattoo 3 months ago → "Wait until" the later date; any "not eligible" answer plus a wait → "Not eligible"; a tattoo 3 months ago plus an "ask" answer → "Wait until", with a line saying to ask a blood bank after that date.
   - **All safe answers** → "May donate".
   - **Wait expires:** set a seed donor's wait date to yesterday → they show as "May donate".
   - **Answers not stored:** after submitting, open dev tools → Application → Local Storage. Only the outcome, wait-until date, last donation date (and `askBloodBank`, only on a wait where an "ask" rule applied) are there: no answers, no tattoo or surgery/transfusion/birth month, no reason.
   - **Blood bank notice:** visible on the check and on every outcome screen.
   - **Generic questions:** read every question and confirm none names a specific diagnosis or medicine.
   - **One editable file:** change `wholeBloodIntervalWeeks` to 12 → the 9-weeks-ago donor now gets "Wait until"; change a question's text → the new text appears. Search the other files and confirm no rule, number or question text is hard-coded there. Then put the values back.
   - **Source noted:** `eligibility-rules.js` contains the document title, code, date, URLs, `lastChecked` and the verified/unverified note for each rule.
   - **Future dates** (for the last donation, the tattoo month or the surgery/transfusion/birth month) → rejected with a clear message.
6b. **Collapsible registration form (done).** The form is open until a profile exists. After registering it closes to a "Register another profile" button, which opens it again (and reads "Close" while open).
   *Test:* register → the form closes and the success message stays; the button opens and closes it; it stays closed after a refresh; "Reset demo data" opens it again.
7. **"Available now" toggle (done)** for the current donor. Only "may donate" donors can switch it on.
   *Test:* toggle it, refresh, and the state is kept; a "wait" donor sees the toggle disabled with "You can donate again from [date]"; a "possibly eligible, must ask a blood bank" donor sees it disabled with the ask-the-blood-bank wording; a "not eligible" donor sees it disabled.
8. **Post a request (done).** A form for blood type, hospital, city, urgency and deadline. The board has two columns (added in step 1): each request goes into the positive column (O+, A+, B+, AB+) or the negative column (O−, A−, B−, AB−) by its blood type.
   *Test:* the request appears on the board in the column for its blood type, and a past deadline is rejected.
8b. **Cancel a request (done).** A recipient can cancel a request they posted. Only the recipient who posted a request sees a **"Cancel request"** button, and only on their own requests. Another recipient, a donor, or nobody being viewed never sees it. The button is styled clearly as a destructive action. Clicking it opens an **in-page confirmation (not a browser popup)** that says "Cancel this request? This can't be undone." with two buttons: **"Yes, cancel request"** (destructive style) and **"Keep it"**, which is the default: it gets the focus, and Escape or clicking outside the box also keeps the request. It is the same shared box as "Reset demo data" (`js/confirm-box.js`). Only "Yes, cancel request" removes the request **and any acceptances linked to it** from the board and from saved data. The saved-data check also requires every acceptance to point at a request and a donor that exist, so an acceptance left behind after a cancel would count as damaged data. The rules are in `js/requests.js` (`canCancel`, `withoutRequest`).
   *Test:* as the recipient who posted a request, "Cancel request" shows only on your own requests; switching to another recipient or a donor shows no button; "Cancel request" then "Keep it" (or Escape, or a click outside the box) changes nothing; "Cancel request" then "Yes, cancel request" removes the card, the request in Local Storage and any acceptances for it, while other requests and their acceptances stay.
9. **Auto-expiry (done).** Remove expired requests on load and every minute. A request expires when `now >= deadline` (`isExpired`, `canExpire`, `withoutExpired` in `js/requests.js`, all taking `now` as a parameter). Accepted requests expire too, and their acceptance goes with them (decided in step 11). The 60-second check redraws the board only if something actually expired. The seed has one already-expired request (r4, removed on load) and one expiring in about 10 minutes (r5). The data shape is unchanged, so `DATA_VERSION` stays 3.
   *Test:* post a request with a deadline 2 minutes away and watch it disappear.
10. **Matching with the compatibility chart and eligibility (done).** `matching.js` holds the chart (`COMPATIBLE_DONORS`, `canGiveTo`) and the pure `matchingDonors(users, request, now)`, which returns the donor objects for step 11. The board shows only a **count** ("3 matching donors"), only on the recipient's own request cards: no names, blood types, cities or contact. Seed: r1 has 2 matches, r2 and r3 have 1, r6 has none. A donor whose wait has ended must still switch "Available now" on to match. No saved-data change.
    Original description: Put the chart above in `matching.js`. For each request, list donors that are compatible, in the same city, available now and "may donate". For example, an A+ request shows O+, O−, A+ and A− donors. (Good to explain in interviews.)
    *Tests:*
    - An A+ request shows O+, O−, A+ and A− donors but not B or AB donors; an O− donor matches every request; an A+ donor does not match an O− request.
    - A **"not eligible"** donor with a matching type → not shown.
    - A **"wait"** donor → not shown; once their wait date passes → shown.
11. **Accept + reveal contact (done).** A donor accepts a request, and only the recipient who posted that request then sees the donor's contact. "Hidden" means hidden **in the interface**: there are no real accounts, so one visitor can switch (profile switcher) between their own donor and recipient profiles and sees each side as that profile would; and anyone can still read everything in dev tools (the README says so). An accepted request is saved as `{ requestId, donorId, acceptedAt }` (`acceptedAt` an ISO timestamp). The rules are in `js/acceptance.js` (`checkAccept`, `withAcceptance`, `acceptanceView`).
    - **Who can accept:** only a donor who is in `matchingDonors` for that request at the moment of the click, and not after the deadline. A donor sees an "Accept this request" button only on such cards, and it opens the shared in-page box (`calm` style, "Not now" is the default and has the focus).
    - **One donor per request.** A second accept (by the same or another donor) is refused with a message. The saved-data check refuses two acceptances for one request.
    - **Who sees what:** the recipient who posted it sees "Accepted by [name]" and that donor's contact method and value; the accepting donor sees "You accepted this request" and no contact; everyone else sees "Already accepted by a donor." The contact is only put in the page for the recipient who posted the request (never in a hidden element or attribute).
    - **Accepted requests section:** accepted requests are shown in their own "Accepted requests" section above "Open requests" (same cards and same visibility rules). It lists only the viewer's own: the requests this donor accepted, or this recipient's accepted ones. It is hidden when there are none. Requests accepted by or for somebody else stay in the open columns as "Already accepted by a donor." After an accept the page slides slowly up to that section (`js/scroll.js`) instead of jumping; the "Available now" switch and a retaken self-check redraw the board straight away.
    - **Removal:** cancelling a request (8b) or its deadline passing (9) removes the request and its acceptance, so the contact disappears. A donor can also withdraw (step 11c): the acceptance goes and the request stays, open again.
    - **Seed:** r7 (Sara, O+, Beirut) is already accepted by Rami. Fake users can't be viewed as, so the revealed state is seen through the manual test below. Saved data shape is unchanged, so `DATA_VERSION` stays 3; the new seed row appears after "Reset demo data".
    *Test:* register a donor and a recipient, post a request as the recipient, switch to the donor and accept it. Before accepting, the contact is hidden for everyone; after, switching to the recipient shows the donor's contact, and switching back to the donor does not show the recipient's contact (or any other profile's).
12. **Delete my data (done).** Removes the current user and everything linked to them, after an in-page confirmation (the shared box in `js/confirm-box.js`, not a browser popup; "Keep it" is the default). For a recipient, "everything linked" includes each request they posted (removed the same way as a cancelled request in step 8b, together with its acceptances); for a donor it includes their acceptances. It removes only the profile being viewed, not the visitor's other registered profiles. Afterwards the app switches to the visitor's most recently registered remaining profile if there is one, and otherwise shows nothing in the header (no "Viewing as" line). The "Switch profile" dropdown is updated either way.
    *Test:* delete a donor and they vanish from matches and acceptances, and their eligibility outcome and last donation date are gone from Local Storage. With two registered profiles, deleting one leaves the other, now being viewed and still in the dropdown (or hidden if it is the only one left); with one profile, deleting it empties the header.
    - *As built:* the "Delete my data" button sits in the red header and shows only while a profile is viewed. The cleanup is `deleteMyData` in `js/store.js`, using `withoutUser` and `profileAfterDelete` in `js/profiles.js` (which reuse `withoutRequest`). A donor's deletion removes their acceptances and leaves the request open again; fake seed users can't be deleted. The remembered `currentUserId` is moved to the new profile or removed. A short message follows ("Profile deleted. Now viewing [name]." or "Profile deleted."). Tests: `tests/delete-tests.js`.
13. **(Optional) Arabic + right-to-left.** A language toggle; Arabic text in `i18n.js` and `eligibility-rules.js`; `dir="rtl"` flips the layout. **Only do this if steps 1–12 are done by about Jan 5.** Otherwise skip to step 14.
    *Test:* switch to Arabic, the layout flips right-to-left, the banner, disclaimer, eligibility questions and blood bank notice are translated, and the choice is remembered after a refresh.
14. **Design pass (done).** Make the whole app look like one finished product. CSS only (plus small HTML class changes), with no new features, no frameworks and no outside font or icon downloads unless the user agrees.
    - **Colors:** a small palette (main red, neutrals, one color each for success, warning and info) defined once as CSS variables at the top of `style.css` and used everywhere. Text has enough contrast to read easily, and meaning (urgency, outcome) is never shown by color alone: there is always a text label too.
    - **Fonts:** one font family, with a clear size scale for page title, section headings, body text and small print.
    - **Spacing:** one spacing scale (e.g. 0.25 / 0.5 / 1 / 1.5 / 2 rem) used for all margins, padding and gaps.
    - **Card style:** one shared card look (background, border, rounded corners, padding) for request cards, matching donor cards, forms, the self-check, outcome screens and the demo data panel. Urgency badges and outcome labels share one badge style.
    - **Consistent look across all pages and sections:** header, board, forms, self-check, outcome screens, profile, "Viewing as" line and buttons all use the same colors, fonts, spacing and card style. Buttons have one main style and one secondary style, plus a clearly different style for destructive actions ("Delete my data", "Reset demo data").
    - **More visible disclaimer:** keep the warning box near the top (added after step 3) and make sure it appears, styled the same way, on every page and screen, including the self-check and outcome screens.
    - **Demo banner stays clearly visible:** it stays at the very top of every page, with strong contrast, and is never hidden, shrunk or toned down by the new styles.
    - **Phone-sized layouts:** everything works at about 360px wide. The board columns and cards stack, forms and buttons fill the width, buttons and toggles are easy to tap, and nothing scrolls sideways.
    - If step 13 was done, check the Arabic right-to-left layout too.
    - *As built:* CSS variables at the top of `style.css` hold every color, space, radius and font size. Header is dark charcoal with a thin red line; red is used only for main action buttons; destructive buttons ("Delete my data", "Cancel request", "Reset demo data") are outlined with their text label. One card look, one badge look, one blue focus ring on every control (white in the header). "Post a request" (`.post-button`) is a big button that presses down 3px, switched off under `prefers-reduced-motion`, as are all transitions (the slide after accepting already checked it). Only `style.css` and one class name in `index.html` changed. Text pairs were checked against WCAG AA.
    *Test:* go through every page and screen (board, registration, self-check, each outcome, profile, request form, matches, demo data panel) on a computer and in the browser's phone view at 360px width. Everything uses the same colors, fonts, spacing and card style; the demo banner and the disclaimer are clearly visible on each one; nothing overflows sideways; and no information is shown by color alone. Then check the live site on a real phone.
14a. **Visual foundation (done).** New palette (burgundy, red, blush, off-white, charcoal, green) as semantic CSS variables at the top of `style.css`; no hard-coded colors elsewhere. Inline SVG icons (`js/icons.js`, and CSS masks for lines whose text the app overwrites), no start-edge stripes, destructive buttons outlined with a trash icon, filled burgundy only for primary actions. No behavior, data or rule changes. Button labels in `js/i18n.js` replace the older ones quoted in the steps above.
14b. **Inline validation and step-by-step forms (done).** No change to the saved data or to any rule.
    - **Inline validation:** every field in registration, the self-check (also in "Retake") and the request form is checked when the visitor leaves it, and re-checked while typing once it shows a problem. The message is under the field, in red and with no icon or label before it (it says in words what is wrong), linked with `aria-describedby`, and the field gets `aria-invalid`. The rules stay in `validation.js`, `requests.js` and `eligibility.js`. Pressing Back, Close or Leave never brings up new messages.
    - **Steps** (`js/steps.js`): donor = profile basics (with contact), eligibility questions (one per screen, see 14b-2), review. Recipient = profile basics, contact, review. Request = blood type and place, deadline (with urgency), review and post. Next checks only the current step; the last button checks everything again and goes to the first problem. Focus moves to the new step's heading.
    - **Review:** shows the typed profile (the only place the visitor's own contact appears) and, for the self-check, only that all questions are answered: no answers and no outcome. (The answers have their own review inside the eligibility step, see 14b-2.)
    - **Nothing about a draft is saved.** A refresh starts at step 1. Changing the role from donor to recipient forgets the answers at once. "Close registration form" keeps the step and values until a refresh; "Close without saving" (Retake) is unchanged.
    - **Posting a request:** a recipient sees a big "Post blood request" button that opens the steps in the same place. After registering, the focus goes to the "Register" heading. "Leave without posting" asks first if something was filled in. Viewing another profile closes the form and clears the draft, so it can't be posted as the wrong person.
    - **Tests:** `tests/steps-tests.js`, `tests/inline-validation-tests.js` and `tests/form-flow-tests.js` (the last two use the real forms from `index.html` with a pretend save, see `tests/form-fixture.js`).
    *Test:* `tests.html` passes. Register a donor and a recipient step by step, go back and see the values kept, leave a field empty and see its message, post a request, and leave one halfway.
14b-2. **One self-check question per screen (done).** No change to a rule, an outcome, the saved data or the question text.
    - **Same steps as 14b:** `checkSteps()` in `js/steps.js` makes one screen per question from the rules file, then "Check your answers". For a donor they are together step 2 of 3 (`group`); "Retake" has only these screens.
    - **Counting:** "question N of M", where M is the number of questions in the rules file. No question is skipped, also not after "Under 18". "In which month?" is on its question's screen and not counted.
    - **Next** looks switched off (`aria-disabled`) until the question is answered, month included. Pressing it anyway shows the message. The last donation date is optional, so there only a wrong date stops it.
    - **Check your answers:** lists every answer (no result, no advice), each with an Edit button that comes straight back. The text is removed from the page on leaving the screen, and nothing is saved.
    - The blood bank notice is on every question and on the answers' review. "Close without saving" is on every retake screen.
    - **Tests:** `tests/self-check-flow-tests.js`, and the question tests in `tests/steps-tests.js`.
14c. **Motion details and dark mode, milestone 1 (done).** No change to the saved data or to any eligibility rule.
    - **Dark mode:** a second set of values for the color variables (`[data-theme="dark"]` in `style.css`). Text is at least 4.5:1, borders of controls and buttons at least 3:1. Main buttons use the red, because burgundy is only 1.8:1 on a dark card. The first load follows `prefers-color-scheme`; the header switch saves a choice. The live page changes at once; for 1 second a click-through copy of the old page lies on top and an ink blot (`js/ink.js`) eats it away. The holes are cut with `clip-path: path()`, written again in every frame: one clip for the blob and one for the droplets, because overlapping holes in one clip would cancel out. An SVG mask was used before, but it did not move on an iPhone. View Transitions were not used, because Edge sends clicks to the page root while one runs. If the page changes meanwhile, the copy is refreshed in the next frame and the ink carries on. Other animations are skipped while it runs (`mayAnimate` in `js/motion.js`). Without `clip-path: path()` support the content fades in; under reduced motion the change is instant.
    - **The ink's page copy is only a picture** (`cleanCopy` in `js/ink.js`): no `id`, `name`, `for` or `aria-labelledby/describedby/controls`, and nothing typed, ticked or chosen in a form, no review values and no donor contact. So `style.css` must use classes, never ids. Tests: "Ink copy" in `tests/ink-tests.js`.
    - **"Available now" switch:** a `role="switch"` button. It is now shown but disabled (`aria-disabled`, with the reason) for a donor who must wait, must ask a blood bank or has not taken the self-check; a "not eligible" donor still doesn't see the section. The rules are `switchState` and `pressSwitch` in `js/eligibility.js`.
    - **Hold to confirm:** 1 second with the mouse, a finger, Enter or Space. Letting go early changes nothing. Under reduced motion a 3, 2, 1 countdown replaces the filling bar. A click with no press before it (screen readers, voice control) confirms at once, because they often can't hold.
    - The slide after accepting: see 14c-3.
    - **Tests:** `tests/theme-tests.js`, `tests/ink-tests.js`, `tests/hold-tests.js` and the switch tests in `tests/availability-tests.js`.
14c-2. **Motion details, milestone 2 (done).** No change to the saved data, the rules or any label.
    - **Order:** save, draw the final page, move the focus, then animate on top. New animations ask `canAnimate()` first. Their durations are in the Timing block (14c-3).
    - **Delete collapse** (`js/ghost.js`): for "Cancel request", "Delete my data" and "Dismiss notice", not for expiry or reset. A ghost is `aria-hidden` and inert, and is built only from a list of public lines, so it never holds a name or a contact. A notice's ghost is an empty box.
    - **Success** (`js/tick.js`): registered, posted, accepted and deleted get a drawn checkmark and a small pulse of the message line.
    - **Expand in place** (`js/expand.js`): `#request-shell` holds the button and the steps. An empty frame grows from the button and turns from red into the card colour; the content fades in after that, so no colour lies over it. Registration does not do this, because its button stays visible as "Close registration form".
    - **Headline** (`js/decode.js`): the real text stays in the `h1`; the scramble is an `aria-hidden` layer. Any click ends it.
    - **Tests:** `tests/ghost-tests.js`, `tests/tick-tests.js`, `tests/expand-tests.js` and `tests/decode-tests.js`.
14c-3. **Plain errors, no unwanted scrolling, slower animations (done).** No change to the saved data or the rules.
    - **The page never scrolls by itself**, except: to a new request after posting, to "Accepted requests" after accepting, and to a step heading or the first wrong field when it is off-screen (only as far as needed). The list is `SCROLLS` in `js/scroll.js`.
    - **Focus** always moves with `focusQuietly`, never with a plain `focus()`. Redraws that change something above the visitor go through `keepInPlace` or `keepSection`. `overflow-anchor` is off, so every browser behaves the same.
    - **After registering** the visitor stays at "Register"; a donor's message says the result is above. A posted request also shows its message on the new card for 6 seconds.
    - **Durations** are CSS variables in the "Timing" block at the top of `style.css`; scripts read them with `duration()`. Button feedback stays at 100 ms. The ink and hold to confirm keep their own constants.
    - **Button states:** every control has hover, press, focus ring and transition. Hover rules go inside `@media (hover: hover)`, and every `:active` rule also has `.is-pressed` (`js/press.js`). Something that looks switched off doesn't react.
    - **A refused accept** shows its message where the visitor pressed (`showRefusal` in `js/board.js`).
    - **Switches** take 200 ms (`--time-switch`). Both edges of the knob must keep the same timing, or spamming stretches it into a blob. The stretch is one replaceable animation in `js/switch.js`.
    - **The theme switch ignores presses while the ink runs** (`pressTheme` in `js/theme.js`), on every device. A timer in `js/ink.js` ends an ink that can't finish, so the lock never gets stuck.
    - **Tests:** `tests/scroll-tests.js`, `tests/press-tests.js`, `tests/switch-tests.js` and the lock tests in `tests/theme-tests.js`.
14c-4. **Contact box, and every popup animates in and out (done).** No change to the saved data or the rules.
    - **Contact box** (`createContactBox` in `js/board.js`): icon, "Email" or "Phone", the value and a Copy button (only where the browser has clipboard access). No `mailto:` or `tel:` link, and the value is in no attribute.
    - **Order:** the final state comes first. What goes is gone at once, and only a picture folds: `aria-hidden`, inert, and never with a name, a contact or anything typed.
    - **Boxes, notices, messages and extra fields** use `js/fold.js`. **Forms** use `js/expand.js`: request and retake shrink into their button; registration rolls up below its own. Whatever closes takes up space that shrinks to nothing, so it never covers what is below: never use an overlay for this.
    - **No animation** off the screen, under reduced motion, while the ink runs, or for a message above what the visitor is looking at. Expiry and reset still don't fold cards or notices.
    - **Tests:** `tests/fold-tests.js`, "Collapse" in `tests/expand-tests.js` and "Contact box" in `tests/accept-tests.js`.
14d. **Own blood type by default in the request form (done).** No change to the matching rules or the saved data.
    - The blood type is the recipient's own and locked (`disabled`, because a list can't be read-only in HTML). The checkbox "This request is for someone else" unlocks it; unticking puts the own type back.
    - **Never saved:** whether a request is for someone else. The form never asks who it is for.
    - The rules are `requestBloodType` and `hasDraft` in `js/requests.js`. The own type alone doesn't count as filled in for "Leave without posting"; the ticked box does.
    - Closing the form or viewing another profile resets it. A locked field keeps full-strength text (at least 4.5:1), a dashed edge and a padlock.
    - **Tests:** "Own type" and "For someone else" in `tests/form-flow-tests.js`, "Blood type" and "Draft" in `tests/request-tests.js`.
15. **Try-to-break-it testing pass.** Deliberately try to break everything and fix what breaks:
    - empty and invalid fields in every form, including the self-check (unanswered questions, future dates)
    - expired requests (deadline passes while the page is open, and while it's closed)
    - refreshing mid-action, including halfway through the self-check (no answers should be saved)
    - deleted data (delete a donor who accepted a request, or a recipient with open requests)
    - a donor whose wait date passes while the page is open
    - "Reset demo data" after all of the above
    - phone width (browser dev tools, then a real phone)
    *Test:* every item on the list works or shows a clear message, with no errors in the browser console.
16. **Polish + README.** Small fixes left over from the design pass, keyboard and screen-reader basics, and a README with screenshots, the compatibility chart, how the eligibility self-check works (with the MoPH source and the privacy design), the privacy note and the live link.
    *Test:* it works well on a phone, and the README explains the project to a recruiter.

## Step 11b: cancel notices (done)

A donor who accepted a request is told in the page when it is cancelled. Built after step 12.

- **In-page banner, never a browser popup** (`js/notice-banner.js`, drawn at the top of the page for the donor being viewed). It shows on load and when switching to that donor profile, e.g. "Request cancelled: Dana Demo cancelled the request for B+ blood at Cedar Demo Hospital, Beirut. Thank you for offering to help." Each notice has its own "Got it" button.
- **Only the donor who had accepted that request** is notified. Nobody else.
- **Two shapes of notice** (saved in `notices`, see the data model): a full one when the recipient presses "Cancel request", and a generic one ("A request you accepted was cancelled. Thank you for offering to help.", with no name, hospital, blood type or city) when a recipient uses "Delete my data" and had accepted requests. These two notices never hold contact details or a reason.
- **Expiry never notifies.** A request reaching its deadline just disappears.
- **A notice is cleared** by "Got it", by the donor's "Delete my data", by "Reset demo data", and automatically after 7 days (`withoutOldNotices(data, now)` in `js/notices.js`, which takes `now` like request expiry; it runs on load and in the 60-second check). A donor who never returns therefore never leaves a recipient's name in storage for more than 7 days.
- **When a recipient deletes their profile**, any full notice that names them (matched by their made-up name) is turned into a generic one in the same step, so their name does not stay behind. If two recipients share a name, both lose their detail, which is the safe direction.
- **Data version 4.** Saved version 3 data is upgraded, not reseeded: it keeps its profiles, requests and acceptances and gets `notices: []` (`upgradeSavedData` in `js/data-check.js`). `data-check.js` checks each notice field by field and requires it to point at an existing donor.
- **Files:** `js/notices.js` (pure rules), `js/notice-banner.js` (drawing), `store.js` (`cancelRequest`, `deleteMyData`, `dismissNotice`, `removeOldNotices`), `js/profiles.js` (`withoutUser`), tests in `tests/notice-tests.js`.

## Step 11c: withdrawing an acceptance (done)

- **Who and when:** only the donor who accepted, and only before the deadline. They can accept again later if they still match.
- **The box:** the shared in-page box with a fixed list of reasons (`WITHDRAW_REASONS` in `js/acceptance.js`). Nothing happens until one is chosen, and the code checks it against the list again. A normal click, no hold.
- **After it:** the acceptance is removed, the request is open again with the same deadline, and the recipient no longer sees the contact.
- **The notice:** the recipient gets a `withdrawn` notice with the blood type, hospital, city and reason, and never the donor's name or contact. Fake recipients get none, because nobody can view as one.
- **It is cleared** by "Dismiss notice", after 7 days, when either person deletes their data, and by "Reset demo data". Expiry and deleting a profile never create one.
- **Data version 5.** Version 3 and 4 data is upgraded and keeps everything.
- **Tests:** `tests/withdraw-tests.js`.

## Later (not planned yet)

- A guided demo flow, so a visitor can see the revealed contact without registering two profiles by hand.

Rough timing: days 1–2 steps 1–4, days 3–5 steps 5–7, days 6–8 steps 8–10, day 9 steps 11–12, days 10–11 step 13 (if on schedule), day 12 step 14 (design pass), day 13 step 15 (testing pass), day 14 step 16. If step 13 is skipped, the design pass can use days 10–11 instead.

## Status and next steps

Done through step 14d, and step 11c. Still open, in this order:

1. **Step 15:** try-to-break-it testing, with one `/ultrareview` run.
2. **Step 16:** README with screenshots, the compatibility chart, the live link and a recruiter-friendly intro; and a 60 to 90 second demo video.
3. **Step 13 (Arabic)** is skipped for now and mentioned in the README as planned.
