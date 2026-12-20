---
version: 1
slug: "src-app"
primary_target: "src/app"
related_targets: []
---

---
version: 1
slug: "src-app"
primary_target: "src/app"
related_targets: []
---

# Surface brief: Repa web app (all screens)

Scope: the whole authenticated app and auth pages: shell, home, attendance (weeks list, week editor), review (list, week), seasons, users, sign-in/reset.
Mode: Operate.
Audience: Slovak vocational-school students (phones and laptops, mixed scenes) and school admins.
Job: students record and submit a week of entries (class abbreviation, what they did, minutes; no days, entries belong to the week); admins see who submitted and approve or send back.
Constraints: keep name "Repa" and the R mark, current layout and flows (sidebar, pages), light and dark themes following the device; WCAG 2.1 AA; must not feel like cold corporate SaaS or a bureaucratic official form.
Open decisions: Slovak copy (later task).

## Direction contract

THESIS: A week in Repa reads like the classroom timetable without its day columns: one list of entries, every class abbreviation owning one colour, the week shown as a single band of those colours sized by minutes. It refuses the grey-panel SaaS dashboard with one blue accent and the ruled official form.

OWN-WORLD: Blackboard green rail and dark sidebar; a pale chalk-grey timetable ground; timetable-yellow as the one action and brand colour (the R mark sits on yellow). Subjects get stable colour blocks from one fixed eight-hue print palette (yellow, sky, coral, mint, lilac, orange, teal, pink) with dark ink text. Figtree in heavy weights for day heads and subject codes, regular for text; tabular figures. Rounded 8-10px blocks, flat, no gradients; status as small solid tags in fixed state colours.

STORY: A student opens Repa, sees this week as a colour band with its total, types an entry into the composer (class, what they did, minutes or a one-tap lesson length), presses Enter, watches the band grow a segment, repeats, submits. An admin opens the same band and entry list, approves or sends it back.

FIRST VIEWPORT: Green sidebar with the yellow R; page title with week, dates and status; the week band with its total and per-class legend; entry rows led by coloured class tiles; the composer as the next line; Save and Submit in a sticky bar. On phones the same order in one column, with a green top bar.

FORM: Class timetable (rozvrh hodín), grounded list position 1 (user chose the IMPECCABLE'S PICK card over the assigned position 3). seed:406779d2729b6ac8

FINISH: "unreviewed and undocumented is unfinished; this build ends with the finish review, the verdict, DESIGN.md, and every shipping raster carrying its provenance"
