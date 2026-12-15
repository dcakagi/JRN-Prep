// An exam paper (one PDF: the morning or the afternoon) as questions. The papers are typeset on a fixed grid, and
// the parser goes by that grid: where a line begins says what it is.
//
//   74.4 / 80.4   the question's number (two digits / one), and the lines of a scenario
//   86.5          a line of a question's text that carries on from the line before
//   98.5          the first line of a paragraph of a question's text
//  104.5          an option: "1．…"
//
// English that the exam prints under a term is set smaller, just below the line; furigana (in the ルビ付き
// edition) smaller still, just above. Anything between a question's text and its options that is not on the grid
// is a figure or a table, and is kept as a picture of that part of the page.
import { lines, type Line, type Page, type Run } from './pdf.ts'

/** Furigana over text[at, at + len). */
export type Mark = { at: number; len: number; rt: string }
/** English the exam prints under the term that begins at `at`. */
export type Gloss = { at: number; en: string }
/** A figure, placed before text[at]: a band of a page, top to bottom, in points from the top of the page. */
export type Fig = { at: number; page: number; top: number; bottom: number }
export type Block = { text: string; ruby: Mark[]; gloss: Gloss[]; figs: Fig[] }
/** kind: choose one, choose two, or work out a number. calc: for a number, what follows 解答： (①② 滴/分).
 * pictured: the options are pictures in the question's last figure, not text. */
export type RawQuestion = { no: number; kind: 'one' | 'two' | 'calc'; stem: Block; options: Block[]; calc?: string; scenario?: number; pictured?: boolean }
export type RawScenario = { from: number; to: number; text: Block }
export type RawPaper = { questions: RawQuestion[]; scenarios: RawScenario[]; notes: string[] }

const BODY = 12, FOOT = 775, PITCH = 24.1
const near = (a: number, b: number, tol = 1.5) => Math.abs(a - b) <= tol
const SUPER: Record<string, string> = { 0: '⁰', 1: '¹', 2: '²', 3: '³', 4: '⁴', 5: '⁵', 6: '⁶', 7: '⁷', 8: '⁸', 9: '⁹', '+': '⁺', '-': '⁻' }

/** seq: the run it is from. */
type Ch = { ch: string; x: number; w: number; page: number; line: number; seq: number; made?: boolean }
/** right, splitX: for an option that pairs two things, each of which may run over several lines, the right-hand
 * one and where it begins; `chars` is then the left-hand one, and the rule between them is put back at the end. */
type Builder = { chars: Ch[]; figs: { before: number; page: number; top: number; bottom: number }[]; right?: Ch[]; splitX?: number }
const RULE = ' ── '

const isWide = (ch: string) => (ch.codePointAt(0) ?? 0) > 0x2e7f || /[“”‘’…‥―─]/.test(ch)
const unit = (ch: string) => isWide(ch) ? 1 : ch === ' ' ? 0.25 : /[.,:;'|!il]/.test(ch) ? 0.3 : 0.5

/** The characters of a line, each with where it is: a run's width is shared out among its characters. */
function charsOf(l: Line, page: number, line: number, skip = 0): Ch[] {
  const out: Ch[] = []
  const runs = l.runs.slice(skip)
  let prev: Run | undefined
  for (const r of runs) {
    if (prev && r.str.trim()) {
      const gap = r.x - (prev.x + prev.w)
      // a rule drawn between the two halves of a pairing (疾患 ── 症状): nothing in the text says it is there
      if (gap >= 40 && !/^[1-5]．$/.test(prev.str.trim())) for (const ch of RULE) out.push({ ch, x: prev.x + prev.w, w: 0, page, line, seq: -1, made: true })
    }
    const chars = [...r.str]
    const total = chars.reduce((s, ch) => s + unit(ch), 0) || 1
    let x = r.x
    for (const ch of chars) { const w = r.w * unit(ch) / total; out.push({ ch, x, w, page, line, seq: r.seq }); x += w }
    if (r.str.trim()) prev = r
  }
  return out
}

const ascii = (ch: string | undefined) => !!ch && ch.charCodeAt(0) < 0x80 && ch.charCodeAt(0) > 0x20

/** A block's text from its characters: the spacing of the typesetting is dropped (a thin space stands between
 * Japanese and Latin, two-character words are spread out), and a space is kept only between Latin and Latin. */
function finish(whole: Builder, rubyRuns: Map<number, Run[]>, glossRuns: Map<number, Run[]>, baseRuns: Map<number, Run[]>, notes: string[], where: string): Block {
  const b: Builder = whole.right ? { ...whole, chars: [...whole.chars, ...[...RULE].map(ch => ({ ch, x: 0, w: 0, page: 0, line: -1, seq: -1, made: true })), ...whole.right] } : whole
  const keep: boolean[] = b.chars.map(() => true)
  for (let i = 0; i < b.chars.length; i++) {
    const c = b.chars[i].ch
    if (c === '　') { keep[i] = false; continue }
    if (c !== ' ') continue
    if (b.chars[i].made) continue
    let p = i - 1; while (p >= 0 && !keep[p]) p--
    let n = i + 1; while (n < b.chars.length && (b.chars[n].ch === ' ' || b.chars[n].ch === '　')) n++
    const prev = p >= 0 ? b.chars[p] : undefined, next = b.chars[n]
    if (!(ascii(prev?.ch) && ascii(next?.ch)) || prev?.made || next?.made) keep[i] = false
  }
  const at: number[] = []
  let text = ''
  for (let i = 0; i < b.chars.length; i++) { at.push(text.length); if (keep[i]) text += b.chars[i].ch }
  at.push(text.length)
  // the made-up rule keeps one space on each side
  if (/\n\n|^\n|\n$/.test(text)) notes.push(`${where}: an empty line in the text`)
  const linesIn = [...new Set(b.chars.map(c => c.line))].filter(l => l >= 0)

  // Furigana is drawn straight after what it stands over: the last character of the run before it. A reading
  // of two characters together (咳嗽, 今日) is centred on the end of that run, and takes in the first of the next.
  const ruby: Mark[] = []
  for (const line of linesIn) {
    const base = baseRuns.get(line) ?? []
    const of = (seq: number) => b.chars.map((c, i) => i).filter(i => b.chars[i].line === line && b.chars[i].seq === seq && keep[i] && !b.chars[i].made && b.chars[i].ch !== ' ')
    for (const r of rubyRuns.get(line) ?? []) {
      let pi = -1
      for (const [i, x] of base.entries()) if (x.seq < r.seq) pi = i
      const mine = pi >= 0 ? of(base[pi].seq) : []
      const from = mine[mine.length - 1]
      if (from === undefined) { notes.push(`${where}: furigana ${r.str} has nothing before it`); continue }
      const d = base[pi].x + base[pi].w - (r.x + r.w / 2)
      let to = from
      if (Math.abs(d) < 1.5) {
        const next = base[pi + 1] ? of(base[pi + 1].seq)[0] : undefined
        if (next === undefined) { notes.push(`${where}: furigana ${r.str} runs past the end`); continue }
        to = next
      } else if (Math.abs(d - 6) > 1.5 && Math.abs(d - 3) > 1.5) notes.push(`${where}: furigana ${r.str} stands oddly over ${b.chars[from].ch}`)
      ruby.push({ at: at[from], len: at[to] + b.chars[to].ch.length - at[from], rt: r.str.replace(/\s+/g, '') })
    }
  }
  ruby.sort((p, q) => p.at - q.at)
  for (let i = 1; i < ruby.length; i++) if (ruby[i].at < ruby[i - 1].at + ruby[i - 1].len) notes.push(`${where}: two readings over ${text.slice(ruby[i].at, ruby[i].at + ruby[i].len)}`)

  const gloss: Gloss[] = []
  for (const line of linesIn) for (const g of glossRuns.get(line) ?? []) {
    const idx = b.chars.map((c, i) => i).filter(i => b.chars[i].line === line && !b.chars[i].made && keep[i])
    let best = -1
    for (const i of idx) if (best < 0 || Math.abs(b.chars[i].x - g.x) < Math.abs(b.chars[best].x - g.x)) best = i
    if (best < 0 || Math.abs(b.chars[best].x - g.x) > 4) { notes.push(`${where}: the English ${g.str} is under nothing`); continue }
    gloss.push({ at: at[best], en: g.str.trim() })
  }
  gloss.sort((p, q) => p.at - q.at)
  return { text, ruby, gloss, figs: b.figs.map(f => ({ at: at[Math.min(f.before, b.chars.length)], page: f.page, top: f.top, bottom: f.bottom })) }
}

/** Reads a paper. `ruby`: the ルビ付き edition, whose furigana is read too. */
export function parsePaper(pages: Page[], opts: { ruby?: boolean } = {}): RawPaper {
  const notes: string[] = []
  const questions: RawQuestion[] = []
  const scenarios: RawScenario[] = []
  // what is above the next line of text, in the edition read: furigana stands higher than the letters
  const HEAD = opts.ruby ? 19 : 13

  /** cols: where its lines begin, the first of a paragraph last. lastEnd: where its last line ended. */
  type Open = { kind: 'stem' | 'option' | 'scenario'; b: Builder; cols: number[]; lastY: number; lastPage: number; lastEnd: number; glossUnder: boolean; fig?: { page: number; top: number } }
  // where a full line ends: the commonest right edge of the long lines
  const ends = new Map<number, number>()
  for (const p of pages) for (const l of lines(p.runs.filter(r => r.size === BODY && r.y < FOOT))) {
    const last = l.runs[l.runs.length - 1], end = Math.round(last.x + last.w)
    if (end > 480) ends.set(end, (ends.get(end) ?? 0) + 1)
  }
  const RIGHT = [...ends].sort((a, b) => b[1] - a[1])[0]?.[0] ?? 535
  const endOf = (l: Line) => { const last = l.runs[l.runs.length - 1]; return last.x + last.w }
  const BREAK: Ch = { ch: '\n', x: 0, w: 0, page: 0, line: -1, seq: -1, made: true }
  let open: Open | undefined
  let q: { no: number; stem: Builder; options: Builder[]; calc?: string; grid?: boolean; page: number; endY: number; endPage: number } | undefined
  let sc: { from: number; to: number; b: Builder } | undefined
  let expected = 1
  let lineId = 0
  const rubyRuns = new Map<number, Run[]>(), glossRuns = new Map<number, Run[]>(), baseRuns = new Map<number, Run[]>()
  const done: (() => void)[] = []

  const closeQuestion = (nextPage?: number, nextY?: number) => {
    if (!q) return
    const cur = q
    // no options in the text: they are pictures, numbered in the figure that follows the question
    if (!cur.options.length && cur.calc === undefined) {
      const bottom = nextPage === cur.endPage && nextY !== undefined ? nextY - 2 * PITCH : FOOT - 10
      cur.stem.figs.push({ before: cur.stem.chars.length, page: cur.endPage, top: cur.endY + 5, bottom })
    }
    done.push(() => {
      const where = `Q${cur.no}`
      const stem = finish(cur.stem, rubyRuns, glossRuns, baseRuns, notes, where)
      const options = cur.options.map((o, i) => finish(o, rubyRuns, glossRuns, baseRuns, notes, `${where}.${i + 1}`))
      const kind = cur.calc !== undefined ? 'calc' : /2つ選べ/.test(stem.text) ? 'two' : 'one'
      questions.push({ no: cur.no, kind, stem, options, ...(cur.calc !== undefined && { calc: cur.calc }), ...(!options.length && cur.calc === undefined && { pictured: true }) })
    })
    q = undefined
  }
  const closeScenario = () => {
    if (!sc) return
    const cur = sc
    done.push(() => scenarios.push({ from: cur.from, to: cur.to, text: finish(cur.b, rubyRuns, glossRuns, baseRuns, notes, `scenario ${cur.from}`) }))
    sc = undefined
  }
  /** A figure, if one stands between the block's last line and a line at y: a gap, or lines off the grid. */
  const figureBefore = (o: Open, page: number, y: number, most: number) => {
    const last = o.lastPage === page ? o.lastY : 87.1 - PITCH
    if (o.fig && o.fig.page === page) o.b.figs.push({ before: o.b.chars.length, page, top: o.fig.top, bottom: y - HEAD })
    else if (y - last > most) o.b.figs.push({ before: o.b.chars.length, page, top: last + (o.glossUnder ? 13 : 5), bottom: y - HEAD })
    o.fig = undefined
  }
  // an empty line is 2 × PITCH from line to line; a figure needs more room than that
  const GAP = 2 * PITCH + 4

  for (const p of pages) {
    const body = p.runs.filter(r => r.y < FOOT)
    const base = body.filter(r => r.size === BODY)
    // raised figures (m², ¹²³I) belong to the line they are raised from
    const raised = body.filter(r => r.size > 7.9 && r.size < 9 && r.str.trim())
    for (const r of raised) {
      const host = base.find(h => r.y < h.y && h.y - r.y < 7)
      if (host) base.push({ ...r, y: host.y, str: [...r.str].map(ch => SUPER[ch] ?? ch).join(''), size: BODY })
      else if (q) notes.push(`p${p.no}: small text ${JSON.stringify(r.str)} belongs to no line`)
    }
    const baseLines = lines(base)
    const small = body.filter(r => r.size <= 6.5 && r.str.trim())
    const eng = lines(body.filter(r => r.size > 7 && r.size <= 7.9 && r.str.trim()), 1)

    let prevY: number | undefined
    for (const l of baseLines) {
      const id = lineId++
      baseRuns.set(id, l.runs.filter(r => r.str.trim()).sort((a, b) => a.seq - b.seq))
      rubyRuns.set(id, small.filter(r => l.y - r.y > 8.5 && l.y - r.y < 14))
      // one term's English may come in several runs: put together what touches
      const under = eng.filter(g => g.y - l.y > 5 && g.y - l.y < 10).flatMap(g => {
        const out: Run[] = []
        for (const r of g.runs) { const last = out[out.length - 1]; if (last && r.x - (last.x + last.w) < 6) { last.str += r.str; last.w = r.x + r.w - last.x } else out.push({ ...r }) }
        return out
      })
      glossRuns.set(id, under)
      const text = l.runs.map(r => r.str).join('').replace(/\s+/g, '')
      const gap = prevY === undefined ? Infinity : l.y - prevY
      prevY = l.y
      const first = l.runs.find(r => r.str.trim())!
      const rest = l.runs.filter(r => r !== first && r.str.trim())

      // "次の文を読み 91〜93 の問いに答えよ。"
      const intro = /^次の文を読み(\d+)[〜～~](\d+)の問いに答えよ。?$/.exec(text)
      if (intro) {
        closeQuestion(); closeScenario()
        sc = { from: +intro[1], to: +intro[2], b: { chars: [], figs: [] } }
        open = { kind: 'scenario', b: sc.b, cols: [74.4, 86.5], lastY: l.y, lastPage: p.no, lastEnd: 0, glossUnder: false }
        continue
      }
      // a question: its number at the margin, a gap above it, its text at 98.5
      if (/^\d{1,3}$/.test(first.str.trim()) && +first.str === expected && l.x < 82 && gap > 30 && rest.length && near(rest[0].x, 98.5, 6)) {
        if (open?.kind === 'scenario') figureBefore(open, p.no, l.y, 2.5 * PITCH)
        closeQuestion(p.no, l.y)
        q = { no: expected++, stem: { chars: [], figs: [] }, options: [], page: p.no, endY: l.y, endPage: p.no }
        open = { kind: 'stem', b: q.stem, cols: [86.5, 98.5], lastY: l.y, lastPage: p.no, lastEnd: endOf(l), glossUnder: under.length > 0 }
        q.stem.chars.push(...charsOf({ ...l, runs: l.runs.slice(l.runs.indexOf(rest[0])) }, p.no, id))
        continue
      }
      // an option
      const opt = /^([1-5])．/.exec(first.str)
      if (q && opt && near(l.x, 104.5) && +opt[1] === q.options.length + 1 && !q.grid) {
        if (open?.kind === 'stem') figureBefore(open, p.no, l.y, GAP)
        const b: Builder = { chars: [], figs: [] }
        q.options.push(b)
        open = { kind: 'option', b, cols: [122.6], lastY: l.y, lastPage: p.no, lastEnd: endOf(l), glossUnder: under.length > 0 }
        // without the marker "1．"
        const all = charsOf(l, p.no, id).slice(2)
        const cut = all.findIndex(c => c.made)
        if (cut < 0) b.chars.push(...all)
        else { b.chars.push(...all.slice(0, cut)); b.right = all.slice(cut + RULE.length); b.splitX = b.right[0]?.x ?? Infinity }
        continue
      }
      if (!open) { if (questions.length || q) notes.push(`p${p.no}: a line belongs to nothing: ${text.slice(0, 30)}`); continue }
      // the grid of digits to mark under a calculation
      if (q?.calc !== undefined && /^\d\d+$/.test(text)) { q.grid = true; continue }
      const answer = /^解答：(.+)$/.exec(text)
      if (q && open.kind === 'stem' && answer) {
        q.calc = l.runs.map(r => r.str).join('').replace(/^\s*解答：\s*/, '').replace(/\s+(?=[①-⑨])/g, '').replace(/\s+/g, ' ').trim()
        continue
      }
      // the box that says a picture is in the booklet: 別冊 / No. 1
      if (open.kind === 'option' && /^(別冊|No\.?\d+)$/.test(text)) continue
      if (open.kind === 'option') {
        // an option carries on under itself; one that pairs two things, under the half that carries on
        if (l.x < 108 || (l.x > 124 && !(open.b.right && l.x >= open.b.splitX! - 8))) notes.push(`p${p.no}: an option carries on at ${l.x.toFixed(1)}: ${text.slice(0, 30)}`)
        const more = charsOf(l, p.no, id)
        if (open.b.right && l.x >= open.b.splitX! - 8) open.b.right.push(...more)
        else open.b.chars.push(...more)
        continue
      }
      const onGrid = open.cols.some(c => near(l.x, c))
      const same = open.lastPage === p.no
      // off the grid: a paragraph set in from the margin if it keeps the step of the lines, else part of a figure
      if (!onGrid && (open.fig || (same && !near(l.y - open.lastY, PITCH)))) {
        const last = same ? open.lastY : 87.1 - PITCH
        open.fig ??= { page: p.no, top: last + (open.glossUnder ? 13 : 5) }
        continue
      }
      const hadFig = open.b.figs.length
      figureBefore(open, p.no, l.y, GAP)
      // a new line where the paper has one: after a line that stopped short, a figure or an empty line, or at an indent
      const para = open.b.chars.length > 0 && (open.lastEnd < RIGHT - 18 || open.b.figs.length > hadFig || (same && l.y - open.lastY > PITCH + 9) || near(l.x, open.cols[open.cols.length - 1]))
      if (para) open.b.chars.push(BREAK)
      open.b.chars.push(...charsOf(l, p.no, id))
      open.lastY = l.y; open.lastPage = p.no; open.lastEnd = endOf(l); open.glossUnder = under.length > 0
      if (q && open.kind === 'stem') { q.endY = l.y; q.endPage = p.no }
    }
  }
  closeQuestion(); closeScenario()
  for (const f of done) f()
  questions.sort((a, b) => a.no - b.no)
  scenarios.sort((a, b) => a.from - b.from)
  scenarios.forEach((s, i) => { for (const x of questions) if (x.no >= s.from && x.no <= s.to) x.scenario = i })
  return { questions, scenarios, notes }
}
