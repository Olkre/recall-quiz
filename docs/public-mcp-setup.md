# Set up the public Recall MCP

The hosted Recall MCP lets you practice the sample GDP quiz or use your own Markdown quiz in an MCP client. You only need a client that supports Streamable HTTP. The endpoint is public and requires no account, token, or local installation of Recall.

## Connect in Codex

1. Run these commands in your terminal:

   ```sh
   codex mcp add recall-public --url https://recall-quiz.oleksandr-kre.workers.dev/mcp
   codex mcp list
   ```

2. Confirm that `recall-public` appears in the list, then start a new Codex session.
3. Ask Codex:

   > Use Recall Public to quiz me on GDP. Ask one question at a time, wait for my answer, and explain any mistakes.

## Connect in another MCP client

Add a remote server and choose **Streamable HTTP**. Set the server name to `recall-public` and the URL to `https://recall-quiz.oleksandr-kre.workers.dev/mcp`. Leave authentication blank.

## Practice with your own quiz

Create a Markdown file using the format in [quiz.example.md](../quiz.example.md). Attach the file or paste its contents into your chat, then ask your agent to use Recall Public. The agent sends the same Markdown to `get_quiz` to load the questions and `grade_answers` to check your choices.

The hosted endpoint processes custom Markdown on Cloudflare and stores no quizzes or attempts. Use the [local MCP setup](../README.md#local-mcp) for decks and reports you want to keep on disk.

## Troubleshooting

- **The tools are missing.** Run `codex mcp list` and start a new session after adding the server.
- **The endpoint returns HTTP 405 in a browser.** Connect through an MCP client with Streamable HTTP. To practice directly in a browser, open the [Recall web app](https://recall-quiz.oleksandr-kre.workers.dev).
- **Recall can't read your custom quiz.** Use one `###` heading per question, at least two lettered choices, and an `Answer:` line that matches a choice. The [sample deck](../quiz.example.md) shows the complete format.
