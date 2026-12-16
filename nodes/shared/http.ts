import type {
	IAllExecuteFunctions,
	IDataObject,
	IHttpRequestMethods,
	IHttpRequestOptions,
	INode,
	JsonObject,
} from 'n8n-workflow';
import { NodeOperationError } from 'n8n-workflow';

import { CREDENTIAL_TYPE, CUSTOMERS_AND_WEBHOOKS_MIN_API_VERSION } from './constants';

export async function revolutApiRequest(
	this: IAllExecuteFunctions,
	method: IHttpRequestMethods,
	path: string,
	body?: IDataObject,
	qs?: IDataObject,
): Promise<unknown> {
	const options: IHttpRequestOptions = {
		method,
		url: path.startsWith('/') ? path : `/${path}`,
		json: true,
		headers: {
			Accept: 'application/json',
		},
	};

	if (body && Object.keys(body).length > 0) {
		options.body = body;
		options.headers = {
			...options.headers,
			'Content-Type': 'application/json',
		};
	}

	if (qs && Object.keys(qs).length > 0) {
		options.qs = qs;
		options.arrayFormat = 'repeat';
	}

	return await this.helpers.httpRequestWithAuthentication.call(this, CREDENTIAL_TYPE, options);
}

export function getHttpStatusCode(error: unknown): number | undefined {
	if (typeof error !== 'object' || error === null) return undefined;

	const record = error as {
		httpCode?: unknown;
		statusCode?: unknown;
		response?: { status?: unknown };
		cause?: { httpCode?: unknown; statusCode?: unknown };
	};
	const candidates = [
		record.httpCode,
		record.statusCode,
		record.response?.status,
		record.cause?.httpCode,
		record.cause?.statusCode,
	];

	for (const candidate of candidates) {
		if (typeof candidate === 'number' && Number.isFinite(candidate)) return candidate;
		if (typeof candidate === 'string' && /^\d+$/.test(candidate)) return Number(candidate);
	}

	return undefined;
}

export function isNotFoundError(error: unknown): boolean {
	return getHttpStatusCode(error) === 404;
}

export async function assertCustomersAndWebhooksVersion(
	this: IAllExecuteFunctions,
	feature: string,
): Promise<void> {
	const credentials = await this.getCredentials(CREDENTIAL_TYPE);
	const version = String(credentials.apiVersion ?? '');
	if (version < CUSTOMERS_AND_WEBHOOKS_MIN_API_VERSION) {
		throw new NodeOperationError(
			this.getNode(),
			`${feature} needs API version ${CUSTOMERS_AND_WEBHOOKS_MIN_API_VERSION} or later. Set API Version on the Revolut Merchant API credential.`,
		);
	}
}

export function asRecord(value: unknown): Record<string, unknown> {
	if (!value || typeof value !== 'object' || Array.isArray(value)) return {};
	return value as Record<string, unknown>;
}

export function text(value: unknown): string | undefined {
	if (typeof value !== 'string') return undefined;
	const trimmed = value.trim();
	return trimmed === '' ? undefined : trimmed;
}

export function omitEmpty(input: Record<string, unknown>): IDataObject {
	const output: IDataObject = {};
	for (const [key, value] of Object.entries(input)) {
		if (value === undefined || value === null || value === '') continue;
		output[key] = value as IDataObject[string];
	}
	return output;
}

export function minorAmount(value: unknown, node: INode, label: string): number {
	const amount = typeof value === 'number' ? value : Number(value);
	if (!Number.isInteger(amount) || amount < 0) {
		throw new NodeOperationError(
			node,
			`${label} must be a whole number of minor currency units. For example, 7034 EUR is 70.34 EUR.`,
		);
	}
	return amount;
}

export function requireCurrency(value: unknown, node: INode): string {
	const currency = text(value)?.toUpperCase();
	if (!currency || !/^[A-Z]{3}$/.test(currency)) {
		throw new NodeOperationError(node, 'Currency must be a 3 letter ISO code, for example EUR.');
	}
	return currency;
}

export function parseLineItems(value: unknown, node: INode): JsonObject[] | undefined {
	if (value === undefined || value === null || value === '' || value === '{}') return undefined;

	let parsed: unknown = value;
	if (typeof value === 'string') {
		try {
			parsed = JSON.parse(value) as unknown;
		} catch {
			throw new NodeOperationError(node, 'Line Items must be a JSON array.');
		}
	}

	if (!Array.isArray(parsed)) {
		throw new NodeOperationError(node, 'Line Items must be a JSON array.');
	}
	if (parsed.length === 0) return undefined;
	return parsed as JsonObject[];
}

export function metadataFrom(value: unknown): IDataObject | undefined {
	const entries = asRecord(value).entry;
	if (!Array.isArray(entries)) return undefined;

	const metadata: IDataObject = {};
	for (const entry of entries) {
		const item = asRecord(entry);
		const key = text(item.key);
		const entryValue = text(item.value);
		if (key && entryValue !== undefined) metadata[key] = entryValue;
	}

	return Object.keys(metadata).length > 0 ? metadata : undefined;
}

export function stringList(value: unknown): string[] {
	if (!Array.isArray(value)) return [];
	return value.filter((item): item is string => typeof item === 'string' && item !== '');
}
