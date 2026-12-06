import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js'
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js'
import { z } from 'zod'
import { getConfig, listReports, loadQuiz, readLatestReport, setSourcePath } from './core.js'

const server = new McpServer({ name: 'quiz-practice-local', version: '0.1.0' })

server.tool('set_quiz_source', 'Set the local Markdown file that the quiz app uses as its question bank.', { path: z.string().describe('Absolute path to a .md quiz file') }, async ({ path }) => {
  try {
    const config = await setSourcePath(path)
    const quiz = await loadQuiz()
    return { content: [{ type: 'text', text: `Quiz source set to ${config.sourcePath}\nTitle: ${quiz.title}\nQuestions: ${quiz.questions.length}` }] }
  } catch (error) { return { isError: true, content: [{ type: 'text', text: error instanceof Error ? error.message : 'Could not set quiz source.' }] } }
})

server.tool('get_quiz_source', 'Read the current quiz Markdown source and parsed questions, including answer keys, for authoring or review.', {}, async () => {
  try {
    const quiz = await loadQuiz()
    return { content: [{ type: 'text', text: JSON.stringify(quiz, null, 2) }] }
  } catch (error) { return { isError: true, content: [{ type: 'text', text: error instanceof Error ? error.message : 'Could not read quiz source.' }] } }
})

server.tool('get_quiz_status', 'Get the configured quiz file path and its title and question count.', {}, async () => {
  const config = await getConfig()
  if (!config.sourcePath) return { content: [{ type: 'text', text: 'No quiz source is configured. Call set_quiz_source with an absolute Markdown file path.' }] }
  try {
    const quiz = await loadQuiz()
    return { content: [{ type: 'text', text: JSON.stringify({ sourcePath: config.sourcePath, title: quiz.title, questionCount: quiz.questions.length }, null, 2) }] }
  } catch (error) { return { isError: true, content: [{ type: 'text', text: error instanceof Error ? error.message : 'Could not read quiz.' }] } }
})

server.tool('get_latest_report', 'Read the latest completed practice report in Markdown so you can analyze the learner’s answers.', {}, async () => {
  const report = await readLatestReport()
  return { content: [{ type: 'text', text: report ? `Report path: ${report.reportPath}\n\n${report.markdown}` : 'No completed quiz reports yet.' }] }
})

server.tool('list_quiz_reports', 'List recent Markdown reports from practice sessions.', {}, async () => {
  const reports = await listReports()
  return { content: [{ type: 'text', text: reports.length ? reports.map(report => `## ${report.path}\n${report.markdown.split('\n').slice(0, 7).join('\n')}`).join('\n\n') : 'No completed quiz reports yet.' }] }
})

const transport = new StdioServerTransport()
await server.connect(transport)
