# JRN Prep

A free study tool for the 看護師国家試験, Japan's National Nursing Examination, for nurses who read Japanese as a
second language. Real questions of the exam with the ministry's own answers, each explained in English, and cards for
the words the exam uses. It is a static site with no backend, no accounts and no API keys; progress stays in your
browser and can be saved to a file.

Built on [JLPT Prep](https://github.com/dcakagi/JLPT-Prep), whose memory model is adapted from
[kanly](https://github.com/stared/kanly) by Piotr Migdał (MIT).

## What it does

- **Practice**: the 240 questions of the 第115回 exam (February 2026), one at a time, chosen by section (必修,
  一般, 状況設定), subject, or what you missed or starred. After each: the official answer, the question in English,
  why the answer is the answer, a line on every option, and what is particular to Japan (laws, insurance, statistics).
- **Reading help**: furigana from the ministry's own ルビ付き edition, over every kanji, over the words above a
  JLPT level you choose, or none. Every word of a question can be tapped for its reading and meaning. The English the
  exam prints under terms is shown beside them.
- **Mock exam**: a whole morning or afternoon paper (120 questions, 2 h 40 min), the 50 compulsory questions, or a
  short mix, against the clock. Marked by the exam's rules: compulsory and general questions one point, case-based
  two; the compulsory questions need 80%; questions the ministry left out of the marking count for nothing.
- **Word cards**: the words of the exam, the questions' own wording first (適切, 正しい, 優先度…), with spaced
  repetition. Each card shows the word in a sentence of the exam.
- **Stats** by section and subject, with the compulsory pass mark; **backup** to a file, which is also how a phone
  and a computer are brought together. Works offline once opened, and installs to a phone's home screen.

## How accurate it is, and why

| What | From | Checked by |
|---|---|---|
| Questions, options, figures, furigana, English under terms | The ministry's PDFs, read by `npm run data` | Both editions of each paper are read separately and must agree word for word; every kanji must carry the ministry's furigana |
| Answers | The ministry's answer key and its notices on excluded questions | Tests: every answer is one the question can take; exceptions only where the ministry gave notice |
| Translations and explanations | Written for this site (`content/`) | The writer; a solver not shown the key (it agreed on every scored question but one, 115B077, where textbooks differ from the key, and the explanation says so); and a second reviewer for every question |
| Word meanings | The English the exam prints, JMdict as written, or a cited dictionary entry | A test checks every meaning against the source it names. None is written by this project |

Explanations are study aids, not official, and may still be wrong: every question has a link to report a problem.

## Run it

```bash
npm install
```

```bash
npm run dev
```

| Command | What it does |
|---|---|
| `npm run check` | Typecheck, unit tests, production build and size gates (what CI runs before deploying) |
| `npm run data` | Download the sources and rebuild `data/official`, `public/data` and `data/report.md` (run by hand, then commit) |
| `npm run e2e` | End-to-end check in Chromium at desktop and phone sizes, against the production build (needs Playwright) |
| `node scripts/sheets.ts 115` | Work sheets of the questions as plain text, for writing and reviewing content |
| `node scripts/check-content.ts content/115/A001-025.json` | Check a file of written content |

`data/report.md` says what the last build found: counts, words without a source, readings the exam and JMdict give
differently. How content is written is in `content/README.md`.

### Adding an exam

Add its entry to `data/exams.json` (the ministry's PDF addresses, the booklet pages, the pass marks), run
`npm run data`, fix what the build reports, then write `content/<exam>/` from the sheets.

## Deploying

Pushing to `main` deploys to GitHub Pages through `.github/workflows/deploy.yml`. In the repository's settings, Pages
must have its source set to "GitHub Actions".

## Licence

Code: MIT (see `LICENSE`). Data: see `DATA-LICENSE.md`.
