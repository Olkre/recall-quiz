import { readFile, mkdir, writeFile, readdir } from 'node:fs/promises'
import path from 'node:path'
import os from 'node:os'
import { fileURLToPath } from 'node:url'

export type Choice = { id: string; text: string }
export type Question = { id: string; prompt: string; topic: string; choices: Choice[]; answer: string; explanation: string }
export type Quiz = { title: string; description: string; sourcePath: string; questions: Question[] }
export type AttemptAnswer = { questionId: string; selected: string; correct: boolean; answeredAt: string }

const dataDir = path.join(os.homedir(), '.quiz-practice')
const configPath = path.join(dataDir, 'config.json')
const reportsDir = path.join(dataDir, 'reports')

export async function getConfig(): Promise<{ sourcePath: string | null }> {
  try { return JSON.parse(await readFile(configPath, 'utf8')) as { sourcePath: string | null } }
  catch { return { sourcePath: null } }
}

export async function setSourcePath(filePath: string) {
  const normalized = path.resolve(filePath.trim().replace(/^~(?=\/|$)/, os.homedir()))
  if (!normalized.toLowerCase().endsWith('.md')) throw new Error('Choose a Markdown file ending in .md.')
  const statContent = await readFile(normalized, 'utf8')
  if (!statContent.trim()) throw new Error('That Markdown file is empty.')
  await mkdir(dataDir, { recursive: true })
  await writeFile(configPath, JSON.stringify({ sourcePath: normalized }, null, 2), 'utf8')
  return { sourcePath: normalized }
}

export function parseQuiz(markdown: string, sourcePath: string): Quiz {
  const lines = markdown.replace(/\r/g, '').split('\n')
  const title = lines.find(line => /^#\s+/.test(line))?.replace(/^#\s+/, '').trim() ?? path.basename(sourcePath, '.md')
  const description = lines.slice(1).find(line => line.trim() && !/^#/.test(line))?.trim() ?? 'Practice a few questions and learn from each answer.'
  const blocks = markdown.split(/(?=^###\s+)/m).filter(block => /^###\s+/m.test(block))
  const questions: Question[] = blocks.map((block, index) => {
    const blockLines = block.split(/\r?\n/)
    const heading = blockLines[0].replace(/^###\s+/, '').trim()
    const qMatch = heading.match(/^(?:Q\d+\s*[·:—-]\s*)?(.*)$/i)
    const prompt = qMatch?.[1]?.trim() || heading
    const topic = block.match(/^Topic:\s*(.+)$/im)?.[1]?.trim() || 'General'
    const answer = block.match(/^Answer:\s*([A-Z])\b/im)?.[1]?.toUpperCase() ?? ''
    const explanation = block.match(/^Explanation:\s*([\s\S]*?)(?=\n\s*(?:###\s|$))/im)?.[1]?.trim() ?? ''
    const choices = [...block.matchAll(/^\s*[-*]\s+([A-Z])[.)]\s*(.+?)\s*$/gm)].map(match => ({ id: match[1].toUpperCase(), text: match[2].trim() }))
    return { id: `q${index + 1}`, prompt, topic, choices, answer, explanation }
  })
  if (!questions.length) throw new Error('No questions found. Use a “### Question” heading for each one.')
  const invalid = questions.find(question => !question.prompt || question.choices.length < 2 || !question.answer || !question.choices.some(choice => choice.id === question.answer))
  if (invalid) throw new Error(`“${invalid.prompt || `Question ${invalid.id}`}” needs at least two choices and an Answer: label matching a choice.`)
  return { title, description, sourcePath, questions }
}

export async function loadQuiz(): Promise<Quiz> {
  const config = await getConfig()
  const sourcePath = config.sourcePath ?? fileURLToPath(new URL('../quiz.example.md', import.meta.url))
  return parseQuiz(await readFile(sourcePath, 'utf8'), sourcePath)
}

function slug(value: string) { return value.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 48) || 'practice' }

export async function saveReport(input: { quiz: Quiz; answers: AttemptAnswer[]; startedAt: string; completedAt?: string }) {
  const { quiz, answers } = input
  await mkdir(reportsDir, { recursive: true })
  const completedAt = input.completedAt ?? new Date().toISOString()
  const correctCount = answers.filter(answer => answer.correct).length
  const pct = Math.round(correctCount / quiz.questions.length * 100)
  const when = new Date(completedAt)
  const filename = `${when.toISOString().replace(/[:.]/g, '-')}-${slug(quiz.title)}.md`
  const rows = quiz.questions.map(question => {
    const response = answers.find(answer => answer.questionId === question.id)
    const chosen = question.choices.find(choice => choice.id === response?.selected)
    const correct = question.choices.find(choice => choice.id === question.answer)
    return `### ${question.prompt}\n\n- **Topic:** ${question.topic}\n- **Your answer:** ${chosen ? `${chosen.id}. ${chosen.text}` : 'Not answered'}\n- **Correct answer:** ${correct?.id}. ${correct?.text}\n- **Result:** ${response?.correct ? 'Correct' : 'Needs review'}${question.explanation ? `\n- **Explanation:** ${question.explanation}` : ''}`
  }).join('\n\n')
  const markdown = `# Practice report · ${quiz.title}\n\n- **Completed:** ${when.toLocaleString('en-US', { dateStyle: 'long', timeStyle: 'short' })}\n- **Score:** ${correctCount}/${quiz.questions.length} (${pct}%)\n- **Quiz source:** ${quiz.sourcePath}\n\n## Review by question\n\n${rows}\n`
  const reportPath = path.join(reportsDir, filename)
  await writeFile(reportPath, markdown, 'utf8')
  return { reportPath, markdown, score: correctCount, total: quiz.questions.length, percentage: pct }
}

export async function readLatestReport() {
  let files: string[]
  try { files = (await readdir(reportsDir)).filter(name => name.endsWith('.md')).sort().reverse() }
  catch { return null }
  if (!files.length) return null
  const reportPath = path.join(reportsDir, files[0])
  return { reportPath, markdown: await readFile(reportPath, 'utf8') }
}

export async function listReports() {
  let files: string[]
  try { files = (await readdir(reportsDir)).filter(name => name.endsWith('.md')).sort().reverse() }
  catch { return [] }
  return Promise.all(files.slice(0, 30).map(async filename => ({ path: path.join(reportsDir, filename), markdown: await readFile(path.join(reportsDir, filename), 'utf8') })))
}
