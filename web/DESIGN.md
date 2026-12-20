---
name: Repa
description: Weekly attendance records for a vocational school, drawn as the class timetable on the classroom wall.
colors:
  chalk-ground: "#eceee8"
  paper: "#ffffff"
  paper-muted: "#f4f5f1"
  ink: "#17211c"
  ink-muted: "#55605a"
  rule: "#d8dcd3"
  rule-strong: "#b4bbb0"
  blackboard: "#24433a"
  blackboard-raised: "#2f5348"
  chalk-on-board: "#eef4f0"
  chalk-on-board-muted: "#b2c7bc"
  timetable-yellow: "#f2c14e"
  timetable-yellow-deep: "#e8b02f"
  timetable-yellow-edge: "#c99a2a"
  ink-on-yellow: "#1d1a10"
  chalk-green: "#1d6a4f"
  danger-red: "#b4321f"
  danger-red-deep: "#93281a"
  danger-wash: "#fdecea"
  success-green: "#2a7a4b"
  success-wash: "#e2f2e7"
  info-blue: "#2c5d9e"
  info-wash: "#e3ecf8"
  warning-rust: "#a8461f"
  warning-wash: "#fdebe2"
  subject-ink: "#17211c"
  subject-yellow: "#e6d96c"
  subject-sky: "#93bde9"
  subject-coral: "#f2a08f"
  subject-mint: "#9fd4ab"
  subject-lilac: "#c7aeea"
  subject-orange: "#f5ad6b"
  subject-teal: "#85cfc5"
  subject-pink: "#efa9cb"
typography:
  headline:
    fontFamily: "Figtree, system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif"
    fontSize: "1.625rem"
    fontWeight: 800
    lineHeight: 1.2
    letterSpacing: "-0.025em"
  subject:
    fontFamily: "Figtree, system-ui, sans-serif"
    fontSize: "1.0625rem"
    fontWeight: 800
    letterSpacing: "0.01em"
  body:
    fontFamily: "Figtree, system-ui, sans-serif"
    fontSize: "1rem"
    fontWeight: 400
    lineHeight: 1.5
  body-sm:
    fontFamily: "Figtree, system-ui, sans-serif"
    fontSize: "0.9375rem"
    fontWeight: 400
    lineHeight: 1.5
  label:
    fontFamily: "Figtree, system-ui, sans-serif"
    fontSize: "0.875rem"
    fontWeight: 600
  figures:
    fontFamily: "Figtree, system-ui, sans-serif"
    fontSize: "0.8125rem"
    fontWeight: 700
    fontFeature: "'tnum' 1"
rounded:
  sm: "0.375rem"
  md: "0.5rem"
  lg: "0.75rem"
  pill: "999px"
spacing:
  "1": "0.25rem"
  "2": "0.5rem"
  "3": "0.75rem"
  "4": "1rem"
  "5": "1.25rem"
  "6": "1.5rem"
  "8": "2rem"
components:
  button-primary:
    backgroundColor: "{colors.timetable-yellow}"
    textColor: "{colors.ink-on-yellow}"
    rounded: "{rounded.md}"
    padding: "0 1rem"
    height: "2.5rem"
  button-primary-hover:
    backgroundColor: "{colors.timetable-yellow-deep}"
  button-secondary:
    backgroundColor: "{colors.paper}"
    textColor: "{colors.ink}"
    rounded: "{rounded.md}"
    height: "2.5rem"
  button-danger:
    backgroundColor: "{colors.danger-red}"
    textColor: "{colors.paper}"
    rounded: "{rounded.md}"
    height: "2.5rem"
  button-ghost:
    textColor: "{colors.ink-muted}"
    rounded: "{rounded.md}"
    padding: "0 0.5rem"
    height: "2rem"
  field-input:
    backgroundColor: "{colors.paper}"
    textColor: "{colors.ink}"
    rounded: "{rounded.md}"
    padding: "0 0.75rem"
    height: "2.75rem"
  chip:
    backgroundColor: "{colors.paper}"
    textColor: "{colors.ink-muted}"
    rounded: "{rounded.pill}"
    height: "2rem"
  chip-pressed:
    backgroundColor: "{colors.blackboard}"
    textColor: "{colors.chalk-on-board}"
  nav-link-active:
    backgroundColor: "{colors.blackboard-raised}"
    textColor: "{colors.chalk-on-board}"
    rounded: "{rounded.md}"
    height: "2.5rem"
  logo:
    backgroundColor: "{colors.timetable-yellow}"
    textColor: "{colors.blackboard}"
    rounded: "{rounded.sm}"
    size: "1.875rem"
  subject-tag:
    textColor: "{colors.subject-ink}"
    typography: "{typography.figures}"
    rounded: "{rounded.sm}"
    height: "1.5rem"
  entry-row:
    backgroundColor: "{colors.paper}"
    rounded: "{rounded.md}"
    height: "3.5rem"
  entry-row-code:
    textColor: "{colors.subject-ink}"
    typography: "{typography.subject}"
    width: "4.75rem"
  week-band:
    rounded: "{rounded.md}"
    height: "3rem"
---

# Design System: Repa

## Overview

**Creative North Star: "The Class Timetable"**

A week in Repa reads like the timetable on the classroom wall, without its day columns: a week is one list of entries (class abbreviation, what was done, minutes), and every class abbreviation owns one colour. The week shows as a single band of those colours, each segment as wide as its share of the week's minutes, above the entries themselves. Students fill the band entry by entry and submit; admins open the same band and list to approve or send back. The frame around it is the blackboard: a deep green rail with chalk-coloured text, and the R mark on timetable yellow.

The system is flat and printed rather than glassy. Colour carries meaning (one action colour, one colour per subject, fixed state colours), never decoration. It refuses the grey-panel SaaS dashboard with a single blue accent, and it refuses the ruled bureaucratic form. Light and dark themes follow the device; dark mode is the timetable pinned on the blackboard itself.

All text pairs meet WCAG 2.1 AA (4.5:1). Interface copy is English today with Slovak planned, so labels must tolerate longer words.

**Key Characteristics:**
- Blackboard-green shell, chalk-grey ground, white paper panels.
- Timetable yellow is the one action and brand colour.
- Subjects are colours from one fixed eight-hue palette, hashed from the abbreviation.
- The week band shows time as width: each entry's share of the week.
- Figtree: heavy (800) for subject codes, totals and titles; regular for text; tabular figures for numbers.

## Colors

A chalk-and-blackboard neutral set, one warm yellow for action, a soft print palette for subjects, and conventional state colours. CSS custom properties in `src/styles.css` are the source; every colour has a light and a `prefers-color-scheme: dark` value.

### Primary
- **Timetable Yellow** (#f2c14e, `--color-accent`): primary buttons, the R mark, the active nav icon, text selection (`--color-accent-soft`). Hover deepens to #e8b02f; the button edge is #c99a2a. Text on it is Ink on Yellow (#1d1a10).
- **Chalk Green** (#1d6a4f, `--color-link`; dark #84d3b0): links, text-level actions, input focus border, the focus ring (`--color-focus-ring`), checkbox and caret accent.

### Neutral
- **Blackboard** (#24433a, `--color-shell`): sidebar, phone top bar, auth page backdrop, pressed chips, the accent badge. **Blackboard Raised** (#2f5348) for hover and active nav. Text on it is **Chalk on Board** (#eef4f0) or muted (#b2c7bc).
- **Chalk Ground** (#eceee8, `--color-bg`): the page behind panels.
- **Paper** (#ffffff, `--color-surface`) and **Paper Muted** (#f4f5f1): panels, inputs, the composer, hover rows.
- **Ink** (#17211c) and **Ink Muted** (#55605a): body and secondary text.
- **Rule** (#d8dcd3) and **Rule Strong** (#b4bbb0): hairlines, input borders, dashed add slots.

### States
- **Danger Red** (#b4321f) with wash #fdecea: errors, destructive buttons, entries that need fixing.
- **Success Green** (#2a7a4b) with wash #e2f2e7: approved, success alerts and toasts.
- **Info Blue** (#2c5d9e) with wash #e3ecf8: the submitted / waiting status tag only.
- **Warning Rust** (#a8461f) with wash #fdebe2: returned weeks, unsaved changes.

### Subject palette
Eight print hues (`--subject-0` to `--subject-7`): yellow #e6d96c, sky #93bde9, coral #f2a08f, mint #9fd4ab, lilac #c7aeea, orange #f5ad6b, teal #85cfc5, pink #efa9cb. Every hue carries **Subject Ink** (#17211c) text, in both themes. A `.subject-N` class sets `--subject`; components read `var(--subject, var(--color-surface-muted))`.

### Named Rules
**The One Yellow Rule.** Timetable yellow means "do this" or "this is Repa": the primary action, the R mark, selection. It is never a subject colour, a status, or a decorative fill.

**The Hashed Subject Rule.** A subject's colour always comes from `subjectClass()` in `core/attendance/subject-color.ts` (a stable hash of the trimmed, upper-cased abbreviation into eight slots). The same abbreviation is the same colour on every screen, for every student; never pick a subject colour by hand or by list position.

## Typography

**Font:** Figtree, self-hosted variable (300-900) from `public/fonts` (latin and latin-ext subsets, so Slovak diacritics render), falling back to `system-ui`. One family; hierarchy comes from weight, not from a second face.

### Hierarchy
- **Headline** (800, 1.625rem / 1.2, -0.025em; 1.3125rem under 40rem): page titles. Auth card titles use 800 at 1.5rem.
- **Subject** (800, 1.0625rem, 0.01em): the abbreviation in an entry's class tile. Subject tags use 800 at 0.8125rem.
- **Body** (400, 1rem / 1.5): default text. **Body small** (0.9375rem) for buttons, table cells, subtitles, alerts.
- **Label** (600, 0.875rem): field labels, chips, back link. Hints and errors at 0.8125rem.
- **Figures** (700, 0.8125rem, tabular): minutes, totals, counts. `td`, `.num` and `.chip__count` are tabular by default.

**The Tabular Rule.** Any number that sits next to another number (minutes, totals, counts, dates in tables) uses tabular figures.

## Layout

- **Shell:** fixed blackboard sidebar (15rem) plus a sticky 3.5rem top bar on a translucent ground. At 48rem and below the sidebar becomes an off-canvas drawer and the top bar itself turns blackboard green with the R mark.
- **Pages:** `.page` max 72rem, padding 2rem 1.5rem (1.5rem 1rem under 40rem); `--narrow` 52rem, `--form` 44rem. Header row: title left, actions right, wrapping.
- **Spacing:** a 0.25rem-based scale (`--space-1` to `--space-8`: 0.25, 0.5, 0.75, 1, 1.25, 1.5, 2rem). Panels pad 1.25-1.5rem; dense rows 0.75rem by 1rem.
- **Week editor:** the attendance week page uses `.page--narrow` (52rem) so entry rows keep a readable measure; the review page uses the full page width for the same rows.
- **Breakpoints:** 40rem (single-column forms, stacked days, full-width actions), 48rem (drawer navigation, tables become stacked cards). Touch screens (`pointer: coarse`) raise buttons to 2.75rem and chips to 2.5rem.

**The Share-of-Week Rule.** The band draws each entry's minutes as its share of the week's total (flex-grow by minutes, in the order written). Entry rows state minutes as text; nothing sizes a row by its minutes.

## Elevation & Depth

Mostly flat, with tonal layering (chalk ground, paper panel, raised composer, coloured class tile). Two shadows only:
- **shadow-sm** (`0 1px 2px rgb(23 33 28 / 0.06)`): resting panels.
- **shadow-lg** (`0 1px 2px rgb(23 33 28 / 0.05), 0 14px 32px -10px rgb(23 33 28 / 0.22)`): things lifted off the page: auth card, toasts, open drawer, an entry open for editing.

Focus is a 3px soft ring (`0 0 0 3px var(--color-focus-ring)`), danger-tinted on danger controls; on the blackboard rail the ring is timetable yellow.

## Shapes

Gently rounded: 0.375rem for small marks (logo, subject tag, inline actions), 0.5rem for buttons, inputs, entry rows, the composer and the band, 0.75rem for panels and the auth card, full pills for chips and badges. Borders are 1px hairlines; the composer has a 1.5px hairline border and the small shadow (the subject colour while focused), an entry open for editing a 2px border in its subject colour, an entry needing fixes a danger border.

## Components

### Buttons
Solid and quiet. Height 2.5rem, padding 0 1rem, 700 weight at 0.9375rem. **Primary** is timetable yellow with a #c99a2a edge; **secondary** is paper with a strong rule border; **danger** is solid red with white text; **ghost** is transparent, muted, 2rem high. `--small` (2rem), `--icon` (square), `--block` (full width, 2.75rem). Hover darkens or tints; active nudges down 1px; disabled is 65% opacity; busy shows a progress cursor.

### Inputs
2.75rem high, paper background, strong-rule border, 0.5rem radius. Hover darkens the border; focus turns it chalk green with the soft ring; `aria-invalid` turns it red. Labels sit above (600, 0.875rem), hints and errors below (0.8125rem). Textareas grow with content. **Search fields** (`.search-field`) are 2.5rem inputs with a leading magnifier. **Switches** (`.switch`, `role="switch"`) are 2.25rem pills for on/off view settings such as "Only my class" or "Show disabled"; on is link green.

### Chips and badges
Filter chips are pills with a count; pressed (`aria-pressed`) turns them blackboard green; a chip with a count of 0 is disabled. Badges are small muted pills. **Status tags** (`app-week-status-badge`) are pills with a leading dot in a fixed state tone: not started (outlined), draft (muted), submitted (info), approved (success), returned (warning).

### Navigation
Blackboard rail: brand row with the yellow R, nav links 2.5rem high in chalk-muted text; hover and active use Blackboard Raised, and the active icon turns yellow.

### Tables and panels
Paper panels with hairline borders and shadow-sm. Tables: uppercase muted column heads, 0.75rem by 1rem cells, hover rows in paper muted, whole-row links with a chevron. Under 48rem `.table--stack` turns rows into labelled cards. Long lists page at 25 rows with `app-pagination` ("Showing 26–50 of 108", pages collapsing around the current one). When a list mixes classes, each class opens with a heading row ("Class 2 · 27 students") instead of a class column.

### Week cells and the season calendar
`.week-cell` is a 2.75rem square holding a week number, coloured by status (not started dashed, draft muted, submitted info, approved success, sent back warning); the current week gets a dark outline. They make the home page's season ribbon and the Attendance page's season calendar: one row per month (month name, year on the first month and each January), a legend with counts per status. Long histories stay one glance tall; only weeks that still need the student get full rows ("Still to finish").

### Alerts, toasts, states
Alerts are washed boxes in a state colour (danger default; success, warning, info variants). Toasts are paper cards with shadow-lg sliding up 0.5rem in 200ms. Loading uses skeleton lines at the content's own geometry; empty and error states are centred, muted, with one icon.

### Signature: the week band and entry rows
- **Week band** (`app-week-band`): one bar, a segment per entry in the order written, coloured by `subjectClass()`, width = share of the week's minutes, 2px gaps. Large (3rem, codes shown where a segment is at least 2.75rem wide) beside the week total; small (0.75rem) on the home card. An empty week is a dashed outline.
- **Entry row** (`.entry-row`, global): a 4.75rem class tile in the subject colour with the code in Subject Ink, the description, and the minutes right-aligned in 800 tabular figures. Under 36rem the tile spans two lines and the minutes drop under the description.
- **Read-only week** (`app-week-entries`): band + total, then every entry row with its full text (reviewers read every word).
- **Editor** (`attendance-week` page): saved entries are rows; clicking one opens it in place (`.entry-edit`: the class tile stays, fields beside it, 2px border in the subject colour, shadow-lg, Remove and Done). The **composer** leads the card, above the saved entries, because adding is the main job: Class, What you did, Minutes on one line, quick durations (45 / 90 / 135 min) as chips, and a dark-green **Add entry** button; Enter in any composer field adds the entry and returns focus to Class. Saving with a finished composer adds it first; a half-filled composer stops the save and says so. A sticky footer carries the week so far (the small band, the total, unsaved state) beside Save / Submit.
- **Dark button** (`.button--dark`): blackboard green, for actions inside the page that are not the page's decision (Add entry). Yellow stays for Submit.
- **Subject tag** (`.subject-tag`): the abbreviation as a small coloured mark in lists.

## Do's and Don'ts

### Do:
- **Do** use timetable yellow (#f2c14e) only for the primary action, the R mark and selection; one yellow button per decision.
- **Do** colour every subject through `subjectClass()` so the same abbreviation is the same hue everywhere, with Subject Ink (#17211c) text.
- **Do** show a week's time as the band (share of the week) plus minutes as text on each entry.
- **Do** keep page-local class names distinct from the global `entry-row`, `entries` and `subject-tag` classes.
- **Do** put new screens in the shell's `.page` scaffold, on paper panels, with the shared button, field, chip, table and alert classes.
- **Do** keep every text pair at 4.5:1 or better in both themes, and give interactive elements the 3px focus ring.
- **Do** use tabular figures for minutes, totals and counts.

### Don't:
- **Don't** use yellow as a subject, status or decorative colour, and don't add a second accent colour.
- **Don't** pick subject colours by hand, by index in a list, or vary them between screens.
- **Don't** bring back per-day structure; entries belong to the week, not to a date.
- **Don't** put eyebrow or kicker labels above headings.
- **Don't** use coloured side stripes (border-left accents) on cards, alerts or rows.
- **Don't** use gradient fills on surfaces, buttons or the band; the skeleton shimmer is the only gradient and it stops under reduced motion.
- **Don't** use yellow for in-page actions like Add entry; it is reserved for the page's decision.
