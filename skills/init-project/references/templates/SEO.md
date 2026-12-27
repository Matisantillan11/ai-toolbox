# SEO — agent guide

**Read when** the change adds or changes a route, page metadata, the sitemap or robots files, share images, or public content.
**API:** {{Next.js version}} Metadata API. {{Details: the bundled guide path under `node_modules/next/dist/docs/` when it exists, else the official docs URL}}.

## Rules

### Every page

- Every `page.tsx` exports `metadata` or `generateMetadata` with a `title` and a unique `description` (~150 chars).
- `title` is the page name only; {{the root layout's title template}} appends the site name.
- Absolute URLs come from {{the site URL constant or env var}}. Never hard-code a domain or `localhost`.
- A page reachable through several URLs (filters, query params) sets a canonical: `alternates: { canonical: "/path" }`.

### Public vs. private

- **Public page:** add it to `{{app/sitemap.ts}}`.
- **Private page** (authenticated, admin, internal): `robots: { index: false, follow: false }`, left out of the sitemap, internal paths disallowed in `{{app/robots.ts}}`.

### Dynamic routes

- `generateMetadata` is built from the same data as the page; wrap that data function in React `cache()` so it runs once per request.
- Missing entity → `notFound()` in both `generateMetadata` and the page. Never an empty page with status 200.

### Content & links

- Content that must be indexed is rendered on the server, never fetched in a Client Component.
- Internal links use `next/link`; images use `next/image` with `alt` and dimensions; only the main above-the-fold image gets priority loading.
- One `<h1>` per page and descriptive link text (same rules as `ACCESSIBILITY.md`).
- Moved pages: permanent redirect (308); temporary: 307; fixed path moves in `{{next.config}}` redirects.

### Social & structured data

- Per-route share image: `opengraph-image.tsx` in the route folder (1200×630); otherwise the root image is used.
- JSON-LD only for real schema.org entities, always escaping `<`: `JSON.stringify(data).replace(/</g, "\\u003c")`.

## Stop and ask

- It's unclear whether a new route is public or private.
- The change removes a public route or changes its URL (needs a redirect decision).
- The change edits the robots file beyond adding a `disallow` for an internal route.

## Verify before done

```bash
{{the build command}}   # robots.txt and sitemap.xml appear in the route list
```

Then confirm in your summary: each new route is in the sitemap or marked `noindex`, and every changed `page.tsx` exports metadata.
