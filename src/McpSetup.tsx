import { useState } from 'react'
import { ArrowUpRight, Check, Copy } from 'lucide-react'
import './mcp-setup.css'

const endpoint = 'https://recall-quiz.oleksandr-kre.workers.dev/mcp'
const command = `codex mcp add recall-public --url ${endpoint}`
const guide = 'https://github.com/Olkre/recall-quiz/blob/main/docs/public-mcp-setup.md'

export function McpSetup() {
  const [copyStatus, setCopyStatus] = useState('')

  async function copyCommand() {
    try {
      await navigator.clipboard.writeText(command)
      setCopyStatus('Command copied.')
    } catch {
      setCopyStatus('Select the command and copy it manually.')
    }
  }

  return (
    <div className="content-wrap report-page mcp-setup">
      <h1>MCP setup<span>.</span></h1>
      <p className="welcome-copy">Connect Recall to an AI assistant and practice one question at a time.</p>

      <section className="mcp-panel" aria-labelledby="codex-setup">
        <h2 id="codex-setup">Connect in Codex</h2>
        <ol>
          <li>
            Run this command in your terminal.
            <div className="mcp-command">
              <code>{command}</code>
              <button className="secondary-button" onClick={copyCommand}>
                {copyStatus === 'Command copied.' ? <><Check size={15} /> Copied</> : <><Copy size={15} /> Copy</>}
              </button>
            </div>
            <span role="status">{copyStatus}</span>
          </li>
          <li>Run <code>codex mcp list</code> to confirm that <code>recall-public</code> appears, then start a new session.</li>
          <li>Ask Codex, “Use Recall Public to quiz me on GDP. Ask one question at a time and explain any mistakes.”</li>
        </ol>
      </section>

      <section className="mcp-panel" aria-labelledby="other-client">
        <h2 id="other-client">Connect another MCP client</h2>
        <p>Add a remote server named <code>recall-public</code>. Choose <strong>Streamable HTTP</strong>, enter the URL below, and leave authentication blank.</p>
        <div className="mcp-command"><code>{endpoint}</code></div>
      </section>

      <section className="mcp-panel" aria-labelledby="custom-deck">
        <h2 id="custom-deck">Practice with your own quiz</h2>
        <p>Attach or paste a Markdown quiz into your chat and ask your assistant to quiz you using Recall Public. Cloudflare processes the Markdown for each request. The endpoint stores no quizzes or attempts.</p>
        <a href={guide}>Read the full guide and troubleshooting <ArrowUpRight size={15} aria-hidden="true" /></a>
      </section>
    </div>
  )
}
