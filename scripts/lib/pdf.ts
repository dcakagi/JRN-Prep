// Reads a PDF as positioned text: every run of text with where it is on the page and how large it is set.
// The exam papers are typeset, not scanned, so this is all the extraction needs.
import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import path from 'node:path'

/** A run of text as the PDF draws it. x, y: the left end of its baseline, y measured from the top of the page.
 * w: its width. size: its type size. seq: its place in the order the PDF draws things. */
export type Run = { str: string; x: number; y: number; w: number; size: number; seq: number }
export type Page = { no: number; width: number; height: number; runs: Run[] }

const require = createRequire(import.meta.url)
const dist = path.dirname(require.resolve('pdfjs-dist/package.json'))

export async function readPdf(file: string): Promise<Page[]> {
  const { getDocument } = await import('pdfjs-dist/legacy/build/pdf.mjs')
  const doc = await getDocument({
    data: new Uint8Array(readFileSync(file)),
    cMapUrl: path.join(dist, 'cmaps') + path.sep, cMapPacked: true,
    standardFontDataUrl: path.join(dist, 'standard_fonts') + path.sep,
    useSystemFonts: false, verbosity: 0,
  }).promise
  const pages: Page[] = []
  for (let no = 1; no <= doc.numPages; no++) {
    const page = await doc.getPage(no)
    const view = page.getViewport({ scale: 1 })
    const [x0, , , y1] = page.view
    const text = await page.getTextContent({ disableNormalization: true })
    const runs: Run[] = []
    let seq = 0
    for (const it of text.items) {
      if (!('str' in it) || !it.str) continue
      const [a, b, , , e, f] = it.transform as number[]
      runs.push({ str: it.str, x: e - x0, y: y1 - f, w: it.width, size: Math.round(Math.hypot(a, b) * 10) / 10, seq: seq++ })
    }
    pages.push({ no, width: view.width, height: view.height, runs })
  }
  await doc.destroy()
  return pages
}

/** Runs that share a baseline, left to right. */
export type Line = { y: number; x: number; runs: Run[] }

/** The runs of a page as lines: those whose baselines are within `tol` of each other, top to bottom. */
export function lines(runs: Run[], tol = 2): Line[] {
  const sorted = [...runs].sort((p, q) => p.y - q.y || p.x - q.x)
  const out: Line[] = []
  for (const r of sorted) {
    const last = out[out.length - 1]
    if (last && Math.abs(last.y - r.y) <= tol) last.runs.push(r)
    else out.push({ y: r.y, x: r.x, runs: [r] })
  }
  for (const l of out) { l.runs.sort((p, q) => p.x - q.x || p.seq - q.seq); l.x = l.runs[0].x }
  return out
}
