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

## Privacy

- Everything is stored in your own browser (localStorage). There is no server.
- The self-check answers are never saved. Only the outcome, its wait-until date and your last donation date are kept, with no reason. One exception: if you must wait and an "ask a blood bank" rule also applied, that fact is saved (not which rule), so you are still told to ask after the wait.
- The reason for a result is shown once, right after the check, and is not saved.
- A wait-until date can still hint at roughly when something happened.
- "Hidden" means hidden in the interface, not encrypted: anyone using this browser can read the stored data. This is a demo, not a secure system.

## Run it locally

```
python -m http.server 8080
```

Then open http://localhost:8080. Automatic tests are at http://localhost:8080/tests.html.
