import { APP, REPO } from '../config.ts'
import { useApp } from './ctx.ts'

export function About() {
  const { s } = useApp()
  const v = s.index.vocab
  const from = (k: string) => [...v.k].filter(x => x === k).length
  return (
    <section className="panel about">
      <h1>About</h1>
      <p>{APP} is a study tool for the 看護師国家試験, Japan's National Nursing Examination, for nurses who read Japanese as a second language. It is free, has no accounts and no advertising, and sends nothing anywhere: your progress stays in this browser.</p>
      <p><strong>It is not an official site.</strong> It is not connected with the Ministry of Health, Labour and Welfare, and nothing here is advice on treating anyone.</p>

      <h2>What is official, and what is not</h2>
      <table className="table">
        <tbody>
          <tr><th>The ministry's</th><td>The questions and their options, the furigana (from the ルビ付き edition), the English printed under terms, the figures, and the answers. Taken from the published papers and never edited by hand. Two editions of each paper are read separately and must agree word for word.</td></tr>
          <tr><th>This site's</th><td>The English translation of each question, the explanation of why the answer is the answer, the notes on Japan, and the subject each question is filed under. Written for this site and checked in three ways (below), but not official, and they may be wrong: please report what you find.</td></tr>
          <tr><th>Dictionaries'</th><td>The meaning of every word. From the English the exam itself prints ({from('e')} words) or from JMdict, as written there ({from('j')} words){from('o') > 0 && `, or from another named source (${from('o')} words)`}. None is written by this site. Where a word has several senses, all are shown; the short meaning leads with the first, and adds the medical one where JMdict marks it.</td></tr>
        </tbody>
      </table>

      <h2>How the explanations are checked</h2>
      <ol>
        <li>Each is written with the official answer in hand, and a test refuses any that names another option as right.</li>
        <li>A second pass reads each against the question and the key.</li>
        <li>Every question is also solved by a solver that is not shown the key. Where its answer differs from the official one, the question and its explanation are looked at again.</li>
      </ol>

      <h2>The exams</h2>
      <ul>
        {s.index.exams.map(e => <li key={e.exam}><span lang="ja">{e.name}</span> ({e.date}): {e.count} questions, {e.written} with an explanation. Pass marks: {e.pass.hisshu[0]} of {e.pass.hisshu[1]} points on the compulsory questions and {e.pass.rest[0]} of {e.pass.rest[1]} on the rest. <a href={e.page} target="_blank" rel="noreferrer">Papers and answers</a>, <a href={e.results} target="_blank" rel="noreferrer">results</a>.</li>)}
      </ul>

      <h2>Sources and licences</h2>
      <table className="table">
        <tbody>
          <tr><th>Exam papers, answer keys, notices</th><td>出典：<a href="https://www.mhlw.go.jp/" target="_blank" rel="noreferrer">厚生労働省ホームページ</a> (the pages linked above). Used under the ministry's site terms (公共データ利用規約 第1.0版). The text is shown as published; the pictures are cut from the papers and reduced in size by this site.</td></tr>
          <tr><th>Meanings, readings, parts of speech</th><td><a href="https://www.edrdg.org/jmdict/j_jmdict.html" target="_blank" rel="noreferrer">JMdict</a> © Electronic Dictionary Research and Development Group, through <a href="https://github.com/scriptin/jmdict-simplified" target="_blank" rel="noreferrer">jmdict-simplified</a>. CC BY-SA 4.0. Glosses are shortened for lists, never reworded.</td></tr>
          <tr><th>JLPT levels of words</th><td><a href="https://github.com/stephenmk/yomitan-jlpt-vocab" target="_blank" rel="noreferrer">yomitan-jlpt-vocab</a> by Stephen Kraus, from <a href="https://www.tanos.co.uk/jlpt/" target="_blank" rel="noreferrer">Jonathan Waller's lists</a>. CC BY-SA 4.0 and CC BY. No level is official.</td></tr>
          <tr><th>The app</th><td>Built on <a href="https://github.com/dcakagi/JLPT-Prep" target="_blank" rel="noreferrer">JLPT Prep</a>; the memory model of the word cards is adapted from <a href="https://github.com/stared/kanly" target="_blank" rel="noreferrer">kanly</a> by Piotr Migdał. MIT.</td></tr>
        </tbody>
      </table>
      <p className="small muted">Data built from JMdict of {s.index.built}. {REPO && <>Source and issues: <a href={REPO} target="_blank" rel="noreferrer">{REPO.replace('https://', '')}</a>.</>}</p>
    </section>
  )
}
