import type { IHttpRequestMethods, INodeProperties } from 'n8n-workflow';

import { webhookEventOptions } from '../../shared/events';
import { locatorHint, resourceIdParameter } from '../descriptions';
import {
	buildRotateSecretBody,
	buildUpdateWebhookBody,
	prepareWebhookRequest,
	returnDeleted,
} from '../requestHelpers';

const showWebhook = { resource: ['webhook'] };

function webhookIdParameter(
	operation: string,
	method: IHttpRequestMethods,
	url: string,
): INodeProperties {
	return resourceIdParameter({
		displayName: 'Webhook ID',
		name: 'webhookId',
		searchListMethod: 'searchWebhooks',
		placeholder: 'Select a webhook...',
		description: locatorHint,
		show: { resource: ['webhook'], operation: [operation] },
		method,
		url,
	});
}

export const webhookDescription: INodeProperties[] = [
	{
		displayName:
			'A merchant can register at most 10 webhooks. Responses include the signing secret, so treat them like a password.',
		name: 'webhookNotice',
		type: 'notice',
		default: '',
		displayOptions: { show: showWebhook },
	},
	{
		displayName: 'Operation',
		name: 'operation',
		type: 'options',
		noDataExpression: true,
		displayOptions: { show: showWebhook },
		options: [
			{
				name: 'Create',
				value: 'create',
				action: 'Create a webhook',
				description: 'Register a webhook URL',
				routing: {
					request: { method: 'POST', url: '/api/webhooks' },
					send: { preSend: [prepareWebhookRequest] },
				},
			},
			{
				name: 'Delete',
				value: 'delete',
				action: 'Delete a webhook',
				description: 'Delete a webhook',
				routing: {
					send: { preSend: [prepareWebhookRequest] },
					output: { postReceive: [returnDeleted] },
				},
			},
			{
				name: 'Get',
				value: 'get',
				action: 'Get a webhook',
				description: 'Get a webhook, including its signing secret',
				routing: {
					send: { preSend: [prepareWebhookRequest] },
				},
			},
			{
				name: 'Get Many',
				value: 'getAll',
				action: 'Get many webhooks',
				description: 'Get many webhooks',
				routing: {
					request: { method: 'GET', url: '/api/webhooks' },
					send: { preSend: [prepareWebhookRequest] },
					output: {
						postReceive: [{ type: 'rootProperty', properties: { property: 'webhooks' } }],
					},
				},
			},
			{
				name: 'Rotate Signing Secret',
				value: 'rotateSecret',
				action: 'Rotate a signing secret',
				description: 'Rotate the signing secret for a webhook',
				routing: {
					send: { preSend: [buildRotateSecretBody] },
				},
			},
			{
				name: 'Update',
				value: 'update',
				action: 'Update a webhook',
				description: 'Update a webhook URL or its events',
				routing: {
					send: { preSend: [buildUpdateWebhookBody] },
				},
			},
		],
		default: 'get',
	},
	webhookIdParameter('delete', 'DELETE', '=/api/webhooks/{{ toPathSegment($value) }}'),
	webhookIdParameter('get', 'GET', '=/api/webhooks/{{ toPathSegment($value) }}'),
	webhookIdParameter(
		'rotateSecret',
		'POST',
		'=/api/webhooks/{{ toPathSegment($value) }}/rotate-signing-secret',
	),
	webhookIdParameter('update', 'PATCH', '=/api/webhooks/{{ toPathSegment($value) }}'),
	{
		displayName: 'URL',
		name: 'url',
		type: 'string',
		required: true,
		default: '',
		placeholder: 'e.g. https://example.com/revolut/webhook',
		description: 'Public HTTP or HTTPS URL that receives Revolut events',
		displayOptions: { show: { resource: ['webhook'], operation: ['create'] } },
		routing: { send: { type: 'body', property: 'url' } },
	},
	{
		displayName: 'Events',
		name: 'events',
		type: 'multiOptions',
		required: true,
		default: ['ORDER_COMPLETED'],
		options: webhookEventOptions,
		description: 'Events Revolut sends to this URL',
		displayOptions: { show: { resource: ['webhook'], operation: ['create'] } },
		routing: { send: { type: 'body', property: 'events' } },
	},
	{
		displayName: 'Return All',
		name: 'returnAll',
		type: 'boolean',
		default: false,
		description: 'Whether to return all results or only up to a given limit',
		displayOptions: { show: { resource: ['webhook'], operation: ['getAll'] } },
	},
	{
		displayName: 'Limit',
		name: 'limit',
		type: 'number',
		typeOptions: { minValue: 1, maxValue: 10 },
		default: 50,
		description: 'Max number of results to return',
		displayOptions: {
			show: { resource: ['webhook'], operation: ['getAll'], returnAll: [false] },
		},
		routing: { output: { maxResults: '={{ $value }}' } },
	},
	{
		displayName: 'Expiration Period',
		name: 'expirationPeriod',
		type: 'string',
		default: '',
		placeholder: 'e.g. PT5H30M',
		description:
			'How long the previous signing secret stays valid, as an ISO 8601 duration. The maximum is 7 days. Leave this empty to expire the previous secret immediately.',
		displayOptions: { show: { resource: ['webhook'], operation: ['rotateSecret'] } },
	},
	{
		displayName: 'Update Fields',
		name: 'updateFields',
		type: 'collection',
		placeholder: 'Add Field',
		default: {},
		displayOptions: { show: { resource: ['webhook'], operation: ['update'] } },
		options: [
			{
				displayName: 'Events',
				name: 'events',
				type: 'multiOptions',
				default: [],
				options: webhookEventOptions,
				description: 'Replacement list of events',
			},
			{
				displayName: 'URL',
				name: 'url',
				type: 'string',
				default: '',
				placeholder: 'e.g. https://example.com/revolut/webhook',
				description: 'Replacement public URL',
			},
		],
	},
];
