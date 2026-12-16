import type { IDataObject, IExecuteSingleFunctions, IHttpRequestOptions, INode } from 'n8n-workflow';
import { NodeOperationError } from 'n8n-workflow';

import {
	metadataFrom,
	minorAmount,
	omitEmpty,
	parseLineItems,
	requireCurrency,
	text,
} from '../shared/http';

interface OrderFields extends Record<string, unknown> {
	description?: string;
	captureMode?: string;
	authorisationType?: string;
	settlementCurrency?: string;
	customerId?: string;
	customerEmail?: string;
	customerFullName?: string;
	customerPhone?: string;
	customerDateOfBirth?: string;
	merchantOrderReference?: string;
	orderConfirmationUrl?: string;
	redirectUrl?: string;
	cancelAuthorisedAfter?: string;
	expirePendingAfter?: string;
	locationId?: string;
	statementDescriptorSuffix?: string;
	enforceChallenge?: string;
	lineItems?: unknown;
	metadata?: unknown;
	amount?: number;
	currency?: string;
}

function fieldsOf(value: unknown): OrderFields {
	if (!value || typeof value !== 'object' || Array.isArray(value)) return {};
	return value as OrderFields;
}

function customerFrom(fields: OrderFields): IDataObject | undefined {
	const customer = omitEmpty({
		id: text(fields.customerId),
		email: text(fields.customerEmail),
		full_name: text(fields.customerFullName),
		phone: text(fields.customerPhone),
		date_of_birth: text(fields.customerDateOfBirth),
	});
	return Object.keys(customer).length > 0 ? customer : undefined;
}

function merchantOrderDataFrom(fields: OrderFields, includeConfirmationUrl: boolean): IDataObject | undefined {
	const merchantOrderData = omitEmpty({
		reference: text(fields.merchantOrderReference),
		...(includeConfirmationUrl
			? { order_confirmation_url: text(fields.orderConfirmationUrl) }
			: {}),
	});
	return Object.keys(merchantOrderData).length > 0 ? merchantOrderData : undefined;
}

function sharedOrderBody(fields: OrderFields, node: INode, includeConfirmationUrl: boolean): IDataObject {
	const lineItems = parseLineItems(fields.lineItems, node);
	return omitEmpty({
		description: text(fields.description),
		capture_mode: text(fields.captureMode),
		authorisation_type: text(fields.authorisationType),
		settlement_currency: text(fields.settlementCurrency)?.toUpperCase(),
		enforce_challenge: text(fields.enforceChallenge),
		cancel_authorised_after: text(fields.cancelAuthorisedAfter),
		expire_pending_after: text(fields.expirePendingAfter),
		location_id: text(fields.locationId),
		redirect_url: text(fields.redirectUrl),
		statement_descriptor_suffix: text(fields.statementDescriptorSuffix),
		customer: customerFrom(fields),
		merchant_order_data: merchantOrderDataFrom(fields, includeConfirmationUrl),
		metadata: metadataFrom(fields.metadata),
		line_items: lineItems,
	});
}

export async function buildCreateOrderBody(
	this: IExecuteSingleFunctions,
	requestOptions: IHttpRequestOptions,
): Promise<IHttpRequestOptions> {
	const node = this.getNode();
	const amount = minorAmount(this.getNodeParameter('amount'), node, 'Amount');
	const currency = requireCurrency(this.getNodeParameter('currency'), node);
	const fields = fieldsOf(this.getNodeParameter('additionalFields', {}));
	requestOptions.body = {
		amount,
		currency,
		...sharedOrderBody(fields, node, true),
	};
	return requestOptions;
}

export async function buildUpdateOrderBody(
	this: IExecuteSingleFunctions,
	requestOptions: IHttpRequestOptions,
): Promise<IHttpRequestOptions> {
	const node = this.getNode();
	const fields = fieldsOf(this.getNodeParameter('updateFields', {}));
	const body = sharedOrderBody(fields, node, true);

	if (typeof fields.amount === 'number') {
		body.amount = minorAmount(fields.amount, node, 'Amount');
	}
	if (text(fields.currency)) {
		body.currency = requireCurrency(fields.currency, node);
	}
	if (body.amount !== undefined && body.currency === undefined) {
		throw new NodeOperationError(node, 'Currency is required when Amount is set on an update.');
	}
	if (Object.keys(body).length === 0) {
		throw new NodeOperationError(node, 'Select at least one Update Field.');
	}

	requestOptions.body = body;
	return requestOptions;
}

export async function buildCaptureOrderBody(
	this: IExecuteSingleFunctions,
	requestOptions: IHttpRequestOptions,
): Promise<IHttpRequestOptions> {
	const node = this.getNode();
	const fields = fieldsOf(this.getNodeParameter('captureFields', {}));
	const body: IDataObject = {};
	if (typeof fields.amount === 'number') {
		const amount = minorAmount(fields.amount, node, 'Amount');
		if (amount <= 0) {
			throw new NodeOperationError(node, 'Capture Amount must be greater than 0.');
		}
		body.amount = amount;
	}
	const lineItems = parseLineItems(fields.lineItems, node);
	if (lineItems) body.line_items = lineItems;
	if (Object.keys(body).length > 0) requestOptions.body = body;
	return requestOptions;
}

export async function buildRefundOrderBody(
	this: IExecuteSingleFunctions,
	requestOptions: IHttpRequestOptions,
): Promise<IHttpRequestOptions> {
	const node = this.getNode();
	const amount = minorAmount(this.getNodeParameter('amount'), node, 'Amount');
	if (amount <= 0) {
		throw new NodeOperationError(node, 'Refund Amount must be greater than 0.');
	}
	const currency = requireCurrency(this.getNodeParameter('currency'), node);
	const fields = fieldsOf(this.getNodeParameter('refundFields', {}));
	requestOptions.body = omitEmpty({
		amount,
		currency,
		description: text(fields.description),
		merchant_order_data: merchantOrderDataFrom(fields, false),
		metadata: metadataFrom(fields.metadata),
	});
	return requestOptions;
}
