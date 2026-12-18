import type { IHttpRequestMethods, INodeProperties } from 'n8n-workflow';

import { locatorHint, resourceIdParameter } from '../descriptions';
import {
	buildCreateCustomerBody,
	buildUpdateCustomerBody,
	prepareCustomerListRequest,
	prepareCustomerRequest,
	returnDeleted,
} from '../requestHelpers';

const showCustomer = { resource: ['customer'] };

function customerIdParameter(
	operation: string,
	method: IHttpRequestMethods,
	url: string,
): INodeProperties {
	return resourceIdParameter({
		displayName: 'Customer ID',
		name: 'customerId',
		searchListMethod: 'searchCustomers',
		placeholder: 'Select a customer...',
		description: locatorHint,
		show: { resource: ['customer'], operation: [operation] },
		method,
		url,
	});
}

const customerListPagination = {
	type: 'generic' as const,
	properties: {
		continue: '={{ !!$response.body?.next_page_token }}',
		request: {
			qs: {
				page_token: '={{ $response.body.next_page_token }}',
			},
		},
	},
};

export const customerDescription: INodeProperties[] = [
	{
		displayName: 'Operation',
		name: 'operation',
		type: 'options',
		noDataExpression: true,
		displayOptions: { show: showCustomer },
		options: [
			{
				name: 'Create',
				value: 'create',
				action: 'Create a customer',
				description: 'Create a customer profile',
				routing: {
					request: { method: 'POST', url: '/api/customers' },
					send: { preSend: [buildCreateCustomerBody] },
				},
			},
			{
				name: 'Delete',
				value: 'delete',
				action: 'Delete a customer',
				description: 'Delete a customer profile',
				routing: {
					send: { preSend: [prepareCustomerRequest] },
					output: { postReceive: [returnDeleted] },
				},
			},
			{
				name: 'Get',
				value: 'get',
				action: 'Get a customer',
				description: 'Get a customer profile',
				routing: {
					send: { preSend: [prepareCustomerRequest] },
				},
			},
			{
				name: 'Get Many',
				value: 'getAll',
				action: 'Get many customers',
				description: 'Get many customers',
				routing: {
					request: { method: 'GET', url: '/api/customers' },
					send: { preSend: [prepareCustomerListRequest] },
					output: {
						postReceive: [{ type: 'rootProperty', properties: { property: 'customers' } }],
					},
				},
			},
			{
				name: 'Update',
				value: 'update',
				action: 'Update a customer',
				description: 'Update a customer profile',
				routing: {
					send: { preSend: [buildUpdateCustomerBody] },
				},
			},
		],
		default: 'get',
	},
	customerIdParameter('delete', 'DELETE', '=/api/customers/{{ toPathSegment($value) }}'),
	customerIdParameter('get', 'GET', '=/api/customers/{{ toPathSegment($value) }}'),
	customerIdParameter('update', 'PATCH', '=/api/customers/{{ toPathSegment($value) }}'),
	{
		displayName: 'Email',
		name: 'email',
		type: 'string',
		placeholder: 'name@email.com',
		required: true,
		default: '',
		description: 'Customer email address. Revolut does not deduplicate customers by email.',
		displayOptions: { show: { resource: ['customer'], operation: ['create'] } },
	},
	{
		displayName: 'Return All',
		name: 'returnAll',
		type: 'boolean',
		default: false,
		description: 'Whether to return all results or only up to a given limit',
		displayOptions: { show: { resource: ['customer'], operation: ['getAll'] } },
		routing: {
			send: { paginate: '={{ $value }}' },
			operations: { pagination: customerListPagination },
		},
	},
	{
		displayName: 'Limit',
		name: 'limit',
		type: 'number',
		typeOptions: { minValue: 1, maxValue: 500 },
		default: 50,
		description: 'Max number of results to return',
		displayOptions: {
			show: { resource: ['customer'], operation: ['getAll'], returnAll: [false] },
		},
		routing: {
			send: { type: 'query', property: 'limit' },
			output: { maxResults: '={{ $value }}' },
		},
	},
	{
		displayName: 'Filters',
		name: 'filters',
		type: 'collection',
		placeholder: 'Add Filter',
		default: {},
		displayOptions: { show: { resource: ['customer'], operation: ['getAll'] } },
		options: [
			{
				displayName: 'Created From',
				name: 'createdFrom',
				type: 'dateTime',
				default: '',
				description: 'Return customers created at or after this time',
				routing: { request: { qs: { from: '={{ $value }}' } } },
			},
			{
				displayName: 'Created Until',
				name: 'createdUntil',
				type: 'dateTime',
				default: '',
				description: 'Return customers created at or before this time',
				routing: { request: { qs: { to: '={{ $value }}' } } },
			},
		],
	},
	{
		displayName: 'Additional Fields',
		name: 'additionalFields',
		type: 'collection',
		placeholder: 'Add Field',
		default: {},
		displayOptions: { show: { resource: ['customer'], operation: ['create'] } },
		options: [
			{
				displayName: 'Date of Birth',
				name: 'dateOfBirth',
				type: 'string',
				default: '',
				placeholder: 'e.g. 1990-01-01',
				description: 'Date of birth in YYYY-MM-DD format',
			},
			{
				displayName: 'Full Name',
				name: 'fullName',
				type: 'string',
				default: '',
				description: 'Customer full name',
			},
			{
				displayName: 'Phone',
				name: 'phone',
				type: 'string',
				default: '',
				placeholder: 'e.g. +441234567890',
				description: 'Phone number in E.164 format',
			},
		],
	},
	{
		displayName: 'Update Fields',
		name: 'updateFields',
		type: 'collection',
		placeholder: 'Add Field',
		default: {},
		displayOptions: { show: { resource: ['customer'], operation: ['update'] } },
		options: [
			{
				displayName: 'Date of Birth',
				name: 'dateOfBirth',
				type: 'string',
				default: '',
				placeholder: 'e.g. 1990-01-01',
				description: 'Date of birth in YYYY-MM-DD format',
			},
			{
				displayName: 'Email',
				name: 'email',
				type: 'string',
				placeholder: 'name@email.com',
				default: '',
				description: 'Replacement email address',
			},
			{
				displayName: 'Full Name',
				name: 'fullName',
				type: 'string',
				default: '',
				description: 'Replacement full name',
			},
			{
				displayName: 'Phone',
				name: 'phone',
				type: 'string',
				default: '',
				placeholder: 'e.g. +441234567890',
				description: 'Replacement phone number in E.164 format',
			},
		],
	},
];
