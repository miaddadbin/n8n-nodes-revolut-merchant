import type { IHttpRequestMethods, INodeProperties } from 'n8n-workflow';

const expressionsDocsUrl = 'https://docs.n8n.io/code/expressions/';

export function resourceIdParameter(options: {
	displayName: string;
	name: string;
	searchListMethod: string;
	placeholder: string;
	description: string;
	show: Record<string, string[]>;
	method: IHttpRequestMethods;
	url: string;
}): INodeProperties {
	return {
		displayName: options.displayName,
		name: options.name,
		type: 'resourceLocator',
		default: { mode: 'list', value: '' },
		required: true,
		description: options.description,
		displayOptions: { show: options.show },
		// RoutingNode evaluates an operation option with `$value` set to the
		// operation name, then evaluates every routing URL again with `$parameter`
		// cleared while it checks the base URL. The ID has to be read here, where
		// `$value` is the extracted locator value for both list and id modes.
		routing: {
			request: {
				method: options.method,
				url: options.url,
			},
		},
		modes: [
			{
				displayName: 'From List',
				name: 'list',
				type: 'list',
				placeholder: options.placeholder,
				typeOptions: {
					searchListMethod: options.searchListMethod,
					searchable: true,
				},
			},
			{
				displayName: 'By ID',
				name: 'id',
				type: 'string',
				placeholder: 'e.g. 6516e61c-d279-a454-a837-bc52ce55ed49',
				validation: [
					{
						type: 'regex',
						properties: {
							regex: '[\\s\\S]+',
							errorMessage: 'Enter an ID',
						},
					},
				],
			},
		],
	};
}

export const locatorHint = `Choose from the list, or specify an ID using an <a href="${expressionsDocsUrl}">expression</a>`;

export const metadataField: INodeProperties = {
	displayName: 'Metadata',
	name: 'metadata',
	type: 'fixedCollection',
	typeOptions: { multipleValues: true },
	default: {},
	placeholder: 'Add Entry',
	description: 'Key and value pairs stored with the resource',
	options: [
		{
			displayName: 'Entry',
			name: 'entry',
			values: [
				{
					displayName: 'Key',
					name: 'key',
					type: 'string',
					default: '',
					description: 'Metadata key',
				},
				{
					displayName: 'Value',
					name: 'value',
					type: 'string',
					default: '',
					description: 'Metadata value',
				},
			],
		},
	],
};

export const lineItemsField: INodeProperties = {
	displayName: 'Line Items',
	name: 'lineItems',
	type: 'json',
	default: '',
	description: 'JSON array of line items',
	placeholder: 'e.g. [{"name":"Example","quantity":1,"unit_price":1000,"total_amount":1000}]',
};

export const amountNotice =
	'Amount in minor currency units. For example, 7034 EUR is 70.34 EUR. Zero-decimal currencies such as JPY use that same integer.';
