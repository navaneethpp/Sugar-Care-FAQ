# SugarCARE Help Desk

A simple website for callers and front-desk staff. When a patient calls with a question, open the site, pick a section on the left (or type in the search box), tap the question, and read out the answer.

## What is in this folder

| File | What it is | Do you edit it? |
|---|---|---|
| `data/faq.json` | All 39 questions and answers (Malayalam + English), the left-menu sections | **Yes** — to change or add questions |
| `data/clinics.json` | Clinic addresses, doctors, timings, phone numbers, map links, how to reach | **Yes** — when timings or doctors change |
| `data/lab-tests.json` | Lab tests, price at each clinic, fasting rule, in-house or outside lab | **Yes** — when prices change |
| `index.html`, `style.css`, `app.js` | The website itself | No |
| `vercel.json` | Settings for Vercel (keeps the site out of Google, always loads fresh data) | No |

## How to edit (no coding needed)

1. Open the `.json` file in any text editor (Notepad, VS Code, or GitHub's edit button).
2. Change only the text **inside the quotes**. Keep every comma `,`, quote `"` and bracket `{ } [ ]`.
3. A new line inside an answer is written as `\n`. A line that starts with `- ` shows as a bullet point.
4. Save and upload. The site shows the change on the next page load.

If you make a typing mistake, the site does not break silently: it shows **which file and which line** has the problem. Fix that line (usually a missing comma) and upload again.

### Add a question

Copy one whole question block in `data/faq.json` (from `{` to `},`), paste it below, and change:

- `"id"`: a new number, e.g. `"q40"` (never reuse an id)
- `"depts"`: which sections show it, e.g. `["lab"]` or `["lab", "fasting"]` (ids are in `"departments"` at the top)
- `"status"`: `"green"` = read out as written · `"amber"` = general answer, not yet signed off · `"red"` = health question, don't advise, book a coordinator call-back
- `"q_ml"`, `"q_en"`: the question · `"a_ml"`, `"a_en"`: the answer
- `"keywords"`: words callers type, in Manglish too (e.g. `rate ethra, fees, charge`) — this is what makes search find it
- `"note"`: an optional tip for staff (not read to the patient)

### Section icons

Each section in `"departments"` (top of `data/faq.json`) has an `"icon"`. It is an [Ionicons](https://ionic.io/ionicons) name. These names work now:
`location-outline`, `flask-outline`, `restaurant-outline`, `business-outline`, `time-outline`, `cash-outline`, `water-outline`, `bag-handle-outline`, `nutrition-outline`, `warning-outline`, `call-outline`, `home-outline`, `map-outline`, `train-outline`, `car-outline`, `checkmark-outline`, `alert-outline`, `help-outline`.
Any other name shows as plain text. To use a new icon, a developer must add it to the icon list at the top of `index.html`.

### Add or change a lab price

In `data/lab-tests.json`, find the test and add the clinic inside `"prices"`:

```json
"prices": {
  "padinjarangadi": { "price": 360, "where": "In-house" },
  "kondotty": { "price": 400, "where": "In-house", "time": "1 day" }
}
```

Clinic ids: `padinjarangadi`, `edappal`, `chemmad`, `areekode`, `kondotty`, `punnayurkulam`, `tirur`, `kozhikode`.
`"where"` is `"In-house"` or `"Outside lab"`. `"time"` (result time) and `"note"` are optional.
`"fasting"` is `"yes"` (8–10 h), `"after_food"` (2 h after food), `"no"`, or `""` (not set).

If a clinic has no price for a test, the site shows the **DM Pro default price marked "not confirmed"**, so callers know to check with the clinic.

## Data still to confirm (as of 10 Dec 2026)

- **Lab prices:** only Padinjarangadi (34 common tests), Chemmad and Areekode have their own price lists. Edappal, Kondotty, Punnayurkulam, Tirur and Kozhikode show DM Pro defaults marked "not confirmed".
- **Chemmad:** TSH, sodium, potassium and IgE have two prices (in-house list vs outside-lab board). The site shows the in-house price with a warning.
- **Fasting rules:** set only for the tests in FAQ Q18 (Dr. Rakesh to confirm the full list). Other tests say "Fasting: not set — ask lab".
- **How to reach:** written only for Kozhikode and Tirur, marked "Draft — clinic staff to confirm". Other clinics say "Not added yet".
- **Kozhikode area name:** the clinic sheet says Thiruthiyad; an older FAQ said Thiruvannur.
- **Q18 (fasting) and Q30–Q36 (food)** are waiting for Dr. Rakesh / dietitian sign-off.
- The Malayalam text should be read once by a native reader.

## Check it on your own computer

Double-clicking `index.html` will not work (browsers block the data files). In this folder run:

```
python3 -m http.server 8000
```

then open http://localhost:8000

## Put it online (Vercel, free plan)

- **With GitHub (best for editing later):** put this folder in a GitHub repository → Vercel → Add New Project → import the repo → Deploy (no build settings needed). After that, every edit you save on GitHub goes live in about a minute.
- **Without GitHub:** install the Vercel CLI and run `vercel --prod` inside this folder.

**Privacy:** the site holds no patient data, but it does show clinic staff phone numbers and internal price notes. Anyone with the link can open it (the free plan can't password-protect the main link), and search engines are told not to list it. Share the link only inside the team.
