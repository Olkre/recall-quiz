import React, { useEffect, useMemo, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { ArrowRight, ArrowUpRight, BookOpen, Check, CheckCircle2, ChevronDown, CircleHelp, Clock3, FileText, FolderOpen, Gauge, Plug, RotateCcw, Settings2, Sparkles, Target, X, XCircle } from 'lucide-react'
import sampleMarkdown from '../quiz.example.md?raw'
import { makeReport, parseQuiz, type Answer, type Quiz } from './quiz'
import './style.css'
import './confidence.css'
import './answer-success.css'
import { McpSetup } from './McpSetup'

type Report = { reportPath: string; markdown: string; score?: number; total?: number; percentage?: number }
type Status = { sourcePath: string | null; quizTitle: string | null; questionCount: number; error: string | null }

const publicMode = import.meta.env.MODE === 'public'
const publicQuizKey = 'recall.public.quiz.v1'
const publicReportKey = 'recall.public.report.v1'
const confidenceLevels = [20, 40, 60, 80, 100]

type Page = 'practice' | 'reports' | 'mcp-setup'

function pageFromHash(): Page {
  if (location.hash === '#reports') return 'reports'
  if (location.hash === '#mcp-setup') return 'mcp-setup'
  return 'practice'
}

async function api<T>(url: string, init?: RequestInit): Promise<T> {
  const response = await fetch(url, { ...init, headers: { 'Content-Type': 'application/json', ...init?.headers } })
  const data = await response.json()
  if (!response.ok) throw new Error(data.error || 'Something went wrong.')
  return data as T
}

function App() {
  const [quiz, setQuiz] = useState<Quiz | null>(null)
  const [report, setReport] = useState<Report | null>(null)
  const [page, setCurrentPage] = useState<Page>(pageFromHash)
  const [step, setStep] = useState(0)
  const [selected, setSelected] = useState<string | null>(null)
  const [feedback, setFeedback] = useState<{ correct: boolean; answer: string; explanation: string } | null>(null)
  const [answers, setAnswers] = useState<Answer[]>([])
  const [startedAt, setStartedAt] = useState(new Date().toISOString())
  const [settingsOpen, setSettingsOpen] = useState(false)
  const [sourcePath, setSourcePath] = useState('')
  const [publicQuizFile, setPublicQuizFile] = useState<File | null>(null)
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)

  async function refresh() {
    if (publicMode) {
      const storedQuiz = localStorage.getItem(publicQuizKey)
      const parsed = storedQuiz ? JSON.parse(storedQuiz) as { sourcePath: string; markdown: string } : null
      const currentQuiz = parsed ? parseQuiz(parsed.markdown, parsed.sourcePath) : parseQuiz(sampleMarkdown, 'quiz.example.md')
      setQuiz(currentQuiz)
      setSourcePath(currentQuiz.sourcePath)
      const storedReport = localStorage.getItem(publicReportKey)
      setReport(storedReport ? JSON.parse(storedReport) as Report : null)
      return
    }
    const s = await api<Status>('/api/status')
    setSourcePath(s.sourcePath ?? '')
    const q = await api<Quiz>('/api/quiz')
    setQuiz(q)
    const last = await api<Report | null>('/api/report/latest')
    setReport(last)
  }

  useEffect(() => { refresh().catch(e => setError(e.message)) }, [])

  useEffect(() => {
    const updatePage = () => setCurrentPage(pageFromHash())
    window.addEventListener('hashchange', updatePage)
    return () => window.removeEventListener('hashchange', updatePage)
  }, [])

  function setPage(nextPage: Page) {
    location.hash = nextPage
    setCurrentPage(nextPage)
  }

  const question = quiz?.questions[step]
  const finished = !!quiz && step >= quiz.questions.length
  const correctCount = answers.filter(a => a.correct).length
  const pct = answers.length ? Math.round(correctCount / answers.length * 100) : 0
  const currentTopic = question?.topic ?? 'Practice'
  const topics = useMemo(() => [...new Set(quiz?.questions.map(q => q.topic) ?? [])], [quiz])

  async function choose(id: string, confidence?: number) {
    if (!question || selected || feedback || saving) return
    setSelected(id); setError('')
    try {
      if (publicMode) {
        const correctAnswer = question.answer
        if (!correctAnswer) throw new Error('This question is missing its answer key.')
        const correct = id === correctAnswer
        const answer: Answer = { questionId: question.id, selected: id, correct, confidence, answeredAt: new Date().toISOString() }
        setAnswers(prev => [...prev.filter(item => item.questionId !== question.id), answer])
        setFeedback({ correct, answer: correctAnswer, explanation: question.explanation })
        return
      }
      const result = await api<{ correct: boolean; correctAnswer: string; explanation: string }>('/api/answer', { method: 'POST', body: JSON.stringify({ questionId: question.id, selected: id }) })
      const answer: Answer = { questionId: question.id, selected: id, correct: result.correct, confidence, answeredAt: new Date().toISOString() }
      setAnswers(prev => [...prev.filter(item => item.questionId !== question.id), answer])
      setFeedback({ correct: result.correct, answer: result.correctAnswer, explanation: result.explanation })
    } catch (e) { setSelected(null); setError(e instanceof Error ? e.message : 'Could not check answer.') }
  }

  async function next() {
    if (!quiz || !feedback) return
    if (step + 1 === quiz.questions.length) {
      setSaving(true)
      try {
        const finalAnswers = [...answers]
        const saved = publicMode
          ? makeReport(quiz, finalAnswers, startedAt)
          : await api<Report>('/api/report', { method: 'POST', body: JSON.stringify({ answers: finalAnswers, startedAt }) })
        if (publicMode) localStorage.setItem(publicReportKey, JSON.stringify(saved))
        setReport(saved)
      } catch (e) { setError(e instanceof Error ? e.message : 'Could not save report.') }
      setSaving(false)
    }
    setStep(value => value + 1); setSelected(null); setFeedback(null)
  }

  function restart() {
    setStep(0); setSelected(null); setFeedback(null); setAnswers([]); setStartedAt(new Date().toISOString()); setError('')
  }

  async function applySource(e: React.FormEvent) {
    e.preventDefault(); setError('')
    try {
      if (publicMode) {
        if (!publicQuizFile) throw new Error('Choose a Markdown quiz file first.')
        const markdown = await publicQuizFile.text()
        parseQuiz(markdown, publicQuizFile.name)
        localStorage.setItem(publicQuizKey, JSON.stringify({ sourcePath: publicQuizFile.name, markdown }))
        await refresh(); restart(); setSettingsOpen(false); setPublicQuizFile(null)
        return
      }
      await api('/api/source', { method: 'POST', body: JSON.stringify({ path: sourcePath }) })
      await refresh(); restart(); setSettingsOpen(false)
    } catch (e) { setError(e instanceof Error ? e.message : 'Could not open that file.') }
  }

  const total = quiz?.questions.length ?? 0
  const progress = finished ? 100 : total ? step / total * 100 : 0

  return <div className="app-shell">
    <aside className="rail">
      <a className="brand" href="#practice" onClick={() => setPage('practice')} aria-label="Quiz Practice home"><span className="brand-mark"><Sparkles size={17} strokeWidth={2.4} /></span><span>recall<span className="brand-dot">.</span></span></a>
      <div className="rail-label">YOUR SPACE</div>
      <nav className="nav-list">
        <button className={`nav-item ${page === 'practice' ? 'active' : ''}`} onClick={() => setPage('practice')}><BookOpen size={17} /><span>Practice</span><span className="nav-pip" /></button>
        <button className={`nav-item ${page === 'reports' ? 'active' : ''}`} onClick={() => setPage('reports')}><Gauge size={17} /><span>Reports</span></button>
        <button className={`nav-item ${page === 'mcp-setup' ? 'active' : ''}`} onClick={() => setPage('mcp-setup')} aria-label="MCP setup" aria-current={page === 'mcp-setup' ? 'page' : undefined} title="MCP setup"><Plug size={17} /><span>MCP setup</span></button>
      </nav>
      <div className="rail-bottom">
        <div className="privacy-note"><span className="privacy-icon"><span /></span><span>Local by design<br /><small>Your notes stay on this device</small></span></div>
        <button className="nav-item settings-link" onClick={() => { setSettingsOpen(true); setError('') }}><Settings2 size={17} /><span>Quiz settings</span></button>
        <div className="profile"><div className="avatar">Y</div><div className="profile-copy"><strong>Your study space</strong><span>Personal workspace</span></div><ChevronDown size={15} /></div>
      </div>
    </aside>

    <main className="main-area">
      <header className="topbar">
        <div className="breadcrumbs"><span>My workspace</span><span className="crumb-slash">/</span><strong>{page === 'practice' ? 'Practice room' : page === 'reports' ? 'Session reports' : 'MCP setup'}</strong></div>
        <div className="topbar-right"><span className="local-badge"><span className="live-dot" /> {publicMode ? 'PRIVATE TO THIS BROWSER' : 'LOCAL SESSION'}</span><button className="icon-button" title="Quiz settings" onClick={() => setSettingsOpen(true)}><Settings2 size={18} /></button></div>
      </header>

      {page === 'practice' ? <div className="content-wrap">
        <div className="welcome-row">
          <div><div className="eyebrow"><span className="eyebrow-line" /> YOUR DAILY PRACTICE</div><h1>A little practice<br /><span>goes a long way.</span></h1><p className="welcome-copy">One question at a time. Instant feedback. Progress that sticks.</p></div>
          <div className="streak-card"><div className="streak-top"><div className="streak-icon"><Target size={18} /></div><span>THIS SESSION</span></div><div className="streak-number">{answers.length}<span> / {total || '—'}</span></div><div className="streak-caption">questions answered</div><div className="mini-progress"><i style={{ width: `${progress}%` }} /></div></div>
        </div>

        <div className="session-heading"><div><span className="section-label">CURRENT QUIZ</span><h2>{quiz?.title ?? 'Loading your quiz…'}</h2><p>{quiz?.description}</p></div><button className="source-chip" onClick={() => setSettingsOpen(true)}><FileText size={15} /><span>{sourcePath.split('/').pop() || 'Set a source'}</span><ArrowUpRight size={14} /></button></div>

        <div className="practice-grid">
          <section className="quiz-panel">
            {!quiz ? <div className="loading-state">{error ? <><CircleHelp size={22} /><span>{error}</span></> : 'Opening your question set…'}</div> : finished ? <div className="finish-state">
              <div className={`finish-icon ${pct >= 70 ? 'good' : 'keep-going'}`}>{pct >= 70 ? <CheckCircle2 size={28} /> : <Target size={28} />}</div>
              <span className="section-label">SESSION COMPLETE</span><h2>{pct >= 70 ? 'Nice work.' : 'Good practice.'}</h2><p>You got <strong>{correctCount} out of {total}</strong> questions right. Every round makes recall a little faster.</p>
              <div className="score-ring" style={{ '--score': `${pct}%` } as React.CSSProperties}><div><strong>{pct}<small>%</small></strong><span>ACCURACY</span></div></div>
              <div className="finish-actions"><button className="primary-button" onClick={() => { restart(); setPage('practice') }}><RotateCcw size={16} /> Practice again</button><button className="secondary-button" onClick={() => setPage('reports')}>View report <ArrowRight size={15} /></button></div>
            </div> : <>
              <div className="quiz-meta"><span className="question-count">QUESTION <b>{String(step + 1).padStart(2, '0')}</b><i>/</i>{String(total).padStart(2, '0')}</span><span className="topic-tag">{currentTopic}</span></div>
              <div className="question-progress"><i style={{ width: `${progress}%` }} /></div>
              <h3 className="question-text">{question?.prompt}</h3>
              <div className="choices-list">{question?.choices.map(choice => {
                const isSelected = selected === choice.id
                const correctChoice = feedback?.answer === choice.id
                const state = feedback ? correctChoice ? 'correct' : isSelected ? 'wrong' : 'muted' : isSelected ? 'chosen' : ''
                const confidence = isSelected ? answers.find(answer => answer.questionId === question.id)?.confidence : undefined
                return <div key={choice.id} className="choice-row">
                  <button className={`choice ${state}`} onClick={() => choose(choice.id)} disabled={!!feedback || saving} aria-disabled={!!selected || undefined}>
                    <span className="choice-key">{choice.id}</span><span className="choice-text">{choice.text}</span>
                    {confidence !== undefined && <span className="choice-confidence">{confidence}% confidence</span>}
                    {feedback && correctChoice && <span className="choice-status"><Check size={16} /></span>}
                    {feedback && isSelected && !feedback.correct && <span className="choice-status"><X size={16} /></span>}
                  </button>
                  {!feedback && <div className="confidence-picker" role="group" aria-label={`Confidence for answer ${choice.id}`}>
                    {confidenceLevels.map(level => <button type="button" key={level}
                      style={{ '--bar-height': `${4 + level / 8}px` } as React.CSSProperties}
                      onClick={() => choose(choice.id, level)} aria-disabled={!!selected || undefined}
                      aria-label={`Submit answer ${choice.id} with ${level}% confidence`}
                    >{level}%</button>)}
                  </div>}
                </div>
              })}</div>
              {feedback ? <div className={`feedback-card ${feedback.correct ? 'is-correct' : 'is-wrong'}`}><div className="feedback-title">{feedback.correct ? <AnswerSuccess /> : <XCircle size={17} />}<strong>{feedback.correct ? 'That’s right!' : 'Not quite — keep going.'}</strong><span>{feedback.correct ? '+1 point' : 'You’ll get the next one'}</span></div>{feedback.explanation && <p>{feedback.explanation}</p>}</div> : <div className="hint-row"><span><CircleHelp size={15} /> Choose an answer or use a bar to submit with confidence</span><span><Clock3 size={14} /> No timer</span></div>}
              {error && <p className="error-inline">{error}</p>}
              {feedback && <div className="quiz-footer"><span className="answer-progress"><span className="answered-dot" /> {answers.length} answered this round</span><button className="primary-button next-button" onClick={next} disabled={saving}>{saving ? 'Saving report…' : step + 1 === total ? 'Finish round' : 'Next question'} <ArrowRight size={16} /></button></div>}
            </>}
          </section>
          <aside className="side-column">
            <div className="side-card round-card"><div className="side-card-heading"><span className="card-icon mint"><BookOpen size={16} /></span><span>IN THIS ROUND</span></div><div className="round-number">{total}<span> questions</span></div><div className="topic-list">{topics.map((topic, i) => <div className="topic-row" key={topic}><span className={`topic-bullet bullet-${i % 4}`} />{topic}<span>{quiz?.questions.filter(q => q.topic === topic).length}</span></div>)}</div><div className="side-divider" /><div className="hint-box"><Sparkles size={15} /><p>Miss one? We’ll show you why, right away.</p></div></div>
            <div className="side-card report-card"><div className="side-card-heading"><span className="card-icon lavender"><FileText size={16} /></span><span>LAST SESSION</span></div>{report ? <><div className="report-stat"><strong>{report.score ?? '—'}<span>/{report.total ?? '—'}</span></strong><span className="report-pct">{report.percentage ?? '—'}%</span></div><p className="report-note">Your last practice report is ready for review.</p><button className="text-link" onClick={() => setPage('reports')}>Open report <ArrowRight size={14} /></button></> : <><p className="report-note empty-note">Your first report will appear here after you finish a round.</p><span className="empty-dashes">— — —</span></>}</div>
          </aside>
        </div>
        <footer className="page-footer"><span>Made for the moments between class and confident.</span><button onClick={() => setSettingsOpen(true)}><FolderOpen size={14} /> Manage question source</button></footer>
      </div> : page === 'mcp-setup' ? <McpSetup /> : <div className="content-wrap report-page">
        <div className="eyebrow"><span className="eyebrow-line" /> YOUR PROGRESS</div><h1>Session reports<span>.</span></h1><p className="welcome-copy">A clear record of what’s clicking and what to revisit.</p>
        {report ? <ReportView report={report} onPractice={() => setPage('practice')} /> : <div className="empty-report"><div className="empty-report-icon"><FileText size={24} /></div><h2>No reports yet</h2><p>Complete a practice round and your results will show up here as a Markdown report.</p><button className="primary-button" onClick={() => setPage('practice')}>Start practicing <ArrowRight size={16} /></button></div>}
        <footer className="page-footer"><span>{publicMode ? 'Your reports stay in this browser.' : 'Reports are saved locally as Markdown files.'}</span><button onClick={() => setSettingsOpen(true)}><FolderOpen size={14} /> Manage question source</button></footer>
      </div>}
    </main>

    {settingsOpen && <div className="modal-backdrop" onMouseDown={e => { if (e.target === e.currentTarget) setSettingsOpen(false) }}><section className="settings-modal" role="dialog" aria-modal="true" aria-labelledby="settings-title"><div className="modal-heading"><div className="modal-icon"><Settings2 size={19} /></div><button className="icon-button close-button" onClick={() => setSettingsOpen(false)} aria-label="Close settings"><X size={18} /></button></div><div className="eyebrow"><span className="eyebrow-line" /> QUESTION SOURCE</div><h2 id="settings-title">Choose your material.</h2><p className="modal-copy">{publicMode ? 'Import a Markdown quiz from your device. The file stays in this browser.' : 'Point Recall to a local Markdown file. Your quiz and reports stay on this device.'}</p>
      <form onSubmit={applySource}>{publicMode ? <><label htmlFor="public-quiz-file">Markdown quiz file</label><div className="path-input-wrap"><FolderOpen size={16} /><input id="public-quiz-file" type="file" accept=".md,text/markdown,text/plain" onChange={e => setPublicQuizFile(e.target.files?.[0] ?? null)} /></div><p className="form-help">Choose a <code>.md</code> file with one <code>###</code> heading per question. It stays on this device.</p></> : <><label htmlFor="source-path">Markdown file path</label><div className="path-input-wrap"><FolderOpen size={16} /><input id="source-path" value={sourcePath} onChange={e => setSourcePath(e.target.value)} placeholder="/Users/you/Notes/gdp-quiz.md" autoFocus /></div><p className="form-help">Use an absolute path. The included sample is <code>quiz.example.md</code>.</p></>}{error && <p className="form-error">{error}</p>}<button className="primary-button save-source" type="submit">Use this question set <ArrowRight size={16} /></button></form>
      <div className="modal-footnote"><span className="privacy-icon"><span /></span><span>{publicMode ? 'Your quiz and practice report are stored only in this browser.' : 'Only this app and its local MCP server can read the selected file.'}</span></div>
    </section></div>}
  </div>
}

function AnswerSuccess() {
  return <div className="answer-success" aria-hidden="true">
    <CheckCircle2 size={17} />
    {[15, 75, 135, 195, 255, 315].map(angle => (
      <i key={angle} style={{ '--angle': `${angle}deg` } as React.CSSProperties} />
    ))}
  </div>
}

function ReportView({ report, onPractice }: { report: Report; onPractice: () => void }) {
  const lines = report.markdown.split('\n')
  const title = lines.find(line => line.startsWith('# '))?.replace('# ', '') ?? 'Practice report'
  const score = lines.find(line => line.startsWith('- **Score:**'))?.replace('- **Score:** ', '') ?? '—'
  const completed = lines.find(line => line.startsWith('- **Completed:**'))?.replace('- **Completed:** ', '') ?? ''
  const path = lines.find(line => line.startsWith('- **Quiz source:**'))?.replace('- **Quiz source:** ', '') ?? ''
  const sections = report.markdown.split(/^### /m).slice(1).map(section => {
    const [question, ...body] = section.split('\n')
    const field = (name: string) => body.find(line => line.startsWith(`- **${name}:**`))?.replace(`- **${name}:** `, '') ?? ''
    return { question, topic: field('Topic'), yourAnswer: field('Your answer'), correctAnswer: field('Correct answer'), result: field('Result'), explanation: field('Explanation'), confidence: field('Confidence') }
  })
  const correct = sections.filter(s => s.result === 'Correct').length
  return <div className="report-detail"><div className="report-overview"><div><span className="section-label">LATEST REPORT</span><h2>{title.replace('Practice report · ', '')}</h2><p>{completed} <span>·</span> {path.split('/').pop()}</p></div><div className="report-score"><strong>{score.match(/\((\d+%)/)?.[1] ?? `${correct}/${sections.length}`}</strong><span>ACCURACY</span></div></div><div className="report-list">{sections.map((section, index) => <article className="report-question" key={`${index}-${section.question}`}><div className="report-q-top"><span className="report-q-number">{String(index + 1).padStart(2, '0')}</span><span className={`result-pill ${section.result === 'Correct' ? 'pill-correct' : 'pill-review'}`}>{section.result === 'Correct' ? <Check size={12} /> : <RotateCcw size={12} />}{section.result}</span><span className="report-topic">{section.topic}</span></div><h3>{section.question}</h3><div className="report-answers"><span><small>YOUR ANSWER</small>{section.yourAnswer}</span>{section.confidence && <span><small>CONFIDENCE</small>{section.confidence}</span>}{section.result !== 'Correct' && <span><small>ANSWER</small>{section.correctAnswer}</span>}</div>{section.explanation && <p className="report-explanation">{section.explanation}</p>}</article>)}</div><div className="report-bottom"><span><FileText size={14} /> Saved as Markdown · ready for your agent</span><button className="primary-button" onClick={onPractice}>Practice another round <ArrowRight size={16} /></button></div></div>
}

createRoot(document.getElementById('root')!).render(<React.StrictMode><App /></React.StrictMode>)
