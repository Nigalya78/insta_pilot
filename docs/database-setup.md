# Database Foundation & Neon PostgreSQL Setup Guide

This document details the database architecture, connection management, migration workflows, and security best practices for **InstaPilot** using **Neon PostgreSQL** and **Prisma ORM**.

---

## 1. Architecture Overview

InstaPilot uses **Neon Serverless PostgreSQL** as its primary relational datastore. Because serverless environments (like Next.js on Vercel or cloud runtimes) spin up and tear down instances dynamically, standard PostgreSQL direct connections can quickly exhaust connection limits.

To solve this, we employ Neon's built-in **Connection Pooling (PgBouncer)** alongside a **Direct Connection**:

```mermaid
flowchart TD
    subgraph NextJS_App ["Next.js Application Runtime"]
        RouteHandlers["API Routes & Server Components"]
        PrismaClientInstance["Reusable PrismaClient (Singleton)"]
    end

    subgraph PrismaCLI ["Prisma CLI / CI/CD"]
        MigrateCmd["prisma migrate dev / deploy"]
    end

    subgraph NeonCloud ["Neon Serverless PostgreSQL"]
        PgBouncer["Neon Connection Pooler (PgBouncer) :5432"]
        DirectPostgres["Neon Compute Engine (Direct) :5432"]
        Database[("PostgreSQL Storage Engine")]
    end

    RouteHandlers --> PrismaClientInstance
    PrismaClientInstance -->|DATABASE_URL (Pooled)| PgBouncer
    PgBouncer --> Database

    MigrateCmd -->|DIRECT_URL (Unpooled Direct)| DirectPostgres
    DirectPostgres --> Database
```

---

## 2. Dual Connection Strategy

Prisma is configured in [`prisma/schema.prisma`](file:///e:/work/InstaPilot/prisma/schema.prisma) with two URLs:

```prisma
datasource db {
  provider  = "postgresql"
  url       = env("DATABASE_URL")
  directUrl = env("DIRECT_URL")
}
```

### `DATABASE_URL` (Pooled Connection)
- **Purpose**: Used for high-volume, transactional application queries executed by the application runtime.
- **Port/Endpoint**: Connected via Neon's `-pooler` connection string.
- **Why**: PgBouncer manages connection pooling efficiently across serverless lambdas and concurrent requests.

### `DIRECT_URL` (Direct Connection)
- **Purpose**: Used exclusively by Prisma Migrate (`prisma migrate dev`, `prisma migrate deploy`).
- **Endpoint**: Connects directly to the compute instance without passing through PgBouncer.
- **Why**: Schema migrations require transactional locks, advisory locks, and DDL operations that connection poolers in transaction-mode do not support.

---

## 3. Environment Variable Configuration

Create a `.env` file in the root of your project (refer to [`.env.example`](file:///e:/work/InstaPilot/.env.example)):

```bash
# Neon Connection Pooled URL (For application traffic)
DATABASE_URL="postgresql://[user]:[password]@[neon-project]-pooler.[region].aws.neon.tech/[dbname]?sslmode=require&pgbouncer=true"

# Neon Direct Compute URL (For Prisma migrations)
DIRECT_URL="postgresql://[user]:[password]@[neon-project].[region].aws.neon.tech/[dbname]?sslmode=require"
```

> [!IMPORTANT]
> Both URLs **must** enforce SSL with `sslmode=require`. Never commit `.env` or expose database credentials to client-side code.

---

## 4. Setting Up Neon PostgreSQL

1. Log in to your [Neon Console](https://console.neon.tech/).
2. Create a new project (e.g., `instapilot-prod` or `instapilot-dev`).
3. In the project dashboard under **Connection Details**:
   - Select **Connection string**.
   - Check the **Connection pooling** toggle to get the `DATABASE_URL`.
   - Uncheck the **Connection pooling** toggle to get the `DIRECT_URL`.
4. Copy both connection strings into your `.env` file.

---

## 5. Migration Workflows

### Generating and Applying Migrations in Development
```bash
# Validate your Prisma schema
npx prisma validate

# Create and apply migration against the database
npx prisma migrate dev --name <migration_name>

# Regenerate Prisma Client TypeScript types
npx prisma generate
```

### Applying Migrations in Production / CI/CD
```bash
# Deploy all pending migrations using DIRECT_URL
npx prisma migrate deploy
```

---

## 6. Connection Health Checking

InstaPilot includes automated connection health verification to diagnose latency and database availability without exposing internal credentials.

### Programmatic Check
Import `checkDatabaseConnection` from [`src/lib/db-health.ts`](file:///e:/work/InstaPilot/src/lib/db-health.ts):
```typescript
import { checkDatabaseConnection } from "@/lib/db-health";

const health = await checkDatabaseConnection();
console.log(health.ok, health.latencyMs);
```

### HTTP Health Check Endpoint
A dedicated endpoint is available at `/api/health/db`:
- **Path**: `GET /api/health/db`
- **Success Response (`200 OK`)**:
  ```json
  {
    "status": "healthy",
    "database": "connected",
    "latencyMs": 14.2,
    "timestamp": "2026-11-05T08:15:00.000Z"
  }
  ```
- **Failure Response (`503 Service Unavailable`)**:
  ```json
  {
    "status": "unhealthy",
    "database": "disconnected",
    "latencyMs": 105.4,
    "timestamp": "2026-11-05T08:15:00.000Z",
    "error": "Database unavailable"
  }
  ```

---

## 7. Security Rules
- **Server-Only Boundary**: `prisma` is only ever imported in server-side files (Route Handlers, Server Actions, Domain Services). It must **never** be imported in `'use client'` components.
- **SSL Enforcement**: All Neon connections mandate TLS 1.3 / SSL encryption.
- **Tenant Context**: All operational domain queries will be filtered by `tenantId` to ensure strict tenant data isolation.

