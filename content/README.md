# Written content

Everything under `content/` is written for this site. None of it is the ministry's: the questions, their furigana,
the English printed under terms and the answers come from the ministry's papers (`data/official`), and are never
edited by hand.

One file covers a stretch of a paper and is named for it: `content/115/A001-025.json` is exam 115, morning paper
(A; B is the afternoon), questions 1 to 25. Work sheets with the questions as plain text are made by
`node scripts/sheets.ts 115` in `content/.work/115/` (not committed). A file is checked with:

```bash
node scripts/check-content.ts content/115/A001-025.json
```

## Who it is for

A nurse who trained outside Japan and reads Japanese at about JLPT N3 or below, preparing for the 看護師国家試験.
They know nursing. What they lack is the Japanese, and what is particular to Japan: its laws, its insurance and
care systems, its national statistics, its terms.

## The file

```json
{
  "questions": [
    {
      "id": "115A005",
      "subject": "shakai",
      "en": {
        "stem": "Whose work is it to draw up a home care service plan (care plan)?",
        "options": ["Nurse", "Certified care worker", "Care manager (long-term care support specialist)", "Mental health social worker"]
      },
      "why": "Under the Long-Term Care Insurance system, the 居宅サービス計画 (home care service plan, the ケアプラン) for a person living at home is drawn up by a 介護支援専門員 (care manager). The stem's 業務とする means 'has as their job'.",
      "each": [
        "Incorrect: A 看護師 (nurse) gives care and may sit on the care team, but writing the plan is not the nurse's statutory role.",
        "Incorrect: A 介護福祉士 (certified care worker) provides hands-on care.",
        "Correct: The 介護支援専門員 (care manager) assesses needs and writes the care plan.",
        "Incorrect: A 精神保健福祉士 (mental health social worker) supports people with mental disorders in daily and social life."
      ],
      "japan": "介護保険法 (Long-Term Care Insurance Act): people certified as needing care receive services according to a care plan. Care managers are licensed by prefectures; most are nurses, care workers or social workers with at least five years of practice.",
      "check": { "reviewed": false }
    }
  ],
  "scenarios": [
    { "id": "115A091s", "en": "Mr. A (80 years old, male, care level 2) lives alone. …" }
  ]
}
```

| Field | What it holds |
|---|---|
| `id` | The question's id, as on the sheet. |
| `subject` | One of: `jintai` (structure and function of the body), `shippei` (disease and recovery), `shakai` (health support and social security: law, statistics, public health), `kiso` (fundamentals of nursing), `seijin` (adult), `ronen` (gerontological), `shoni` (pediatric), `bosei` (maternity), `seishin` (psychiatric), `zaitaku` (community and home care), `togo` (integration and practice: management, disaster, international). |
| `en.stem` | The question in English. Faithful, sentence for sentence; keep the paragraphs of the Japanese (a line break where it has one). Translate the question as asked, including what it says to do (適切なのはどれか: "Which is appropriate?"; 2つ選べ: "Choose two."). |
| `en.options` | Each option in English, in order. For an option that is only ①, write ①. Empty list for a calculation or a question whose options are pictures. |
| `why` | Why the official answer is the answer: 40 to 110 words. Lead with the fact or the reasoning that decides it. Quote the two to five Japanese words that carry the question, each followed by its English in brackets. |
| `each` | One line for every option, in order, 30 words at most. Each begins `Correct: ` or `Incorrect: ` (or `Not scored: ` for every option of a question the ministry left out of the marking). For a question whose options are pictures, one line for each picture. Empty for a calculation. |
| `japan` | Only where it helps: what a nurse trained elsewhere would not know. The law by its Japanese name and its usual English name, the system, the year and source of a statistic. Leave the field out otherwise. |
| `refs` | Only pages you opened in this session and found to say what you cite: `{ "label": "…", "url": "https://…" }`. Leave out otherwise. Never an address from memory. |
| `check` | `{ "reviewed": false }` when written; the reviewer sets `true`. A reviewer who changed something says what in `check.note`. |

A scenario (`scenarios`) is the shared case of a group of questions: translate it once, by its id.

## Rules

1. **The official answer is the answer.** Explain why it is right. If you think the key is doubtful, still explain
   the key's answer, and say what the doubt is in `check.note`.
2. **No invented facts.** Do not quote a figure, a year, an article number or a threshold unless you are sure of
   it. Where you are not, say what the question tests and leave the number out.
3. **Translate; do not improve.** The English is to help read the Japanese, so it follows the Japanese closely,
   including its awkward turns. Use the English the exam itself prints under a term where the sheet shows one.
4. **Teach the Japanese that matters.** Name the words on which the question turns: the question's own wording
   (誤っている, 最も優先度が高い), and the terms. Do not lecture on basic nursing.
5. **Plain text.** No markdown, no brackets `[ ] { }`, no furigana marks, no HTML. Japanese in Japanese script,
   English in brackets after it.
6. **Special cases.** A question left out of the marking: say so in `why`, with the ministry's reason, explain what
   can be said about each option, and begin every line of `each` with `Not scored: `. A question with several
   accepted answers: every accepted option begins `Correct: `, and `why` says the ministry accepted each. A
   calculation: `why` shows the working, step by step.
