# Trust and resilience

What the interface exposes or invites, and whether it survives real data. XSS sinks (`dangerouslySetInnerHTML`, `v-html`, `innerHTML`) are `security-auditor`'s; this lens covers what the user sees and does. `ui-scan.mjs` catches the ones marked *(scan)*.

## Exposure

- **Secrets in the client:** API keys or tokens in client components, `NEXT_PUBLIC_` / `VITE_` variables holding secrets, keys rendered on screen. Always p0: say where and to rotate it.
- **Personal data beyond need:** full emails, phone numbers or IDs where a masked value would do.
- **Raw errors:** stack traces, SQL, file paths, `undefined`, `[object Object]` rendered to the user *(scan: `{error.stack}`, `JSON.stringify(error)` in markup)*. Map errors to plain messages; log the detail. p1.

## Links and forms

- `target="_blank"` without `rel="noopener noreferrer"` *(scan)*; plain `http://` links; links that hide their destination.
- Password fields without `type="password"` *(scan)*; login fields missing the right `autocomplete` values (`username`, `current-password`, `new-password`, `one-time-code`), which breaks password managers.
- Inputs that clearly need constraints (`type`, `required`, `maxLength`, `inputMode`) without them. Client constraints help the user; they never replace server validation: say so when suggesting them.

## Destructive actions

Delete, remove and revoke are styled as destructive, placed apart from safe actions, and confirm (naming what will be lost) or can be undone.

## Resilience

- **Overflow:** long names, emails and translated strings wrap, or truncate with the full value available (`title`, tooltip); fixed widths and single-line labels are the risk. `min-w-0` on flex children that truncate.
- **States:** each data region has loading, empty and error states, not only the happy path.
- **Double submit:** primary actions disable or show pending while the request runs *(scan: a submit button with no `disabled` in a file doing async work; a child that reads `useFormStatus` is a misfire to drop)*.
- **Optimistic updates** roll back and tell the user when the server rejects them.

## Finding shape

The risk, what could go wrong and for whom, and the fix. Precise and calm: no alarmism, no speculation about code you haven't read.
