# Recall

A local-first quiz practice app. Questions live in a Markdown file, the browser app gives instant feedback, and each completed session becomes a Markdown report that an agent can read through MCP or from disk.

[Try Recall in your browser](https://recall-quiz.oleksandr-kre.workers.dev).

## Public MCP

See the [public MCP setup guide](docs/public-mcp-setup.md) for other clients, custom decks, and troubleshooting.

Connect any client that supports Streamable HTTP MCP to `https://recall-quiz.oleksandr-kre.workers.dev/mcp`. In Codex:

```sh
codex mcp add recall-public --url https://recall-quiz.oleksandr-kre.workers.dev/mcp
```

Start a new Codex session and ask, “Quiz me one question at a time using Recall Public.” The endpoint requires no account or API key.

- `get_quiz` returns questions and choices from the sample GDP quiz or from your supplied Recall Markdown.
- `grade_answers` grades one or more answers and returns the correct choices and explanations. For a custom quiz, pass the same Markdown to both tools.

Custom Markdown is sent to Cloudflare for that request. The endpoint stores no quizzes or attempts. Use the local MCP below to work with private decks or reports on disk. Browser imports and reports stay in the browser.

## Run locally

Install Node.js 22.12 or later, then run:

```sh
git clone https://github.com/Olkre/recall-quiz.git
cd recall-quiz
npm ci
npm run dev
```

Open the local URL printed by Vite. Recall uses `quiz.example.md` until you choose a different Markdown file in **Quiz settings**. The app and API listen on loopback only.

For a production build:

```sh
npm run build
NODE_ENV=production npm start
```

## Markdown question format

Use one `###` heading per question, lettered options, an `Answer:` line, and optional `Topic:` and `Explanation:` lines. See [`quiz.example.md`](./quiz.example.md) for a complete working deck.

```md
# My quiz

A short description of this question set.

### Q1 · What is an example question?
Topic: Basics

- A. First choice
- B. Second choice
- C. Third choice

Answer: B
Explanation: A short explanation appears immediately after the learner answers.
```

## Local MCP

From the cloned repository, after running `npm ci`, add the local stdio server to Codex:

```sh
codex mcp add recall -- "$PWD/node_modules/.bin/tsx" "$PWD/server/mcp.ts"
codex mcp list
```

Start a fresh Codex session and ask it to check Recall's quiz status. To select a deck, open **Quiz settings** in the local app or ask Codex to switch to the deck's absolute path. Finish a round in the app, then ask Codex to review your latest report.

Available tools:

- `set_quiz_source` — choose the `.md` file used by the app.
- `get_quiz_status` — read the current source path, title, and question count.
- `get_quiz_source` — read the parsed quiz, including answer keys.
- `get_latest_report` — read the latest completed session report as Markdown.
- `list_quiz_reports` — list recent reports.

The local MCP server runs over stdio. It only reads the configured Markdown source and the app’s report folder; it does not expose a shell tool. Reports are written to `~/.quiz-practice/reports/`, and the source setting is stored in `~/.quiz-practice/config.json`.

### Using Recall as an agent

Use the Recall MCP tools when working with quiz content or practice history:

1. Call `get_quiz_status` first to find the active Markdown source and confirm the quiz title and question count. The active source is user-configurable, so do not assume it is `quiz.example.md` or any particular deck.
2. Call `get_quiz_source` to inspect or review the active deck. It returns parsed questions, choices, answer keys, and explanations. Use it when authoring or checking questions; answer keys are included.
3. Call `list_quiz_reports` to find recent completed sessions, or `get_latest_report` to review the newest one. Reports include selected and correct answers, scores, topics, and explanations.
4. Call `set_quiz_source` only when asked to switch the app to a different quiz. Pass the quiz’s absolute `.md` path; this changes the app’s saved source setting in `~/.quiz-practice/config.json`.

Question bank files are ordinary Markdown. Follow the format above and use `quiz.example.md` as the working example. When the MCP is unavailable, the configured source path and report directory can be read directly from `~/.quiz-practice/config.json` and `~/.quiz-practice/reports/`.

## Cloudflare setup

The hosted app starts with the sample GDP quiz. Open **Quiz settings** to import your own `.md` file. Imported quizzes and the latest practice report stay in your browser. Clearing site data resets them. The sample answer key ships with the site so Recall can give instant feedback.

To host your own copy, clone the repository and run `npm ci` as shown above. Set the Worker name in [wrangler.jsonc](./wrangler.jsonc), then run:

```sh
npx wrangler login
npm run deploy
```

Open the `workers.dev` URL Wrangler prints. The public MCP is available at `/mcp` on that same URL. Use `npm run preview:cloudflare` to preview the site and endpoint on your machine. The browser build comes from `dist-public/`.

## Local data location

By default, app data is stored in `~/.quiz-practice/`. The web app only listens on `127.0.0.1`; nothing is uploaded to a hosted service. MCP clients that launch local stdio servers can connect directly. The quiz itself and generated report files are ordinary Markdown and can be edited with any text editor.
