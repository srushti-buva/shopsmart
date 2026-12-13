# ShopSmart: Inventory, Billing and Sales Analytics

A full-stack web app for small shops (sweet shop, kirana, medical store). The shop owner manages stock, staff create GST bills in seconds, and the owner sees sales analytics on a dashboard.

**Live demo:** https://shopsmart-c7wu.onrender.com

> Hosted on a free plan, so the first load can take up to a minute while the server wakes up.

| Role | Email | Password |
| --- | --- | --- |
| Admin | `admin@shopsmart.com` | `ShopSmart@2026` |
| Staff | `staff@shopsmart.com` | `staff123` |


## Screenshots

| Dashboard | Billing |
| --- | --- |
| ![Dashboard](docs/screenshots/dashboard.png) | ![Billing](docs/screenshots/billing.png) |

| Products | PDF invoice |
| --- | --- |
| ![Products](docs/screenshots/products.png) | ![Invoice](docs/screenshots/invoice.png) |

## Features

**Billing**
- Search products, build a cart, stock limits are enforced on screen
- GST calculated per item; subtotal, GST and total shown live
- One click PDF invoice (generated on the server)
- Customers are saved by phone number and reused

**Inventory**
- Products with categories, price, GST %, expiry date and low-stock limit
- Every stock change is logged (purchase, sale, adjustment)
- Low-stock and expiring-soon alerts
- Search, category filter and pagination

**Dashboard (admin)**
- Today and this-month sales, bills and GST collected
- Sales trend chart (7 or 30 days) and top-selling products chart

**Security and roles**
- JWT login, passwords hashed with bcrypt
- Admin: full access. Staff: billing, and can see only their own bills

## Tech stack

| Layer | Technology |
| --- | --- |
| Frontend | React (Vite), React Router, Axios, Recharts, plain CSS |
| Backend | Node.js, Express, JWT, bcrypt, PDFKit |
| Database | MySQL 8 |

## How it works (the interesting parts)

- **Billing is one transaction.** Creating a bill, saving its items, reducing stock and logging the stock movement all happen in a single MySQL transaction. If any step fails, nothing is saved.
- **No overselling.** Product rows are locked with `SELECT ... FOR UPDATE` while a bill is created, so two staff members cannot sell the last item at the same time.
- **Exact money maths.** Amounts are calculated in paise (whole numbers) to avoid floating point errors. The screen preview and the server use the same formula, so they always match.
- **Role-based access** is enforced on the server (middleware) and mirrored in the UI.

## Database

8 tables: `users`, `categories`, `suppliers`, `products`, `customers`, `bills`, `bill_items`, `stock_movements`. The full schema is in [`database/schema.sql`](database/schema.sql).

## API overview

| Method | Endpoint | Access |
| --- | --- | --- |
| POST | `/api/auth/register`, `/api/auth/login` | Public |
| GET | `/api/auth/me` | Logged in |
| GET / POST / PUT / DELETE | `/api/categories` | Read: all, write: admin |
| GET / POST / PUT / DELETE | `/api/products` | Read: all, write: admin |
| GET | `/api/products/low-stock` | Logged in |
| POST | `/api/products/:id/stock` | Admin |
| POST / GET | `/api/bills` | Admin and staff (staff see own bills) |
| GET | `/api/bills/:id`, `/api/bills/:id/invoice` | Admin and staff |
| GET | `/api/dashboard/summary`, `/sales-trend`, `/top-products` | Admin |

## Run it locally

You need Node.js 20+ and MySQL 8.

```bash
# 1. Database
mysql -u root -p < database/schema.sql

# 2. Backend
cd server
cp .env.example .env        # then fill in DB_PASSWORD and JWT_SECRET
npm install
npm run dev                 # http://localhost:5000

# 3. Frontend (new terminal)
cd client
npm install
npm run dev                 # http://localhost:5173
```

The first account you register becomes the **admin**. Everyone after that is **staff**.

**Optional: demo data** (16 products, 30 days of bills, a demo staff login):

```bash
cd server
node scripts/seedDemo.js
```

## Project structure

```
shopsmart/
├── client/               React app
│   └── src/
│       ├── components/   Layout, modals, route guard
│       ├── context/      Auth state
│       ├── pages/        Login, Dashboard, Products, Billing, Bills
│       ├── services/     Axios instance
│       └── utils/        Bill maths, formatting, invoice download
├── server/               Express API
│   ├── config/           MySQL pool
│   ├── controllers/
│   ├── middleware/       JWT and role checks
│   ├── routes/
│   ├── scripts/          Demo data seeder
│   └── utils/            PDF invoice
└── database/schema.sql
```

## Author

Srushti Buva: [GitHub](https://github.com/srushti-buva) · [LinkedIn](https://linkedin.com/in/srushtibuva32)
