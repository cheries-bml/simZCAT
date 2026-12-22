# Changelog

Versions follow major.minor.patch. A new feature raises the minor number, a fix raises the patch number, and a change that breaks existing data files raises the major number.

## 1.2.0 - Participants

- New special feature `enable_participants` (admin and teacher in the demo data). A **Participants** checkbox appears in the dialog that opens when a test is chosen.
- With it ticked, a **Participants** button (people icon) sits between Flag for review and Show answer. Its dialog has three tabs: **Set answer** (every participant's answer to the question on screen, for multiple-choice and error-correction questions), **Add new** (icon, name, description; list with Remove) and **Leaderboard** (rank, correct / wrong / unanswered, score, wrong and unanswered question numbers).
- The test timer stands still while the dialog is open. The results page, the review and Reports > Review show the leaderboard and each participant's answers; they are saved with the attempt.
- The list of participants is saved per user in the browser (localStorage).
- New data in `data/roles.json`: `enable_participants` in the `special` list of admin and teacher.

## 1.1.0 - Iread (interactive reading and dialogues)

- New **Iread** menu between Test and Files, with a list of reading passages and dialogues (cards, filter, search, pages) and a lesson page for each item.
- Lesson page: audio player (the passage is read aloud by the browser when an audio file is missing or broken), clickable vocabulary highlighted in the text, a word lookup box, hide text for listening practice, dialogue bubbles with speaker colours, role-play (hide a speaker's lines), grammar cards, questions with answers on request, and teacher notes (permission `iread.notes`).
- New data folder `iread/<course>/[<topic>/]`, read leniently (stray spaces, alternative key names); `manifests/iread-manifest.json` is built by `scripts/build_manifest.py`, which also warns about missing audio files.
- New settings in `data/config.json`: `ireadDir`, `ireadManifest`, `ireadPerPage`. New permissions: `iread.view`, `iread.notes`.
- Sample: `iread/english/idata.json` (3 items) with generated audio in `qsound/interactive/easy/english/iread/`.

## 1.0.0 - final

The complete first release, kept unchanged in `zcat-v1.0.0-final.zip`.
SHA-256 of that archive: `8f4cecb9d3f093214bcbdb74eb10b005c7f33b7afa0b28c1d359ba2c43ec03bd`

Highlights: login with roles and special features, computer-assisted tests (timers, GenTest, MyTest, favorites, filters, search, pages), test options from each test's `meta.config`, listening questions with sound files or browser read-aloud, reports and review, files viewer, themes and an About page.
