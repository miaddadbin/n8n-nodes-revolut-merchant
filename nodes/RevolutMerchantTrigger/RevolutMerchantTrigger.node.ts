import type {
	IDataObject,
	INodeType,
	INodeTypeDescription,
	IWebhookFunctions,
	IWebhookResponseData,
} from 'n8n-workflow';
import { NodeConnectionTypes } from 'n8n-workflow';

import { webhookEventOptions } from '../shared/events';
import { checkExists, create, deleteWebhook, signingSecretForUrl } from './webhookLifecycle';
import { verifyRevolutWebhookSignature } from './webhookSignature';

export class RevolutMerchantTrigger implements INodeType {
	description: INodeTypeDescription = {
		displayName: 'Revolut Merchant Trigger',
		name: 'revolutMerchantTrigger',
		icon: { light: 'file:../../icons/revolut.svg', dark: 'file:../../icons/revolut.dark.svg' },
		group: ['trigger'],
		version: 1,
		subtitle: '={{$parameter["events"].join(", ")}}',
		description: 'Start a workflow from a signed Revolut Merchant webhook',
		defaults: {
			name: 'Revolut Merchant Trigger',
		},
		inputs: [],
		outputs: [NodeConnectionTypes.Main],
		credentials: [
			{
				name: 'revolutMerchantApi',
				required: true,
			},
		],
		webhooks: [
			{
				name: 'default',
				httpMethod: 'POST',
				responseMode: 'onReceived',
				path: 'webhook',
			},
		],
		properties: [
			{
				displayName:
					'Activate this workflow on a public HTTPS URL. Revolut rejects local addresses, and a merchant can register at most 10 webhooks. Test and production URLs are registered separately.',
				name: 'webhookNotice',
				type: 'notice',
				default: '',
			},
			{
				displayName: 'Events',
				name: 'events',
				type: 'multiOptions',
				required: true,
				default: ['ORDER_COMPLETED'],
				options: webhookEventOptions,
				description: 'Events that register this webhook and start the workflow',
			},
		],
	};

	webhookMethods = {
		default: {
			checkExists,
			create,
			delete: deleteWebhook,
		},
	};

	async webhook(this: IWebhookFunctions): Promise<IWebhookResponseData> {
		const response = this.getResponseObject();
		const reject = (statusCode: number, message: string): IWebhookResponseData => {
			response.status(statusCode).json({ message });
			return { noWebhookResponse: true };
		};

		const webhookUrl = this.getNodeWebhookUrl('default');
		const signingSecret = signingSecretForUrl(this.getWorkflowStaticData('node'), webhookUrl);
		if (!signingSecret) {
			return reject(
				401,
				'This webhook is not registered. Activate the workflow so n8n can register it with Revolut.',
			);
		}

		const headers = this.getHeaderData();
		const rawBodyBuffer = this.getRequestObject().rawBody;
		if (!rawBodyBuffer || rawBodyBuffer.length === 0) {
			return reject(400, 'The request has no raw body, so the signature cannot be checked.');
		}
		const rawBody = rawBodyBuffer.toString('utf8');
		const check = verifyRevolutWebhookSignature({
			signingSecret,
			timestampHeader: headerValue(headers, 'revolut-request-timestamp'),
			signatureHeader: headerValue(headers, 'revolut-signature'),
			rawBody,
		});
		if (!check.ok) return reject(401, check.reason);

		let body: IDataObject;
		try {
			const parsed = JSON.parse(rawBody) as unknown;
			if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
				return reject(400, 'The webhook body must be a JSON object.');
			}
			body = parsed as IDataObject;
		} catch {
			return reject(400, 'The webhook body is not JSON.');
		}

		const events = this.getNodeParameter('events', []) as string[];
		const eventName = typeof body.event === 'string' ? body.event : '';
		if (eventName && Array.isArray(events) && events.length > 0 && !events.includes(eventName)) {
			response.status(200).json({ received: true, ignored: true });
			return { noWebhookResponse: true };
		}

		return { workflowData: [[{ json: body }]] };
	}
}

function headerValue(headers: Record<string, unknown>, name: string): string {
	const value = headers[name] ?? headers[name.toLowerCase()];
	if (Array.isArray(value)) return value.map((part) => String(part)).join(',');
	return typeof value === 'string' ? value : '';
}
