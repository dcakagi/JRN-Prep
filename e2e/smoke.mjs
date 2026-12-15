// End to end, in a real browser, against the production build: `npm run build`, then `npm run e2e`.
// Needs Playwright where Node finds it (it is not a dependency of the app). Screenshots go to e2e/out.
import { spawn } from 'node:child_process'
import { mkdirSync, readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const { chromium, devices } = createRequire(import.meta.url)('playwright')
const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..')
const out = path.join(root, 'e2e/out')
mkdirSync(out, { recursive: true })
const URL = 'http://localhost:5221/'

const server = spawn(process.execPath, [path.join(root, 'node_modules/vite/bin/vite.js'), 'preview'], { cwd: root, stdio: 'pipe' })
let over = false
server.on('exit', () => { if (!over) { console.error('the preview server stopped: is something else on its port?'); process.exit(1) } })
process.on('exit', () => server.kill())
for (let i = 0; ; i++) {
  try { if ((await fetch(URL)).ok) break } catch { /* not yet */ }
  if (i > 100) throw new Error('the preview server did not start')
  await new Promise(r => setTimeout(r, 100))
}

let failed = 0
const check = (ok, what) => { console.log(`${ok ? '  ok  ' : '  FAIL'} ${what}`); if (!ok) failed++ }

// the answers, from the ministry's key: the page does not say before a question is answered
const official = JSON.parse(readFileSync(path.join(root, 'data/official/115.json'), 'utf8'))
const byId = new Map(official.questions.map(q => [q.id, q]))
const POINTS = { h: 1, i: 1, j: 2 }
/** The question on screen, by its heading: 第115回 午前 18 is 115A018. */
async function onScreen(page) {
  const name = await page.locator('.q-name').first().innerText()
  const m = /第(\d+)回\s*(午前|午後)\s*(\d+)/.exec(name)
  return `${m[1]}${m[2] === '午前' ? 'A' : 'B'}${m[3].padStart(3, '0')}`
}
/** Answers the question on screen, rightly or not; returns what was given. */
async function give(page, q, right) {
  const want = q.answers[0] ?? [1]
  if (q.kind === 'calc') {
    const digits = right ? want : want.map(d => (d + 1) % 10)
    for (const [i, d] of digits.entries()) await page.getByLabel(`Digit ${i + 1}`).fill(String(d))
    return digits
  }
  const n = q.pictured ?? q.options.length
  const all = Array.from({ length: n }, (_, i) => i + 1)
  const pick = right ? want : q.kind === 'two' ? all.filter(x => !want.includes(x)).slice(0, 2) : [all.find(x => !q.answers.flat().includes(x))]
  for (const x of pick) await page.locator('.opts > li').nth(x - 1).locator('.opt').click()
  return pick
}

const browser = await chromium.launch()
for (const [name, opts] of [['desktop', { viewport: { width: 1100, height: 900 } }], ['phone', { ...devices['Pixel 7'] }]]) {
  console.log(`— ${name}`)
  const context = await browser.newContext(opts)
  const page = await context.newPage()
  const errors = []
  page.on('pageerror', e => errors.push(e.message))
  await page.goto(URL)
  await page.getByRole('heading', { name: 'Welcome' }).waitFor()
  await page.getByLabel('Words I already know').selectOption('4')
  await page.getByRole('button', { name: 'Start' }).click()
  await page.locator('.home').waitFor()
  check(await page.getByText('0 of 240 answered').count() === 1, 'the first visit is set up, and home shows 240 questions')

  // practice: one right, one wrong, then a reload
  await page.goto(URL + '#practice')
  await page.getByRole('button', { name: /^Start: 240 questions/ }).click()
  for (const right of [true, false]) {
    const id = await onScreen(page)
    await give(page, byId.get(id), right)
    await page.getByRole('button', { name: /Check answer/ }).click()
    await page.locator('.explained').waitFor()
    const verdict = await page.locator('.explained .verdict').first().innerText()
    check(right ? verdict.startsWith('Right') : verdict.startsWith('Not this time'), `${id} answered ${right ? 'rightly' : 'wrongly'}: "${verdict.split('.')[0]}"`)
    check(await page.locator('.explained .why').count() === 1, `${id} has its explanation`)
    if (right) await page.screenshot({ path: path.join(out, `${name}-answered.png`), fullPage: true })
    await page.getByRole('button', { name: /Next question/ }).click()
  }
  // what was answered is written as it is answered; the run's place a moment after the next question shows
  await page.getByText('Question 3 of 240').waitFor()
  await page.waitForTimeout(300)
  await page.reload()
  await page.locator('.question').waitFor()
  check((await page.locator('.progress').first().innerText()).includes('Question 3 of 240'), 'after a reload the run goes on at question 3')
  await page.goto(URL + '#stats')
  check((await page.locator('table').first().innerText()).includes('1/50'), 'stats count the compulsory question answered rightly')

  // a word, from a question
  await page.goto(URL + '#q/115A013')
  await page.getByRole('button', { name: 'Show the answer' }).click()
  await page.locator('.chips button').first().click()
  await page.locator('.sheet').waitFor()
  check((await page.locator('.sheet .meaning').innerText()).length > 0, 'a word of a question opens with its meaning')
  await page.keyboard.press('Escape')

  // a word card
  await page.goto(URL + '#cards')
  await page.getByRole('button', { name: /^Show/ }).click()
  await page.getByRole('button', { name: /Knew it/ }).click()
  await page.waitForTimeout(200)
  check((await page.locator('.progress').first().innerText()).includes('1 known'), 'a card known at first sight counts as known')
  if (errors.length) check(false, `no errors in the page: ${errors.join('; ')}`)
  else check(true, 'no errors in the page')

  if (name === 'desktop') {
    // a short mock exam, three answered wrongly, scored against a count by hand
    await page.goto(URL + '#mock')
    await page.getByRole('button', { name: /Short mix/ }).click()
    await page.locator('.mock').waitFor()
    const given = new Map()
    for (let i = 0; i < 25; i++) {
      const id = await onScreen(page)
      given.set(id, await give(page, byId.get(id), i >= 3))
      if (i < 24) await page.getByRole('button', { name: 'Next ›' }).click()
      else await page.getByRole('button', { name: 'Overview', exact: true }).click()
    }
    page.once('dialog', d => d.accept())
    await page.getByRole('button', { name: 'Finish the exam' }).click()
    await page.getByRole('heading', { name: /result/ }).waitFor()
    const want = { h: [0, 0], rest: [0, 0] }
    for (const [id, g] of given) {
      const q = byId.get(id)
      if (!q.answers.length) continue
      const part = q.section === 'h' ? want.h : want.rest
      const sorted = q.kind === 'two' ? [...g].sort((a, b) => a - b) : g
      part[1] += POINTS[q.section]
      if (q.answers.some(a => a.join() === sorted.join())) part[0] += POINTS[q.section]
    }
    const table = await page.locator('table').innerText()
    check(table.includes(`${want.h[0]} / ${want.h[1]} points`) && table.includes(`${want.rest[0]} / ${want.rest[1]} points`), `the mock exam is marked as counted by hand: 必修 ${want.h[0]}/${want.h[1]}, the rest ${want.rest[0]}/${want.rest[1]}`)
    await page.screenshot({ path: path.join(out, 'desktop-mock-result.png'), fullPage: true })

    // a backup, into a browser that has never seen the app
    await page.goto(URL + '#settings')
    const [download] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Save to a file' }).click()])
    const file = path.join(out, 'backup.json')
    await download.saveAs(file)
    const fresh = await browser.newContext({ viewport: { width: 1100, height: 900 } })
    const other = await fresh.newPage()
    await other.goto(URL + '#settings')
    await other.getByText('Your progress').waitFor()
    await other.locator('input[type=file]').setInputFiles(file)
    await other.getByRole('button', { name: 'Replace this device with it' }).waitFor()
    other.once('dialog', d => d.accept())
    // the import reloads the page once it has written everything
    await Promise.all([other.waitForEvent('load'), other.getByRole('button', { name: 'Replace this device with it' }).click()])
    await other.getByText('Your progress').waitFor()
    await other.evaluate(() => { location.hash = '#home' })
    await other.locator('.home').waitFor({ timeout: 8000 }).catch(() => {})
    const home = await other.locator('main').innerText()
    check(/2[0-9] of 240 answered/.test(home), `a backup moves progress to another browser: "${home.match(/\d+ of 240 answered/)?.[0] ?? home.slice(0, 120)}"`)
    await fresh.close()

    // offline, once the service worker has kept the app
    await page.goto(URL)
    await page.evaluate(() => navigator.serviceWorker.ready.then(() => true))
    await page.waitForTimeout(1500)
    await context.setOffline(true)
    await page.goto(URL + '#q/115B077')
    const offline = await page.locator('.question').waitFor({ timeout: 8000 }).then(() => true, () => false)
    check(offline, 'a question opens with the network off')
    await context.setOffline(false)
  }
  await page.goto(URL + '#q/115A091')
  await page.locator('.question').waitFor()
  await page.screenshot({ path: path.join(out, `${name}-case.png`), fullPage: false })
  await context.close()
}
await browser.close()
over = true
server.kill()
console.log(failed ? `${failed} failed` : 'all passed')
process.exit(failed ? 1 : 0)
