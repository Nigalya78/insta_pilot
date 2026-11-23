# Meta Developer App Configuration & Instagram Messaging Setup

This document provides complete instructions for configuring the Meta Developer Application and connecting Instagram Professional accounts to InstaPilot.

---

## 1. Selected Login & Messaging Method

- **Authentication Method**: **Facebook Login for Business** (with Page-Backed Instagram Messaging Architecture).
- **Meta Platform API**: **Instagram Messaging API** via Messenger Platform infrastructure.
- **Graph API Target Version**: `v22.0` (also compatible with `v21.0`).

### Official Meta Documentation References (Checked: November 2026)
1. **Instagram Messaging API Overview**:  
   [https://developers.facebook.com/docs/messenger-platform/instagram](https://developers.facebook.com/docs/messenger-platform/instagram)
2. **Facebook Login for Business Guide**:  
   [https://developers.facebook.com/docs/facebook-login/facebook-login-for-business](https://developers.facebook.com/docs/facebook-login/facebook-login-for-business)
3. **Instagram Webhook Subscription Guide**:  
   [https://developers.facebook.com/docs/messenger-platform/instagram/webhook-events](https://developers.facebook.com/docs/messenger-platform/instagram/webhook-events)
4. **App Review for Instagram Messaging**:  
   [https://developers.facebook.com/docs/app-review/resources/instagram-api](https://developers.facebook.com/docs/app-review/resources/instagram-api)

---

## 2. Required Permissions (Scopes)

InstaPilot strictly requests the permissions necessary to operate conversational commerce and direct messaging:

| Permission / Scope | Type | Purpose in InstaPilot |
| :--- | :--- | :--- |
| `instagram_basic` | User / Page | Reads the connected Instagram account ID, username, and profile picture |
| `instagram_manage_messages` | User / Page | Sends and receives Instagram direct messages, story replies, and reactions |
| `pages_show_list` | User | Discovers the Facebook Pages managed by the authenticated seller |
| `pages_read_engagement` | User / Page | Reads engagement and metadata for the linked Facebook Page |
| `pages_manage_metadata` | User / Page | Subscribes webhooks (`messages`, `messaging_postbacks`) to the Page |

*Note: InstaPilot does **not** request content publishing (`instagram_content_publish`), ads management, or comments management.*

---

## 3. Meta App Dashboard Configuration Checklist

### Step 1: Create the Meta Developer App
1. Go to [Meta for Developers](https://developers.facebook.com/apps/) and log in with your Meta Developer account.
2. Click **Create App**.
3. Select **Other** as the use case (or **Business** if presented with the updated onboarding wizard).
4. Select App Type: **Business**.
5. Set Display Name: `InstaPilot` (or `InstaPilot Dev`).
6. Select your Meta Business Account and create the app.

### Step 2: Add Required Products
1. Under **Add Products to Your App**:
   - Add **Facebook Login for Business** (or **Facebook Login**).
   - Add **Webhooks**.
   - Add **Instagram** (Messenger Platform).

### Step 3: Configure Facebook Login Settings
1. Navigate to **Facebook Login for Business** $\rightarrow$ **Settings**.
2. Under **Client OAuth Settings**:
   - Set **Client OAuth Login**: `Yes`.
   - Set **Web OAuth Login**: `Yes`.
   - Set **Enforce HTTPS**: `Yes` (strictly enforced in production).
   - Add **Valid OAuth Redirect URIs**:
     - Development: `http://localhost:3000/api/instagram/oauth/callback`
     - Production: `https://your-domain.com/api/instagram/oauth/callback`
3. Save changes.

### Step 4: Configure Webhooks
1. In the sidebar, select **Webhooks**.
2. Select **Instagram** from the dropdown menu (or **Page** if using Page webhooks).
3. Click **Subscribe to this object**.
4. Configure Callback URL:
   - Development: Tunnel URL (e.g. via ngrok/localtunnel) `https://<tunnel-subdomain>/api/webhooks/instagram`
   - Production: `https://your-domain.com/api/webhooks/instagram`
5. Configure Verify Token: Enter the value of your `META_WEBHOOK_VERIFY_TOKEN`.
6. Click **Verify and Save**.
7. Subscribe to the following fields:
   - `messages` (Mandatory)
   - `messaging_postbacks` (Mandatory)
   - `message_reactions` (Optional / Recommended)
   - `messaging_seen` (Optional / Recommended)

### Step 5: Configure Instagram Account Permissions & Mobile Settings
On the seller's Instagram Mobile App:
1. Ensure the Instagram account is converted to **Professional** (Business or Creator).
2. Go to **Settings and privacy** $\rightarrow$ **Messages and story replies** $\rightarrow$ **Message controls**.
3. Under **Connected Tools**, toggle **Allow Access to Messages** to **ON**. *(If disabled, Meta Graph API will silently drop all direct message webhook events).*

---

## 4. Environment Variables Contract

Add the following variables to `.env.local` or deployment platform (Vercel):

```bash
# Meta Developer App Credentials
META_APP_ID="your-meta-app-id"
META_APP_SECRET="your-meta-app-secret"
META_REDIRECT_URI="http://localhost:3000/api/instagram/oauth/callback"
META_WEBHOOK_VERIFY_TOKEN="your-random-webhook-verify-token-minimum-8-chars"
META_GRAPH_API_VERSION="v22.0"

# Token Vault Encryption (AES-256-GCM 32-byte hex key for encrypting Instagram access tokens at rest)
TOKEN_ENCRYPTION_KEY="0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef"
```

> **Security Rule**: Never prefix Meta secrets or encryption keys with `NEXT_PUBLIC_`. Keep them strictly on the server.

---

## 5. Development Mode Testing vs. Production Launch

### In Development Mode
- Meta apps operate in **Development Mode** by default.
- In this mode, **only** users with explicit roles on the app (Admins, Developers, Testers) or registered **Instagram Testers** can authenticate and send/receive messages.
- To test:
  1. In the Meta Dashboard, go to **App Roles** $\rightarrow$ **Roles**.
  2. Add the Facebook/Instagram account of the tester.
  3. Accept the invitation at `instagram.com/accounts/manage_access`.

### For Production Launch (App Review)
- Switch the Meta App from **Development** to **Live Mode**.
- Submit the following permissions for **App Review**:
  - `instagram_manage_messages`
  - `pages_manage_metadata`
- Required Submission Materials:
  1. A live URL with HTTPS and a valid Privacy Policy & Terms of Service.
  2. A screen recording demonstrating the OAuth connection, inbound DM receipt, and response inside InstaPilot.
  3. Meta Business Verification (legal business name, address, tax ID/certificate).

---

## 6. Troubleshooting Common Issues

1. **Error: "User does not have permission to access messages"**  
   *Fix*: Ensure the seller enabled "Allow Access to Messages" inside the Instagram mobile app settings under *Connected Tools*.
2. **Webhooks work in Dashboard Test, but real DMs do not arrive**  
   *Fix*: Verify that your app is in Live Mode OR that the Instagram account is added as an Instagram Tester in the Meta Developer App.
3. **Invalid OAuth Redirect URI**  
   *Fix*: Ensure the exact URL in `META_REDIRECT_URI` is listed in Meta App Dashboard $\rightarrow$ Facebook Login $\rightarrow$ Valid OAuth Redirect URIs.
4. **Token Expiration / Code 190**  
   *Fix*: Meta long-lived page tokens expire after 60 days or upon password change. Use the token refresher workflow (Prompt 42/45).

