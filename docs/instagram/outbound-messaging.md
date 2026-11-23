# Instagram Outbound Messaging Architecture & Meta Graph API Client Specification

---

## 1. Verified Meta Graph API Requirements (Checked: November 2026)

- **Target Graph API Version**: `v22.0` (matching `META_GRAPH_API_VERSION` in configuration).
- **Messaging Endpoint**:
  ```http
  POST https://graph.facebook.com/v22.0/{page-id}/messages
  ```
- **Authentication**: Meta Page Access Token (derived from Facebook Login for Business and stored encrypted with AES-256-GCM in `instagram_accounts`).
- **Required Meta Permissions**:
  - `instagram_manage_messages`: Send and receive Instagram messages.
  - `pages_read_engagement`: Access basic Page info.
  - `pages_manage_metadata`: Manage webhooks and message subscriptions.
- **Recipient ID**: Customer's **Instagram-Scoped ID (IGSID)** stored in `Conversation.participantId`. Public handles (`@username`) cannot be messaged directly via API.

---

## 2. 24-Hour Messaging Window & Recipient Eligibility

1. **Standard Messaging Window**: Under Meta's Platform Policy, businesses may send free-form replies to a user within **24 hours** of the user's latest inbound message.
2. **Outside the 24-Hour Window**:
   - Meta returns error `(#10) This message is sent outside of allowed window`.
   - Messages sent outside 24 hours require approved Message Tags (such as `HUMAN_AGENT` which extends the window to 7 days for customer service, or `POST_PURCHASE_UPDATE` / `CONFIRMED_EVENT_UPDATE`).
3. **InstaPilot Guardrail**:
   - The outbound message service checks `conversation.lastMessageAt` and the direction of the latest message.
   - If more than 24 hours have elapsed since the customer's last message, InstaPilot prevents the request and surfaces a clear warning to the seller, avoiding Meta API rate-penalty hits.

---

## 3. Payload Format

### Text Message Payload
```json
{
  "recipient": {
    "id": "<CUSTOMER_IGSID>"
  },
  "message": {
    "text": "Hello! The requested product is currently in stock."
  }
}
```

### Success Response
```json
{
  "recipient_id": "<CUSTOMER_IGSID>",
  "message_id": "aWdfZAG1faWQ6..."
}
```

---

## 4. Error Handling & Rate Limiting

- **Error Codes Handled**:
  - `190`: Invalid/Expired OAuth token $\rightarrow$ Shift `InstagramAccount.status` to `ACTION_REQUIRED` / `EXPIRED`.
  - `10`: Outside allowed window $\rightarrow$ Reject with clear user-facing explanation.
  - `4` / `17` / `613`: Application/User request rate limits exceeded $\rightarrow$ Return 429 with retry delay.
  - `100`: Invalid parameter / IGSID format.
- **Timeout Management**: Outbound HTTP calls enforce an explicit 8,000ms AbortController timeout.
- **Idempotency**: Outbound messages are generated with client idempotency check to prevent double submissions.

