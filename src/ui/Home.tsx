import { useMemo } from 'react'
import { standing } from '../core/cards.ts'
import { needed } from '../core/score.ts'
import { useApp, useSession } from './ctx.ts'
import { ReadingChoices } from './Settings.tsx'
import { Bar, tally } from './Stats.tsx'
import { percent } from './text.ts'

export function Home() {
  const { s } = useApp()
  useSession(s)
  const q = s.index.q
  const exam = s.index.exams[0]
  const st = (id: string) => s.standingOf(id)
  const all = tally(q.id, st), h = tally(q.id.filter((_, i) => q.sec[i] === 'h'), st)
  const cards = useMemo(() => {
    let known = 0
    for (const c of s.cards.values()) if (standing(c) === 'known') known++
    return { known, due: s.dueNow(), fresh: s.fresh().length }
  }, [s, s.version]) // eslint-disable-line react-hooks/exhaustive-deps

  if (!s.settings.setup) return (
    <section className="panel">
      <h1>Welcome</h1>
      <p>Real questions of the <span lang="ja">{exam.name}</span> with the official answers, each explained in English, and cards for the words the exam uses. Two things first, so the reading help fits you. Both can be changed later in Settings.</p>
      <ReadingChoices />
      <div className="buttons"><button className="go" onClick={() => void s.set({ setup: true })}>Start</button></div>
    </section>
  )
  const run = s.run && s.run.at < s.run.ids.length ? s.run : undefined
  const needH = needed(h.all, exam.pass.hisshu)
  return (
    <section className="home">
      <div className="panel">
        <h1 lang="ja">{exam.name}</h1>
        <p className="muted small">{exam.count} questions{exam.written < exam.count ? `, ${exam.written} explained so far` : ', each with the official answer and an explanation'}.</p>
        <Bar t={all} />
        <p>{all.done} of {all.all} answered · {all.right} right the last time ({percent(all.right, all.done)})</p>
        <div className="buttons">
          <a className="go button" href="#practice">{run ? `Go on: question ${run.at + 1} of ${run.ids.length}` : 'Practice questions'}</a>
          <a className="button" href="#mock">{s.mock ? 'Mock exam under way' : 'Mock exam'}</a>
        </div>
      </div>
      <div className="panel">
        <h2 lang="ja">必修問題 <span className="muted">compulsory questions</span></h2>
        <Bar t={h} need={needH} />
        <p>{h.right} right of {h.all}. The exam asks {percent(exam.pass.hisshu[0], exam.pass.hisshu[1])}: {needH} of these.</p>
      </div>
      <div className="panel">
        <h2>Words of the exam</h2>
        <p>{cards.due > 0 ? <><strong>{cards.due}</strong> due now · </> : null}{cards.known} known · {cards.fresh} new to come</p>
        <div className="buttons">
          <a className={cards.due > 0 ? 'go button' : 'button'} href="#cards">Word cards</a>
          <a className="button" href="#browse/words">Browse words</a>
        </div>
      </div>
    </section>
  )
}
