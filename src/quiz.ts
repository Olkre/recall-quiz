export type Choice = { id: string; text: string }
export type Question = { id: string; prompt: string; topic: string; choices: Choice[]; answer: string; explanation: string }
export type Quiz = { title: string; description: string; sourcePath: string; questions: Question[] }
export type Answer = { questionId: string; selected: string; correct: boolean; answeredAt: string; confidence?: number }

export function confidenceReportLine(confidence?: number) {
  return confidence === undefined ? '' : `\n- **Confidence:** ${confidence}%`
}

export function parseQuiz(markdown: string, sourcePath: string): Quiz {
  const lines = markdown.replace(/\r/g, '').split('\n')
  const title = lines.find(line => /^#\s+/.test(line))?.replace(/^#\s+/, '').trim() ?? sourcePath.replace(/\.md$/i, '')
  const description = lines.slice(1).find(line => line.trim() && !/^#/.test(line))?.trim() ?? 'Practice a few questions and learn from each answer.'
  const blocks = markdown.split(/(?=^###\s+)/m).filter(block => /^###\s+/m.test(block))
  const questions: Question[] = blocks.map((block, index) => {
    const blockLines = block.split(/\r?\n/)
    const heading = blockLines[0].replace(/^###\s+/, '').trim()
    const prompt = heading.replace(/^(?:Q\d+\s*[·:—-]\s*)/i, '').trim()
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

export function makeReport(quiz: Quiz, answers: Answer[], startedAt: string) {
  const correctCount = answers.filter(answer => answer.correct).length
  const pct = Math.round(correctCount / quiz.questions.length * 100)
  const when = new Date()
  const rows = quiz.questions.map(question => {
    const response = answers.find(answer => answer.questionId === question.id)
    const chosen = question.choices.find(choice => choice.id === response?.selected)
    const correct = question.choices.find(choice => choice.id === question.answer)
    return `### ${question.prompt}\n\n- **Topic:** ${question.topic}\n- **Your answer:** ${chosen ? `${chosen.id}. ${chosen.text}` : 'Not answered'}${confidenceReportLine(response?.confidence)}\n- **Correct answer:** ${correct?.id}. ${correct?.text}\n- **Result:** ${response?.correct ? 'Correct' : 'Needs review'}${question.explanation ? `\n- **Explanation:** ${question.explanation}` : ''}`
  }).join('\n\n')
  const markdown = `# Practice report · ${quiz.title}\n\n- **Completed:** ${when.toLocaleString('en-US', { dateStyle: 'long', timeStyle: 'short' })}\n- **Started:** ${startedAt}\n- **Score:** ${correctCount}/${quiz.questions.length} (${pct}%)\n- **Quiz source:** ${quiz.sourcePath}\n\n## Review by question\n\n${rows}\n`
  return { reportPath: 'This browser', markdown, score: correctCount, total: quiz.questions.length, percentage: pct }
}
