# InstaPilot Production Deployment & Readiness Checklist

This document details the complete pre-flight checklist, environment configuration, database migration procedures, Meta platform review requirements, and operational runbooks required to deploy InstaPilot to production.

---

## 1. Environment Variable Configuration

Ensure all required production environment variables are configured in the hosting environment (e.g. Vercel Project Settings):

| Environment Variable | Description | Security Requirements |
| :--- | :--- | :--- |
| `DATABASE_URL` | Neon PostgreSQL pooled endpoint (PgBouncer) | Must include `?sslmode=require&pgbouncer=true` |
| `DIRECT_URL` | Neon PostgreSQL direct compute endpoint | Must include `?sslmode=require` (used by Prisma Migrate) |
| `AUTH_SECRET` | NextAuth.js session signing secret | Must be a secure 32+ character random string (`openssl rand -hex 32`) |
| `NEXTAUTH_URL` | Canonical production URL (e.g. `https://app.instapilot.io`) | Must use HTTPS |
| `TOKEN_ENCRYPTION_KEY` | AES-256-GCM Master Key for token vault | **Strictly required**: Exactly 64-character hex string (32 bytes) |
| `META_APP_ID` | Meta for Developers Application ID | Public identifier from Meta App Dashboard |
| `META_APP_SECRET` | Meta Application Secret | Confidential secret from Meta App Dashboard |
| `META_REDIRECT_URI` | Production OAuth Callback URI | E.g. `https://app.instapilot.io/api/instagram/oauth/callback` |
| `META_WEBHOOK_VERIFY_TOKEN` | Secret verify token configured in Meta Webhooks | Secure random token compared using constant-time comparison |
| `META_GRAPH_API_VERSION` | Meta Graph API Version | E.g. `v22.0` |
| `GEMINI_API_KEY` | Google Gemini API Key | Restricted API key with quota limits |
| `GEMINI_MODEL` | Production Gemini Model | E.g. `gemini-2.5-flash` |
| `CRON_SECRET` | Vercel Cron Authorization Bearer Secret | Secure token automatically passed by Vercel Cron |
| `R2_ACCOUNT_ID` | Cloudflare Account ID | For S3-compatible media storage |
| `R2_ACCESS_KEY_ID` | Cloudflare R2 Access Key | Restricted bucket credentials |
| `R2_SECRET_ACCESS_KEY`| Cloudflare R2 Secret Access Key | Confidential S3 secret |
| `R2_BUCKET_NAME` | R2 Bucket Name (e.g. `instapilot-prod-media`)| Bucket name |
| `R2_PUBLIC_DOMAIN` | CDN domain for served product media | E.g. `https://media.instapilot.io` |

---

## 2. Database Migration & Provisioning

1. **Prisma Migrate Deploy (Strict)**:
   - In CI/CD build scripts or release commands, execute:
     ```bash
     npx prisma migrate deploy
     ```
   - **Never run `prisma db push` in production**, as it can result in silent schema drift and accidental column drops.
2. **Connection Pooling**:
   - Runtime application traffic routes through `DATABASE_URL` (Neon Connection Pooler via PgBouncer) to prevent connection exhaustion during traffic spikes.
   - Migration runner routes through `DIRECT_URL` to support transactional DDL locks.
3. **Database Health Check**:
   - Verify uptime and connectivity via `/api/health/db`.

---

## 3. Meta App Review & Business Verification

Before moving your Meta App from **Development Mode** to **Live Mode**, the following official Meta verification steps must be completed:

1. **Meta App Review Permissions**:
   - Submit for App Review for the following permissions:
     - `instagram_business_basic`: Access customer usernames and profile info.
     - `instagram_business_manage_messages`: Read, process, and reply to Instagram Direct Messages.
     - `pages_manage_metadata`: Subscribe Facebook Page to webhooks.
     - `pages_read_engagement`: Resolve connected Instagram Business accounts.
2. **Meta Business Verification**:
   - Your legal entity must be verified in Meta Business Manager with official registration certificates and domain verification.
3. **Tech Provider Review**:
   - If InstaPilot serves multi-tenant third-party sellers, Meta requires Tech Provider status under the Instagram Graph API platform agreement.
4. **Webhook Configuration**:
   - In Meta App Dashboard -> Instagram -> Webhooks:
     - **Callback URL**: `https://<your-domain>/api/webhooks/instagram`
     - **Verify Token**: Must match `META_WEBHOOK_VERIFY_TOKEN`.
     - **Subscribed Fields**: `messages`, `messaging_postbacks`, `message_deliveries`, `message_reads`.
5. **24-Hour Messaging Window Compliance**:
   - InstaPilot strictly enforces the 24-hour messaging window. Standard messages sent $> 24$ hours after customer message are blocked to protect account standing.

---

## 4. Background Processing & Serverless Crons

Serverless functions on Vercel are ephemeral and must never rely on in-memory timers (`setInterval` or background threads). Background reliability is achieved through database-backed durable queues and Vercel Crons:

1. **Configured Cron Jobs (`vercel.json`)**:
   - `/api/cron/inventory-expiration`: Sweeps expired made-to-order and checkout inventory reservations every 5 minutes (`*/5 * * * *`).
   - `/api/cron/webhook-retry`: Sweeps and re-processes any failed or pending Instagram webhook events every 5 minutes (`*/5 * * * *`).
2. **Authorization Security**:
   - Both cron endpoints verify `Authorization: Bearer <CRON_SECRET>`. Unauthenticated requests are rejected with HTTP 401.

---

## 5. Storage & Product Media Setup

1. **Cloudflare R2 / S3 Bucket**:
   - Enable CORS policy on bucket:
     ```json
     [
       {
         "AllowedOrigins": ["https://app.instapilot.io"],
         "AllowedMethods": ["GET", "PUT", "POST", "HEAD"],
         "AllowedHeaders": ["*"],
         "MaxAgeSeconds": 3000
       }
     ]
     ```
2. **Public CDN**:
   - Map custom domain `media.instapilot.io` to Cloudflare R2 bucket with edge caching enabled.
   - Enforce 10MB maximum file size limit for product images and sanitize MIME types (`image/jpeg`, `image/png`, `image/webp`).

---

## 6. Security & Observability Runbook

1. **Token Vault Security**:
   - All Meta Page Access Tokens are stored encrypted with AES-256-GCM.
   - Master key rotation: If `TOKEN_ENCRYPTION_KEY` is rotated, run re-encryption script across all `instagram_accounts` records.
2. **Sensitive Log Masking**:
   - The structured logger automatically redacts passwords, tokens, API keys, authorization headers, credit cards, and customer PII.
   - Log outputs are structured JSON compatible with Datadog, Axiom, or Vercel Log Drains.
3. **Rate Limiting**:
   - Sliding-window rate limiters protect registration (`/api/auth/register`), webhooks (`/api/webhooks/instagram`), and AI suggestion (`/api/workspaces/[slug]/conversations/[id]/ai-suggest`).
4. **Emergency Kill-Switch**:
   - Disconnect account: Workspace settings -> Disconnect Instagram immediately revokes and deletes encrypted tokens and pauses webhook ingestion.
   - Human Takeover: Clicking Takeover instantly puts conversation into `HUMAN_ACTIVE` mode, terminating all AI response generation.

