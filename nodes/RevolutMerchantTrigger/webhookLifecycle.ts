import { NodeApiError, NodeOperationError, type IDataObject, type IHookFunctions, type JsonObject } from 'n8n-workflow';

import {
	assertCustomersAndWebhooksVersion,
	asRecord,
	getHttpStatusCode,
	isNotFoundError,
	revolutApiRequest,
	stringList,
	text,
} from '../shared/http';

const REGISTRY_KEY = 'webhooks';

interface StoredWebhook {
	id: string;
	signingSecret: string;
	events: string[];
	url: string;
}

export async function checkExists(this: IHookFunctions): Promise<boolean> {
	const webhookUrl = requirePublicWebhookUrl(this);
	const events = selectedEvents(this);
	await assertCustomersAndWebhooksVersion.call(this, 'Webhooks');

	const staticData = this.getWorkflowStaticData('node');
	const registry = readRegistry(staticData);
	const stored = registry[webhookUrl];
	let remote = stored?.id ? await readWebhookById.call(this, stored.id) : undefined;

	if (!remote || remote.url !== webhookUrl) {
		remote = await findWebhookByUrl.call(this, webhookUrl);
	}
	if (!remote) {
		delete registry[webhookUrl];
		staticData[REGISTRY_KEY] = registry as unknown as IDataObject;
		return false;
	}

	if (!sameEvents(remote.events, events)) {
		remote = await updateWebhook.call(this, remote.id, webhookUrl, events);
	}

	registry[webhookUrl] = remote;
	staticData[REGISTRY_KEY] = registry as unknown as IDataObject;
	return true;
}

export async function create(this: IHookFunctions): Promise<boolean> {
	const webhookUrl = requirePublicWebhookUrl(this);
	const events = selectedEvents(this);
	await assertCustomersAndWebhooksVersion.call(this, 'Webhooks');

	try {
		const created = parseWebhook(
			await revolutApiRequest.call(this, 'POST', '/api/webhooks', { url: webhookUrl, events }),
		);
		if (!created) {
			throw new NodeOperationError(
				this.getNode(),
				'Revolut did not return a webhook id and signing secret.',
			);
		}
		saveWebhook(this, webhookUrl, created);
		return true;
	} catch (error) {
		if (error instanceof NodeOperationError) {
			throw new NodeOperationError(this.getNode(), error.message);
		}

		const existing = await findWebhookAfterFailure.call(this, webhookUrl, error);
		if (!existing) {
			if (getHttpStatusCode(error) === 422) {
				throw new NodeOperationError(
					this.getNode(),
					'Revolut rejected the webhook. A merchant can register at most 10 webhooks. Delete an unused webhook, then activate the workflow again.',
				);
			}
			throw new NodeApiError(this.getNode(), error as JsonObject);
		}

		const synced = sameEvents(existing.events, events)
			? existing
			: await updateWebhook.call(this, existing.id, webhookUrl, events);
		saveWebhook(this, webhookUrl, synced);
		return true;
	}
}

export async function deleteWebhook(this: IHookFunctions): Promise<boolean> {
	const webhookUrl = this.getNodeWebhookUrl('default');
	const staticData = this.getWorkflowStaticData('node');
	const registry = readRegistry(staticData);
	if (!webhookUrl) return true;

	const stored = registry[webhookUrl];
	if (stored?.id) {
		try {
			await revolutApiRequest.call(this, 'DELETE', `/api/webhooks/${encodeURIComponent(stored.id)}`);
		} catch (error) {
			if (!isNotFoundError(error)) {
				throw new NodeApiError(this.getNode(), error as JsonObject);
			}
		}
	}

	delete registry[webhookUrl];
	staticData[REGISTRY_KEY] = registry as unknown as IDataObject;
	return true;
}

export function signingSecretForUrl(staticData: IDataObject, webhookUrl: string | undefined): string | undefined {
	if (!webhookUrl) return undefined;
	return readRegistry(staticData)[webhookUrl]?.signingSecret;
}

async function findWebhookAfterFailure(
	this: IHookFunctions,
	webhookUrl: string,
	error: unknown,
): Promise<StoredWebhook | undefined> {
	try {
		return await findWebhookByUrl.call(this, webhookUrl);
	} catch (lookupError) {
		if (isNotFoundError(lookupError)) return undefined;
		throw new NodeApiError(this.getNode(), error as JsonObject);
	}
}

async function readWebhookById(this: IHookFunctions, id: string): Promise<StoredWebhook | undefined> {
	try {
		return parseWebhook(
			await revolutApiRequest.call(this, 'GET', `/api/webhooks/${encodeURIComponent(id)}`),
		);
	} catch (error) {
		if (isNotFoundError(error)) return undefined;
		throw new NodeApiError(this.getNode(), error as JsonObject);
	}
}

async function findWebhookByUrl(this: IHookFunctions, webhookUrl: string): Promise<StoredWebhook | undefined> {
	const response = asRecord(await revolutApiRequest.call(this, 'GET', '/api/webhooks'));
	const webhooks = Array.isArray(response.webhooks) ? response.webhooks : [];
	for (const webhook of webhooks) {
		const parsed = parseWebhook(webhook);
		if (parsed?.url === webhookUrl) return parsed;
	}
	return undefined;
}

async function updateWebhook(
	this: IHookFunctions,
	id: string,
	webhookUrl: string,
	events: string[],
): Promise<StoredWebhook> {
	const updated = parseWebhook(
		await revolutApiRequest.call(this, 'PATCH', `/api/webhooks/${encodeURIComponent(id)}`, {
			url: webhookUrl,
			events,
		}),
	);
	if (!updated) {
		throw new NodeOperationError(this.getNode(), 'Revolut did not return the updated webhook.');
	}
	return updated;
}

function saveWebhook(context: IHookFunctions, webhookUrl: string, webhook: StoredWebhook): void {
	const staticData = context.getWorkflowStaticData('node');
	const registry = readRegistry(staticData);
	registry[webhookUrl] = webhook;
	staticData[REGISTRY_KEY] = registry as unknown as IDataObject;
}

function readRegistry(staticData: IDataObject): Record<string, StoredWebhook> {
	const current = staticData[REGISTRY_KEY];
	if (!current || typeof current !== 'object' || Array.isArray(current)) return {};

	const registry: Record<string, StoredWebhook> = {};
	for (const [url, value] of Object.entries(current)) {
		const parsed = parseStored(value);
		if (parsed) registry[url] = parsed;
	}
	return registry;
}

function parseStored(value: unknown): StoredWebhook | undefined {
	const record = asRecord(value);
	const id = text(record.id);
	const signingSecret = text(record.signingSecret);
	const url = text(record.url);
	const events = stringList(record.events);
	if (!id || !signingSecret || !url) return undefined;
	return { id, signingSecret, url, events };
}

function parseWebhook(value: unknown): StoredWebhook | undefined {
	const record = asRecord(value);
	const id = text(record.id);
	const url = text(record.url);
	const signingSecret = text(record.signing_secret);
	const events = stringList(record.events);
	if (!id || !url || !signingSecret) return undefined;
	return { id, url, signingSecret, events };
}

function sameEvents(left: string[], right: string[]): boolean {
	if (left.length !== right.length) return false;
	const rightSet = new Set(right);
	return left.every((event) => rightSet.has(event));
}

function selectedEvents(context: IHookFunctions): string[] {
	const events = stringList(context.getNodeParameter('events', []));
	if (events.length === 0) {
		throw new NodeOperationError(context.getNode(), 'Select at least one event.');
	}
	return events;
}

function requirePublicWebhookUrl(context: IHookFunctions): string {
	const webhookUrl = context.getNodeWebhookUrl('default');
	if (!webhookUrl) {
		throw new NodeOperationError(
			context.getNode(),
			'n8n has no webhook URL for this node. Set a public HTTPS webhook URL, then activate the workflow.',
		);
	}

	let hostname = '';
	try {
		hostname = new URL(webhookUrl).hostname;
	} catch {
		throw new NodeOperationError(
			context.getNode(),
			'The webhook URL is not valid. Set a public HTTPS webhook URL, then activate the workflow.',
		);
	}

	if (!webhookUrl.startsWith('https://') || isBlockedHost(hostname)) {
		throw new NodeOperationError(
			context.getNode(),
			'Revolut only calls a public HTTPS webhook URL. Local addresses and raw IP addresses are rejected. Set the n8n webhook URL to a public HTTPS address, then activate the workflow again.',
		);
	}

	return webhookUrl;
}

function isBlockedHost(hostname: string): boolean {
	const host = hostname.toLowerCase().replace(/^\[|\]$/g, '');
	if (host === 'localhost' || host.endsWith('.local') || host.endsWith('.localhost')) return true;
	if (host === '0.0.0.0' || host === '::1') return true;
	if (host.includes(':')) return true;
	return /^\d{1,3}(\.\d{1,3}){3}$/.test(host);
}
