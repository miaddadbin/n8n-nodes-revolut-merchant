# n8n-nodes-revolut-merchant

n8n community nodes for the [Revolut Merchant API](https://developer.revolut.com/docs/api/merchant).

This package is maintained by Miad Dadbin at Hyper ICT Oy, Espoo, Finland. It is not an official Revolut product.

## Install

In n8n, open **Settings > Community nodes** and install `n8n-nodes-revolut-merchant`.

On a self-hosted instance you can also install it into the n8n custom extensions directory:

```bash
npm install n8n-nodes-revolut-merchant
```

n8n Cloud can install the package after it has been verified in the Creator Portal.

## Credentials

Create a credential named **Revolut Merchant API**.

1. Sign in to [Revolut Business](https://business.revolut.com).
2. Open **Merchant API**.
3. Generate an API key for **Production** or **Sandbox**.
4. Copy the **Secret key**. It starts with `sk_`. The public key cannot call the API.

| Credential field | What to set |
| --- | --- |
| Environment | **Production** calls `https://merchant.revolut.com`. **Sandbox** calls `https://sandbox-merchant.revolut.com`. The key and the environment must belong to the same account. |
| Secret API Key | The `sk_` secret key. n8n stores it as a password and sends it in the `Authorization: Bearer` header. |
| API Version | Sent as `Revolut-Api-Version`. The default is `2026-10-06`. Customers and webhooks need `2024-09-01` or later. |

**Test** calls `GET /api/orders?limit=1`. The key needs the `merchant-orders:read` permission.

| Resource | Read | Write |
| --- | --- | --- |
| Orders | `merchant-orders:read` | `merchant-orders:write` |
| Customers | `merchant-customers:read` | `merchant-customers:write` |
| Webhooks | `merchant-webhooks:read` | `merchant-webhooks:write` |

## Revolut Merchant

The action node covers three resources.

### Order

Cancel, Capture, Create, Get, Get Many, Refund, and Update.

Create requires **Amount** and **Currency**. Amounts are integer minor units: `7034` EUR is €70.34. Zero-decimal currencies such as JPY use that same integer, with no extra scaling.

Cancel applies to a pending or authorised order and sends no body. Capture sends an empty body for a full capture. A capture amount, when set, must be greater than 0 and no higher than the authorised amount. Line items sent on capture replace the line items already stored on the order. Refund requires an amount and the original order currency.

Get Many supports **Return All** and **Limit** (default 50, API maximum 500). Filters: created from, created until, customer, merchant order reference, state, and location. State is repeated as a query parameter when you select more than one.

### Customer

Create, Delete, Get, Get Many, and Update.

Create requires an email. Revolut does not deduplicate customers with the same email or phone. Delete returns `{ "deleted": true }`. Get Many pages with `next_page_token` when **Return All** is on. Filters are created from and created until.

### Webhook

Create, Delete, Get, Get Many, Update, and Rotate Signing Secret.

Create sends the URL and the selected events. The response includes `signing_secret`. A merchant can register at most 10 webhooks. Rotate Signing Secret accepts an optional ISO 8601 **Expiration Period**, for example `PT5H30M`, up to 7 days. Leave it empty to expire the previous secret immediately. Get Many returns the current webhooks (at most 10). There is no page token.

### Simplify

**Simplify** is on by default for orders. It returns one flat JSON object so a later node can read the payment without walking `payments[]`. Turn it off for the raw Revolut order.

| Field | Revolut source |
| --- | --- |
| `orderId`, `id` | `id` |
| `state` | `state` |
| `createdAt` | `created_at` |
| `customerName` | `customer.full_name` |
| `email` | `customer.email`, or `payments[].payer.email` when the customer email is absent |
| `merchantOrderExtRef` | `merchant_order_data.reference` (webhooks call this `merchant_order_ext_ref`) |
| `amount`, `currency` | Order amount, still in minor units |
| `paymentMethod` | Selected payment `payment_method.type` |
| `cardBrand`, `cardLast4`, `cardCountry` | `card_brand`, `card_last_four`, `card_country_code` |
| `riskLevel` | `risk_level` |
| `fee`, `feeCurrency` | Sum of `fees` on the selected payment when they share one currency |
| `net`, `netCurrency` | Payment `settled_amount` when Revolut sends it, otherwise amount minus fee when the currencies match |
| `description`, `checkoutUrl` | `description`, `checkout_url` |

The selected payment is the first payment in state `completed`, `captured`, or `authorised`. Otherwise the node uses the last payment.

Get Many returns the simplified list objects. Those objects do not include payments, so card, fee, and risk are empty until you **Get** the order.

### Return all

- **Orders** have no page token. Revolut returns the list oldest first. Return All requests 500 orders and sets `from` to the `created_at` of the last order. A full page can repeat the order on that boundary. The walk stops when a full page does not move `from` forward, which happens if 500 orders share one timestamp.
- **Customers** follow `next_page_token`.
- **Webhooks** are one response of at most 10.

## Revolut Merchant Trigger

The trigger starts a workflow when Revolut sends a merchant event.

1. Select the events. The default is `ORDER_COMPLETED`. The list also includes the other order, payment, subscription, payout, dispute, and disbursement events from the current Merchant API.
2. Activate the workflow on a public HTTPS URL. Revolut rejects local addresses and raw IP addresses.
3. On activation, n8n calls `POST /api/webhooks` with that URL and the selected events. It stores the webhook id and `signing_secret` in the workflow static data, keyed by URL, so a test URL and a production URL do not replace each other.
4. On deactivation, n8n deletes that webhook.
5. If the selected events change, the next activation updates the existing webhook instead of registering another one.
6. Each incoming request must include `Revolut-Request-Timestamp` and `Revolut-Signature`. The node checks HMAC-SHA256 of `v1.{timestamp}.{raw body}` with the stored signing secret. The comparison uses the raw body, and the timestamp must be within 5 minutes of the current time. A request that fails these checks is rejected and does not start the workflow.

The output item is the webhook JSON. For an order event, the order id is `{{ $json.order_id }}` and your reference is `{{ $json.merchant_order_ext_ref }}`.

A merchant can have 10 webhooks in total, including test URLs. Delete an unused webhook before activating another one. If the signing secret is rotated outside this trigger, deactivate and activate the workflow so n8n stores the new secret. Activation also refreshes the secret returned by Revolut.

## Example

Import [`examples/order-completed-get-order.workflow.json`](examples/order-completed-get-order.workflow.json).

It connects **Revolut Merchant Trigger** (`ORDER_COMPLETED`) to **Revolut Merchant** **Get** on the Order resource. The order id is `{{ $json.order_id }}` and Simplify is on. The file has no credentials and no secret keys. After import, select the Revolut Merchant API credential on both nodes.

A Telegram (or other) node after Get Order can read:

- status: `{{ $json.state }}`
- customer: `{{ $json.customerName }}`
- email: `{{ $json.email }}`
- amount: `{{ $json.amount }} {{ $json.currency }}`
- fee: `{{ $json.fee }} {{ $json.feeCurrency }}`
- net: `{{ $json.net }} {{ $json.netCurrency }}`
- invoice: `{{ $json.merchantOrderExtRef }}`
- description: `{{ $json.description }}`
- payment method: `{{ $json.paymentMethod }}`
- card: `{{ $json.cardBrand }}` ending `{{ $json.cardLast4 }}`, country `{{ $json.cardCountry }}`
- risk: `{{ $json.riskLevel }}`
- order id: `{{ $json.orderId }}`
- time: `{{ $json.createdAt }}`

## Development

Requires Node.js 22 or later.

```bash
npm ci
npm run lint
npm run build
npm test
```

`npm test` runs the signature, simplify, and credential checks against `dist`, so build first.

`npm run dev` links this package into a local n8n and reloads it as you edit. Current n8n starts that instance in Docker or Podman. Without a container engine, start n8n yourself with `N8N_DEV_RELOAD=true` and run:

```bash
npm run dev -- --external-n8n
```

## Publishing

Verified community nodes must be published by GitHub Actions with npm provenance. The workflow is [`.github/workflows/publish.yml`](.github/workflows/publish.yml).

1. Push this repository to public GitHub, and keep `repository.url` in `package.json` equal to that GitHub URL. The URL in this package is `https://github.com/miad-dadbin/n8n-nodes-revolut-merchant.git`. Change it before the first publish if the GitHub owner or name differs.
2. On npm, open the package settings and add a trusted publisher: GitHub Actions, the repository owner, the repository name, and workflow filename `publish.yml`. Leave the environment empty unless you use GitHub Environments. Do not create a long-lived `NPM_TOKEN` unless trusted publishing is unavailable.
3. Run `npm run release`. It lints, builds, bumps the version, tags `*.*.*`, and pushes. The tag runs the publish workflow.
4. Submit the published npm package in the [n8n Creator Portal](https://docs.n8n.io/connect/create-nodes/deploy-your-node/submit-community-nodes).

Local `npm publish` is not accepted for verification.

## License

[MIT](LICENSE). Copyright 2026 Miad Dadbin, Hyper ICT Oy.

The `author.email` in `package.json` is the published company contact, `info@hyper-ict.com`.
