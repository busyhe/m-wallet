# M-Wallet Architecture

## Request boundary

`proxy.ts` verifies the signed session before protected routes or Server Actions can render. Every subscription action also calls `requireAuth()` so routing is not the only security boundary. Sessions use an expiring HMAC signature, an HTTP-only `SameSite=Strict` cookie, constant-time password comparison, and best-effort per-instance rate limiting.

Production requires `LOCK_PASSWORD` and a random `SESSION_SECRET` of at least 32 characters. For internet-facing deployments, place a distributed rate limiter at the CDN or platform edge as well; in-memory limits cannot coordinate across serverless instances.

## Application layers

1. Pages and interactive components render validated domain objects.
2. Server Actions enforce authentication, validate inputs, return structured results, and invalidate caches.
3. Subscription domain utilities own recurrence and statistics rules and remain independently testable.
4. The Notion adapter owns credentials, pagination, schema mapping, rate-limit retries, and database-parent checks.

Notion credentials never enter the client bundle. IDs supplied by clients are accepted only after verifying that their page belongs to `NOTION_DATABASE_ID`.

## Data consistency

- Queries follow Notion cursors until all pages are loaded.
- Invalid Notion records are skipped and logged without exposing secrets or blocking valid records.
- Reordering validates the complete ID set, limits request rate, retries HTTP 429 responses, and attempts rollback after a partial failure.
- Cached subscription reads expire after 60 seconds and are invalidated immediately after application mutations.
- Concurrent creation uses a high-resolution unique position rather than a read-then-increment value.

Notion does not provide multi-page transactions. If the product grows into multi-user wallets, audit history, shared editing, or strong transactional requirements, move the primary model to PostgreSQL and retain Notion as an import/export adapter.

## Financial rules

- Monetary totals are grouped by currency; CNY and USD are never added directly.
- “Actual” spending includes billing dates up to today only.
- Remaining yearly spending begins tomorrow, avoiding double counting today's charge.
- Monthly recurrence is calculated from the original anchor date, preserving month-end behavior.
- End dates are inclusive.
- One-time purchases contribute to spending but not to the active-subscription count.

Any future currency conversion must store the base currency, rate, provider, and rate timestamp so historical totals remain reproducible.
