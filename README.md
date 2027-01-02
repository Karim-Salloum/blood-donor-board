# Blood Donor Matching Board

A portfolio demo that runs entirely in your browser, with **fake data only**. Do not enter any personal information.

It does not replace a hospital or blood bank. In an emergency, contact them directly.

## Eligibility self-check

A simplified self-check, not the official questionnaire and not medical advice. This is only a self-check. The final decision belongs to the blood bank.

**Source:** Lebanese Committee of Blood Transfusion (LCBT), Ministry of Public Health, [*Criteria for Blood Donors*](https://www.moph.gov.lb/userfiles/files/Quality%26Safety/BloodTransfusion/DonorCriteriaEn%5B4%5D%5B3%5D.pdf), LCBT-COLL 001, October 2015, version 1.

| Rule | Status |
|---|---|
| Age 18 to 60 | Verified in the criteria PDF on 2026-12-16 (the MoPH brochure says 18–65) |
| 12 months after tattoo, piercing or acupuncture | Verified in the criteria PDF on 2026-12-16 |
| 12 months after major surgery, blood transfusion, or pregnancy/delivery | Verified in the criteria PDF on 2026-12-16 |
| Weight at least 50 kg | Verified against the MoPH donor brochure on 2026-12-11 |
| 8 weeks between whole blood donations | Verified against the 2015 criteria on 2026-12-11 |
| Long-term condition, regular medication or previously advised not to donate: "possibly eligible, must ask a blood bank" | A general approach, not a specific rule from the source |
| Over 60: "possibly eligible", at a physician's discretion | From the 2015 criteria |

All rules and question text are in `js/eligibility-rules.js`.

## Forms

Registering and posting a request are split into three short steps, with a progress bar, a Back button that keeps what was typed, and a review before anything is saved. Each field is checked when you leave it, and its message disappears as soon as it is fixed. Everything works with the keyboard only.

| Form | Step 1 | Step 2 | Step 3 |
|---|---|---|---|
| Donor | Profile basics and contact | Eligibility questions, one per screen, then a check of the answers | Review |
| Recipient | Profile basics | Contact | Review |
| Blood request | Blood type and place | Deadline and urgency | Review and post |

A blood request uses your profile's blood type, and the field is locked. Tick "This request is for someone else" to choose another type. Only the blood type is saved with the request, not whether it was for someone else.

## Look and accessibility

- Light and dark theme. The first visit follows your device; the switch in the header changes it. While the ink of a change is still spreading, the switch ignores further presses.
- "Delete my data", "Cancel this request" and "Reset demo data" must be held for one second, with the mouse, a finger, Enter or Space, so they can't be pressed by accident. Assistive tools that can only send a click confirm at once.
- If your device asks for reduced motion, animations are off and the hold shows a countdown instead.
- Short animations show what happened: a deleted card folds away, a checkmark draws itself, and the "Post blood request" button grows into its form and back. Question boxes, notices, messages and extra fields unfold and fold too. Data is always saved or deleted first; nothing waits for an animation.
- The page never scrolls by itself, except to show your new request, a request you just accepted, or a step heading or wrong field that is off the screen.

## Privacy

- Everything is stored in your own browser (localStorage). There is no server.
- The self-check answers are never saved. Only the outcome, its wait-until date and your last donation date are kept, with no reason. One exception: if you must wait and an "ask a blood bank" rule also applied, that fact is saved (not which rule), so you are still told to ask after the wait.
- A half-filled form is never saved: a refresh starts it again. You can check your self-check answers on their own screen; they are removed from the page when you leave it, and the final review says only that the questions are answered. No answer is ever saved, and changing from donor to recipient forgets the answers at once.
- The reason for a result is shown once, right after the check, and is not saved.
- A wait-until date can still hint at roughly when something happened. Waits for a tattoo, piercing, surgery, transfusion or birth end on the 1st of a month, while a wait after a donation ends 8 weeks after the saved last donation date. So someone reading the stored data can often tell which kind of wait it is, and the month of the event. Exact dates are kept so donors are not told to wait longer than needed.
- Browsers keep each website address in one shared storage area. This demo is published under `karim-salloum.github.io`, so any other project published under that same address could read or change its stored data. All of it is fake, but the demo does not protect it from such a page.
- The contact is forced to be fake (phone numbers starting `00000`, emails ending `@example.com`), but the name box accepts any letters, so a visitor could still type a real name. The label and the notice ask you not to; the app cannot check. Nothing you type leaves your browser.
- A donor's contact is shown only to the recipient who posted the request, and only after that donor accepts it. Apart from that, contact is never shown to anyone else; the visitor's own typed value appears only on the review step, before saving, and is removed from the page when they leave that step. When you switch the theme, a picture of the old page lies on top for up to one second. Form fields, reviews and any donor contact are blank in it, so they can seem to disappear for a moment. The page is never given the contact for anyone else, but it is still only "hidden in the interface": the saved data in your browser holds every contact. Accepting also stores that the donor accepted that request. It is removed when the request is cancelled or reaches its deadline, or when the donor withdraws. The recipient then no longer sees the contact.
- "Delete my data" (in the red header, after an in-page question) removes the profile you are viewing and everything linked to it: your requests, the acceptances on them, the requests you accepted as a donor (those requests stay open), your eligibility outcome and last donation date, and every withdrawal notice you caused or received. It leaves your other profiles alone. Nothing of the deleted profile, including the remembered "viewing as" id, stays in this browser's saved data.
- When something closes or is deleted, a picture of it folds away for less than half a second. The picture never holds a name, a contact or anything typed.
- The Copy button puts the donor's contact on your device's clipboard, only when you press it. The app can't remove it from there.
- If a recipient cancels a request that a donor had accepted, that donor gets an in-page notice the next time they view their profile. It holds the recipient's made-up name, the blood type, hospital and city, and never a contact or a reason. If the recipient deletes their profile instead, the donor gets a generic notice with no name or details. A notice is removed when the donor presses "Dismiss notice", when the donor deletes their profile, on "Reset demo data", and automatically after 7 days. So a made-up name can stay in this browser's saved data for up to 7 days after a cancel, until the donor dismisses it. A recipient's name is also removed from notices when they use "Delete my data".
- If a donor withdraws after accepting, they choose a reason from a short fixed list (no free text, nothing about health). The reason is saved in one place only: the recipient's temporary notice, with the blood type, hospital and city. The notice never holds the donor's name or contact. It does hold the donor's internal id, so that it can be removed when they delete their data, which means someone reading the stored data could work out who withdrew. The notice is removed when the recipient presses "Dismiss notice", when either person deletes their profile, on "Reset demo data", and automatically after 7 days. Withdrawing from one of the demo's own fake requests creates no notice.
- Your light or dark theme is saved in this browser as `bloodDonorBoard.theme`. It is a preference, not personal data, so "Delete my data" and "Reset demo data" do not clear it.
- "Hidden" means hidden in the interface, not encrypted: anyone using this browser can read the stored data. This is a demo, not a secure system.
- When the page loads, saved data is checked field by field (allowed roles, blood types, cities, outcomes and so on, with no extra fields). If it was damaged or edited by hand, the original fake data is restored. The page also sets a Content-Security-Policy so only this site's own files can load or run.

## Run it locally

```
python tools/serve.py
```

Then open http://localhost:8080. Automatic tests are at http://localhost:8080/tests.html.

After changing a script or `style.css`, run `python tools/stamp.py`. It writes a short code for each file into `index.html`, so a browser never mixes old and new files. A test fails if this was forgotten.
