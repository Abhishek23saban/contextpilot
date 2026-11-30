# ContextPilot

A focused, full-stack conversational assistant built with **Python / FastAPI, React / TypeScript, Material UI, and PostgreSQL**. ContextPilot helps you navigate questions and ideas through contextual conversation.

The implementation is original and follows the ChatGPT clone assignment requirements. AI agents helped implement it; the architecture, tests, observed defects, and remaining limitations are documented so the work can be reviewed and explained.

## Live demo and reviewer guide

- **Live application:** https://contextpilot.onrender.com/
- **Author:** [Abhishek23saban](https://github.com/Abhishek23saban)
- Create a new account with a unique test password; do not reuse a password from another service or enter personal/confidential chat content. Local development accounts are separate from the deployed database.
- Try a prompt asking for a short explanation and a Markdown table, then reload and reopen the conversation to check persistence. Explore Stop/Retry, conversation search/export, and theme preferences.
- Free Render hosting may take about a minute to wake after inactivity. The current free PostgreSQL database expires on **29 December 2026** unless upgraded or migrated; the repository and local setup remain available.
- See [verification results and remaining checks](docs/VERIFICATION.md) and [architecture decisions](docs/ARCHITECTURE.md). Deployment availability does not imply every production interaction has been verified.

## Screenshots

Actual ContextPilot browser captures from 30 November 2026, using a synthetic account and the locally served production build. The chat reply came from Gemini and was reopened after reload; these images are not mockups or evidence of a production end-to-end test. Click an image to view it at full size.

| Sign in with demo notice | Personal workspace |
| --- | --- |
| ![Sign-in screen with password and privacy notice](docs/screenshots/01-sign-in.jpg) | ![Workspace with conversation history and starter prompts](docs/screenshots/02-workspace.jpg) |

| Real Gemini reply with a Markdown table | Dark appearance |
| --- | --- |
| ![Light-theme conversation with a real Gemini reply](docs/screenshots/03-chat.jpg) | ![The same conversation in dark mode](docs/screenshots/04-dark-mode.jpg) |

<details>
<summary>Account preferences: appearance and response style</summary>

![Account preferences dialog](docs/screenshots/05-preferences.jpg)

</details>

<details>
<summary>More features: highlighted code, conversation search, and stopping a reply</summary>

| Highlighted Python and bullet lists | Search and conversation actions |
| --- | --- |
| ![Real Gemini reply with highlighted Python code](docs/screenshots/06-code-response.jpg) | ![Conversation search with Rename and Delete actions](docs/screenshots/07-search-actions.jpg) |

![A partial response explicitly marked Stopped](docs/screenshots/08-stopped-response.jpg)

The stopped response is intentionally incomplete. Model output is illustrative and can contain mistakes.

</details>

## Development history

- [Browse the individual commits](https://github.com/Abhishek23saban/contextpilot/commits/main/) to review the implementation in small steps, including authentication, streaming, privacy fixes, and documentation.
- [View CI runs](https://github.com/Abhishek23saban/contextpilot/actions) for backend tests, PostgreSQL migration checks, frontend checks, and Docker builds. Check the result for the commit being reviewed rather than assuming every revision passed.
- [Architecture and trade-offs](docs/ARCHITECTURE.md) explain the choices behind the code; [verification notes](docs/VERIFICATION.md) distinguish completed checks from remaining work.

The application lives on `main`. A second branch is not required to display commit history. `server/` contains the Python API and `web/` the React UI; the built UI is served by FastAPI in one deployment, with PostgreSQL as a separate service.

## Features

- Account registration, login, logout, server-side sessions, and user-scoped data access.
- Create, rename, search, delete, and export saved conversations.
- Real streamed LLM replies, Stop, Retry, and explicit provider failure states.
- Markdown with tables, lists, highlighted code, and opt-in external image display.
- Copy actions, prompt choices, response preferences, and light/dark/system themes.
- SQLAlchemy models, Alembic migrations, Docker Compose, and GitHub Actions checks.

No key means no AI answers. Development shows a configuration error; production refuses to start without a real provider configuration. Tests use explicitly injected fakes, never an application fallback.

## Quick start: local development

Requirements: Python 3.12, Node.js 24, and pnpm 11.25.0. Install pnpm with `npm install --global pnpm@11.25.0` if needed. Commands below assume macOS/Linux and run from this repository.

```sh
cp .env.example .env
python3 -m venv .venv
. .venv/bin/activate
pip install -r server/requirements.lock -r server/requirements-dev.txt
```

Edit `.env` with a real API key. The initial provider is Gemini:

```dotenv
LLM_BASE_URL=https://generativelanguage.googleapis.com/v1beta/openai
LLM_MODEL=gemini-3.5-flash-lite
LLM_API_KEY=your-key-here
```

Create a key in [Google AI Studio](https://aistudio.google.com/apikey). The key is stored only on the server. Google supports the [OpenAI-compatible REST format](https://aistudio.google.com/docs/openai); account quotas and model access must be verified with your own account. This project does not require an OpenAI account.

Start the backend in the first terminal:

```sh
. .venv/bin/activate
cd server
alembic upgrade head
uvicorn contextpilot.main:app --host 127.0.0.1 --port 8000 --reload
```

Start the frontend in a second terminal:

```sh
cd web
pnpm install --frozen-lockfile
pnpm dev --port 5173
```

Open **http://localhost:5173**, create an account, and send a message. Use `localhost` in the browser because it matches `APP_ORIGIN`. Development API docs are at **http://localhost:8000/api/docs**. Restart the backend after changing `.env`; source reload does not guarantee environment reload.

SQLite data lives in `server/contextpilot.db` when launched as above. It is excluded from Git. No demo account or password is hardcoded.

## Docker Compose with PostgreSQL

Install Docker with Compose, copy `.env.example` to `.env`, and enter your API key. Set `POSTGRES_PASSWORD` to a unique password containing URL-safe letters/numbers (the Compose connection URL interpolates this value).

```sh
docker compose up --build -d
docker compose logs -f app
```

Open **http://localhost:8000**. The app waits for PostgreSQL, runs migrations, and serves both the API and built frontend. Data persists in the named `contextpilot-data` volume. `docker compose down` stops the services without deleting data. The local Compose configuration uses HTTP development mode and binds only to loopback.

## Configuration

| Variable | Purpose | Default / guidance |
| --- | --- | --- |
| `APP_ENV` | Startup safety mode | `development`; `production` requires HTTPS, secure cookies, PostgreSQL, and LLM configuration |
| `APP_ORIGIN` | Allowed browser origin for mutations | `http://localhost:5173`; Compose overrides to port 8000 |
| `DATABASE_URL` | SQLAlchemy connection URL | `sqlite:///./contextpilot.db`; deployment uses `postgresql+psycopg://...` |
| `COOKIE_SECURE` | Send sessions only over HTTPS | `false` locally, `true` in production |
| `SESSION_DAYS` | Session lifetime | `7`, maximum 30 |
| `LLM_BASE_URL` | Provider API prefix, without `/chat/completions` | Gemini compatibility endpoint above |
| `LLM_API_KEY` | Server-only provider credential | Required for generation; never a `VITE_` variable |
| `LLM_MODEL` | Provider model identifier | `gemini-3.5-flash-lite`; verify availability |
| `POSTGRES_PASSWORD` | Local Compose database password | Required by Compose |
| `PORT` | Container listen port | `8000` |

Other providers can be configured with their OpenAI-compatible base URL, key, and model. API compatibility varies; run a real streaming check after switching.

## Verification

```sh
. .venv/bin/activate
cd server
python -m pytest -q
```

```sh
cd web
pnpm test
pnpm build
```

The CI workflow runs backend tests, a PostgreSQL migration check, frontend tests/build, and the Docker build. A workflow file does **not** mean CI has run: see [the verification record](docs/VERIFICATION.md) for actual outcomes and unverified items.

Use [the submission smoke-test steps](docs/SUBMISSION-CHECKS.md) for a short manual run, and [the review checklist](docs/REVIEW-CHECKLIST.md) for deeper browser verification. Test switching from one account to another in the same tab, persistence after reload, streaming interruption, retry, and explicit failure when a provider is unavailable.

## Repository map

```text
server/contextpilot/        FastAPI routes, security, models, provider adapter
server/migrations/   Alembic schema history
server/tests/        Security and streaming regression tests
web/src/            React session/workspace state and MUI components
docs/               Architecture, API contract, review and learning notes
scripts/start.sh    Container migration and application startup
compose.yaml        App + PostgreSQL for local deployment
.github/workflows/  Automated verification
```

Read [architecture decisions](docs/ARCHITECTURE.md), [the API contract](docs/API.md), and [the delivery plan](docs/BUILD-PLAN.md). Start a code walkthrough with the request path: frontend API helper -> conversation route -> provider adapter -> persistence -> streamed UI updates.

## Deployment

Use the included Dockerfile on a host that supports Python containers and PostgreSQL. Configure `APP_ENV=production`, the exact public HTTPS `APP_ORIGIN`, `COOKIE_SECURE=true`, a `postgresql+psycopg` database URL, and provider credentials in the hosting secret manager. The container honors `PORT` and serves both frontend and backend on one origin.

For a multi-instance deployment, move migrations to a single release step. Keep proxy buffering disabled for SSE and set proxy request timeouts above the application's stream timeout. The current launcher does not trust forwarded client-IP headers, so auth limits may be shared by clients behind a reverse proxy; configure trust only for the actual hosting proxy before relying on per-IP limits.

## Assumptions and limits

This is an assessment-scale application, not a complete public identity or billing service. It has no email verification, password reset, account deletion UI, paid-plan metering, file uploads, RAG, tool actions, or durable stream resumption. In-process throttles do not coordinate across instances. Long conversations use bounded recent history. The model can be wrong; no correctness guarantee is made. Provider data handling and quotas depend on the selected account and plan.

External images require explicit loading. The app renders rich content but does not claim to generate or understand images. No private company code or data is included. The reference project's engineering lessons informed the review checklist; its code was not copied.

