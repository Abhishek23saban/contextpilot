# Review checklist

This is a verification plan, not a statement that the checks passed. Record actual commands, dates, results, screenshots, and known limitations in `VERIFICATION.md` when available. Test fixtures may inject a named fake provider; a successful fixture test is not evidence of a live LLM call.

## Assignment coverage

The supplied PDF is the requirements source. The current working session prioritizes its mandatory functionality within the user's three-to-four-hour budget.

| Requirement | Planned implementation | Evidence to collect |
| --- | --- | --- |
| ChatGPT-style conversations and messages | Sidebar, selected conversation, composer, message history | Desktop and narrow-screen browser interaction |
| Users and authentication | Register/login/logout, password hashes, opaque cookie sessions | Auth integration tests; browser identity-switch check |
| Persistence | SQLAlchemy models with PostgreSQL deployment | Reload and server restart retain messages; migration on PostgreSQL |
| Settings | Saved theme and response style | Change settings, reload, confirm per-user isolation |
| REST API | User-owned conversation CRUD and message endpoints | Integration tests and OpenAPI review |
| React state management | Explicit auth/conversation/generation state | Review late-response guards; browser switch-account test |
| Material UI theming | Shared theme with light/dark/system modes | Visual checks for contrast, dialogs, focus, and mobile layout |
| Real-time responses | Typed SSE start/delta/done/error events | Live model stream; injected provider tests separately identified |
| Rich content | Markdown lists, tables, images, and fenced code | Browser rendering and hostile Markdown checks |
| Actions and choices | Prompt suggestions, copy, retry, stop, conversation menu | Browser click-through and error-state checks |
| Public GitHub submission | Independent repository, source, README, no credentials | Repository URL plus tracked-file and secret scan |
| Setup and design documentation | Setup, environment variables, architecture, limitations | Follow instructions from a clean environment |
| Deployment evidence | Docker Compose or live service; screenshots | Compose smoke test or deployed health/browser check |

Useful bonuses after the core: migrations, Docker, dark mode, Markdown, code highlighting, conversation search, copy, and export. Charts, caching, tool calling, and a finance copilot are not mandatory.

## High-value browser checks

1. **Identity change:** Register User A, create a uniquely named conversation and message, sign out, and register or sign in as User B in the same tab. No A title, message, search result, draft, or settings should remain. Repeat while a history request and a stream are in flight. Reload B and confirm isolation. Sign back in as A to confirm persistence.
2. **Happy path:** Create a conversation, send a prompt to a configured live model, see incremental text, and reload. The prompt and one final assistant reply remain. Rename the conversation; search it; export it; copy an answer; delete it with confirmation.
3. **Stop:** Abort a long response both before and after the first token. Upstream work ends, controls unlock, the partial reply becomes cancelled, and refresh does not leave an indefinitely streaming message. The client must allow for server cleanup completing after fetch abortion.
4. **Retry:** Retry the latest answer and a failed/cancelled answer. Each retry produces one assistant generation without duplicating the user's prompt. Double-click Send/Retry and retry a timed-out request with the same request ID. A controlled conflict must not corrupt history.
5. **Failure:** Test missing configuration, rejected API credentials, provider timeout, HTTP error, empty answer, and a connection ending without completion. Show an actionable error, retain honest message status, and offer recovery. Never display generated fixture text as a real answer.
6. **Navigation while streaming:** Switch conversations, create a new one, and sign out during generation. Old tokens must never appear in the new conversation or user's session. Pending operations must not overwrite more recent state.
7. **Rich content:** Render a table, nested list, fenced code, long unbroken text, and image. Raw HTML and `javascript:` links must not execute. External images should require deliberate loading; text must remain readable when the image fails. Clipboard and export errors must be visible.
8. **Settings and layout:** Save response style and each theme mode; refresh; confirm settings affect only the signed-in user. Test keyboard navigation, form labels, Enter/Shift+Enter, mobile sidebar, a long conversation title, validation errors, and a disabled Send button during generation.

## Backend security and correctness checks

- **Object authorization:** User B must receive no User A data from message list, rename, delete, send, retry, and export even with a known conversation UUID. Prefer the same missing-object response as an unknown ID.
- **Authentication:** Unknown user and wrong password fail generically. Passwords are hashed, never returned or logged. Sessions expire and are revoked on logout. Production cookies use Secure and HttpOnly; all cookies use the intended SameSite and Path values. An old session cannot become valid again after logout.
- **CSRF boundary:** Mutations without `X-ContextPilot-Request: 1` fail; untrusted Origin fails, including register/login/logout. Do not enable arbitrary-origin credentialed CORS. Read-only endpoints must not mutate state.
- **Bounded abuse:** Prompt, title, display name, password, search, and context sizes are bounded. Auth and generation should have an explicit rate/concurrency limit; document single-process limits honestly if used. A public deployment must not silently expose an unlimited paid API key.
- **Persistence:** Foreign keys and owner indexes exist. Delete cascades messages. Creation and generation reservation are transactional. Verify migration forward on a fresh database and normal boot without destructive schema operations.
- **Concurrent generation:** Simultaneous requests for the same conversation cannot both reserve it, including separate workers. Reservation cleanup occurs on success, failure, cancellation, and process restart. Failed reservation does not delete the previous reply.
- **Idempotency:** Duplicate request IDs are rejected or replayed consistently for the authenticated owner. Replacing an assistant answer on retry must not erase the record preventing replay of an older request ID.
- **Streaming protocol:** Parse chunk boundaries, multibyte characters, blank keepalives, provider errors, missing content, and truncated streams. Once response headers are sent, failures use the documented SSE error event; partial output is not marked complete.
- **Provider boundary:** API keys stay on the server. Configured endpoints are deployment settings, not arbitrary browser-supplied URLs. Production refuses missing provider configuration. Errors do not leak authorization headers, provider bodies, or internal tracebacks.
- **Markdown/export:** Avoid raw-HTML execution. Generated attachment filenames cannot inject headers or paths. Export is owner-authorized and preserves roles and ordering.

## Interview practice

Use the implemented code and actual test results to answer these. Do not claim an incident or feature that did not occur.

| Concept | Explain in this application | Follow-up prompt |
| --- | --- | --- |
| Authentication vs authorization | Session resolves a user; each query checks conversation ownership | Why is an unguessable UUID insufficient protection? |
| Opaque sessions | Database stores a digest of a random session token; cookie is HttpOnly | What changes for multiple backend instances or immediate revocation? |
| SSE vs WebSocket | Chat request starts a one-way stream consumed with fetch | Why use fetch instead of native EventSource for a POST with a body? |
| Streaming state | Start, delta, done/error plus persisted cancellation | What happens when the network breaks after the server commits? |
| Database concurrency | A transaction reserves one generation for a conversation | Why can an in-memory boolean fail with two workers? |
| Retry and idempotency | A request ID distinguishes retries from new user intent | What is preserved if an assistant reply is regenerated? |
| React state isolation | Auth changes clear data and invalidate pending operations | Why does clearing state alone fail when an old fetch completes later? |
| Provider failure | Missing configuration, empty replies, timeouts are explicit | Which failures are retryable, and when could retry incur another charge? |
| Context limits | Only bounded persisted conversation history reaches the model | How would token-aware summarization change quality and cost? |
| SQLite vs PostgreSQL | Fast local iteration versus deployed concurrency and durability | Which tests must run on PostgreSQL rather than assuming parity? |
| Production trade-offs | Rate limits, monitoring, backup, secrets, session lifecycle | What would you do first before opening this to many users? |

## Minimum submission gate

- Mandatory features demonstrated; any unavailable live-provider check called out explicitly.
- Backend tests, frontend typecheck, and production build pass with recorded commands.
- Real-browser isolation and streaming checks recorded separately from unit tests.
- README setup matches the delivered files; configuration names match the code.
- Public repository contains no secrets, local databases, test accounts, or private reference code.
- Screenshots show actual app state; no fabricated answers or measurements.
- Known limits and next improvements are documented plainly.
