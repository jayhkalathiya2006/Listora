# Online Seller Listing Platform

Multi-Platform Product Listing & Seller Management System implementing the specifications in [Online_Seller_Listing_Platform_Project_Requirements_v1_English.docx](./Online_Seller_Listing_Platform_Project_Requirements_v1_English.docx).

## Architecture Overview

- **`apps/web`** — Next.js App Router + Tailwind CSS frontend covering:
  - **Public Website** (`/`, `/login`, `/signup`, `/forgot-password`, `/reset-password`)
  - **User Panel** (`/dashboard`, `/seller-accounts`, `/products`, `/products/new`, `/products/[id]`, `/products/import`, `/publish`, `/listings`, `/notifications`, `/subscription`, `/support`, `/branding`, `/settings`)
  - **Super Admin Panel** (`/admin/login`, `/admin/dashboard`, `/admin/users`, `/admin/users/[id]`, `/admin/plans`, `/admin/refunds`, `/admin/tickets`, `/admin/audit-logs`)
- **`apps/api`** — NestJS REST API + Socket.IO Gateway + Prisma ORM + PostgreSQL + Redis/BullMQ architecture.
- **`packages/shared`** — Shared TypeScript enums, marketplace schema requirements, default brand config, and Zod validators.

## Local Development Setup

### 1. Start PostgreSQL & Redis (Docker Compose)

> **Note:** Docker Compose binds PostgreSQL to host port `5433` (avoiding collisions with any local Windows Postgres on `5432`) and Redis to `6379`.

```bash
docker compose up -d
```

### 2. Configure Environment

Review `.env`, `apps/api/.env`, and `apps/web/.env.local` (generated from `.env.example`).

### 3. Apply Database Migrations & Seed Initial Data

```bash
npm run prisma:generate
npm run prisma:migrate -- --name init
npm run prisma:seed
```

Seeded defaults (configurable via `apps/api/.env`):
- Supported Marketplaces (`AMAZON`, `FLIPKART`, `MEESHO`, `SHOPIFY`) & category schemas
- `FREE` starter pricing plan (no fixed seller-account limit initially)
- Initial Super Admin account (`SEED_ADMIN_EMAIL` / `SEED_ADMIN_PASSWORD`)

### 4. Run Development Servers

```bash
# Terminal 1: NestJS API (http://localhost:4000/api/v1 & Swagger at /api/docs)
npm run dev:api

# Terminal 2: Next.js Web (http://localhost:3000)
npm run dev:web
```

### 5. Run Tests & Production Builds

```bash
npm run build:shared
npm run test:api
npm run build:api
npm run build:web
```
