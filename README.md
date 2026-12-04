# Camping Shop — E-commerce Website for Camping Gear

A full e-commerce website for camping gear: tents, sleeping bags, stoves, lights, backpacks, furniture, clothing and accessories. Prices are in VND.

**Live Demo:** Coming soon — run locally (see [Getting Started](#getting-started)).

**React · TypeScript · Tailwind CSS · Vite · Node.js · Express · MySQL**

## Features

- Home page with a 3D sunset hero scene (ThreeUI `LandscapeScene`)
- Shop page (`/shop`): product grid with category filters — 8 categories, 28 products, prices in VND
- Product detail page, cart and checkout
- Login / register (bcrypt password hashing)
- Admin page to view sample orders
- Responsive design: 1 column on mobile → 2 columns on tablet → 3–4 columns on desktop
- Organic Biophilic design style (forest / earth / terracotta tones) — see `DESIGN-SYSTEM.md`

## Tech Stack

| Component | Technology |
| --- | --- |
| Frontend | Vite 8.4.0 + React 19.3.1 + TypeScript |
| Routing | React Router 7.18.7 |
| Styling | Tailwind CSS v4 |
| 3D / Animation | ThreeUI 1.2.0 (`LandscapeScene`, sunset variant), GSAP 3.15.1, Lenis 1.3.29, AOS 2.3.4 |
| Backend | Node.js + Express (port 3001) |
| Database | MySQL / MariaDB 10.11 — database `camping`, 6 tables, 28 products, 8 categories |

## Screenshots

Add screenshots here.

## Project Structure

```text
camping-shop/
├── app/               # Frontend (Vite + React + TypeScript)
├── server/            # Backend API (Node.js + Express, port 3001)
├── brand/             # Brand assets
├── camping.sql        # Sample database: 6 tables, 8 categories, 28 products
├── DESIGN-SYSTEM.md   # Design system documentation
├── TIEN-DO.md         # Project progress notes
└── README.md          # This file
```

## Getting Started

### Prerequisites

- Node.js (and npm)
- MySQL / MariaDB

### 1. Clone the repository

```bash
git clone https://github.com/phanthequanghuy04-png/camping-shop.git
cd camping-shop
```

### 2. Set up the database

Import `camping.sql` into MySQL / MariaDB to create the `camping` database (6 tables, 28 products, 8 categories).

### 3. Run the frontend

```bash
cd app
npm install
npm run dev
```

Open http://localhost:5173

Build for production:

```bash
npm run build
```

### 4. Run the backend

```bash
cd server
npm install
npm start
```

The API runs at http://localhost:3001

### Demo accounts (for demo only)

| Role | Email | Password |
| --- | --- | --- |
| Admin | admin@camping.vn | 123456 |
| User | user@camping.vn | 123456 |

## Status / Notes

- Build passes (`tsc -b && vite build`).
- Tested on Chrome headless at 4 screen sizes; basic dark mode and contrast checks done.
- Demo project — **not production-ready**:
  - The demo password `123456` is weak and shared by both demo accounts. Change it before any real use.
  - The JWT secret in `server/.env` is still a development value. Replace it before deployment.
  - Admin order-status changes and product CRUD for admin are not yet implemented.
  - The 3D hero has not been tested on a real GPU machine.

## Vietnamese Summary / Tóm tắt tiếng Việt

Website bán đồ cắm trại: lều, túi ngủ, bếp dã ngoại, đèn, ba lô, bàn ghế, quần áo và phụ kiện, giá bằng VND, với trang chủ 3D hoàng hôn, trang cửa hàng lọc theo 8 danh mục / 28 sản phẩm, giỏ hàng, thanh toán, đăng nhập / đăng ký và trang quản trị. Frontend dùng Vite 8 + React 19 + TypeScript + Tailwind CSS v4, backend Node.js + Express (cổng 3001), cơ sở dữ liệu MySQL / MariaDB `camping` (6 bảng). Đây là dự án demo, chưa sẵn sàng cho production.

## Author

Huy — https://github.com/phanthequanghuy04-png
