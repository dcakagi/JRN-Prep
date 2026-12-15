// Reads the study data (public/data), each file once. The index comes first; a paper's questions and a stretch of
// the vocabulary's details are read when something shows them.
import { VOCAB_CHUNK, type Index, type PaperFile, type Question, type Scenario, type VocabDetail } from './types.ts'

const base = `${import.meta.env.BASE_URL}data/`
const read = async <T>(name: string): Promise<T> => {
  const res = await fetch(base + name)
  if (!res.ok) throw new Error(`could not read ${name} (${res.status})`)
  return await res.json() as T
}
const once = new Map<string, Promise<unknown>>()
const cached = <T>(name: string): Promise<T> => {
  let p = once.get(name) as Promise<T> | undefined
  if (!p) { p = read<T>(name); once.set(name, p); p.catch(() => once.delete(name)) }
  return p
}

export const loadIndex = () => cached<Index>('index.json')
/** The file of a question's paper: 115A001 is in q-115a.json. */
export const paperOf = (id: string) => `q-${id.slice(0, 3)}${id[3].toLowerCase()}.json`
export const loadPaper = (id: string) => cached<PaperFile>(paperOf(id))
export const imgUrl = (file: string) => `${base}img/${file}`

export async function loadQuestion(id: string): Promise<{ q: Question; scenario?: Scenario }> {
  const paper = await loadPaper(id)
  const q = paper.questions.find(x => x.id === id)
  if (!q) throw new Error(`no question ${id}`)
  return { q, scenario: q.scenario ? paper.scenarios.find(s => s.id === q.scenario) : undefined }
}
export async function loadQuestions(ids: string[]): Promise<Question[]> {
  const papers = new Map<string, PaperFile>()
  for (const name of new Set(ids.map(paperOf))) papers.set(name, await cached<PaperFile>(name))
  return ids.map(id => papers.get(paperOf(id))!.questions.find(q => q.id === id)!)
}
export async function loadWord(row: number): Promise<VocabDetail> {
  const chunk = await cached<VocabDetail[]>(`v-${String(Math.floor(row / VOCAB_CHUNK)).padStart(2, '0')}.json`)
  return chunk[row % VOCAB_CHUNK]
}
