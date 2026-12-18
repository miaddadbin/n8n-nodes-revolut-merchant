# Changelog

## 0.1.1

- Fix Order, Customer, and Webhook operations that take an ID. Get, update, cancel, capture, refund, delete, and rotate signing secret no longer fail with "Invalid identifier: a value is required" when the ID is typed or supplied by an expression.

## 0.1.0

First release of the Revolut Merchant community nodes.

- Credential for Production and Sandbox secret keys, with an API version selector
- Order, customer, and webhook operations
- Webhook trigger that registers on activation, removes the webhook on deactivation, and checks the Revolut signature
