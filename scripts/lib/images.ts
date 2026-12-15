// Pictures cut from the papers: a figure or table inside a question, and the photographs of the booklet (別冊).
import { createCanvas } from '@napi-rs/canvas'
import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import path from 'node:path'
import sharp from 'sharp'

const require = createRequire(import.meta.url)
const dist = path.dirname(require.resolve('pdfjs-dist/package.json'))

type Doc = { getPage(n: number): Promise<any>; destroy(): Promise<void> }
const docs = new Map<string, Promise<Doc>>()
async function open(file: string): Promise<Doc> {
  let d = docs.get(file)
  if (!d) {
    const { getDocument } = await import('pdfjs-dist/legacy/build/pdf.mjs')
    d = getDocument({
      data: new Uint8Array(readFileSync(file)),
      cMapUrl: path.join(dist, 'cmaps') + path.sep, cMapPacked: true,
      standardFontDataUrl: path.join(dist, 'standard_fonts') + path.sep, verbosity: 0,
    }).promise as unknown as Promise<Doc>
    docs.set(file, d)
  }
  return d
}
export async function closeAll() { for (const d of docs.values()) await (await d).destroy(); docs.clear() }

const pages = new Map<string, Promise<{ png: Buffer; width: number; height: number }>>()
/** A page as a picture, `scale` pixels to the point. */
function render(file: string, pageNo: number, scale: number) {
  const key = `${file}#${pageNo}@${scale}`
  let got = pages.get(key)
  if (!got) {
    got = (async () => {
      const page = await (await open(file)).getPage(pageNo)
      const view = page.getViewport({ scale })
      const canvas = createCanvas(Math.ceil(view.width), Math.ceil(view.height))
      const ctx = canvas.getContext('2d')
      ctx.fillStyle = '#fff'
      ctx.fillRect(0, 0, canvas.width, canvas.height)
      await page.render({ canvasContext: ctx as unknown as CanvasRenderingContext2D, viewport: view, canvas: canvas as unknown as HTMLCanvasElement }).promise
      return { png: canvas.toBuffer('image/png'), width: canvas.width, height: canvas.height }
    })()
    pages.set(key, got)
  }
  return got
}

export type Picture = { webp: Buffer; width: number; height: number }

/** A band of a page (top to bottom, in points from the top of the page), trimmed of its white margins, no wider
 * than `maxWidth` pixels. The booklet's photographs are stored in strips 3.6 points high, which show as hairlines
 * unless a strip is a whole number of pixels: hence the scale of 2.5 and its multiples. */
export async function cut(file: string, pageNo: number, top: number, bottom: number, opts: { maxWidth?: number; quality?: number; scale?: number } = {}): Promise<Picture> {
  const scale = opts.scale ?? 2.5
  const page = await render(file, pageNo, scale)
  const y0 = Math.max(0, Math.floor(top * scale)), y1 = Math.min(page.height, Math.ceil(bottom * scale))
  if (y1 - y0 < 8) throw new Error(`nothing to cut on page ${pageNo} of ${path.basename(file)}: ${top} to ${bottom}`)
  const band = await sharp(page.png).extract({ left: 0, top: y0, width: page.width, height: y1 - y0 }).png().toBuffer()
  const trimmed = await sharp(band).trim({ background: '#ffffff', threshold: 12 }).extend({ top: 6, bottom: 6, left: 6, right: 6, background: '#ffffff' }).png().toBuffer({ resolveWithObject: true })
  const max = opts.maxWidth ?? 880
  const out = await sharp(trimmed.data).resize({ width: Math.min(max, trimmed.info.width), withoutEnlargement: true }).webp({ quality: opts.quality ?? 72, effort: 6 }).toBuffer({ resolveWithObject: true })
  return { webp: out.data, width: out.info.width, height: out.info.height }
}
