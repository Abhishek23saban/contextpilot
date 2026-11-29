# API contract

Same-origin deployment. All endpoints begin `/api`. Authentication is an opaque `contextpilot_session` HttpOnly SameSite=Lax cookie; frontend uses `credentials: 'include'`. Mutating API calls require `X-ContextPilot-Request: 1` (including auth); server validates Origin against APP_ORIGIN if present. JSON errors have `detail` string (or FastAPI validation array). UUID identifiers, UTC ISO timestamps.

## Authentication and settings

- `POST /auth/register` `{email,password,display_name}` -> 201 User; sets cookie.
- `POST /auth/login` `{email,password}` -> User; sets cookie.
- `POST /auth/logout` -> 204; revokes session, clears cookie.
- `GET /auth/me` -> User or 401.
- User: `{id,email,display_name,settings:{theme:'light'|'dark'|'system',response_style:'balanced'|'concise'|'detailed'}}`.
- `PATCH /settings` `{theme?,response_style?}` -> User.
- `GET /health` -> `{status:'ok',llm_configured:boolean,model:string}`. No secrets.

## Conversations

- `GET /conversations?q=` -> Conversation[] ordered updated descending, maximum 100.
- `POST /conversations` `{title?:string}` -> 201 Conversation.
- `PATCH /conversations/{id}` `{title}` -> Conversation.
- `DELETE /conversations/{id}` -> 204.
- Conversation: `{id,title,created_at,updated_at}`.
- `GET /conversations/{id}/messages` -> Message[] in chronological order.
- Message: `{id,conversation_id,role:'user'|'assistant',content,status:'complete'|'streaming'|'cancelled'|'error',created_at}`.
- `GET /conversations/{id}/export` -> Markdown attachment.

## Streaming

- `POST /conversations/{id}/messages` `{content,request_id:UUID}` -> `text/event-stream`.
- `POST /conversations/{id}/retry` `{request_id:UUID}` -> `text/event-stream`; regenerates last assistant reply to last user message (no duplicate user turn); requires no active stream.
- 503 before streaming if LLM is unconfigured. 409 on concurrent generation or repeated request ID (idempotent conflict; client reloads state). Maximum prompt 12,000 characters.
- SSE frames have `event: <name>\ndata: <JSON>\n\n`.
- `start`: `{user_message:Message,assistant_message:Message}`. Retry returns the existing user message and replacement assistant.
- `delta`: `{text:string}`.
- `done`: `{message:Message}` (complete final persisted reply).
- `error`: `{detail:string,message:Message}` (persisted partial/error reply).
- Client Stop aborts fetch; backend closes provider stream and saves partial assistant as cancelled. UI reloads messages after Stop. Do not fabricate an AI answer in any failure mode.

## Configuration

DATABASE_URL (sqlite for local; postgresql+psycopg in Compose), APP_ENV=development|production, APP_ORIGIN=http://localhost:5173, LLM_BASE_URL=https://api.openai.com/v1, LLM_API_KEY, LLM_MODEL, COOKIE_SECURE=false (true in HTTPS production), SESSION_DAYS=7. Backend runs 8000; frontend Vite on 5173 proxies /api. Production serves built web/dist through FastAPI on one origin. API keys stay exclusively on server.

