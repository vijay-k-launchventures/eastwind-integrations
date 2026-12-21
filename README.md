# Eastwind Wishlist

Shopify wishlist app: an embedded admin dashboard plus a storefront API that theme code reaches through an app proxy. Next.js 16 (App Router), Prisma 7 on Neon, hosted on Vercel.

## Setup

```bash
cp .env.example .env        # fill in the values
npm install                 # also runs `prisma generate`
npm run db:migrate          # creates the tables (dev); use `npm run db:deploy` in CI/prod
npm run dev
```

The same environment variables must be set in Vercel. There `APP_URL` is optional: it falls back to `https://$VERCEL_PROJECT_PRODUCTION_URL`; set it only to use a custom domain. `DATABASE_URL` should be Neon's **pooled** connection string.

## Shopify app dashboard configuration

| Setting | Value |
|---|---|
| App URL | `https://<prod-domain>/` (never a preview URL) |
| Embedded | Yes; managed install with the scopes in `SCOPES` |
| App proxy | prefix `apps`, subpath `wishlist`, URL `https://<prod-domain>/api/proxy` |
| Webhooks (`app/uninstalled`, `products/delete`) | `https://<prod-domain>/api/webhooks` |
| Compliance webhooks (all three) | `https://<prod-domain>/api/webhooks` |

## Layout

| Path | What it does |
|---|---|
| `app/layout.tsx` | `shopify-api-key` meta + App Bridge (first, synchronous) + Polaris web components |
| `proxy.ts` | Next 16's renamed `middleware.ts`: sets `Content-Security-Policy: frame-ancestors` |
| `app/page.tsx`, `app/settings/page.tsx` | Dashboard: totals, most wishlisted, recent activity; storefront on/off toggle |
| `app/api/admin/*` | Dashboard data; every route goes through `withAdmin` (session token + token exchange) |
| `app/api/proxy/[...path]` | Storefront API: `GET init`, `GET list`, `POST add`, `POST remove`, `POST merge` |
| `app/api/webhooks` | HMAC-verified on the raw body; uninstall, redact, data request, product delete |
| `lib/auth.ts` | `authenticateAdmin` / `withAdmin`: offline token via token exchange, stored in `Session` |
| `lib/app-proxy.ts` | App proxy signature check (Shopify's `validateHmac` with `signator: 'appProxy'`) |

## Storefront API contract

All calls go to `/apps/wishlist/...` on the store's own domain. The customer is taken **only** from the signed `logged_in_customer_id`. Responses are `Cache-Control: no-store`.

- `GET /init` → `{ enabled, guest, items: string[] }` (numeric product IDs; guest gets `items: []`)
- `POST /add` `{ productId, variantId? }` → `{ ok, guest, items }`
- `POST /remove` `{ productId }` → `{ ok, guest, items }`
- `POST /merge` `{ items: [{ productId, variantId? }] }` (max 200) → `{ ok, guest, items }`
- `GET /list` → `{ guest, products: [{ id, title, handle, url, image, price }] }`

Any POST from a guest returns `{ guest: true }`; the theme keeps using localStorage and calls `/merge` after login.

## Notes

- Cache Components is enabled, so `export const dynamic = 'force-dynamic'` isn't allowed. Proxy routes read the request (so they're always dynamic) and send `no-store`; admin routes call `connection()`.
- Offline tokens are non-expiring. If you switch to expiring offline tokens, store the refresh token too.
- `customers/data_request` currently logs the customer's wishlist; wire it to email/export if you need to deliver it.
