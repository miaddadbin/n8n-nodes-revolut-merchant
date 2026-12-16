import type { INodeProperties } from 'n8n-workflow';

import {
	amountNotice,
	lineItemsField,
	locatorHint,
	metadataField,
	resourceIdParameter,
} from '../descriptions';
import {
	buildCaptureOrderBody,
	buildCreateOrderBody,
	buildRefundOrderBody,
	buildUpdateOrderBody,
} from '../orderRequest';
import { prepareOrderListRequest } from '../requestHelpers';
import { simplifyOrderResponse } from '../simplifyOrder';

const showOrder = { resource: ['order'] };

const captureModeOptions = [
	{
		name: 'Automatic',
		value: 'automatic',
		description: 'Capture the payment as soon as it is authorised',
	},
	{
		name: 'Manual',
		value: 'manual',
		description: 'Capture the payment in a later request',
	},
];

const authorisationTypeOptions = [
	{
		name: 'Final',
		value: 'final',
		description: 'Authorise the full amount in one step',
	},
	{
		name: 'Pre Authorisation',
		value: 'pre_authorisation',
		description: 'Authorise an amount that can be increased later',
	},
];

const challengeOptions = [
	{
		name: 'Automatic',
		value: 'automatic',
		description: 'Let Revolut decide when to challenge the payer',
	},
	{
		name: 'Forced',
		value: 'forced',
		description: 'Always challenge the payer',
	},
];

function customerFields(): INodeProperties[] {
	return [
		{
			displayName: 'Customer Date of Birth',
			name: 'customerDateOfBirth',
			type: 'string',
			default: '',
			placeholder: 'e.g. 1990-01-01',
			description: 'Customer date of birth in YYYY-MM-DD format',
		},
		{
			displayName: 'Customer Email',
			name: 'customerEmail',
			type: 'string',
			placeholder: 'name@email.com',
			default: '',
			description: 'Email stored on the order customer',
		},
		{
			displayName: 'Customer Full Name',
			name: 'customerFullName',
			type: 'string',
			default: '',
			description: 'Name stored on the order customer',
		},
		{
			displayName: 'Customer ID',
			name: 'customerId',
			type: 'string',
			default: '',
			placeholder: 'e.g. 467646d6-e452-4d1e-a401-703f09cd3818',
			description: 'Existing customer to attach to the order',
		},
		{
			displayName: 'Customer Phone',
			name: 'customerPhone',
			type: 'string',
			default: '',
			placeholder: 'e.g. +441234567890',
			description: 'Customer phone number in E.164 format',
		},
	];
}

function sharedOrderFields(includeLocation: boolean, includeAuthorisation: boolean): INodeProperties[] {
	const fields: INodeProperties[] = [
		{
			displayName: 'Cancel Authorised After',
			name: 'cancelAuthorisedAfter',
			type: 'string',
			default: '',
			placeholder: 'e.g. PT30M',
			description:
				'ISO 8601 duration before an authorised order is cancelled. Final authorisation allows up to 7 days. Pre-authorisation allows up to 30 days.',
		},
		{
			displayName: 'Capture Mode',
			name: 'captureMode',
			type: 'options',
			options: captureModeOptions,
			default: 'automatic',
			description: 'When Revolut captures the payment',
		},
		...customerFields(),
		{
			displayName: 'Description',
			name: 'description',
			type: 'string',
			default: '',
			description: 'Text shown to the customer for this order',
		},
		{
			displayName: 'Enforce Challenge',
			name: 'enforceChallenge',
			type: 'options',
			options: challengeOptions,
			default: 'automatic',
			description: 'Whether the payer is challenged during authentication',
		},
		{
			displayName: 'Expire Pending After',
			name: 'expirePendingAfter',
			type: 'string',
			default: '',
			placeholder: 'e.g. PT30M',
			description: 'ISO 8601 duration before a pending order expires',
		},
		lineItemsField,
		{
			displayName: 'Merchant Order Reference',
			name: 'merchantOrderReference',
			type: 'string',
			default: '',
			description: 'Your invoice or order reference, returned as merchant_order_ext_ref on webhooks',
		},
		metadataField,
		{
			displayName: 'Order Confirmation URL',
			name: 'orderConfirmationUrl',
			type: 'string',
			default: '',
			placeholder: 'e.g. https://example.com/orders/12345',
			description: 'URL of the order in your system',
		},
		{
			displayName: 'Redirect URL',
			name: 'redirectUrl',
			type: 'string',
			default: '',
			placeholder: 'e.g. https://example.com/checkout/complete',
			description: 'URL the customer returns to after payment',
		},
		{
			displayName: 'Settlement Currency',
			name: 'settlementCurrency',
			type: 'string',
			default: '',
			placeholder: 'e.g. EUR',
			description: 'ISO 4217 currency used for settlement',
		},
		{
			displayName: 'Statement Descriptor Suffix',
			name: 'statementDescriptorSuffix',
			type: 'string',
			default: '',
			description: 'Suffix appended to the statement descriptor',
		},
	];

	if (includeAuthorisation) {
		fields.push({
			displayName: 'Authorisation Type',
			name: 'authorisationType',
			type: 'options',
			options: authorisationTypeOptions,
			default: 'final',
			description: 'Final charges the amount once. Pre-authorisation can be increased later.',
		});
	}
	if (includeLocation) {
		fields.push({
			displayName: 'Location ID',
			name: 'locationId',
			type: 'string',
			default: '',
			description: 'Location that owns this order',
		});
	}

	return fields.sort((left, right) => left.displayName.localeCompare(right.displayName));
}

const orderListPagination = {
	type: 'generic' as const,
	properties: {
		continue:
			'={{ Array.isArray($response.body?.orders) && $response.body.orders.length === 500 && $response.body.orders[$response.body.orders.length - 1].created_at !== $request.qs?.from }}',
		request: {
			qs: {
				from: '={{ $response.body.orders[$response.body.orders.length - 1].created_at }}',
			},
		},
	},
};

export const orderDescription: INodeProperties[] = [
	{
		displayName: 'Operation',
		name: 'operation',
		type: 'options',
		noDataExpression: true,
		displayOptions: { show: showOrder },
		options: [
			{
				name: 'Cancel',
				value: 'cancel',
				action: 'Cancel an order',
				description: 'Cancel a pending or authorised order',
				routing: {
					request: {
						method: 'POST',
						url: '=/api/orders/{{ toPathSegment($parameter.orderId) }}/cancel',
					},
					output: { postReceive: [simplifyOrderResponse] },
				},
			},
			{
				name: 'Capture',
				value: 'capture',
				action: 'Capture an order',
				description: 'Capture an authorised order',
				routing: {
					request: {
						method: 'POST',
						url: '=/api/orders/{{ toPathSegment($parameter.orderId) }}/capture',
					},
					send: { preSend: [buildCaptureOrderBody] },
					output: { postReceive: [simplifyOrderResponse] },
				},
			},
			{
				name: 'Create',
				value: 'create',
				action: 'Create an order',
				description: 'Create a payment order',
				routing: {
					request: { method: 'POST', url: '/api/orders' },
					send: { preSend: [buildCreateOrderBody] },
					output: { postReceive: [simplifyOrderResponse] },
				},
			},
			{
				name: 'Get',
				value: 'get',
				action: 'Get an order',
				description: 'Get one order, including payments, fees, and card details',
				routing: {
					request: {
						method: 'GET',
						url: '=/api/orders/{{ toPathSegment($parameter.orderId) }}',
					},
					output: { postReceive: [simplifyOrderResponse] },
				},
			},
			{
				name: 'Get Many',
				value: 'getAll',
				action: 'Get many orders',
				description: 'Get many orders',
				routing: {
					request: { method: 'GET', url: '/api/orders' },
					send: { preSend: [prepareOrderListRequest] },
					output: {
						postReceive: [
							{ type: 'rootProperty', properties: { property: 'orders' } },
							simplifyOrderResponse,
						],
					},
				},
			},
			{
				name: 'Refund',
				value: 'refund',
				action: 'Refund an order',
				description: 'Refund a completed order',
				routing: {
					request: {
						method: 'POST',
						url: '=/api/orders/{{ toPathSegment($parameter.orderId) }}/refund',
					},
					send: { preSend: [buildRefundOrderBody] },
					output: { postReceive: [simplifyOrderResponse] },
				},
			},
			{
				name: 'Update',
				value: 'update',
				action: 'Update an order',
				description: 'Update an order',
				routing: {
					request: {
						method: 'PATCH',
						url: '=/api/orders/{{ toPathSegment($parameter.orderId) }}',
					},
					send: { preSend: [buildUpdateOrderBody] },
					output: { postReceive: [simplifyOrderResponse] },
				},
			},
		],
		default: 'get',
	},
	resourceIdParameter({
		displayName: 'Order ID',
		name: 'orderId',
		searchListMethod: 'searchOrders',
		placeholder: 'Select an order...',
		description: locatorHint,
		show: { resource: ['order'], operation: ['cancel', 'capture', 'get', 'refund', 'update'] },
	}),
	{
		displayName: 'Amount',
		name: 'amount',
		type: 'number',
		required: true,
		typeOptions: { minValue: 0, numberPrecision: 0 },
		default: 0,
		description: amountNotice,
		displayOptions: { show: { resource: ['order'], operation: ['create', 'refund'] } },
	},
	{
		displayName: 'Currency',
		name: 'currency',
		type: 'string',
		required: true,
		default: '',
		placeholder: 'e.g. EUR',
		description:
			'ISO 4217 currency code. A refund must use the currency of the original order.',
		displayOptions: { show: { resource: ['order'], operation: ['create', 'refund'] } },
	},
	{
		displayName: 'Return All',
		name: 'returnAll',
		type: 'boolean',
		default: false,
		description: 'Whether to return all results or only up to a given limit',
		displayOptions: { show: { resource: ['order'], operation: ['getAll'] } },
		routing: {
			send: { paginate: '={{ $value }}' },
			operations: { pagination: orderListPagination },
		},
	},
	{
		displayName: 'Limit',
		name: 'limit',
		type: 'number',
		typeOptions: { minValue: 1, maxValue: 500 },
		default: 50,
		description: 'Max number of results to return',
		displayOptions: { show: { resource: ['order'], operation: ['getAll'], returnAll: [false] } },
		routing: { send: { type: 'query', property: 'limit' }, output: { maxResults: '={{ $value }}' } },
	},
	{
		displayName: 'Simplify',
		name: 'simplify',
		type: 'boolean',
		default: true,
		description: 'Whether to return a simplified version of the response instead of the raw data',
		displayOptions: { show: showOrder },
	},
	{
		displayName: 'Filters',
		name: 'filters',
		type: 'collection',
		placeholder: 'Add Filter',
		default: {},
		displayOptions: { show: { resource: ['order'], operation: ['getAll'] } },
		options: [
			{
				displayName: 'Created From',
				name: 'createdFrom',
				type: 'dateTime',
				default: '',
				description: 'Return orders created at or after this time',
				routing: { request: { qs: { from: '={{ $value }}' } } },
			},
			{
				displayName: 'Created Until',
				name: 'createdUntil',
				type: 'dateTime',
				default: '',
				description: 'Return orders created at or before this time',
				routing: { request: { qs: { to: '={{ $value }}' } } },
			},
			{
				displayName: 'Customer ID',
				name: 'customerId',
				type: 'string',
				default: '',
				description: 'Return orders for this customer',
				routing: { request: { qs: { customer_id: '={{ $value }}' } } },
			},
			{
				displayName: 'Location ID',
				name: 'locationId',
				type: 'string',
				default: '',
				description: 'Return orders for this location',
				routing: { request: { qs: { location_id: '={{ $value }}' } } },
			},
			{
				displayName: 'Merchant Order Reference',
				name: 'merchantOrderReference',
				type: 'string',
				default: '',
				description: 'Return orders with this merchant order reference',
				routing: { request: { qs: { merchant_order_data_reference: '={{ $value }}' } } },
			},
			{
				displayName: 'State',
				name: 'state',
				type: 'multiOptions',
				default: [],
				description: 'Return orders in any of these states',
				options: [
					{ name: 'Authorised', value: 'authorised' },
					{ name: 'Cancelled', value: 'cancelled' },
					{ name: 'Completed', value: 'completed' },
					{ name: 'Failed', value: 'failed' },
					{ name: 'Pending', value: 'pending' },
					{ name: 'Processing', value: 'processing' },
				],
				routing: { request: { qs: { state: '={{ $value }}' } } },
			},
		],
	},
	{
		displayName: 'Additional Fields',
		name: 'additionalFields',
		type: 'collection',
		placeholder: 'Add Field',
		default: {},
		displayOptions: { show: { resource: ['order'], operation: ['create'] } },
		options: sharedOrderFields(true, true),
	},
	{
		displayName: 'Update Fields',
		name: 'updateFields',
		type: 'collection',
		placeholder: 'Add Field',
		default: {},
		displayOptions: { show: { resource: ['order'], operation: ['update'] } },
		options: [
			{
				displayName: 'Amount',
				name: 'amount',
				type: 'number',
				typeOptions: { minValue: 0, numberPrecision: 0 },
				default: 0,
				description: amountNotice,
			},
			{
				displayName: 'Currency',
				name: 'currency',
				type: 'string',
				default: '',
				placeholder: 'e.g. EUR',
				description: 'ISO 4217 currency code. Required when Amount is set.',
			},
			...sharedOrderFields(false, false),
		],
	},
	{
		displayName: 'Additional Fields',
		name: 'captureFields',
		type: 'collection',
		placeholder: 'Add Field',
		default: {},
		displayOptions: { show: { resource: ['order'], operation: ['capture'] } },
		options: [
			{
				displayName: 'Amount',
				name: 'amount',
				type: 'number',
				typeOptions: { minValue: 1, numberPrecision: 0 },
				default: 0,
				description:
					'Amount in minor currency units. Leave this unset to capture the full authorised amount.',
			},
			{
				...lineItemsField,
				description: 'JSON array of line items. These replace the line items already stored on the order.',
			},
		],
	},
	{
		displayName: 'Additional Fields',
		name: 'refundFields',
		type: 'collection',
		placeholder: 'Add Field',
		default: {},
		displayOptions: { show: { resource: ['order'], operation: ['refund'] } },
		options: [
			{
				displayName: 'Description',
				name: 'description',
				type: 'string',
				default: '',
				description: 'Text shown to the customer for this refund',
			},
			{
				displayName: 'Merchant Order Reference',
				name: 'merchantOrderReference',
				type: 'string',
				default: '',
				description: 'Your reference for the refund',
			},
			metadataField,
		],
	},
];
