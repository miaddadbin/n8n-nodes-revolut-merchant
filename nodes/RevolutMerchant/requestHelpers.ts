import type { IExecuteSingleFunctions, IHttpRequestOptions, INodeExecutionData } from 'n8n-workflow';
import { NodeOperationError } from 'n8n-workflow';

import { CUSTOMER_PAGE_SIZE, ORDER_PAGE_SIZE } from '../shared/constants';
import { assertCustomersAndWebhooksVersion, omitEmpty, text } from '../shared/http';

export async function prepareOrderListRequest(
	this: IExecuteSingleFunctions,
	requestOptions: IHttpRequestOptions,
): Promise<IHttpRequestOptions> {
	const returnAll = this.getNodeParameter('returnAll', false) === true;
	requestOptions.arrayFormat = 'repeat';
	requestOptions.qs = { ...(requestOptions.qs ?? {}) };
	if (returnAll) requestOptions.qs.limit = ORDER_PAGE_SIZE;
	return requestOptions;
}

export async function prepareCustomerRequest(
	this: IExecuteSingleFunctions,
	requestOptions: IHttpRequestOptions,
): Promise<IHttpRequestOptions> {
	await assertCustomersAndWebhooksVersion.call(this, 'Customers');
	return requestOptions;
}

export async function prepareCustomerListRequest(
	this: IExecuteSingleFunctions,
	requestOptions: IHttpRequestOptions,
): Promise<IHttpRequestOptions> {
	await assertCustomersAndWebhooksVersion.call(this, 'Customers');
	const returnAll = this.getNodeParameter('returnAll', false) === true;
	requestOptions.qs = { ...(requestOptions.qs ?? {}) };
	if (returnAll) requestOptions.qs.limit = CUSTOMER_PAGE_SIZE;
	return requestOptions;
}

export async function buildCreateCustomerBody(
	this: IExecuteSingleFunctions,
	requestOptions: IHttpRequestOptions,
): Promise<IHttpRequestOptions> {
	await assertCustomersAndWebhooksVersion.call(this, 'Customers');
	const fields = collection(this.getNodeParameter('additionalFields', {}));
	requestOptions.body = omitEmpty({
		email: text(this.getNodeParameter('email')),
		full_name: text(fields.fullName),
		phone: text(fields.phone),
		date_of_birth: text(fields.dateOfBirth),
	});
	return requestOptions;
}

export async function buildUpdateCustomerBody(
	this: IExecuteSingleFunctions,
	requestOptions: IHttpRequestOptions,
): Promise<IHttpRequestOptions> {
	await assertCustomersAndWebhooksVersion.call(this, 'Customers');
	const fields = collection(this.getNodeParameter('updateFields', {}));
	const body = omitEmpty({
		email: text(fields.email),
		full_name: text(fields.fullName),
		phone: text(fields.phone),
		date_of_birth: text(fields.dateOfBirth),
	});
	if (Object.keys(body).length === 0) {
		throw new NodeOperationError(this.getNode(), 'Select at least one Update Field.');
	}
	requestOptions.body = body;
	return requestOptions;
}

export async function prepareWebhookRequest(
	this: IExecuteSingleFunctions,
	requestOptions: IHttpRequestOptions,
): Promise<IHttpRequestOptions> {
	await assertCustomersAndWebhooksVersion.call(this, 'Webhooks');
	return requestOptions;
}

export async function buildUpdateWebhookBody(
	this: IExecuteSingleFunctions,
	requestOptions: IHttpRequestOptions,
): Promise<IHttpRequestOptions> {
	await assertCustomersAndWebhooksVersion.call(this, 'Webhooks');
	const fields = collection(this.getNodeParameter('updateFields', {}));
	const events = Array.isArray(fields.events)
		? fields.events.filter((event): event is string => typeof event === 'string' && event !== '')
		: [];
	const body = omitEmpty({
		url: text(fields.url),
		events: events.length > 0 ? events : undefined,
	});
	if (Object.keys(body).length === 0) {
		throw new NodeOperationError(this.getNode(), 'Select at least one Update Field.');
	}
	requestOptions.body = body;
	return requestOptions;
}

export async function buildRotateSecretBody(
	this: IExecuteSingleFunctions,
	requestOptions: IHttpRequestOptions,
): Promise<IHttpRequestOptions> {
	await assertCustomersAndWebhooksVersion.call(this, 'Webhooks');
	const expirationPeriod = text(this.getNodeParameter('expirationPeriod', ''));
	if (expirationPeriod) {
		if (!expirationPeriod.startsWith('P')) {
			throw new NodeOperationError(
				this.getNode(),
				'Expiration Period must be an ISO 8601 duration, for example PT5H30M, and at most 7 days.',
			);
		}
		requestOptions.body = { expiration_period: expirationPeriod };
	}
	return requestOptions;
}

export async function returnDeleted(
	this: IExecuteSingleFunctions,
	items: INodeExecutionData[],
): Promise<INodeExecutionData[]> {
	return [{ json: { deleted: true }, pairedItem: items[0]?.pairedItem }];
}

function collection(value: unknown): Record<string, unknown> {
	if (!value || typeof value !== 'object' || Array.isArray(value)) return {};
	return value as Record<string, unknown>;
}
