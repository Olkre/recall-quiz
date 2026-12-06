import express from 'express'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { getConfig, loadQuiz, readLatestReport, saveReport, setSourcePath } from './core.js'

const app = express()
const port = Number(process.env.PORT || 4174)
const root = path.dirname(fileURLToPath(import.meta.url))
app.use(express.json({ limit: '1mb' }))

app.get('/api/status', async (_req, res) => {
  try {
    const config = await getConfig()
    const quiz = await loadQuiz().catch(error => ({ error: error instanceof Error ? error.message : 'Could not read quiz.' }))
    res.json({ sourcePath: quiz && 'sourcePath' in quiz ? quiz.sourcePath : config.sourcePath, quizTitle: quiz && 'title' in quiz ? quiz.title : null, questionCount: quiz && 'questions' in quiz ? quiz.questions.length : 0, error: quiz && 'error' in quiz ? quiz.error : null })
  } catch (error) { res.status(400).json({ error: error instanceof Error ? error.message : 'Could not load quiz.' }) }
})

app.post('/api/source', async (req, res) => {
  try {
    if (typeof req.body?.path !== 'string') throw new Error('Enter the full path to a Markdown file.')
    const saved = await setSourcePath(req.body.path)
    const quiz = await loadQuiz()
    res.json({ ...saved, quizTitle: quiz.title, questionCount: quiz.questions.length })
  } catch (error) { res.status(400).json({ error: error instanceof Error ? error.message : 'Could not set quiz file.' }) }
})

app.get('/api/quiz', async (_req, res) => {
  try {
    const quiz = await loadQuiz()
    res.json({ ...quiz, questions: quiz.questions.map(({ answer: _answer, ...question }) => question) })
  } catch (error) { res.status(400).json({ error: error instanceof Error ? error.message : 'Could not load quiz.' }) }
})

app.post('/api/answer', async (req, res) => {
  try {
    const quiz = await loadQuiz()
    const question = quiz.questions.find(item => item.id === req.body?.questionId)
    if (!question) throw new Error('That question is no longer in the selected quiz. Reload and try again.')
    const selected = String(req.body?.selected ?? '').toUpperCase()
    const choice = question.choices.find(item => item.id === selected)
    if (!choice) throw new Error('Select one of the listed choices.')
    res.json({ questionId: question.id, selected, correct: selected === question.answer, correctAnswer: question.answer, explanation: question.explanation })
  } catch (error) { res.status(400).json({ error: error instanceof Error ? error.message : 'Could not check answer.' }) }
})

app.get('/api/report/latest', async (_req, res) => res.json(await readLatestReport()))

app.post('/api/report', async (req, res) => {
  try {
    const quiz = await loadQuiz()
    const submitted = req.body?.answers
    if (!Array.isArray(submitted)) throw new Error('Answers must be provided as a list.')
    const answers = submitted.map(item => {
      const question = quiz.questions.find(candidate => candidate.id === item.questionId)
      if (!question) throw new Error('An answer referred to a question that is not in this quiz.')
      const selected = String(item.selected ?? '').toUpperCase()
      if (!question.choices.some(choice => choice.id === selected)) throw new Error('An answer did not match one of the choices.')
      const confidence: unknown = item.confidence
      if (confidence !== undefined && (typeof confidence !== 'number' || !Number.isInteger(confidence) || confidence < 0 || confidence > 100)) {
        throw new Error('Confidence must be a whole percentage from 0 to 100.')
      }
      return { questionId: question.id, selected, correct: selected === question.answer, answeredAt: String(item.answeredAt ?? new Date().toISOString()), confidence }
    })
    const report = await saveReport({ quiz, answers, startedAt: String(req.body?.startedAt ?? new Date().toISOString()) })
    res.json({ reportPath: report.reportPath, score: report.score, total: report.total, percentage: report.percentage, markdown: report.markdown })
  } catch (error) { res.status(400).json({ error: error instanceof Error ? error.message : 'Could not save report.' }) }
})

if (process.env.NODE_ENV === 'production') {
  const dist = path.resolve(root, '../dist')
  app.use(express.static(dist))
  app.get('/{*path}', (_req, res) => res.sendFile(path.join(dist, 'index.html')))
}

app.listen(port, '127.0.0.1', () => console.log(`Quiz Practice API listening on http://127.0.0.1:${port}`))
