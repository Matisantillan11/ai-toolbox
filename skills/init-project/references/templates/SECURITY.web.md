# Security — agent guide

**Read when** the change touches: data access, Server Actions, Route Handlers, {{the API client or tRPC calls}}, auth or cookies, environment variables, user-provided content (forms, URLs, uploads), redirects, HTTP headers, third-party scripts, or dependencies.
**Reference:** {{the data-security guide under `node_modules/next/dist/docs/` when it exists, else the official docs URL}}.

## Rules

### Every endpoint, in this order

Server Actions and Route Handlers are public HTTP endpoints: anyone can call them without your UI, so hiding a button protects nothing. Each one must:

1. **Authenticate:** resolve the user from the server-side session. Never trust a user id sent by the client.
2. **Authorize:** confirm this user may act on *this* resource; scope queries by ownership.
3. **Validate:** parse the input with the feature's schema; `FormData`, params, search params, headers and cookies are untrusted.
4. **Return a DTO:** only the fields the UI renders, never a raw record.

- Actions stay thin; auth and data access live in {{the server-only data layer}}, whose files start with `import "server-only";`.
- {{When the app calls a separate API: the API enforces auth; the web forwards the session and never holds service credentials in client code.}}

### Auth & sessions

- {{Middleware / `proxy.ts`}} may do optimistic redirects only; the real check lives in the action, handler or data function.
- Session cookies are `httpOnly`, `secure`, `sameSite: "lax"` with an explicit max age. Never tokens in `localStorage`.

### Secrets & env vars

- `{{NEXT_PUBLIC_}}*` variables ship to the browser: secrets never get that prefix and are read only in server code.
- Every new variable goes in `{{.env.example}}` with an empty value and a one-line comment.
- Never log or send to analytics any secret, token, password or personal data.

### Output & input handling

- `dangerouslySetInnerHTML` is forbidden, except escaped JSON-LD (`SEO.md`).
- User or external URLs (`href`, `src`, redirect targets) allow only `https:` and relative paths; never `javascript:`.
- Redirect params (`returnTo`, `next`) start with a single `/`, never `//`; otherwise fall back to `/`.
- Uploads: size and file type checked on the server; never trust the client's MIME type or filename.

### Errors

- Clients get generic messages; never `error.message`, stack traces or SQL.
- If a user may not know a resource exists, answer not found, not forbidden.

### Headers & dependencies

- Security headers live in {{next.config}}: don't remove or weaken them.
- Don't add a package for what the platform or a few lines can do; the lockfile changes in the same diff.

## Stop and ask

- Choosing or changing an auth or session mechanism.
- Any change to security headers, a CSP, CORS or Server Actions config.
- Adding a dependency or exposing a new `{{NEXT_PUBLIC_}}*` variable.
- A destructive operation (delete, payment, credential change) whose authorization rules aren't specified.
- An existing vulnerability outside your task: report it in your summary.

## Verify before done

Run the toolbox's `security-auditor` on the diff ({{the package manager's audit command}} when dependencies changed), then confirm in your summary, for each endpoint you added or changed, that it authenticates, authorizes, validates and returns a DTO.
