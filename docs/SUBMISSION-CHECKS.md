# Submission smoke tests

Run these on https://contextpilot.onrender.com/ using two disposable accounts and unique test passwords. This is a plan, not a claim that production checks have passed. Record the date, browser, result, and any failures in VERIFICATION.md after execution. Do not include passwords, connection strings, or API keys in screenshots or notes.

## 1. Real Gemini and saved history

1. Register test account A. Send: `Explain SSE in one sentence, then compare SSE and WebSockets in a two-row Markdown table.`
2. Observe text arriving progressively and a completed rendered table. A very short reply may finish too quickly to see individual chunks; use a longer prompt if necessary.
3. Rename the conversation `A-private-check`. Reload and reopen it from the sidebar.
4. Confirm the prompt and completed reply remain, with no duplicate user message.
5. Ask for 100 Python tips. Press Stop while text is arriving. Confirm Stopped appears, the composer unlocks, and the response does not continue indefinitely.
6. Reload and reopen; the partial reply must retain an honest stopped status. Retry and confirm the original user prompt is not duplicated. Stop again if the reply is lengthy.

## 2. Draft survives an ordinary tab switch

1. Enter `UNSENT DRAFT A` in the composer without sending it.
2. Switch to another browser tab, then return to ContextPilot.
3. Expected: the draft remains while the same user is signed in. A full page reload is different: unsent drafts are not promised to survive reload.

## 3. Same-tab account isolation

1. While signed in as A, leave a draft and use a recognizable preference, such as dark mode.
2. Sign out. Register or sign in as test account B in the same tab.
3. Expected: no A conversation titles, messages, draft, search state, or private preferences appear. Search for `A-private-check`; it must not appear.
4. Create `B-private-check`, send a message, reload, and confirm it remains.
5. Sign out and sign back in as A. A's conversation must remain; B's must not appear.

## 4. Two-tab account isolation

Use two normal tabs in the SAME browser profile, not one normal and one incognito tab. Cookies are shared across these tabs, so signing in as B changes the account for both.

1. Sign in as A and open ContextPilot in tabs 1 and 2. Open A's conversation in tab 1 and leave an unsent draft.
2. Sign out in tab 2. Return to tab 1: A's workspace and draft must be cleared to sign-in.
3. Sign in as B in tab 2. Return to tab 1: it must show B or ask for sign-in, never retain A's data.
4. Repeat with a long A response streaming in tab 1 while signing out in tab 2. Old response chunks must not reappear under B.
5. Reload both tabs. Both must agree with the current shared session. Separate browser profiles are useful for independent simultaneous users, but do not test this shared-cookie case.

## 5. Rotate the previously exposed database credential

Perform credential entry yourself in Render; never paste credentials into chat or the repository.

1. Open the Render database `contextpilot-db`, then Info → Credential Rotation → + New default credential → Create Credential.
2. Copy the NEW Internal Database URL. In the `contextpilot` web service, open Environment and edit DATABASE_URL.
3. Replace only the leading `postgresql://` with `postgresql+psycopg://`. Keep the new username, password, host and database exactly as provided. Do not add a second scheme, backticks, or Markdown formatting.
4. Save and redeploy. Wait for Live, then log in, reopen existing history, and create a new conversation to confirm database access.
5. Once every service using the database has switched, remove the OLD credential in the database's Credential Rotation section. Creating a new credential alone does not revoke the old one. Do not delete the database.
6. Repeat the login/history check after old-credential removal. Update any other local configuration that actually uses this production database; local SQLite needs no change.

See [Render's credential rotation documentation](https://render.com/docs/postgresql-credentials) for the current controls. This procedure does not extend the free database's expiration date.

## Completion record

Record each result separately: production Gemini/history; Stop/Retry; draft focus; same-tab account switch; two-tab logout/sign-in during streaming; credential rotation. A screenshot gallery or passing unit tests alone does not demonstrate all of these checks.
