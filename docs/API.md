# Camping Shop — API Documentation

> **Source of truth:** every endpoint below is implemented in [`server/src/app.js`](https://github.com/phanthequanghuy04-png/camping-shop/blob/main/server/src/app.js)
> (Express app; `server/server.js` only starts the HTTP server, `server/api/index.js` is the Vercel serverless entry).
> Nothing in this document is invented — if an endpoint is not in that file, it is not listed here.

## ⚠️ Live backend status — read this first

| Environment | Status |
| --- | --- |
| **Local (this repo)** | ✅ Works — see "Run locally" below |
| **Render (previously deployed)** | ❌ **Dead.** `GET /api/health` returns 404 with `x-render-routing: no-server` — the free Render service has been removed/suspended. There is **no live public API URL** right now. |
| **Deployed frontend demo** | Runs on the static site with a **localStorage fallback** (`app/src/lib/api.ts` → `isApiAvailable()` probes `/api/health`; on failure every caller falls back to local data in `app/src/data/products.ts` + `localStorage`). The demo shop works, but it is **not** talking to a live backend. |

**Do not claim a live hosted API exists.** To try the real API, run it locally (5 minutes, free, no account needed).

---

## Run locally

```bash
cd server
npm install
cp .env.example .env   # optional: defaults already work in fallback mode
npm start              # http://localhost:3001
```

Check it is up:

```bash
curl http://localhost:3001/api/health
# {"ok":true,"mode":"fallback","db":false,"db_error":"...","note":"MySQL chưa kết nối được — API đang dùng dữ liệu mẫu trong bộ nhớ (camping.sql)."}
```

- **Port:** `3001` by default (`PORT` env var in `server/.env.example`, `server/server.js`, `server/render.yaml` all agree).
- **Two modes** (`mode` field in `/api/health`):
  - `mysql` — connected to a MySQL database `camping` (import [`camping.sql`](https://github.com/phanthequanghuy04-png/camping-shop/blob/main/camping.sql) at the repo root; 6 tables: `categories`, `products`, `users`, `cart_items`, `orders`, `order_items`).
  - `fallback` — MySQL unreachable; the server serves the **same seed data** from memory (`server/src/seed.js`, copied from `camping.sql`: 8 categories, 28 products, 2 demo users, 2 demo orders). No MySQL install needed to try the API.
- **Admin product endpoints** (`GET/POST/PATCH/DELETE /api/admin/products`) require MySQL mode and return **503** in fallback mode. Everything else works in both modes.
- **Frontend:** the Vite app reads `VITE_API_URL` (default `http://localhost:3001`, see `app/src/lib/api.ts` and `app/.env.example`).

## Base URL

```
http://localhost:3001
```

All endpoints are prefixed with `/api`. Responses are JSON. Success bodies are wrapped as `{ "data": ... }` (except `/api/health`); errors are `{ "error": "<message in Vietnamese>" }` with the matching HTTP status.

## Auth

- **JWT (Bearer).** Login/register return `{ "data": { "user": {...}, "token": "<JWT>" } }`. Send it as `Authorization: Bearer <token>` (token lives 7 days, `JWT_EXPIRES_IN=7d`; stored in `localStorage` key `camping-token` by the frontend).
- **No token needed:** health, categories, products, cart (guest via `session_id`), register, login, `GET /api/orders?user_id=`.
- **Token needed:** `POST /api/orders` (any logged-in user; `user_id` is taken from the token, not the body).
- **Admin token needed:** all `/api/admin/*` endpoints (user must have `role: "admin"`, otherwise 403).
- **Known limitation (documented in `server/README.md`):** `GET /api/orders?user_id=` does not check the token yet, so any `user_id` can be queried. JWT has no refresh token / httpOnly cookie / server-side logout yet.

## Demo accounts (seed data — password `123456`)

| Role | Email | Password | Notes |
| --- | --- | --- | --- |
| Admin | `admin@camping.vn` | `123456` | `id: 1`, name "Admin Camping", phone `0901234567` |
| User | `user@camping.vn` | `123456` | `id: 2`, name "Nguyễn Văn An", phone `0912345678` |

These are the seed accounts in `server/src/seed.js` / `camping.sql`. In fallback mode the seed password hash is still a placeholder, so login accepts the demo password and the response includes `"demo": true` with a warning (see `server/src/auth.js`). Accounts registered through `POST /api/auth/register` get a real bcrypt hash (`bcryptjs`, cost 10) and login through bcrypt (`demo: false`).

## Endpoints (18 total — all verified in `server/src/app.js`)

### Health & catalog

| Method | Path | Auth | Description |
| --- | --- | --- | --- |
| GET | `/api/health` | — | Server status + mode (`mysql` / `fallback`) |
| GET | `/api/categories` | — | All 8 categories |
| GET | `/api/products` | — | Product list (status 1 = selling, 2 = out of stock; hidden status 0 excluded). Query: `q` (accent-insensitive search on name + description), `category` (category id), `sort=price_asc` / `price_desc` |
| GET | `/api/products/:id` | — | One product; 404 if missing |

### Auth

| Method | Path | Auth | Description |
| --- | --- | --- | --- |
| POST | `/api/auth/register` | — | Register. Body: `{ name, email, phone?, password }` (password ≥ 6 chars, phone exactly 10 digits if given). 201 + `{ user, token }`; 409 if email exists |
| POST | `/api/auth/login` | — | Login. Body: `{ email, password }` → `{ user, token }` (+ `demo` / `warning` for seed accounts, see above); 401 on wrong credentials |

### Cart (guest or logged-in)

Cart ownership is `user_id` (logged-in) **or** `session_id` (guest, a persistent id the frontend keeps in `localStorage` key `camping-session-id`). At least one is required, otherwise 400.

| Method | Path | Auth | Description |
| --- | --- | --- | --- |
| GET | `/api/cart?session_id=` or `?user_id=` | — | Cart lines, each enriched with full `product` object |
| POST | `/api/cart` | — | Add / set quantity (upsert). Body: `{ session_id? \| user_id?, product_id, quantity }` (also accepts `productId`). Quantity is capped at stock; 404 if product missing / not selling; 400 if out of stock |
| POST | `/api/cart/sync` | — | Replace the whole cart from the frontend. Body: `{ session_id? \| user_id?, items: [{ product_id, quantity }] }`. Invalid / out-of-stock / hidden items are dropped silently |
| DELETE | `/api/cart/:product_id?session_id=` or `?user_id=` | — | Remove one line → `{ data: { removed: true \| false } }` |

### Orders

| Method | Path | Auth | Description |
| --- | --- | --- | --- |
| POST | `/api/orders` | Bearer JWT | Create order. Server validates stock, computes discount + shipping + total itself (never trusts client numbers), creates `order_items`, decrements stock in a transaction (MySQL mode), clears the cart. 201 |
| GET | `/api/orders?user_id=` | — | Orders of one user (with `items`). `user_id` query param is required; no token check yet (known limitation) |

### Admin (Bearer JWT, `role: admin`)

| Method | Path | Auth | Description |
| --- | --- | --- | --- |
| GET | `/api/admin/orders` | Admin | All orders (newest first), each with `items` |
| PATCH | `/api/admin/orders/:id` | Admin | Update order. Body: `{ status?, payment_status?, tracking_code? }`. `status`: `pending` / `paid` / `shipped` / `done` / `cancelled`; `payment_status`: `unpaid` / `paid` |
| GET | `/api/admin/products` | Admin | **All** products including hidden (status 0). ⚠️ MySQL mode only — 503 in fallback |
| POST | `/api/admin/products` | Admin | Add product. Body: `{ name, price, quantity?, id_category, description?, image? (URL), image_data? (PNG/WebP/JPEG data URL ≤ 2 MB — uploaded to this repo's `app/public/images/` via GitHub API, needs `GITHUB_TOKEN`) }`. New product starts `status: 1`, `rating: 4.5`. ⚠️ MySQL mode only — 503 in fallback |
| PATCH | `/api/admin/products/:id` | Admin | Edit product (only sent fields change). `status`: `0` = hidden, `1` = selling, `2` = out of stock. ⚠️ MySQL mode only — 503 in fallback |
| DELETE | `/api/admin/products/:id` | Admin | **Permanently** delete a product (and its cart lines). Refused (400) if the product is in any order — hide it with `PATCH status: 0` instead. ⚠️ MySQL mode only — 503 in fallback |

Any other `/api/*` path returns `404 { "error": "Không có endpoint <METHOD> <path>." }`.

---

## Request / response examples

### `GET /api/health`

```json
{ "ok": true, "mode": "fallback", "db": false, "db_error": null, "note": "MySQL chưa kết nối được — API đang dùng dữ liệu mẫu trong bộ nhớ (camping.sql)." }
```

### `GET /api/categories`

```json
{ "data": [
  { "id": 1, "name": "Lều trại" },
  { "id": 2, "name": "Túi ngủ" },
  { "id": 3, "name": "Bếp & dụng cụ nấu" },
  { "id": 4, "name": "Đèn & pin" },
  { "id": 5, "name": "Ba lô" },
  { "id": 6, "name": "Bàn ghế cắm trại" },
  { "id": 7, "name": "Quần áo & giày" },
  { "id": 8, "name": "Phụ kiện" }
] }
```

### `GET /api/products?q=leu&sort=price_asc`

```json
{ "data": [
  {
    "id": 4, "name": "Lều cắm trại tự bung 2 người Naturehike",
    "image": "leu-trai-tu-bung.jpg", "price": 1590000, "quantity": 20,
    "status": 1, "id_category": 1,
    "description": "Lều tự bung tiện lợi, mở ra là dùng ngay, gấp gọn chỉ trong vài giây.",
    "rating": 4.5, "created_at": "2026-11-27T00:00:00+07:00"
  }
], "total": 1 }
```

(`q` is accent-insensitive: `leu` matches `Lều`. `category` filters by category id.)

### `GET /api/products/1`

```json
{ "data": {
  "id": 1, "name": "Lều trại 2 người Naturehike Cloud Up 2",
  "image": "leu-trai-2-nguoi.jpg", "price": 2890000, "quantity": 15,
  "status": 1, "id_category": 1,
  "description": "Lều 2 người siêu nhẹ, chống mưa tốt, dựng nhanh trong 5 phút.",
  "rating": 4.8, "created_at": "2026-11-27T00:00:00+07:00"
} }
```

### `POST /api/auth/login`

Request:

```json
{ "email": "user@camping.vn", "password": "123456" }
```

Response `200` (fallback mode — seed account, so `demo: true`):

```json
{
  "data": {
    "user": { "id": 2, "name": "Nguyễn Văn An", "email": "user@camping.vn", "phone": "0912345678", "role": "user", "created_at": "2026-11-27T00:00:00+07:00" },
    "token": "<JWT — 7 days>"
  },
  "demo": true,
  "warning": "Tài khoản mẫu đang dùng mật khẩu demo vì password_hash trong DB chưa phải hash bcrypt thật."
}
```

### `POST /api/auth/register`

Request:

```json
{ "name": "Trần Thị B", "email": "b@example.com", "phone": "0901112222", "password": "secret123" }
```

Response `201`: `{ "data": { "user": { "id": 3, "name": "Trần Thị B", "email": "b@example.com", "phone": "0901112222", "role": "user" }, "token": "<JWT>" } }`

### `GET /api/cart?session_id=guest-abc123`

```json
{ "data": [
  { "id": 1, "user_id": null, "session_id": "guest-abc123", "product_id": 9, "quantity": 1,
    "product": { "id": 9, "name": "Bếp ga mini dã ngoại Fire-Maple", "price": 650000, "quantity": 30, "status": 1, "id_category": 3, "rating": 4.7 } }
] }
```

### `POST /api/cart`

Request:

```json
{ "session_id": "guest-abc123", "product_id": 9, "quantity": 2 }
```

Response `200`: `{ "data": { "id": 1, "user_id": null, "session_id": "guest-abc123", "product_id": 9, "quantity": 2, "product": { "...": "full product object" } } }`

### `POST /api/cart/sync`

Request:

```json
{ "session_id": "guest-abc123", "items": [{ "product_id": 9, "quantity": 2 }, { "product_id": 13, "quantity": 1 }] }
```

Response `200`: `{ "data": [ "...cart lines with product objects..." ] }`

### `DELETE /api/cart/9?session_id=guest-abc123`

Response `200`: `{ "data": { "removed": true } }`

### `POST /api/orders` — `Authorization: Bearer <token>`

Request:

```json
{
  "customer_name": "Nguyễn Văn An",
  "phone": "0912345678",
  "address": "123 Nguyễn Trãi, Quận 1, TP. Hồ Chí Minh",
  "items": [{ "product_id": 1, "quantity": 1 }, { "product_id": 13, "quantity": 2 }],
  "coupon_code": "CAMP10",
  "payment_method": "cod",
  "shipping_region": "hcm"
}
```

Response `201` (server-computed pricing — see "Pricing rules" below):

```json
{ "data": {
  "id": 3, "user_id": 2,
  "subtotal": 3590000, "discount_amount": 200000, "coupon_code": "CAMP10",
  "shipping_fee": 0, "shipping_method": "standard", "shipping_region": "hcm",
  "payment_method": "cod", "payment_status": "unpaid", "tracking_code": null,
  "estimated_delivery": "2026-12-07",
  "total": 3390000, "status": "pending",
  "address": "123 Nguyễn Trãi, Quận 1, TP. Hồ Chí Minh",
  "phone": "0912345678", "customer_name": "Nguyễn Văn An",
  "created_at": "2026-12-05T10:00:00.000Z",
  "items": [
    { "id": 5, "order_id": 3, "product_id": 1, "quantity": 1, "price": 2890000 },
    { "id": 6, "order_id": 3, "product_id": 13, "quantity": 2, "price": 350000 }
  ]
} }
```

### `GET /api/orders?user_id=2`

```json
{ "data": [
  { "id": 1, "user_id": 2, "subtotal": 3590000, "discount_amount": 0, "coupon_code": null,
    "shipping_fee": 0, "shipping_method": "standard", "shipping_region": "hcm",
    "payment_method": "cod", "payment_status": "paid", "tracking_code": null,
    "estimated_delivery": null, "total": 3590000, "status": "paid",
    "address": "123 Nguyễn Trãi, Quận 1, TP. Hồ Chí Minh", "phone": "0912345678",
    "customer_name": "Nguyễn Văn An", "created_at": "2026-11-27T00:00:00+07:00",
    "items": [
      { "id": 1, "order_id": 1, "product_id": 1, "quantity": 1, "price": 2890000 },
      { "id": 2, "order_id": 1, "product_id": 13, "quantity": 2, "price": 350000 }
    ] }
] }
```

### `PATCH /api/admin/orders/1` — `Authorization: Bearer <admin token>`

Request: `{ "status": "shipped", "tracking_code": "GHN123456789" }`

Response `200`: `{ "data": { "...order object with updated status + tracking_code, items included..." } }`

### `POST /api/admin/products` — `Authorization: Bearer <admin token>`

Request:

```json
{
  "name": "Lều trại 3 người Naturehike Cloud Up 3",
  "price": 3590000,
  "quantity": 12,
  "id_category": 1,
  "description": "Lều 3 người siêu nhẹ, chống mưa tốt.",
  "image": "/images/leu-trai-3-nguoi.jpg"
}
```

Response `201`: `{ "data": { "id": 29, "name": "...", "image": "/images/leu-trai-3-nguoi.jpg", "price": 3590000, "quantity": 12, "status": 1, "id_category": 1, "description": "...", "rating": 4.5, "created_at": "..." } }`

### Error examples

```json
// 400 — missing cart owner
{ "error": "Cần user_id (đã đăng nhập) hoặc session_id (khách vãng lai)." }
// 401 — no token on POST /api/orders
{ "error": "Chưa đăng nhập (thiếu token)." }
// 403 — non-admin on /api/admin/*
{ "error": "Chỉ tài khoản admin mới được xem đơn hàng." }
// 404 — unknown product
{ "error": "Không tìm thấy sản phẩm." }
// 503 — admin product CRUD in fallback mode (no MySQL)
{ "error": "Database chưa sẵn sàng, thử lại sau." }
```

---

## Pricing rules (server-side, `server/src/pricing.js`)

The server recomputes every order total — client-sent totals are ignored.

- **Coupon `CAMP10`**: 10% off subtotal, max 200,000₫, rounded down to the nearest 1,000₫. Unknown/empty code → no discount.
- **Free shipping** when subtotal ≥ 500,000₫ (before discount).
- **Shipping fee** below the threshold: Hà Nội / TP.HCM 20,000₫, other regions 30,000₫ (`shipping_region`: `hanoi` | `hcm` | `other`; anything else defaults to `other`).
- **Payment methods:** `cod` | `bank_transfer` (anything else defaults to `cod`).
- **Estimated delivery:** `hanoi`/`hcm` 1–2 days, `other` 2–4 days (Sundays not counted; admin updates the real date).

## Try it in Postman

Import [`postman/camping-shop.postman_collection.json`](https://github.com/phanthequanghuy04-png/camping-shop/blob/main/postman/camping-shop.postman_collection.json)
(Postman v2.1 format) and set the collection variables:

| Variable | Value |
| --- | --- |
| `baseUrl` | `http://localhost:3001` |
| `token` | *(paste the JWT from the Login request — the collection auto-saves it from the login response)* |

Run order: **Health → Login (user) → Products → Cart → Create Order**. For the admin folder, login as `admin@camping.vn` first (the collection's admin requests reuse the same `{{token}}` variable).

## What is NOT built yet (honest list, from `server/README.md`)

- Order-status change by admin exists (`PATCH /api/admin/orders/:id`); still missing: pagination, rate limiting, ownership check on `GET /api/orders`, refresh token / httpOnly cookie / server-side logout, admin product CRUD in fallback mode (MySQL only).
- No live hosted API — Render deployment is dead (see top of this file).
