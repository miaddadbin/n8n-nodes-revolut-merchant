import type {
	IAuthenticate,
	ICredentialTestRequest,
	ICredentialType,
	Icon,
	INodeProperties,
} from 'n8n-workflow';

import { API_VERSIONS, baseUrlFor, DEFAULT_API_VERSION } from '../nodes/shared/constants';

export class RevolutMerchantApi implements ICredentialType {
	name = 'revolutMerchantApi';

	displayName = 'Revolut Merchant API';

	icon: Icon = { light: 'file:../icons/revolut.svg', dark: 'file:../icons/revolut.dark.svg' };

	documentationUrl = 'https://github.com/miad-dadbin/n8n-nodes-revolut-merchant#credentials';

	properties: INodeProperties[] = [
		{
			displayName: 'Environment',
			name: 'environment',
			type: 'options',
			options: [
				{
					name: 'Production',
					value: 'production',
					description: 'Live payments on merchant.revolut.com',
				},
				{
					name: 'Sandbox',
					value: 'sandbox',
					description: 'Test payments on sandbox-merchant.revolut.com',
				},
			],
			default: 'production',
		},
		{
			displayName: 'Secret API Key',
			name: 'secretKey',
			type: 'string',
			typeOptions: { password: true },
			default: '',
			description:
				'Secret key from Revolut Business. It starts with sk_.',
		},
		{
			displayName: 'API Version',
			name: 'apiVersion',
			type: 'options',
			options: API_VERSIONS.map((version) => ({
				name: version,
				value: version,
			})),
			default: DEFAULT_API_VERSION,
			description:
				'Revolut-Api-Version header. Customers and webhooks need 2024-09-01 or later.',
		},
	];

	authenticate: IAuthenticate = async (credentials, requestOptions) => {
		const secretKey = String(credentials.secretKey ?? '').trim();
		if (!secretKey.startsWith('sk_')) {
			throw new Error(
				'The Secret API Key must start with sk_. Copy the secret key in Revolut Business under Merchant API. The public key cannot call this API.',
			);
		}

		const baseURL = baseUrlFor(credentials.environment);
		const apiVersion = String(credentials.apiVersion ?? DEFAULT_API_VERSION);
		const headers = { ...(requestOptions.headers ?? {}) };
		headers.Authorization = `Bearer ${secretKey}`;
		headers['Revolut-Api-Version'] = apiVersion;
		headers.Accept = headers.Accept ?? 'application/json';

		let url = requestOptions.url ?? '';
		if (url.startsWith('/')) {
			url = `${baseURL}${url}`;
		}

		return {
			...requestOptions,
			baseURL,
			url,
			headers,
			json: requestOptions.json ?? true,
		};
	};

	test: ICredentialTestRequest = {
		request: {
			baseURL:
				'={{$credentials.environment === "sandbox" ? "https://sandbox-merchant.revolut.com" : "https://merchant.revolut.com"}}',
			url: '/api/orders?limit=1',
			method: 'GET',
		},
	};
}
