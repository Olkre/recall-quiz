import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js'
import { WebStandardStreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/webStandardStreamableHttp.js'
import { z } from 'zod'
import sampleMarkdown from '../quiz.example.md'
import { parseQuiz } from '../src/quiz'

const quizInput = {
  markdown: z.string().min(1).max(64_000).optional()
    .describe('Recall quiz Markdown. Omit to use the built-in GDP quiz.'),
}
const sampleQuiz = parseQuiz(sampleMarkdown, 'quiz.example.md')

function loadQuiz(markdown?: string) {
  const quiz = markdown === undefined ? sampleQuiz : parseQuiz(markdown, 'provided-quiz.md')
  if (quiz.questions.length > 200) throw new Error('A quiz can contain up to 200 questions.')
  return quiz
}

function result(data: unknown) {
  return { content: [{ type: 'text' as const, text: JSON.stringify(data) }] }
}

function createServer() {
  const server = new McpServer({ name: 'recall-quiz', version: '0.1.0' }, {
    instructions: 'Present one question at a time without revealing the answer. Use grade_answers after the learner answers. For a custom quiz, supply the same Markdown to both tools.',
  })

  server.registerTool('get_quiz', {
    description: 'Read the sample GDP quiz or parse supplied Recall Markdown into questions and choices. The response omits answer keys.',
    inputSchema: quizInput,
    annotations: { readOnlyHint: true, openWorldHint: false },
  }, ({ markdown }) => {
    const { title, description, questions } = loadQuiz(markdown)
    return result({
      title,
      description,
      questions: questions.map(({ id, prompt, topic, choices }) => ({ id, prompt, topic, choices })),
    })
  })

  server.registerTool('grade_answers', {
    description: 'Grade one answer or a batch from get_quiz. Returns the score for submitted answers, correct choices, and explanations.',
    inputSchema: {
      ...quizInput,
      answers: z.array(z.object({
        questionId: z.string().regex(/^q[1-9][0-9]{0,2}$/),
        selected: z.string().regex(/^[A-Z]$/).describe('The selected choice ID.'),
      })).min(1).max(200),
    },
    annotations: { readOnlyHint: true, openWorldHint: false },
  }, ({ markdown, answers }) => {
    const quiz = loadQuiz(markdown)
    const questions = new Map(quiz.questions.map(question => [question.id, question]))
    const seen = new Set<string>()
    const results = answers.map(({ questionId, selected }) => {
      if (seen.has(questionId)) throw new Error(`Duplicate answer for ${questionId}.`)
      seen.add(questionId)
      const question = questions.get(questionId)
      if (!question) throw new Error(`Unknown question ${questionId}. Use get_quiz to find its ID.`)
      if (!question.choices.some(choice => choice.id === selected)) {
        throw new Error(`${selected} is not a choice for ${questionId}.`)
      }
      return {
        questionId,
        selected,
        correct: selected === question.answer,
        correctAnswer: question.answer,
        explanation: question.explanation,
      }
    })
    return result({
      title: quiz.title,
      score: results.filter(answer => answer.correct).length,
      answeredCount: results.length,
      questionCount: quiz.questions.length,
      results,
    })
  })

  return server
}

export default {
  async fetch(request: Request): Promise<Response> {
    const url = new URL(request.url)
    if (url.pathname !== '/mcp') return new Response('Not found', { status: 404 })
    const origin = request.headers.get('Origin')
    if (origin && origin !== url.origin) return new Response('Forbidden origin', { status: 403 })
    if (request.method !== 'POST') {
      return new Response('Use a Streamable HTTP MCP client to connect.', {
        status: 405,
        headers: { Allow: 'POST' },
      })
    }

    const server = createServer()
    const transport = new WebStandardStreamableHTTPServerTransport({
      enableJsonResponse: true,
      maxRequestBodySize: 512 * 1024,
    })
    await server.connect(transport)
    try {
      return await transport.handleRequest(request)
    } finally {
      await server.close()
    }
  },
}
