# Delivery plan

Working name: ContextPilot. The name describes an assistant that helps navigate a conversation using its context. This is a working product name, not a claim of trademark availability.

Time budget: three to four hours, with external account setup on the critical path.

1. Requirements and contract: extract the actual assignment, agree frontend/backend JSON and SSE events, create agent rules. Done.
2. Core application: authentication, user-owned conversations, message persistence, real provider streaming, settings, React/MUI interface. Parallel implementation.
3. Verification: backend authorization and streaming tests, frontend parser and build checks, browser login/account switching/settings/chat tests, honest credential-failure states.
4. Delivery: pinned dependencies, Docker Compose with PostgreSQL, CI, architecture and interview notes, screenshots. Publish the new repository under the user's GitHub identity once available. Live deployment depends on hosting access and is optional in the brief.

## Scope

Required: users, login/logout, conversations, persisted messages, settings, REST, React state, Material UI theme, streaming, rich Markdown content/images/tables/lists, buttons and choices.

Selected bonuses: migrations, Docker, light/dark/system theme, search, copy, Markdown, syntax highlighting, Markdown export.

Deferred: financial advice, lending data, autonomous tool actions, RAG, uploads, Redis, charts, OAuth, password recovery, organization tenancy, branching/editing old turns. These would distract from the required chat flow in the available time.

## Originality

The supplied LinkedIn description supplies lessons and requirements context. The shortened reference repository/demo URLs did not resolve during initial discovery. No reference source code has been retrieved or reused. The implementation follows the assignment and its own API contract. Common framework idioms are expected to resemble other applications; evading similarity detection is not an engineering objective.

## Learning checkpoints

- Explain the path of a request from React through FastAPI to SQLAlchemy and the database.
- Explain authentication versus object-level authorization with two accounts.
- Explain how SSE differs from a normal JSON response and why fetch is used for a POST stream.
- Explain how partial replies, cancellation, retry, and provider failures are represented.
- Explain SQLite for local development versus PostgreSQL for deployment, and what remains unverified.
- Review actual test failures and fixes from the verification record; do not invent successes or incidents.

