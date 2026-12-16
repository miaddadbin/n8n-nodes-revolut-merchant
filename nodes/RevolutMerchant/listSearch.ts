import { NodeApiError, type ILoadOptionsFunctions, type INodeListSearchResult, type JsonObject } from 'n8n-workflow';

import { asRecord, isNotFoundError, revolutApiRequest, text } from '../shared/http';

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function searchOrders(
	this: ILoadOptionsFunctions,
	filter?: string,
): Promise<INodeListSearchResult> {
	return await searchRecords.call(this, filter, {
		listPath: '/api/orders',
		listKey: 'orders',
		itemPath: '/api/orders',
		label: orderLabel,
	});
}

export async function searchCustomers(
	this: ILoadOptionsFunctions,
	filter?: string,
): Promise<INodeListSearchResult> {
	return await searchRecords.call(this, filter, {
		listPath: '/api/customers',
		listKey: 'customers',
		itemPath: '/api/customers',
		label: customerLabel,
	});
}

export async function searchWebhooks(
	this: ILoadOptionsFunctions,
	filter?: string,
): Promise<INodeListSearchResult> {
	return await searchRecords.call(this, filter, {
		listPath: '/api/webhooks',
		listKey: 'webhooks',
		itemPath: '/api/webhooks',
		label: webhookLabel,
	});
}

async function searchRecords(
	this: ILoadOptionsFunctions,
	filter: string | undefined,
	options: {
		listPath: string;
		listKey: string;
		itemPath: string;
		label: (record: Record<string, unknown>) => string;
	},
): Promise<INodeListSearchResult> {
	const query = (filter ?? '').trim();
	if (UUID_PATTERN.test(query)) {
		try {
			const record = asRecord(
				await revolutApiRequest.call(this, 'GET', `${options.itemPath}/${encodeURIComponent(query)}`),
			);
			const item = toListItem(record, options.label);
			if (item) return { results: [item] };
		} catch (error) {
			if (!isNotFoundError(error)) {
				throw new NodeApiError(this.getNode(), error as JsonObject);
			}
		}
	}

	const response = asRecord(
		await revolutApiRequest.call(this, 'GET', options.listPath, undefined, { limit: 100 }),
	);
	const listed = response[options.listKey];
	const records: unknown[] = Array.isArray(listed) ? listed : [];
	const needle = query.toLowerCase();
	const results = records
		.map((record) => toListItem(asRecord(record), options.label))
		.filter((item): item is { name: string; value: string } => item !== undefined)
		.filter((item) => {
			if (!needle) return true;
			return item.name.toLowerCase().includes(needle) || item.value.toLowerCase().includes(needle);
		});

	return { results };
}

function toListItem(
	record: Record<string, unknown>,
	label: (record: Record<string, unknown>) => string,
): { name: string; value: string } | undefined {
	const id = text(record.id);
	if (!id) return undefined;
	return { name: label(record), value: id };
}

function orderLabel(order: Record<string, unknown>): string {
	const merchantOrder = asRecord(order.merchant_order_data);
	const extra = text(merchantOrder.reference) ?? text(order.description) ?? text(order.id) ?? '';
	const money = [order.amount, order.currency]
		.filter((part) => part !== undefined && part !== '')
		.join(' ');
	return [text(order.state) ?? 'order', money, extra].filter(Boolean).join(' | ');
}

function customerLabel(customer: Record<string, unknown>): string {
	return text(customer.full_name) ?? text(customer.email) ?? text(customer.id) ?? 'customer';
}

function webhookLabel(webhook: Record<string, unknown>): string {
	return text(webhook.url) ?? text(webhook.id) ?? 'webhook';
}
