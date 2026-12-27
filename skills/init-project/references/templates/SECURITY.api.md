# Security — agent guide

**Read when** the change touches: an endpoint or procedure, auth or sessions, database queries, environment variables, request parsing, CORS or headers, rate limits, logging, or dependencies.

## Rules

### Every endpoint, in this order

1. **Authenticate:** resolve the user from the session or token on the server ({{the auth library and where the session is read}}). Endpoints are protected by default; making one public is a deliberate, reviewed decision.
2. **Authorize:** confirm this user may act on *this* resource; scope every query by ownership or tenant (`where: and(eq(table.id, id), eq(table.ownerId, user.id))`).
3. **Validate:** parse the body, params and query with a schema ({{the validator middleware}}); never read input by hand.
4. **Return a DTO:** only the fields the client needs, never a raw row (no password hashes, tokens, internal flags).

### Database

- Queries go through {{the ORM}}'s query builder with parameter binding; no SQL built from strings.
- Writes that must succeed or fail together run in one transaction.
- Unique values are enforced by the database (unique index), not by a read-then-write check.

### Auth & sessions

- Cookies are `httpOnly`, `secure`, `sameSite` set, with an explicit max age; tokens are never logged or returned in error bodies.
- Rate-limit sign-in, password reset and other abusable endpoints ({{where limits live}}).

### Secrets & env vars

- Required variables are read once at startup and the server refuses to start when one is missing or weak ({{where config is validated}}).
- Every new variable goes in `{{.env.example}}` with an empty value and a one-line comment. Never commit `.env`.

### Requests & responses

- Request bodies are size-limited ({{the body limit}}); every response carries security headers ({{e.g. Hono `secureHeaders()`}}).
- CORS allows an explicit list of origins, never `*` with credentials.
- Errors return a generic message and a status; the real error is logged server-side without personal data or query parameters.

### Dependencies

- Don't add a package for what the platform or a few lines can do; the lockfile changes in the same diff.

## Stop and ask

- Making an endpoint public, or changing the auth or session mechanism.
- Changing CORS, rate limits, body limits or security headers.
- A migration that drops or rewrites data.
- Adding a dependency.
- An existing vulnerability outside your task: report it in your summary.

## Verify before done

Run the toolbox's `security-auditor` on the diff ({{the package manager's audit command}} when dependencies changed), then confirm in your summary, for each endpoint you added or changed, that it authenticates, authorizes, validates and returns a DTO, with a spec covering the unauthenticated and the forbidden case.
