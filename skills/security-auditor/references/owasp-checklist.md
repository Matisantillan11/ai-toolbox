# Source review checklist

Read only the sections that match the diff. Scripts already cover secrets and dependency CVEs.

## Authorization and session (A01, A07)
- New mutation or private read without a permission check on the server.
- Role, user ID or tenant ID taken from the request body, header or token claim without verification.
- Object lookups by ID with no ownership or tenant filter (IDOR).
- Weak cookie flags (HttpOnly, Secure, SameSite), long-lived tokens, no expiry or rotation.

## Injection (A03)
- SQL, NoSQL, shell, LDAP or template strings built from input; use parameters or argument arrays.
- HTML sinks (`innerHTML`, `dangerouslySetInnerHTML`, unescaped templates).
- Path joins with user input (traversal); archive extraction without path and size limits.

## Unsafe deserialization (A08)
- `pickle`, `yaml.load`, Java `ObjectInputStream`, `eval`, `new Function`, `vm` on untrusted data.

## SSRF and network (A10, A05)
- Server-side fetches of user-controlled URLs without an allowlist; redirects followed blindly.
- Loosened CORS (`*` with credentials), disabled CSRF, TLS verification off.

## Crypto (A02)
- MD5/SHA1 for credentials, unsalted or fast hashes for passwords, ECB mode, static IVs.
- `Math.random` or non-CSPRNG for tokens; hand-written crypto.

## Data exposure (A04, A09)
- Responses returning full records (password hashes, PII, internal IDs).
- Secrets, tokens or PII written to logs, errors, analytics.
- Debug mode, stack traces or verbose errors on production paths.
