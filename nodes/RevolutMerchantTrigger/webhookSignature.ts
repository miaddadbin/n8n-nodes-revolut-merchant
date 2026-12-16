import { createHmac, timingSafeEqual } from 'node:crypto';

/** Revolut rejects a webhook when the timestamp is further than this from now. */
export const SIGNATURE_TOLERANCE_MS = 5 * 60 * 1000;

export type SignatureCheck = { ok: true } | { ok: false; reason: string };

export interface SignatureInput {
	signingSecret: string;
	timestampHeader: string;
	signatureHeader: string;
	rawBody: string;
	nowMs?: number;
	toleranceMs?: number;
}

/**
 * Check a Revolut Merchant webhook.
 * The signed payload is `v1.{timestamp}.{rawBody}` and must use the raw bytes, not a re-serialized JSON object.
 * The header value is `v1=<hex>`, and Revolut may send several signatures separated by commas.
 */
export function verifyRevolutWebhookSignature(input: SignatureInput): SignatureCheck {
	const signingSecret = input.signingSecret.trim();
	if (!signingSecret) {
		return {
			ok: false,
			reason: 'This webhook has no signing secret. Activate the workflow so n8n can register it with Revolut.',
		};
	}

	const timestamp = input.timestampHeader.trim();
	if (!/^\d+$/.test(timestamp)) {
		return {
			ok: false,
			reason:
				'The Revolut-Request-Timestamp header is missing or is not a UNIX timestamp in milliseconds.',
		};
	}

	const timestampMs = Number(timestamp);
	const nowMs = input.nowMs ?? Date.now();
	const toleranceMs = input.toleranceMs ?? SIGNATURE_TOLERANCE_MS;
	if (Math.abs(nowMs - timestampMs) > toleranceMs) {
		return {
			ok: false,
			reason:
				'The Revolut-Request-Timestamp is more than 5 minutes away from the current time. Check the clock on this n8n instance.',
		};
	}

	const candidates = input.signatureHeader
		.split(',')
		.map((part) => part.trim())
		.filter((part) => part !== '');
	if (candidates.length === 0) {
		return { ok: false, reason: 'The Revolut-Signature header is missing.' };
	}

	const payload = `v1.${timestamp}.${input.rawBody}`;
	const expected = `v1=${createHmac('sha256', signingSecret).update(payload, 'utf8').digest('hex')}`;
	const matches = candidates.some((candidate) => safeEqual(expected, candidate));
	if (!matches) {
		return {
			ok: false,
			reason:
				'The Revolut-Signature header does not match this webhook signing secret. Activate the workflow again if the signing secret was rotated.',
		};
	}

	return { ok: true };
}

function safeEqual(expected: string, provided: string): boolean {
	const expectedBuffer = Buffer.from(expected);
	const providedBuffer = Buffer.from(provided);
	if (expectedBuffer.length !== providedBuffer.length) return false;
	return timingSafeEqual(expectedBuffer, providedBuffer);
}
