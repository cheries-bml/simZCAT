# Changelog

Versions follow major.minor.patch. A new feature raises the minor number, a fix raises the patch number, and a change that breaks existing data files raises the major number.

## 1.8.0 - Viewer controls in the footer, responsive top menu

- **Full screen viewer (Iread):** the text size buttons, the window size buttons, the auto scroll controls (Play, Reset, speed slider) and **Hide text** moved from a bar above the text to the footer of the window (`div.modal-foot`), next to **Close**. The text now has the whole window above the footer.
- **Layouts for widescreen and phone:** on a wide screen the footer controls sit in one or two rows; in a narrow window the footer is compact (it follows the width of the window, using a container query), and on a phone held upright the window fills the screen, the window size buttons are left out and Close is a full-width button. No sideways scrolling.
- **Top menu:** a responsive navbar like Bootstrap's: one row when everything fits, otherwise a hamburger button that slides a panel open (menu items as full-width rows, user controls below). The choice between the two is measured, so it follows the number of items. Closes after choosing a page, with Esc and with a click outside; opens and closes with `aria-expanded`.
- New: `assets/js/navbar.js`; `openModal` can take extra content for its footer (`foot`).

## 1.7.0 - Auto scroll in the full screen viewer

- The viewer opened by the **Fs** button (Iread) can scroll the text by itself: **Play** / **Pause**, **Reset** and a speed slider from 0 to 50 pixels a second, in a new "Auto scroll" group in the bar next to "Text size" and "Window".
- Smooth and exact: it runs on `requestAnimationFrame` with the time between frames, so the speed does not depend on the screen's refresh rate; it stops at the end, goes on from where the user scrolled by hand, and is off when the text fits.
- The speed is remembered (`app.viewer` in localStorage); the scrolling always starts paused.

## 1.6.0 - Voices, and more control in Litype and Iread

- **Voices** for the browser's text to speech: six slots (`male1-3`, `female1-3`) mapped to the voices of the device (`assets/js/voices.js`); a device with few voices uses a voice again with another pitch. One reading can use several voices.
- **Litype data:** `"sound": { "file": "a.mp3", "voice": "female1" }`. The file is played if it exists, otherwise the sentence is read aloud in the voice. Older files (`"sound": "a.mp3"`, `null`) still work.
- **Iread:** a reading's `voice`, and a voice for every speaker of a dialogue (given in turn when not set); without an audio file a dialogue is read aloud line by line, each in its speaker's voice; the speaker buttons use the same voices.
- **Litype sections:** two buttons, **Start / Practise again** (all sentences from the first) and **Continue** (only the sentences that were skipped).
- **Litype practice:** Skip asks for confirmation; shortcuts Alt+A (show answer), Alt+S (skip), Alt+T (translation); options **Sound** (auto play / manual play) and **Pause after Next (seconds)** (a waiting window like the Test page's); buttons to hide and show the top menu, the title and the options.
- **Iread lesson:** buttons to hide and show the top menu, the title and the audio player.
- The waiting window is now one shared component (`waiting.js`); the show / hide buttons are another (`view-toggles.js`).

## 1.5.0 - Litype (listen and typing)

- New **Litype** menu between Iread and Files: **Listen and Typing**, a dictation practice. Data files live in `litype/<level>/` (`meta.topic`, `sections`, `items` with `text`, `sound`, `translation`, `corrects`); `manifests/litype-manifest.json` is built by `scripts/build_manifest.py`, which also warns about missing sound files.
- Topic list with level filter, search and pages (`litypePerPage`); a topic page with its sections and progress.
- Practice: the sentence is played from its sound file, or read aloud by the browser when there is none. Enter checks the answer; wrong words are highlighted and gaps show missing words; a correct answer shows "You are correct" with a Next button (Enter or click). Show answer, Skip and Translation.
- Options (remembered): case sensitive, ignore extra spaces, ignore special characters, play automatically. Keys: Ctrl (tap) plays / replays, Enter checks / next, Esc clears.
- New data in `data/config.json`: `litypeDir`, `litypeManifest`, `litypePerPage`; new permission `litype.view`. Samples: `litype/easy/dictation_01.json` (with a sound file for its first sentence) and two small topics at other levels.
- The top menu is a little more compact so that six items fit on one row on a 1280 px wide window.

## 1.4.0 - Full screen viewer

- New **Fs** button on the Passage (eng), Passage (id), Dialogue (eng) and Dialogue (id) tabs of the Iread lesson page. It opens the text in a window with **A−** / **A+** text size (80% to 300%, keys + - 0) and a **window size** (small, medium, large, extra large, full screen). The choices are remembered in the browser.
- The window shares its state with the tab (chosen vocabulary word, hidden text, role-play) and reads the Indonesian text with the Indonesian voice.
- New reusable component `assets/js/viewer.js`; `openModal` got an `onOpen(dialog)` hook.

## 1.3.0 - Iread tabs and Indonesian text

- The Iread lesson page now uses tabs: **Passage (eng)**, **Passage (id)**, **Vocabulary**, **Grammar and sentence patterns**, **Questions** and **Teacher notes** for readings, and **Dialogue (eng)**, **Dialogue (id)**, and the same other tabs for dialogues. A tab is left out when the item has nothing for it.
- New optional data keys: `passage_id` (readings) and `dialogue_id` (dialogues) with the text in Bahasa Indonesia. Search also looks in them; cards show "EN + ID". The Indonesian text is read aloud with an Indonesian voice (`speech.langId`, default `id-ID`).
- Vocabulary is now a tab of word cards; choosing a word in the text shows a lookup bar with a link to its card, and "Show in the text" goes back. Hide text and role-play are shared by the two language tabs.
- New reusable tabs component (`assets/js/tabs.js`); the Participants dialog now uses it too. The lesson page moved to `iread-lesson.js`.
- The sample file `iread/english/idata.json` has Indonesian versions of its three items.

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
