import assert from 'node:assert/strict';
import { createHmac } from 'node:crypto';
import { createRequire } from 'node:module';
import test from 'node:test';

const require = createRequire(import.meta.url);
const { verifyRevolutWebhookSignature } = require('../dist/nodes/RevolutMerchantTrigger/webhookSignature.js');
const { simplifyOrder } = require('../dist/nodes/RevolutMerchant/simplifyOrder.js');
const { RevolutMerchantApi } = require('../dist/credentials/RevolutMerchantApi.credentials.js');

const SECRET = 'wsk_r59a4HfWVAKycbCaNO1RvgCJec02gRd8';
const TIMESTAMP = '1683650202360';
const RAW =
	'{"event": "ORDER_COMPLETED","order_id": "9fc01989-3f61-4484-a5d9-ffe768531be9","merchant_order_ext_ref": "Test #3928"}';
const EXPECTED = 'v1=281b1f1aebe9357b7b128fd6a3aae0fe202c901add4ce75e6d038e498871d7fd';
const NOW = Number(TIMESTAMP);
const FIVE_MINUTES = 5 * 60 * 1000;

function sign(secret, timestamp, rawBody) {
	const payload = `v1.${timestamp}.${rawBody}`;
	return `v1=${createHmac('sha256', secret).update(payload).digest('hex')}`;
}

function verify(overrides = {}) {
	return verifyRevolutWebhookSignature({
		signingSecret: SECRET,
		timestampHeader: TIMESTAMP,
		signatureHeader: EXPECTED,
		rawBody: RAW,
		nowMs: NOW,
		...overrides,
	});
}

test('matches the official Revolut signature example', () => {
	assert.equal(sign(SECRET, TIMESTAMP, RAW), EXPECTED);
	assert.deepEqual(verify(), { ok: true });
});

test('accepts a matching signature among comma-separated values', () => {
	const result = verify({ signatureHeader: `v1=${'ab'.repeat(32)}, ${EXPECTED}` });
	assert.equal(result.ok, true);
});

test('trims whitespace around the signature', () => {
	assert.equal(verify({ signatureHeader: `  ${EXPECTED}  ` }).ok, true);
});

test('rejects a different secret', () => {
	const result = verify({ signingSecret: 'wsk_different_secret_value_000000' });
	assert.equal(result.ok, false);
	assert.match(result.reason, /Revolut-Signature/);
});

test('rejects a tampered raw body without re-serializing JSON', () => {
	const reordered = JSON.stringify(JSON.parse(RAW));
	assert.notEqual(reordered, RAW);
	assert.equal(verify({ rawBody: reordered }).ok, false);
	assert.equal(verify({ rawBody: `${RAW} ` }).ok, false);
});

test('rejects a timestamp outside the 5 minute window', () => {
	const result = verify({ nowMs: NOW + FIVE_MINUTES + 1 });
	assert.equal(result.ok, false);
	assert.match(result.reason, /5 minutes/);
});

test('accepts a timestamp at the 5 minute boundary and rejects one millisecond later', () => {
	assert.equal(verify({ nowMs: NOW + FIVE_MINUTES }).ok, true);
	assert.equal(verify({ nowMs: NOW - FIVE_MINUTES }).ok, true);
	assert.equal(verify({ nowMs: NOW - FIVE_MINUTES - 1 }).ok, false);
});

test('rejects a missing signature without throwing', () => {
	assert.doesNotThrow(() => {
		const result = verify({ signatureHeader: '' });
		assert.equal(result.ok, false);
		assert.match(result.reason, /Revolut-Signature/);
	});
});

test('rejects a signature whose length does not match', () => {
	const result = verify({ signatureHeader: 'v1=abc' });
	assert.equal(result.ok, false);
});

test('rejects a timestamp that is not milliseconds', () => {
	const seconds = String(Math.floor(NOW / 1000));
	const result = verify({
		timestampHeader: seconds,
		signatureHeader: sign(SECRET, seconds, RAW),
		nowMs: NOW,
	});
	assert.equal(result.ok, false);
	assert.match(result.reason, /Revolut-Request-Timestamp/);
});

test('rejects a missing timestamp', () => {
	const result = verify({ timestampHeader: 'not-a-timestamp' });
	assert.equal(result.ok, false);
	assert.match(result.reason, /Revolut-Request-Timestamp/);
});

test('simplify prefers the completed payment and keeps minor units', () => {
	const simplified = simplifyOrder({
		id: 'order-1',
		token: 'token-1',
		type: 'payment',
		state: 'completed',
		created_at: '2026-01-01T00:00:00Z',
		updated_at: '2026-01-01T00:01:00Z',
		description: 'Invoice 100',
		amount: 10000,
		currency: 'EUR',
		outstanding_amount: 0,
		checkout_url: 'https://checkout.revolut.com/payment-link/order-1',
		customer: { id: 'cust-1', full_name: 'Ada Lovelace', email: 'ada@example.com' },
		merchant_order_data: { reference: 'INV-100' },
		payments: [
			{
				id: 'pay-failed',
				state: 'failed',
				risk_level: 'high',
				fees: [{ amount: 1, currency: 'EUR' }],
				payment_method: { type: 'card', card_brand: 'mastercard', card_last_four: '9999', card_country_code: 'FI' },
			},
			{
				id: 'pay-ok',
				state: 'completed',
				settled_amount: 9700,
				settled_currency: 'EUR',
				risk_level: 'low',
				fees: [
					{ amount: 200, currency: 'EUR' },
					{ amount: 100, currency: 'EUR' },
				],
				payment_method: { type: 'card', card_brand: 'visa', card_last_four: '4242', card_country_code: 'GB' },
				payer: { email: 'payer@example.com' },
			},
		],
	});

	assert.equal(simplified.orderId, 'order-1');
	assert.equal(simplified.email, 'ada@example.com');
	assert.equal(simplified.customerName, 'Ada Lovelace');
	assert.equal(simplified.merchantOrderExtRef, 'INV-100');
	assert.equal(simplified.amount, 10000);
	assert.equal(simplified.paymentId, 'pay-ok');
	assert.equal(simplified.cardBrand, 'visa');
	assert.equal(simplified.cardLast4, '4242');
	assert.equal(simplified.cardCountry, 'GB');
	assert.equal(simplified.riskLevel, 'low');
	assert.equal(simplified.fee, 300);
	assert.equal(simplified.feeCurrency, 'EUR');
	assert.equal(simplified.net, 9700);
	assert.equal(simplified.netCurrency, 'EUR');
	assert.equal(simplified.createdAt, '2026-01-01T00:00:00Z');
});

test('simplify leaves fee empty when a list order has no payments', () => {
	const simplified = simplifyOrder({
		id: 'order-2',
		state: 'completed',
		amount: 4999,
		currency: 'GBP',
		customer: { email: 'jane.doe@example.com', full_name: 'Jane Doe' },
	});
	assert.equal(simplified.email, 'jane.doe@example.com');
	assert.equal(simplified.fee, null);
	assert.equal(simplified.cardBrand, null);
	assert.equal(simplified.net, 4999);
	assert.equal(simplified.netCurrency, 'GBP');
});

test('simplify falls back to the payer email and skips mixed-currency fees', () => {
	const simplified = simplifyOrder({
		id: 'order-3',
		amount: 5000,
		currency: 'GBP',
		payments: [
			{
				id: 'pay-3',
				state: 'authorised',
				risk_level: 'low',
				fees: [
					{ amount: 10, currency: 'GBP' },
					{ amount: 10, currency: 'EUR' },
				],
				payment_method: { type: 'card', card_brand: 'visa', card_last_four: '1111', card_country_code: 'GB' },
				payer: { email: 'example.payer@example.com' },
			},
		],
	});
	assert.equal(simplified.email, 'example.payer@example.com');
	assert.equal(simplified.cardLast4, '1111');
	assert.equal(simplified.fee, null);
	assert.equal(simplified.net, 5000);
});

test('credential sets the bearer token, version, and environment URL', async () => {
	const credential = new RevolutMerchantApi();
	const sandbox = await credential.authenticate(
		{ environment: 'sandbox', secretKey: 'sk_sandbox_example', apiVersion: '2026-10-06' },
		{ url: '/api/orders', method: 'GET', headers: {} },
	);
	assert.equal(sandbox.headers.Authorization, 'Bearer sk_sandbox_example');
	assert.equal(sandbox.headers['Revolut-Api-Version'], '2026-10-06');
	assert.equal(sandbox.url, 'https://sandbox-merchant.revolut.com/api/orders');

	const production = await credential.authenticate(
		{ environment: 'production', secretKey: 'sk_live_example', apiVersion: '2024-09-01' },
		{ url: '/api/webhooks', method: 'GET', headers: {} },
	);
	assert.equal(production.url, 'https://merchant.revolut.com/api/webhooks');
	assert.equal(production.headers['Revolut-Api-Version'], '2024-09-01');
});

test('credential rejects a key that does not start with sk_', async () => {
	const credential = new RevolutMerchantApi();
	await assert.rejects(
		() => credential.authenticate({ environment: 'production', secretKey: 'pk_public', apiVersion: '2026-10-06' }, { url: '/api/orders' }),
		/sk_/,
	);
});
