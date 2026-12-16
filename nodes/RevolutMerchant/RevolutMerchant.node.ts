import { NodeConnectionTypes, type INodeType, type INodeTypeDescription } from 'n8n-workflow';

import { searchCustomers, searchOrders, searchWebhooks } from './listSearch';
import { customerDescription } from './resources/customer';
import { orderDescription } from './resources/order';
import { webhookDescription } from './resources/webhook';

export class RevolutMerchant implements INodeType {
	description: INodeTypeDescription = {
		displayName: 'Revolut Merchant',
		name: 'revolutMerchant',
		icon: { light: 'file:../../icons/revolut.svg', dark: 'file:../../icons/revolut.dark.svg' },
		group: ['transform'],
		version: 1,
		subtitle: '={{ $parameter["operation"] + ": " + $parameter["resource"] }}',
		description: 'Create and manage Revolut Merchant orders, customers, and webhooks',
		defaults: {
			name: 'Revolut Merchant',
		},
		usableAsTool: true,
		inputs: [NodeConnectionTypes.Main],
		outputs: [NodeConnectionTypes.Main],
		credentials: [
			{
				name: 'revolutMerchantApi',
				required: true,
			},
		],
		requestDefaults: {
			baseURL:
				'={{$credentials.environment === "sandbox" ? "https://sandbox-merchant.revolut.com" : "https://merchant.revolut.com"}}',
			headers: {
				Accept: 'application/json',
				'Content-Type': 'application/json',
			},
		},
		properties: [
			{
				displayName: 'Resource',
				name: 'resource',
				type: 'options',
				noDataExpression: true,
				options: [
					{
						name: 'Customer',
						value: 'customer',
						description: 'Saved customer profiles',
					},
					{
						name: 'Order',
						value: 'order',
						description: 'Payment orders in the merchant account',
					},
					{
						name: 'Webhook',
						value: 'webhook',
						description: 'Endpoints that receive merchant events',
					},
				],
				default: 'order',
			},
			...orderDescription,
			...customerDescription,
			...webhookDescription,
		],
	};

	methods = {
		listSearch: {
			searchOrders,
			searchCustomers,
			searchWebhooks,
		},
	};
}
