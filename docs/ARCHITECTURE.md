# Architecture and decisions

ContextPilot is a small, independent implementation of the assessment's ChatGPT-style chat requirements. Python remains the backend language; React and Material UI are required by the brief. The design favors a system one developer can explain end to end.

```mermaid
flowchart LR
    B[React + Material UI] -->|JSON /api + session cookie| A[FastAPI]
    B -->|POST + SSE response| A
    A -->|user-scoped SQLAlchemy queries| D[(PostgreSQL)]
    A -->|server-only API key + streamed completion| L[Gemini / compatible provider]
    L -->|text deltas| A
    A -->|start, delta, done or error| B
```

## Deployment shape

Development uses Vite's `/api` proxy to FastAPI, keeping browser requests on one origin. The built frontend is served by FastAPI in the deployment container. This avoids cross-origin cookie configuration and allows one application deployment plus one PostgreSQL service. SQLite offers a quick local run; PostgreSQL is the deployment database. Alembic owns schema changes.

## Authentication and authorization

Passwords are hashed using Argon2. Successful login creates a random opaque session token: only its hash is stored in the database, and the token travels in an HttpOnly, SameSite cookie. Logout revokes that session. Production requires HTTPS and secure cookies. Server-side sessions are easier to revoke than long-lived self-contained JWTs in this small app, at the cost of a database lookup on authenticated requests.

Every conversation operation checks both conversation ID and user ID. A guessed UUID is not sufficient authorization. Mutations require a custom request header and validate the browser Origin; the app does not enable arbitrary credentialed CORS. API errors must not expose keys, password hashes, provider response bodies, or other users' records.

The frontend treats session changes as a boundary: it aborts outstanding requests and clears conversation state. Request generation guards prevent old responses from updating a newer account. User settings are stored on the server rather than shared local browser keys.

## Streaming and persistence

A normal API request returns a complete JSON document. Chat instead returns a sequence of SSE events, each carrying a JSON object. The browser uses `fetch` rather than `EventSource` because sending a prompt needs POST and a JSON body. The client parser handles chunks split across network reads; a read chunk is not necessarily an event or a token.

The backend stores the user turn and a pending assistant row before generation. Deltas update the interface. The final response is persisted as complete, cancelled, or error; partial text is never represented as a completed answer. Stop aborts the request and closes the provider stream. Retry regenerates the last answer without adding the user's prompt again.

Concurrent streams for one conversation are protected by a database lease. Request IDs are recorded separately from assistant rows so deleting/replacing an answer does not erase duplicate-request detection. A crashed process cannot hold the lease forever. The lease is not a durable background job: resuming interrupted token streams is outside scope.

## Provider boundary

The server calls an OpenAI-compatible `/chat/completions` endpoint via HTTPX. Gemini is the initial provider. Changing provider involves the base URL, model, and key; compatibility still requires live verification. This boundary supports text chat, not every provider-specific capability. No AI mock is selected by application configuration. Missing credentials disable generation visibly in development and reject startup in production. Empty or malformed replies are errors.

Only a bounded recent conversation is sent as context. This controls cost and latency but can omit old information. The app does not implement RAG, tool execution, or guarantees of factual correctness. Images in Markdown are external resources loaded only after a user action; the app does not generate images or upload files.

## Alternatives and next steps

- WebSockets would support bidirectional real-time events but add connection lifecycle complexity for a one-way text stream. SSE is sufficient here.
- A managed identity provider would add account recovery and federated login; local password auth makes the assessed flow visible but is not a full identity product.
- Redis would be useful for shared rate limits and larger-scale caching. Caching private conversation data is deliberately avoided in this small app.
- Multiple instances need shared rate limits, a migration release step, trusted proxy configuration, workload limits, observability, backup/restore practice, and load tests.
- For public use, add verified accounts, password reset, account deletion, provider spend caps, abuse controls, and explicit data retention policy. These are documented future work, not claimed features.

## Sources used for framework integration

- [FastAPI response cookies](https://fastapi.tiangolo.com/advanced/response-cookies/)
- [Material UI installation](https://mui.com/material-ui/getting-started/installation/)
- [Vite setup requirements](https://vite.dev/guide/)
- [Gemini OpenAI compatibility](https://aistudio.google.com/docs/openai)

