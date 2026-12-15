# Data: sources and licences

| What | Source | Terms |
|---|---|---|
| Exam papers, furigana, English printed under terms, figures, answer keys, notices on excluded questions (`data/official`, `public/data/q-*.json`, `public/data/img`) | 出典：厚生労働省ホームページ, [第115回看護師国家試験の問題および正答](https://www.mhlw.go.jp/seisakunitsuite/bunya/kenkou_iryou/iryou/topics/tp260424-03_04_05.html) and [合格発表](https://www.mhlw.go.jp/general/sikaku/successlist/2026/siken03_04_05/about.html) | The ministry's site terms, 公共データ利用規約（第1.0版）(PDL 1.0). This project has edited the material: the text is re-set from the PDFs, figures are cut from the pages and reduced in size. It is not published by the ministry, and the ministry has no part in this project |
| Word meanings, readings, parts of speech | [JMdict](https://www.edrdg.org/jmdict/j_jmdict.html), © Electronic Dictionary Research and Development Group, through [jmdict-simplified](https://github.com/scriptin/jmdict-simplified) | [CC BY-SA 4.0](https://www.edrdg.org/edrdg/licence.html) |
| JLPT levels of words | [yomitan-jlpt-vocab](https://github.com/stephenmk/yomitan-jlpt-vocab) by Stephen Kraus, from [Jonathan Waller's JLPT lists](https://www.tanos.co.uk/jlpt/) | CC BY-SA 4.0; Waller's lists CC BY. No list is official |
| English of 31 terms JMdict lacks (`data/overrides/glossary.json`) | [Life Science Dictionary](https://lsd-project.jp/), Database Center for Life Science (DBCLS) | Each entry quotes the dictionary and links to its page |
| Translations, explanations, notes on Japan, subjects (`content/`) | Written for this project | CC BY-SA 4.0 |

The vocabulary files under `public/data/v-*.json` and `public/data/index.json` combine JMdict and the level lists
and are CC BY-SA 4.0 as a whole.

## What was changed

Nothing in the ministry's text is reworded. Furigana and the English under terms are kept where the paper prints
them; a figure is kept as a picture of that part of the page. A word's short meaning is the leading glosses of one or
two of JMdict's senses, chosen by number in `data/overrides/senses.json` where the first sense is not the one the
exam uses; glosses may lose a closing note in brackets, never a word of their own. Where the exam reads a word in a
way JMdict does not list (the medical reading 足関節 そくかんせつ), `data/overrides/readings.json` says so.
