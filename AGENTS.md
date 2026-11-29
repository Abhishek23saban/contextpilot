# ContextPilot engineering rules

- Build original, readable code from the assignment requirements. Do not copy or disguise reference code.
- Keep the Python backend and React/TypeScript/Material UI frontend separate. Prefer small feature modules.
- Never commit credentials, local databases, generated caches, or real customer data.
- Never replace a real LLM with a mock in the application. Tests may inject explicitly named fakes. Missing configuration must be visible; production startup must reject it.
- Authorize every conversation and message access by the authenticated user. A session change clears frontend conversation state and cancels outstanding requests.
- Use opaque server-side sessions in HttpOnly cookies, password hashing, origin validation, and bounded input. Never store passwords or session tokens in browser storage.
- Stream typed SSE events; persist final, cancelled, and failed reply states honestly. Stop must cancel upstream work. Retry must not duplicate the user's message.
- Run meaningful backend tests and frontend type/build checks after changes. Record actual verification and limitations, not claimed outcomes.
- Keep documentation consistent with the implemented behavior. Do not add optional agent/tool features before the mandatory chat flow works.

