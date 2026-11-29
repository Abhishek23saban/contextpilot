# Implementation review notes

Review date: 29 November 2026. This records concrete source-review findings during implementation. It does not claim exploitation, production impact, or successful regression tests. Line numbers describe the reviewed snapshot and may move as fixes land. The implementation owner should record final verification separately.

## Findings sent to the implementers

| Priority | Reviewed location | Finding and trigger | Suggested correction | Verification status |
| --- | --- | --- | --- | --- |
| P2 | `web/src/api.ts`, former error-body parse and session-expired dispatch | An aborted old 401 response could have its AbortError swallowed by JSON fallback parsing and then emit a session-expired event after a new login. | Preserve abort exceptions and check the request signal before global session state changes. | Source change reported and inspected; race regression not independently run. |
| P2 | `web/src/api.ts`, `readStream` cleanup | A malformed event or callback exception released the reader lock without cancelling the stream, potentially leaving upstream generation running. | Cancel the reader before releasing its lock on early exit. | Source change reported and inspected; cancellation regression not independently run. |
| P2 | `web/src/Session.tsx`, session lifecycle | Signing out or changing accounts in another same-origin tab changes the shared cookie, while an already open tab retains the former identity and messages. A later fetch can then load the new user's data into the former user's displayed workspace. | Broadcast session changes without sensitive payloads; clear state immediately and revalidate on focus with request/version guards. | Sent to frontend owner; fix and browser verification pending. |
| P2 | `server/contextpilot/provider.py`, `finish_reason` handling around lines 61–62 | Every nonempty finish reason was accepted as completion. A provider ending with `length` or `content_filter` after some text could persist an incomplete response as complete. | Distinguish normal stop from truncation/filtering and surface a useful error while preserving partial text. | Sent to backend owner; fix and regression verification pending. |
| P2 | `server/contextpilot/conversations.py`, delete around lines 79–85 | Delete read the active-generation flag and later deleted the row without a conditional mutation. A concurrent Send can reserve the conversation between those operations and then lose its conversation while the provider is running. | Use an owner-scoped conditional DELETE or row-lock strategy shared with generation reservation. | Sent to backend owner; fix and concurrency verification pending. |
| P2 | `server/contextpilot/provider.py`, `build_context` around lines 93–100 | At the minimum configurable context budget of 12,000 characters, a valid 12,000-character final prompt plus the system instruction exceeds the budget. The loop drops the entire user prompt, leaving only the system instruction. | Always retain the newest user prompt, or validate a budget that includes the maximum prompt plus system text. | Sent to backend owner; fix and boundary regression verification pending. |
| P2 | `compose.yaml`, database URL around line 22 | Raw interpolation of a PostgreSQL password into a URL fails for reserved characters such as `@`, `/`, `#`, `?`, and `%`. PostgreSQL itself may accept the password while SQLAlchemy interprets a different URL. | Build the URL from separate configuration fields with URL encoding, or require and document a URL-safe generated Compose password. | Root plans the documented URL-safe-password constraint; fresh Compose verification pending. |

## Checks that need runtime evidence

- Stop aborts the browser request before the server necessarily commits cancellation. The frontend now has bounded synchronization polling; verify actual HTTP disconnect cancellation, persisted partial status, and an unlocked Retry action.
- Generation records preserve request IDs separately from assistant messages, and a conditional database update reserves a conversation. These are appropriate implementation mechanisms; verify simultaneous requests on PostgreSQL rather than treating source inspection or SQLite tests as proof.
- The current CI configuration includes a PostgreSQL migration smoke check. The initial pytest fixture explicitly uses SQLite, so that suite alone does not demonstrate PostgreSQL transaction behavior.
- Owner checks cover messages, export, rename, delete, send, and retry in the reviewed code. Run the IDOR tests and the real-browser account-switch case before claiming isolation is verified.
- Missing provider credentials are visibly rejected and production configuration validation refuses them in the reviewed code. A test provider remains distinct from evidence of a real model response.

## Useful learning points from this review

- Clearing React state is insufficient when an old request can finish later; cancellation and identity/version guards must agree.
- A database read followed by a write is not an atomic condition. Put the condition in the mutation or hold an appropriate database lock.
- An HTTP stream ending and an answer completing are different events. Preserve the provider's reason for stopping.
- URL construction is part of configuration correctness; a valid password is not necessarily valid unescaped URL text.

