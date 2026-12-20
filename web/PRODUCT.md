# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

- **Students** (the `user` role): each belongs to one class (student group). Every week they record their attendance in Repa, filling in their own week.
- **Admins** (the `admin` role): school staff who create every account, assign classes, review and approve students' weeks, and download reports. There is no separate teacher role; admins do the reviewing.
- Devices are mixed and unknown for both groups: every screen must work well on phones and on desktop/laptop.

## Product Purpose

Repa is a weekly student attendance app. Students record their week; admins review and approve it and produce reports. It replaces an existing school system that doesn't handle this weekly attendance workflow well.

Success means students can fill in their week quickly on whatever device they have, and admins can see who has or hasn't submitted, approve weeks, and export reports without manual compiling.

## Positioning

Open decision: the specific advantage over the school system it replaces has not been stated beyond "handles the weekly attendance workflow better". The name of that system is also not recorded.

## Operating Context

- A school year is organized into **seasons**. A season is a record (name, start date, optional end date), and exactly one is active. Weeks are counted from the active season's start. Old seasons stay viewable.
- **Weeks open automatically by date:** every week from the active season's start up to the current week is editable. There is no manual unlocking.
- **Approval:** an admin approves a student's week, which locks it. An admin can reopen an approved week.
- **Reports:** admins download a server-generated PDF report for a student, a class or everyone, over a range of weeks.
- **Sharing between students:** a student can export a week's entries as a JSON file, and another student can import it into their own draft.
- Subject abbreviations on entries (e.g. SVK, ETC) are free text, not managed records.

## Capabilities and Constraints

Built so far:
- Sign-in with email and password (JWT sessions), and password reset by emailed single-use link (expires after 1 hour).
- Admin-only user management: list (search, filter by class), add, edit, delete. Every user has a numeric `class` (1-1000) and roles `user` and/or `admin`.
- Admins cannot delete themselves or remove their own admin role, so at least one admin always remains.
- A sidebar with one entry per feature, shown according to the user's roles.
- Seasons set by admins: each starts on a Monday (week 1); one is active; an optional end date stops new weeks opening.
- Weekly attendance: each week (Monday-Friday) unlocks on its Monday. Students add any number of entries to the week itself, with no per-day split (class abbreviation such as ETC or ZWL, description, minutes), save drafts and submit.
- Admin review: every student's status for a week, filterable by class and status; approve (locks the week) or send back with a required comment, which the student sees, fixes and resubmits. Approved weeks can be reopened by sending them back.
- Week sharing: any week with entries exports as a JSON file (`repa.week`, version 1); an editable week imports one, adding its entries as unsaved changes to check before saving.
- Importing accounts and attendance from old Repa database dumps (an admin script).

Planned (confirmed, not built): PDF reports.

Constraints:
- **No public registration.** Admins create all accounts; the first admin comes from a seed script (`create-admin`).
- **Interface language is Slovak.** All current English UI text is a placeholder to be translated.
- Stack is fixed: Express + MongoDB API, Angular web app, shared TypeScript package (zod schemas, enums) used by both.
- Terminology: "class" means a student group (in Slovak, *trieda*). It is currently stored as a number; whether it needs a name like "3.A" is undecided.

## Evidence on Hand

No real content, testimonials, usage data or screenshots exist yet. Do not invent them.

## Product Principles

1. **The weekly entry is the core task.** Filling in a week must be fast and obvious for a student on a phone or a computer.
2. **Admins work at class scale.** Reviewing, approving and reporting should handle a whole class at once, not one student at a time.
3. **Locked means locked.** Approved weeks can't be edited except by an admin explicitly reopening them; the UI must make this state clear.
4. **Accounts are managed, not self-served.** No signup paths; account recovery is by password reset only.

## Accessibility & Inclusion

Target **WCAG 2.1 AA**: sufficient contrast, full keyboard use, and screen-reader support across all screens, including mobile.
