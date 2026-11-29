# Verification record

Verified locally on 29 November 2026:

- Backend: 29 pytest tests passed. Includes authorization, sessions, CSRF, provider parsing, truncation errors, retries, request IDs, cancellation persistence, and stale-lease handling.
- Frontend: TypeScript compile and Vite production build passed; four SSE parser tests passed.
- Database: Alembic upgrade and schema-drift check passed on local SQLite.
- Browser: compiled app served successfully; login screen inspected visually in a real browser.
- Secret exclusion: root .env and local database are ignored by Git.

Still pending:

- Real Gemini streaming: no API key has been entered.
- Full browser registration, account switching, Stop/Retry and cross-tab regression flows. Cross-tab broadcast and focus revalidation have been implemented, but not yet browser-verified.
- PostgreSQL concurrency and fresh Docker Compose run: Docker is unavailable in this environment.
- GitHub Actions: workflow prepared, repository publication pending browser sign-in.
- Public deployment and final screenshots/learning notes.

Non-blocking warnings: Vite reports a large initial JavaScript bundle (883 KB minified, approximately 274 KB gzip). Backend tests report an upstream Starlette/httpx TestClient deprecation. These do not constitute test failures.

No test-double response is claimed as a real model result. No live deployment is claimed.
