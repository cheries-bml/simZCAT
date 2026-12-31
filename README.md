# ZCat by Cheries

**Version 1.8.0** (see `CHANGELOG.md`; 1.0.0 is kept as a locked final release).

Static login + computer-assisted test app for GitHub Pages. Plain HTML, CSS and JavaScript; users, roles, settings and questions all live in JSON files. The browser only ever makes GET requests for those files.

## Structure

```
.
├── index.html                 Login page
├── dashboard.html             App shell (Overview, Test, Reports, Users, Settings)
├── assets/
│   ├── css/styles.css
│   └── js/
│       ├── auth.js            Data loading, session, lockout, roles/permissions
│       ├── util.js            DOM helpers + HTML allowlist sanitizer
│       ├── login.js
│       ├── dashboard.js       Sections shown by role permissions
│       ├── password-tool.js   Admin page: generate / check password hashes
│       ├── reports.js         Reports page (saved test attempts)
│       ├── results.js         Saves attempts in localStorage
│       ├── modal.js           Modal dialogs (replace alert / confirm)
│       ├── home.js            Home page (the logo): welcome, newest tests, latest attempts, quotes
│       ├── brand.js           The logo (icon + appName + "by designer")
│       ├── icons.js           Inline icons (Material Design Icons)
│       ├── theme.js           Light / dark mode and accent themes
│       ├── theme-boot.js      Applies the saved theme before first paint
│       ├── filters.js         Test page toolbar and the Filter window
│       ├── favorites.js       Favorite tests (per user, in this browser)
│       ├── gentest.js         GenTest dialogs (random test from the question files)
│       ├── mytests.js         MyTest: saved generated tests (per user, in this browser)
│       ├── review.js          Opens a saved attempt for review (Reports and Home)
│       ├── files-ui.js        Files page: browse, filter, preview, open in new tab
│       ├── sound.js           SoundManager: reusable audio player (Audio API)
│       ├── sound-ui.js        The Listen button, progress bar and time
│       ├── about.js           About page (config.json + contact.json)
│       ├── markdown.js        Small safe Markdown renderer for the file viewer
│       ├── catalog.js         Loads the tests listed in the index
│       ├── test-engine.js     Scoring, timing, answer formatting (no DOM)
│       ├── test-ui.js         Test catalog, intro, runner, results
│       ├── participants.js    The host's list of participants (localStorage)
│       ├── participants-ui.js The Participants dialog and the leaderboard
│       ├── iread-engine.js    Reads Iread files, vocabulary highlighting (no DOM)
│       ├── iread-ui.js        Iread list page
│       ├── iread-lesson.js    Iread lesson page (tabs)
│       ├── litype-engine.js   Reads Litype files, compares answers, finds wrong words (no DOM)
│       ├── litype-ui.js       Litype topic list and sections
│       ├── litype-practice.js Litype typing practice
│       ├── litype-store.js    Litype options and progress (localStorage)
│       ├── voices.js          Voice slots for the browser's speech (no DOM)
│       ├── waiting.js         The waiting window (Test and Litype)
│       ├── view-toggles.js    Show / hide the menu, title and panels of a page
│       ├── tabs.js            Reusable tabs component
│       ├── viewer.js          Reusable full screen viewer (text size, window size, auto scroll)
│       └── navbar.js          Responsive top menu (folds into a hamburger button)
├── data/
│   └── config.json  roles.json  users.json  contact.json
├── manifests/
│   ├── questions-manifest.json   List of question files the app reads
│   ├── iread-manifest.json       List of interactive reading files
│   ├── litype-manifest.json      List of listen-and-typing files
│   └── files-manifest.json       List of teaching files (path + size)
├── questions/                 Question files: questions/<level>/<course>/<topic>/<file>.json
│   ├── easy/english/grammar/sample_question.json
│   └── ...                    (easy | intermediate | advanced, then course, then topic)
├── qsound/                    Sound files for listening questions: qsound/<level>/<course>/<topic>/<test>/qN.mp3
│   └── interactive/...        Audio for Iread items (the file's own `soundpath` says where)
├── iread/                     Interactive reading and dialogues: iread/<course>/[<topic>/]<file>.json
│   └── english/idata.json
├── litype/                    Listen and typing topics: litype/<level>/<file>.json
│   └── easy/dictation_01.json
├── files/                     Teaching materials: files/<level>/<course>/[<topic>/]<file>
│   └── easy/english/grammar-basics.md ...   (pdf, images, md, txt, audio, video, anything)
├── scripts/build_manifest.py  Optional: scans /questions recursively -> manifests/questions-manifest.json
└── .github/workflows/build-manifest.yml   Optional: rebuilds the manifest on every push
```

## Adding tests

Put question files in folders three levels deep:

```
questions/<level>/<course>/<topic>/<file>.json
questions/easy/english/grammar/articles.json
questions/advanced/math/algebra/quadratics.json
```

- Level 1 (`easy`, `intermediate`, `advanced`), level 2 (the course, e.g. `english`, `math`) and level 3 (the topic, e.g. `grammar`, `reading`, `algebra`) become the filters on the Test page. Use lowercase folder names; hyphens and underscores display as spaces. Other level, course and topic names work too.
- The app reads the list of files from `manifests/questions-manifest.json`. Browsers cannot list folders on GitHub Pages, so rebuild the manifest after adding files: run `python3 scripts/build_manifest.py` (it scans `questions/` and `files/` recursively and rebuilds both manifests), or let the GitHub Action do it on every push that touches `questions/`. You can also edit the manifest by hand.
- Files without `meta` and a `questions` array are ignored, and `meta.config.active: false` hides a test.

## Participants (enter other people's answers)

For a teacher or host who runs a test with a group: people who are not logged in answer on paper, aloud or on their own devices, and the host enters their answers and shows a leaderboard. Only users whose role has the special feature **`enable_participants`** can use it (admin and teacher in the demo data).

1. In the dialog that opens when you click a test, tick **Participants**, then **Start test**.
2. A **Participants** button (people icon) appears on every question, between **Flag for review** and **Show answer**. It opens a dialog with three tabs:
   - **Set answer:** the answer of every participant to the question on screen. For multiple choice, press the option letters (the options are listed once above; press again to take an answer back; a question with several correct answers takes several letters). For error correction, mark the wrong parts and type the fixes, or press **No error**. A tick shows who has answered.
   - **Add new:** add a participant with an **icon** (20 to choose from), a **name** (required, unique, up to 30 characters) and a **description** (optional, up to 80). The same tab lists the participants, with **Remove** and **Remove all**.
   - **Leaderboard:** rank (medals for the top three), **correct**, **wrong** and **unanswered** counts, the **score**, and the **question numbers** that were wrong or not answered. Participants with the same number of correct answers share a rank. Every question of the test counts; a question without an answer is not correct.
3. The test timer stands still while the dialog is open.
4. **Submit** shows the leaderboard on the results page, and each question in the review lists what every participant answered (with ✓ or ✗). They are saved with the attempt, so **Reports > Review** shows them later.

The list of participants is saved in this browser, separately for each user, and is there for the next test; remove people you no longer need. Their answers are not kept between tests. Answers are checked with the same rules as the host's own answers (all or nothing per question).

## Search and pages on the Test page

- **Search:** the box next to the buttons finds tests by title, description, info, author, level, course and topic (every word you type must match). Typing in it **clears all filters** and leaves the Favorites / MyTest view, because the search looks through all tests. A filter chosen afterwards combines with the search; **Clear** resets both. Opening Favorites or MyTest clears the search box.
- **Pages:** the list of tests is split into pages of `testsPerPage` (in `data/config.json`, default 8) with Previous / Next and page numbers. Searching, filtering and switching view return to page 1. A value that is not a positive whole number turns paging off.

## Finding tests

- **Filter:** the Filter button on the Test page opens a window with chips for Level, Course and Topic. Several chips in one group match any of them; chips from different groups combine (Easy + Math). Counts and available topics update as you choose; Apply saves it. Active filters show as removable chips next to the button.
- **Favorites:** tap the star on a test card to favorite it; the **Favorites** button shows only favorites. The Favorites view lists your favorites that still exist (the count on the button matches the list; the filters do not apply there). Favorites are saved per user in this browser.

## GenTest and MyTest

- **GenTest** (button on the Test page) builds a random test from all question files. The dialog has an optional **Test name** box (left empty, the test is named automatically, for example "English mix · 10 questions"). Pick a course, then enter how many questions you want for each **level and topic** (the table shows how many exist in each cell). Questions are drawn at random without repeats and ordered easy to advanced, or shuffled if you tick the option.
- A preview lists the drawn questions. **Regenerate** draws again, **Back** changes the numbers, **Start test** opens the usual start dialog (pace, and the `configure_test` options if you have them), and **Save to MyTest** keeps it.
- **MyTest** (next to Favorites) lists your saved tests. Open one to take it again with the same questions, or delete it with the bin icon. Saved tests, like Favorites and results, live in this browser's storage for that user.
- Only files in `questions/<level>/<course>/<topic>/` are used. If a question or file is removed later, a saved test skips the missing questions and says so.
- Generated tests also appear in Reports, and Retake / Review work for them, even if you never saved them.

## Iread: interactive reading and dialogues

A tool for teaching listening and reading with passages and conversations, plus vocabulary, grammar and sentence patterns. The **Iread** menu sits between **Test** and **Files**. The list works like the Test page: cards, **Filter** (type, level, course, collection), a **search** box (typing clears the filters) and pages (`ireadPerPage` in `data/config.json`).

**Adding content.** Put a JSON file under `iread/<course>/[<topic>/]` (the folders give the course and topic), put its audio where its `soundpath` says, then run `python3 scripts/build_manifest.py` (or let the GitHub workflow do it) to list the file in `manifests/iread-manifest.json`. The script warns about audio files that are missing.

```json
{
  "title": "Intermediate Reading Passages", "description": "...", "author": "...",
  "soundpath": "./qsound/interactive/easy/english/iread/",
  "config": { "active": true },
  "items": [
    { "id": 1, "type": "reading", "title": "...", "level": "Intermediate", "audio": "passage-01.mp3",
      "passage": "Paragraphs are separated by a blank line.",
      "passage_id": "The same text in Bahasa Indonesia (optional).",
      "vocab":   [ { "word": "borrow", "pos": "verb", "meaning": "...", "example": "..." } ],
      "grammar": [ { "title": "...", "formula": "Subject + will be + Verb-ed", "explanation": "...", "examples": ["..."] } ],
      "question": [ { "id": 1, "question": "...", "answer": "..." } ],
      "notes": ["<ul>", "<li>Teacher notes as HTML</li>", "</ul>"] },
    { "id": 3, "type": "dialogue", "title": "...", "level": "Intermediate", "audio": "audio/lesson-02.mp3",
      "speakers": [ { "id": "rina", "name": "Rina", "role": "Student", "color": "Violet" } ],
      "dialogue": [ { "speaker": "rina", "text": "Excuse me, can I borrow these books?" } ],
      "dialogue_id": [ { "speaker": "rina", "text": "Permisi, boleh saya meminjam buku-buku ini?" } ] }
  ]
}
```

The files are written by hand, so they are read leniently: stray spaces around keys and text are ignored; `vocab` or `vocabulary`; `question`, `questions` or `practice`; `answer` or `answerIndex`; `example` or `examples` (text or a list); `grammar` as a list or a single object; `type` `dialogue`, `dialog` or `conversation`. An explanation that is only punctuation is not shown. `audio` is added to `soundpath` (sub-folders are fine) and may also be a full `https://` address. `"active": false` hides the whole file. **`passage_id`** (readings) and **`dialogue_id`** (dialogues) hold the same text in Bahasa Indonesia, in the same form as `passage` and `dialogue`; a `dialogue_id` line without a `speaker` takes the speaker of the English line with the same number, and a plain string is accepted as a line. They are optional, and searching also looks in them.

**The lesson page** (click a card) has the audio player at the top and the rest on **tabs** (arrow keys, Home and End move between them; a tab is left out when the item has nothing for it):
- **Passage (eng)** / **Dialogue (eng)**: the text. Words from the item's vocabulary are highlighted (also as plurals, -ed and -ing forms); click one to see its meaning, part of speech and examples in a bar above the text (**Open in Vocabulary** jumps to the Vocabulary tab). A speaker button next to each paragraph or line reads it aloud. **Hide text** hides the text for listening practice. For dialogues: chat bubbles with each speaker's name, role and colour (any of violet, green, orange, blue, red, teal, pink, yellow, gray; case does not matter), and **Role-play**: hide a speaker's lines so a student can say them; click a hidden line to show it. In a dialogue each speaker has a voice for the browser's speech (see "Voices").
- **Passage (id)** / **Dialogue (id)**: the Indonesian text (`passage_id` / `dialogue_id`), with the same speakers and colours. Its speaker buttons use an Indonesian voice (`speech.langId` in `data/config.json`, default `id-ID`; the browser needs such a voice installed). Hide text and role-play are shared with the English tab.
- **Vocabulary**: a card for every word (meaning, part of speech, examples, a button that says the word, **Show in the text**).
- **Grammar and sentence patterns** and **Questions** (answers appear when asked for, one at a time or all together).
- **Teacher notes** (`notes`): only for roles with the `iread.notes` permission.

The text tabs have an **Fs** button (full screen) that opens the same text in a window with text size and window size controls (see "Full screen viewer"). What you did on a tab (a revealed answer, a chosen word, hidden text) is still there when you come back to it. If there is no audio file, or it is missing or broken, the English text is read aloud by the browser's voice (see "Questions with sound").

## Reusable tabs (`assets/js/tabs.js`)

`createTabs({ label, selected, className, onSelect, tabs: [{ id, label, icon, render, persist }] })` returns `{ node, select(id, { focus }), refresh(), selected, ids }`. It follows the WAI-ARIA tabs pattern (roles, `aria-selected`, `aria-controls`, one tab in the tab order, arrow keys, Home and End). `render()` returns a node, a list of nodes or `null`; `persist: true` builds the content once and keeps it, otherwise it is built again each time the tab opens. Falsy entries in `tabs` are skipped. The Iread lesson page and the Participants dialog both use it.

## Voices (the browser's text to speech)

Where the browser reads a text aloud (a sentence without a sound file, a missing or broken file, the speaker buttons in Iread), a **voice slot** can be named: `male1`, `male2`, `male3`, `female1`, `female2`, `female3`. The Web Speech API does not say whether a voice is a man's or a woman's, and every device has different voices, so `assets/js/voices.js` guesses the gender from the voice's name (Microsoft David, Zira, Mark, Hazel ...; Google UK English Female ...; macOS Alex, Samantha ...; Android `male_1`) and maps `male2` to the second man's voice of the language, and so on. A device with too few voices uses a voice again with a different pitch, so the slots still sound different; some voices (online ones) ignore the pitch. A name that is not one of the six is ignored (the usual voice is used).
- **Litype:** `"sound": { "file": "a.mp3", "voice": "female1" }` (see below).
- **Iread:** a reading has `"voice": "female1"` (or one for the whole file); a dialogue gives each speaker `"voice"` in `speakers`. Speakers without one get free slots in turn (female1, male1, female2 ...). Without an audio file, a dialogue is read aloud line by line, each line in its speaker's voice. The Indonesian text uses an Indonesian voice (`speech.langId`).
- `speech.voice` in `data/config.json` may name a default slot for everything that has none.

## Litype: listen and typing

The **Litype** menu (between **Iread** and **Files**) opens **Listen and Typing**, a dictation practice like dailydictation.com: the user hears a sentence, types it, and presses Enter to check it.

**Adding content.** Put a JSON file in `litype/<level>/` (the folder is the level: `easy`, `intermediate`, `advanced` ...), then run `python3 scripts/build_manifest.py` (or let the GitHub workflow do it) to list it in `manifests/litype-manifest.json`. The script warns about sound files that are missing.

```json
{
  "meta": { "topic": "Daily Conversations", "description": "...", "info": "...", "author": "...", "verified": false,
            "soundpath": "./qsound/dictation/daily_conversations/", "config": { "active": true } },
  "sections": [
    { "id": 1, "title": "At the Coffee Shop",
      "items": [
        { "id": 1, "text": "Hi, can I get a large iced latte with oat milk, please?", "sound": { "file": "audio/coffee-shop/01.mp3", "voice": "female1" },
          "translation": "Halo, boleh saya pesan ...", "corrects": ["Hi, can I get a large iced latte with oat milk, please?"] },
        { "id": 2, "text": "I am going to ask a question about the topic later.", "sound": { "voice": "male2" },
          "corrects": ["I am going to ask ...", "I'm gonna ask a question about the topic later."] }
      ] }
  ]
}
```
- **`meta.topic`** is the name of the topic on its card. **`verified: true`** shows a "Verified" label. `config.active: false` hides the file.
- **`sound`** is `{ "file": "a.mp3", "voice": "female1" }`. The file is added to `meta.soundpath` and played if it exists; if there is no file, or it is missing or broken, the browser reads **`text`** aloud in the voice (see "Voices"; `meta.voice` is the default for a whole file, and a sentence may also have its own `"voice"`). Older files still work: `"sound": "a.mp3"` is a file without a voice and `"sound": null` is read aloud in the usual voice.
- **`corrects`** lists every sentence that is accepted (the `text` is always accepted too), for example `I am going to` and `I'm gonna`. **`translation`** is shown on request and after the answer.
- Stray spaces in keys and text are ignored. A file with `items` and no `sections` becomes one section.

**The pages.** The list shows every topic as a card, with **Filter** (by level), a **search** box (topic, description, sections, sentences, translations; typing clears the filters) and pages (`litypePerPage` in `data/config.json`). A topic shows its sections with how many sentences were typed correctly and skipped. Each section has two buttons: **Start** (**Practise again** once there is progress) practises every sentence from the first; **Continue** practises only the sentences that were **skipped** (Skip, or given up with Show answer) and is off when there are none. A sentence leaves the skipped list when it is typed correctly.

**The practice.** Listen (the player, or the keyboard), type in the box, press **Enter**.
- **Wrong:** the words that are wrong are highlighted in red and a dashed gap shows where a word is missing; the summary counts them ("1 word wrong · 1 word missing"). Fix the text and press Enter again.
- **Correct:** **You are correct** with a tick, the sentence and its translation, and a **Next** button (press **Enter** or click it). The last sentence says **Finish** and shows a summary.
- **Show answer** (`Alt+A`) reveals the sentence (it does not count as typed correctly, and the sentence is listed as skipped); **Skip** (`Alt+S`) asks "Skip this sentence?" first, so a stray click or key does not lose it; **Translation** (`Alt+T`) shows or hides the translation.
- **Options** (remembered in the browser; changing a check box re-checks the answer on screen): **Case sensitive** (off: capitals do not matter); **Ignore extra spaces** (spaces at the ends and repeated spaces); **Ignore special characters** (every character that is not a letter, a digit or a space, such as `, . ? ! " ' -`); **Sound**: **Auto play** plays each sentence when it appears, **Manual play** only when the play button or Ctrl is pressed; **Pause after Next (seconds)**: a number box, empty or 0 = none; with a number, the same kind of "Please wait" window as on the Test page opens when moving to the next sentence (after Next or Enter, and after a confirmed Skip; not after the last sentence). Typographic quotes and dashes (’ “ ” –) always count as plain ones.
- **Keys:** **Ctrl**, pressed and released on its own, plays or replays the sentence (Ctrl+C and so on do not); **Enter** checks, then goes to the next sentence; **Esc** clears the box; **Alt+A** show answer; **Alt+S** skip; **Alt+T** translation.
- **More room:** the buttons **Menu**, **Title** and **Options** above the sentence hide and show the top menu, the title and the options panel; the choice is remembered, and the menu is shown again when you leave the practice.
- Sentences typed correctly are remembered for each user (`app.litype.progress` in localStorage).

Permission: `litype.view` (all demo roles).

## The top menu (responsive, like a Bootstrap navbar)

With room for it, the menu and the user controls (theme buttons, name, role, Sign out) sit in one row. When they do not fit, they fold into a panel that a **hamburger button** at the right of the logo opens and closes with a short slide. Whether they fit is measured, so it also depends on how many menu items the user's roles give them (an admin has more items than a student), not on fixed screen widths. In the folded menu the items are full-width rows that are easy to tap, the page you are on is marked, and the user controls are below them, ending in a full-width **Sign out**. The panel closes after choosing a page, with **Esc** (the focus goes back to the hamburger button) and with a click or tap outside it; it unfolds by itself when the window becomes wide enough. The code is `assets/js/navbar.js` and the `.topbar` rules in `assets/css/styles.css`.

## Full screen viewer (the Fs button)

On the **Passage (eng)**, **Passage (id)**, **Dialogue (eng)** and **Dialogue (id)** tabs, **Fs** opens the text in a window made for reading aloud in a classroom or on a projector. The window shows the text and nothing else above the footer: **all the controls (text size, window size, auto scroll and Hide text) are in the footer with the Close button.** On a wide screen they sit in one or two rows; in a narrow window, and on a phone held upright, the footer becomes compact (text size and Hide text in one row, Play / Reset / speed in the next, then a full-width Close) and the window fills the screen. The window shows the same text as the tab, with highlighted vocabulary (click a word for its meaning), speaker buttons, **Hide text** and, for dialogues, **Role-play**. These share their state with the tab, so a word chosen or a speaker hidden in the window is still so when it closes.
- **Text size:** **A−** and **A+** change it in steps (80%, 90%, 100%, 115%, 130%, 150%, 175%, 200%, 250%, 300%); the percentage button goes back to 100%. The keys `+`, `-` and `0` do the same. In a dialogue the names, bubbles and avatars grow with the text.
- **Window size:** **Small**, **Medium**, **Large**, **Extra large** and **Full screen** (the whole browser window). On a phone held upright the window always takes the whole screen, so these buttons are not shown.
- **Auto scroll** (next to the other labels in the bar): **Play** scrolls the text by itself, smoothly, like a teleprompter; the button then says **Pause**. **Reset** stops it and goes back to the top. The slider sets the speed from **0 to 50 pixels a second** (10 to begin with) and can be changed while it runs; with 0 the text stands still. It stops by itself at the end, and Play at the end starts again from the top. Scroll by hand while it runs and it goes on from where you left it. Play is off (and says why) when the whole text fits in the window. Changing the text size or the window size while it runs is fine. It starts paused every time the window opens.
- The text size, window size and speed are remembered in this browser. **Esc** or **Close** closes the window and returns to the Fs button.

It is a reusable component: `openViewer({ title, render })` in `assets/js/viewer.js`, where `render()` returns `{ content, dispose }`; the content scales through the CSS variable `--ts` (see `.viewer` in `assets/css/styles.css`). The auto scroll uses `requestAnimationFrame` and the time that has passed since the last frame, so the speed is the same on a 60 Hz and a 144 Hz screen; the position is kept as a decimal number (browsers may show only whole pixels, and a slow speed would otherwise never move), and a step is at most 100 ms long, so the text does not jump after the tab was in the background.

## Files (teaching materials)

- The **Files** menu lists everything under `files/`, laid out like `questions/`: `files/<level>/<course>/<file>` (an optional topic folder is allowed: `files/<level>/<course>/<topic>/<file>`). Use lowercase `easy` / `intermediate` / `advanced` for the level.
- Like the question files, the list comes from `manifests/files-manifest.json` (static hosting cannot list folders). After adding files, run `python3 scripts/build_manifest.py`, or let the GitHub Action do it on every push that touches `files/`. Entries can be plain paths or `{ "path": "...", "size": 1234, "title": "...", "description": "..." }`; `title` and `description` are optional (the title defaults to the file name).
- **Filter** (level, course, topic and file type) and a search box narrow the list. Each card has an **Open in new tab** icon, and the viewer has **Open in new tab** and **Download** buttons.
- **Preview:** PDF (embedded), images (jpg, png, gif, webp, svg...), Markdown (rendered), text-like files (txt, csv, json...), audio and video. Other types (docx, zip...) show a message with Open in new tab and Download.
- Markdown is rendered by a small built-in renderer (headings, lists, tables, quotes, code, links, images). File content is never inserted as HTML, so a hostile file cannot run scripts; only http, https and mailto links are kept, and links open in a new tab.
- Everything in `files/` is public on GitHub Pages. Do not put private material there. Very large files make the page heavy to open.

## Test screen

- Starting a test hides the top menu to leave more room. It returns when you submit, cancel (the **Cancel** button) or when time is up.
- A test's start dialog can offer **random question order**, a **start question** and an **end question** (for example start 5 leaves out questions 1-4; end 10 leaves out everything after question 10), and a **waiting time**. Who gets these is set by the test's `meta.config` (see "What a test allows") or, when the test does not say, by the `configure_test` / `show_waiting` special features. The timer is the total of the questions that are left.
- On the results and review screens, **Correct**, **Incorrect** and **Unanswered** are buttons that filter the list of reviewed questions.

## Questions with sound (listening)

A question can have a sound, played with a **Listen** button. Two keys in the question file switch it on:

```json
{
  "meta": { "title": "Listening: sample", "soundpath": "./qsound/easy/english/listening/sample/", ... },
  "questions": [
    { "id": 1, "type": "multiple_choice", "data": { "question": "What does she do every morning?", "sound": "q1.mp3" }, ... }
  ]
}
```

- The sound file is `meta.soundpath` + `data.sound`, here `./qsound/easy/english/listening/sample/q1.mp3`. Each question has its own file.
- **No sound file? The passage is read aloud.** If the test has `meta.soundpath` but a question has no `data.sound`, or its sound file is missing, broken or in a format the browser cannot play, the question's `data.passage` is read aloud by the browser's own voice (the Web Speech API, `window.speechSynthesis`) when Listen is pressed. The player shows "Read aloud" instead of the time. A broken file is remembered, so the next press reads at once. If the browser has no speech support, a message says so.
- If the test has no `meta.soundpath`, or a question has neither a sound nor a passage, it is a regular question with no Listen button. You can mix all kinds in one test.
- Speech settings: `speech.lang` and `speech.rate` in `data/config.json` (default `en-US`, 1). A test can set its own language with `meta.speechLang` (for example `"fr-FR"`). The browser picks an installed voice for that language, preferring one that runs on the device; which voices exist depends on the device and browser. Long passages are read sentence by sentence.
- Put the files in `qsound/` at the **root of the repository** (next to `questions/` and `files/`). The path is relative to the page, so it works at `https://user.github.io/` and at a project site such as `https://user.github.io/my-repo/`. File and folder names are case-sensitive on GitHub Pages, so `q1.mp3` and `Q1.mp3` are different files.
- Formats: **mp3, wav, ogg** (also oga, opus, m4a, aac, flac). The browser is asked whether it supports the format; if not, the button is disabled with a message. A missing file shows "The sound could not be loaded" and a Try again button, without revealing the path.
- The button shows Listen, Pause, Resume and Listen again, with a progress bar and the time. Only one sound plays at a time; moving to another question, pausing the test, submitting or leaving the page stops it. The player also appears in the results review, and generated tests (GenTest / MyTest) keep the sounds of the questions they use.
- `soundpath` may also be an `https://` address. Other protocols are ignored.
- **The start of a sound is not cut off.** The file is fetched as soon as its question opens (and the next question's file one step ahead), and Listen starts only once the browser has the whole sound. Audio outputs that were idle (Bluetooth, HDMI, laptop power saving) swallow the first moments of a sound while they wake up, so the first press wakes the output with an inaudible signal and waits `soundLeadInMs` (default 300 ms in `data/config.json`; use 0 to turn it off, or 600-1000 for a slow Bluetooth headset). The signal keeps running for a few seconds after a sound, so pressing Resume or Listen again straight away starts at once.
- **Transcripts stay hidden.** On a listening question (one with a sound file, or a passage that is read aloud), `data.passage` is not shown while answering; it appears when the user presses **Show answer** (permission from the test's `meta.config` or the `show_answer` special feature) and disappears with **Hide answer**. Without that permission it is never shown during the test. Regular questions show their passage as usual.
- `python3 scripts/build_manifest.py` prints a warning for every sound file that a question refers to but that is missing from the repository.
- Code: `assets/js/sound.js` is a reusable `SoundManager` (play / pause / stop / toggle, state events, one shared instance) built on the browser's `Audio` object.

## What a test allows (`meta.config`)

Each test can say, in its own `meta.config`, what a user may do in it. **A key set to `true` or `false` applies to everyone and overrides the user's roles.** A key that is not set leaves the decision to the role's special feature (previous section).

```json
"config": { "show_answer": true, "show_explanation": true, "timer_disabler": true, "configure_test": true, "show_waiting": true, "active": true }
```

| Key | `true` gives every user | `false` |
|---|---|---|
| `show_answer` | the **Show answer** button during the test | hides it, even from users whose role has it |
| `show_explanation` | the **Explanation** button | hides it |
| `timer_disabler` | **Pause** and **Disable timer** | hides them |
| `configure_test` | **Test options** in the start dialog: random order, start question, end question | no options |
| `show_waiting` | the **Waiting time** field in the start dialog | no field |
| `active` | (default) the test is listed | the test is hidden and cannot be opened |

- `configure_test` offers three options. Turn one off with `"allow_random": false`, `"allow_start": false` or `"allow_end": false`; if all three are off, the box is not shown. Start and end are question numbers (1 to the last question). Random order shuffles the questions that are left. The pace times, the score and the review all use only those questions.
- The same keys also set what the review after the test shows (`show_answer`, `show_explanation`), unless a question has its own flags.
- A generated test (GenTest / MyTest) mixes questions from several tests: a key is `true` for it only if every test it uses says `true`, `false` if any of them says `false`, and otherwise the user's role decides.

## Show answer highlighting

With the `show_answer` special feature, **Show answer** colours the question: correct options turn green, a wrong choice turns red, error-correction parts that need a fix show the right text, and each text box you typed in turns green (right) or red (wrong, with the expected text). Colours follow the light and dark themes. For error-correction questions a **Hide wrong parts** button then removes the wrong text from the sentence, so the corrected sentence reads straight through (**Show wrong parts** brings it back). The sentence itself sits in a bordered panel.

## About page and contact details

The **About** menu shows the app's name, designer, version, description and feature list from `data/config.json` (`appName`, `designer`, `tagline`, `description`, `version`, `released`, `features`) and the contact card from `data/contact.json` (`name`, `title`, `message`, `email`, `phone`, `website`, `address`, `links`). Edit those two files to change the page. Only http(s) links and valid email addresses are shown; a missing contact file just hides the card. Nothing sensitive from `config.json` (such as the password salt) is displayed.

## Themes

The sun / moon button switches light and dark mode; the palette button opens a window with six accent themes (Teal, Ocean, Violet, Rose, Forest, Sunset). The choice is saved in this browser; the first visit follows the system light / dark setting. The refresh button next to them reloads the app (same as Ctrl+R) and keeps you signed in on the same page. Colors are CSS variables at the top of `assets/css/styles.css`; add a theme by adding a `data-accent` rule there and an entry in `ACCENTS` in `assets/js/theme.js`.

## Question file format

- `meta`: `title`, `description`, `info`, `author`, `created` (optional date such as `2026-11-19`, the manifest builder lists newer files first), `config` (see "What a test allows").
- `questions[]`: `id`, `type`, `data`, `explanation`, `config` (`level`, `show_answer`, `show_explanation`, `time_in_seconds`).
- **`multiple_choice`**: `options` keyed by letter; options with `"correct": true` are the answers. Two or more correct options turn the question into select-all (checkboxes). Scoring is all-or-nothing.
- **`correction`**: `multiErrorSegments`. The user clicks the clickable segments they think are wrong; a compact, lightly tinted text box (1.3rem text) opens for each one, pre-filled with the original text, to edit into the fix. "No error" is also available. A question is correct when the marked segments are exactly those with `isError: true` and every typed fix matches one of `correctAnswers` (case, spacing and edge punctuation ignored). With no `isError` segments, "No error" is the right answer.
- **Timer:** every test is timed (`meta.config.no_timer` is ignored). Clicking a test opens a dialog where the user picks a pace (`fast`, `normal`, `easy`); the total time is the sum of each question's `config.time_in_seconds[pace]`. A question without that value uses `defaultTimeInSeconds[pace]` from `data/config.json`. When time runs out the test is submitted automatically.
- **Feedback:** correct answers and explanations appear in the results review. Question-level `show_answer` / `show_explanation` override the test-level values.
- Light HTML (`<b>`, `<br>`, `<i>`, lists) is allowed in text fields; everything else is stripped.

## Saving the login (less secure)

The sign-in page has a **Save username and password** checkbox. When it is ticked and you sign in, the username and password are stored in this browser's `localStorage`, **unencrypted**, and the next time the sign-in page opens (for example in a new tab) the fields are already filled in. Unticking the box removes the saved login at once. Anyone who can use that device can read it, so use it only on a device you trust. The sign-in itself still uses the normal rules (the session ends when the tab closes; failed attempts still lock the form).

## Users and roles

Users live in `data/users.json`; add a user by editing the file and pushing to GitHub:

```json
{ "username": "sam", "name": "Sam Multi", "email": "sam@example.com", "roles": ["editor", "auditor"], "active": true, "passwordHash": "<64 hex characters>" }
```

- `roles` is a list. A user's permissions are the union of the permissions of all their roles.
- Role names and their permissions are defined in `data/roles.json`. A role name not listed there grants nothing.
- Set `"active": false` to disable a user.

### Passwords

- `passwordHash` is the SHA-256 of `passwordSalt:username:password` as 64 hex characters. The salt is in `data/config.json`; the username is lowercase.
- **Generate a hash:** sign in as an admin and open the **Passwords** page (it runs in your browser and sends nothing anywhere), or run `python3 scripts/hash_password.py sam` (prompts for the password, so it stays out of your shell history).
- **A hash cannot be turned back into the password.** Hashing is one-way. To check a password, use "Check a password" on the Passwords page. To recover access, generate a new hash and replace the old one.
- Renaming a user or changing `passwordSalt` invalidates the hash; generate it again.
- Change `passwordSalt` before going live (then regenerate every hash).

Demo accounts:

| Username | Password  | Roles             |
|----------|-----------|-------------------|
| admin    | admin123  | admin             |
| editor   | editor123 | editor            |
| viewer   | viewer123 | viewer            |
| sam      | sam123    | editor + auditor  |
| teacher  | teacher123 | teacher          |
| student  | student123 | student          |

## Branding, home page and icons

- The logo is the cat icon plus `appName` and `designer` from `data/config.json` ("ZCat by Cheries"). It replaces the Overview menu item and links to the home page.
- The home page shows a welcome message, a **START TEST** button (opens the Test page), the 4 newest tests, the user's 3 latest attempts, and 3 motivational cards chosen from `motivation` in `config.json` (the selection rotates daily). Edit that list to change the sentences.
- "Newest questions" shows the first four tests listed in `manifests/questions-manifest.json`: the top of that list is the newest. `scripts/build_manifest.py` writes the list newest first (by `meta.created`, undated files last); if you edit the manifest by hand, put new tests at the top.
- Icons are [Material Design Icons](https://pictogrammers.com/library/mdi/) (Apache License 2.0), copied inline into `assets/js/icons.js`, so the app makes no extra network requests for them. The favicon is `assets/img/favicon.svg`.

## Permissions and special features

Set per role in `data/roles.json`; a user gets the union of all their roles.

```json
"editor": { "label": "Editor", "permissions": ["overview.view", "test.view", "reports.view"], "special": ["show_answer", "timer_disabler"] }
```

`permissions` control which pages a user can open:

| Permission | Allows |
|---|---|
| `overview.view`, `test.view`, `iread.view`, `files.view`, `reports.view`, `users.view`, `settings.view`, `about.view` | Opening that page |
| `iread.notes` | Teacher notes on the Iread lesson pages |
| `reports.all` | Reports lists every user's results (without it, only your own) |
| `passwords.tool` | The Passwords page |

`special` features add abilities while a test is running:

| Special feature | Allows |
|---|---|
| `show_answer` | A **Show answer** button (toggles; hidden again when you change question) |
| `show_explanation` | An **Explanation** button (opens a modal) |
| `timer_disabler` | **Pause / Resume** and **Disable timer / Enable timer** buttons |
| `configure_test` | In the test dialog: **random question order**, **start question** and **end question** |
| `show_waiting` | In the test dialog: **Waiting time** (seconds). After you click Next, a waiting dialog with an animation shows before the next question; the test timer stands still meanwhile. 0 = off |
| `enable_participants` | In the test dialog: a **Participants** checkbox. See "Participants". Only a role can give this; a test's `meta.config` cannot. |

A test's own `meta.config` can override these features (next section). Question-level `show_answer` / `show_explanation` flags only decide what the review after the test shows. Answers and explanations viewed during a test, and pausing or disabling the timer, are recorded and shown in Reports; they do not change the score.

## Reports

Each finished test is saved as an attempt in this browser's `localStorage` (the app has no server, so nothing is uploaded). Reports lists the attempts made in this browser: your own, or everyone's with `reports.all`. The newest 500 are kept. Results from other devices or browsers cannot appear here.

The **User** (with `reports.all`) and **Test** filters sit above the table. Each row has **Retake** (opens that test's start page) and **Review** (shows the answers given in that attempt). Review is not available for results saved before this feature existed, or when the test's questions have changed since the attempt.

## Dialogs

Notices, errors and confirmations are in-page modal dialogs (`assets/js/modal.js`). The one native prompt left is the browser's "Leave site?" warning if you close or reload the tab during a test; browsers do not let pages restyle it.

## Run locally

`fetch()` and ES modules need a web server (not `file://`):

```
python3 -m http.server 8000
```

## Deploy to GitHub Pages

Push to a repo, then Settings → Pages → Deploy from a branch → `main` / root. All paths are relative, so project sites under `/<repo>/` work.

## Security note

This is static hosting: every JSON file, including question files with their correct answers, is publicly downloadable. The login controls what the interface shows but cannot protect secrets. Do not use it for high-stakes exams or private data.

Passwords are stored as salted SHA-256 hashes. That hides them from casual reading, but SHA-256 is fast, and `users.json` is public, so anyone can try guesses offline. Use long, unique passwords.

## Versions

The version is in `data/config.json` (shown on the About page): **major.minor.patch**. A new feature raises the minor number, a fix raises the patch number, and a change that breaks existing data files raises the major number. **1.0.0 is final and locked**: it is kept as its own archive (`zcat-v1.0.0-final.zip`) and is not changed. Every later release gets its own number and its own archive, listed in `CHANGELOG.md`.
