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

- List reads follow Notion cursors. Missing or stalled cursors fail the read so an incomplete list cannot become the basis for a reorder.
- Creation asks for the largest non-empty `Position` with a single descending, one-row query and appends with room for future moves. A time-based value and random suffix reduce collisions. Equal values are ordered by page ID.
- Invalid Notion records are skipped and logged without exposing secrets or blocking valid records.
- The client disables dragging while a save is pending. The action checks the complete pre-drag order against a fresh read and derives positions on the server. A move into an available gap writes one page. Dense ranges may require more writes, including the whole list in the worst case.
- Writes are spaced by 350 ms. HTTP 429 responses are retried up to three times with exponential backoff. After a failure, the server attempts to restore confirmed writes in reverse order and invalidates the list cache. The client reloads the list. A concurrent edit after the read or a failed restore can still affect the final order.
- Cached subscription reads expire after 60 seconds and are invalidated immediately after application mutations.

Notion does not provide multi-page transactions. If the product grows into multi-user wallets, audit history, shared editing, or strong transactional requirements, move the primary model to PostgreSQL and retain Notion as an import/export adapter.

## Financial rules

- Dates use the browser’s local calendar. The app refreshes the current day at local midnight and on focus, visibility changes or page restoration. The server supplies the initial day for hydration.
- The home page counts all active subscriptions and shows money separately for each currency. Stats scope both counts and amounts to the selected currency.
- The billing schedule counts charges through each interval boundary. Differences between those counts feed totals, categories and chart bars without expanding the full history.
- “Actual” spending includes billing dates up to today only.
- Remaining yearly spending begins tomorrow, avoiding double counting today's charge.
- Monthly recurrence is calculated from the original anchor date, preserving month-end behavior.
- End dates are inclusive.
- One-time purchases contribute to spending but not to the active-subscription count.

Any future currency conversion must store the base currency, rate, provider, and rate timestamp so historical totals remain reproducible.
