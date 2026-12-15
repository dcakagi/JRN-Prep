// The shapes of the data: what the build takes from the ministry's papers (data/official), what is written for
// this site (content), and the files the app reads (public/data).

/** 必修 (compulsory), 一般 (general), 状況設定 (case-based). */
export type Section = 'h' | 'i' | 'j'
export const SECTION_NAME: Record<Section, [ja: string, en: string]> = { h: ['必修問題', 'Compulsory'], i: ['一般問題', 'General'], j: ['状況設定問題', 'Case-based'] }
/** A question's points: 状況設定 counts double. */
export const POINTS: Record<Section, number> = { h: 1, i: 1, j: 2 }

/** A picture: its file under data/img, and its size in pixels. */
export type Img = { f: string; w: number; h: number }

/** How the ministry marked a question it left out or allowed several answers to. */
export type Notice = { kind: 'excluded' | 'several'; handling: string; reason: string; url: string }

/** A question as the paper has it. Texts are in the form of core/rich.ts.
 * kind: choose one, choose two, or work out a number (calc says what the answer's digits stand in: ①② 滴/分).
 * pictured: the options are that many pictures in the last figure, not text.
 * figs: the figures its text places with {#n}. booklet: the photographs of the separate booklet (別冊).
 * answers: every answer marked right, each as option numbers in order, or as the digits of a number; none when the
 * question was left out of the marking. */
export type OfficialQuestion = {
  id: string; paper: 'A' | 'B'; no: number; section: Section
  kind: 'one' | 'two' | 'calc'
  stem: string; options: string[]
  pictured?: number; calc?: string
  figs?: Img[]; booklet?: Img[]
  scenario?: string
  answers: number[][]
  notice?: Notice
}
export type OfficialScenario = { id: string; paper: 'A' | 'B'; from: number; to: number; text: string; figs?: Img[] }
/** A term the exam prints English under: as printed, how it is read (from the furigana edition), the English, and
 * the questions and scenarios it is in. */
export type OfficialTerm = { term: string; read: string; en: string; in: string[] }
export type Official = {
  exam: number; name: string; date: string
  /** Where the ministry publishes the papers, and the results with the pass marks. */
  page: string; results: string
  /** Points needed and points possible: of the compulsory questions, and of the rest. */
  pass: { hisshu: [number, number]; rest: [number, number] }
  files: Record<string, string>
  scenarios: OfficialScenario[]
  questions: OfficialQuestion[]
  terms: OfficialTerm[]
}

/** The subjects of the exam's published outline (出題基準), by a short name. */
export const SUBJECTS = {
  jintai: ['人体の構造と機能', 'Structure and function of the body'],
  shippei: ['疾病の成り立ちと回復の促進', 'Disease and recovery'],
  shakai: ['健康支援と社会保障制度', 'Health support and social security'],
  kiso: ['基礎看護学', 'Fundamentals of nursing'],
  seijin: ['成人看護学', 'Adult nursing'],
  ronen: ['老年看護学', 'Gerontological nursing'],
  shoni: ['小児看護学', 'Pediatric nursing'],
  bosei: ['母性看護学', 'Maternity nursing'],
  seishin: ['精神看護学', 'Psychiatric nursing'],
  zaitaku: ['地域・在宅看護論', 'Community and home care nursing'],
  togo: ['看護の統合と実践', 'Integration and practice of nursing'],
} as const
export type Subject = keyof typeof SUBJECTS

/** What is written for a question, for this site: none of it is the ministry's.
 * en: the question in English. why: why the official answer is the answer. each: a line on every option, in
 * order. japan: what a nurse trained elsewhere would not know (law, systems, statistics). refs: where to check.
 * check: how it was checked: reviewed by a second pass, and what a solver who was not shown the key answered. */
export type Content = {
  id: string
  subject: Subject
  en: { stem: string; options: string[] }
  why: string
  each: string[]
  japan?: string
  refs?: { label: string; url: string }[]
  check: { reviewed: boolean; blind?: number[] | null; note?: string }
}
export type ScenarioContent = { id: string; en: string }

/** A word span in a text: text[at, at + len) is the word of row `row` of the vocabulary. */
export type Span = [at: number, len: number, row: number]

/** A question as the app reads it: the official one, with what was written for it, and the words found in it.
 * w: the words of the stem, then of each option. */
export type Question = OfficialQuestion & { c?: Omit<Content, 'id'>; w: Span[][] }
export type Scenario = OfficialScenario & { en?: string; w: Span[] }
export type PaperFile = { exam: number; paper: 'A' | 'B'; scenarios: Scenario[]; questions: Question[] }

/** The vocabulary, as columns: all the app needs to list words, choose a card and show a word's popup.
 * id: JMdict's entry number (or x: and a name, for a term from another source). f: the form as the exam writes it.
 * r: its reading. g: a short meaning. l: JLPT level 5 to 1, 0 where no list has it. n: how often the exam has it.
 * k: where its meaning is from: e the exam's own English, j JMdict, o another cited source.
 * t: 1 for a word of the questions' own wording (どれか, 適切, 2つ選べ), counted in the stems' last sentences. */
export type VocabIndex = { id: string[]; f: string[]; r: string[]; g: string[]; l: string; n: number[]; k: string; t: string }
/** More of a word: all its senses (JMdict's, with part of speech and notes; `main` is the one the short meaning is
 * from), the exam's English if it prints any, where the meaning is from, sentences of the exam that have the word
 * (each with the question it is from, where in that question, and its English where this site has one), and the
 * questions it is in. */
export type VocabDetail = {
  s: { p: string; g: string[]; n?: string }[]
  main?: number
  en?: string
  src: { name: string; url?: string }
  ex: Example[]
  q: string[]
}
/** part: 0 for the question's text, 1 and up for an option, −1 for its scenario. from, to: the word in `rich`'s
 * plain text. */
export type Example = { rich: string; q: string; part: number; from: number; to: number; en?: string }
export const VOCAB_CHUNK = 200

export type ExamInfo = Pick<Official, 'exam' | 'name' | 'date' | 'page' | 'results' | 'pass'> & { count: number; written: number }
/** The first file the app reads. qs: every question's id, section and subject, for choosing without reading the
 * papers: ids in order, then one letter each. */
export type Index = {
  v: 1; built: string
  exams: ExamInfo[]
  q: { id: string[]; sec: string; kind: string; sub: string[] }
  vocab: VocabIndex
}
