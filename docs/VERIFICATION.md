# Verification record

Verified locally on 29 November 2026:

- Backend: 29 pytest tests passed. Includes authorization, sessions, CSRF, provider parsing, truncation errors, retries, request IDs, cancellation persistence, and stale-lease handling.
- Frontend: TypeScript compile and Vite production build passed; four SSE parser tests passed.
- Database: Alembic upgrade and schema-drift check passed on local SQLite.
- Browser: compiled app served successfully; login screen inspected visually in a real browser.
- Secret exclusion: root .env and local database are ignored by Git.

Still pending:

- Real Gemini streaming: verified with the saved server credential (see live checks below).
- Browser registration, switching between accounts, and cross-tab regression flows remain pending. Login, streamed replies, Markdown tables, Retry, Stop, history display and sign-out were verified in the browser.
- PostgreSQL concurrency and fresh Docker Compose run: Docker is unavailable in this environment.
- GitHub Actions: workflow prepared; publication blocked by connector write permission (HTTP 403) and no local Git authentication.
- Public deployment and final screenshots/learning notes.

Non-blocking warnings: Vite reports a large initial JavaScript bundle (883 KB minified, approximately 274 KB gzip). Backend tests report an upstream Starlette/httpx TestClient deprecation. These do not constitute test failures.

No test-double response is claimed as a real model result. No live deployment is claimed.

## Real Gemini verification

- Direct provider smoke test received two text chunks from gemini-3.5-flash-lite.
- Live HTTP API: start/delta/done events, persisted complete reply, retry without duplicate user message, disconnect saving cancelled partial reply, and cross-account 404 isolation all passed.
- Real browser: signed in with a synthetic test account, sent a prompt, observed incremental text and a rendered Markdown table, retried, stopped a longer response and saw its Stopped status, inspected history, and signed out to a cleared login screen.
- API keys were not printed, committed, or included in frontend configuration.
