import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import test from 'node:test';

const require = createRequire(import.meta.url);
const { NodeHelpers, Workflow, createEmptyRunExecutionData } = require('n8n-workflow');
const { RevolutMerchant } = require('../dist/nodes/RevolutMerchant/RevolutMerchant.node.js');
const { RevolutMerchantApi } = require('../dist/credentials/RevolutMerchantApi.credentials.js');
const {
	RevolutMerchantTrigger,
} = require('../dist/nodes/RevolutMerchantTrigger/RevolutMerchantTrigger.node.js');

const ORDER_ID = '6b255962-09e2-aae4-96d0-ac8faadc6c86';
const SANDBOX_BASE_URL = 'https://sandbox-merchant.revolut.com';

const nodeType = new RevolutMerchant();
const nodeTypes = {
	getByName: () => nodeType,
	getByNameAndVersion: () => nodeType,
	getKnownTypes: () => ({}),
};

/**
 * Resolves the declarative HTTP request the way RoutingNode does on n8n 2.39.7.
 *
 * The first pass evaluates routing with the real `$parameter` proxy. The second
 * pass is `resolveBaseUrl`: n8n re-evaluates every `routing.request` value with
 * `$parameter` and `$rawParameter` replaced by `{}` so it can tell a node-owned
 * base URL from a caller-supplied one. An ID read via `$parameter.orderId` on
 * the operation option is undefined in that pass, and `toPathSegment` throws
 * "Invalid identifier: a value is required". `$value` on the resource locator
 * is the extracted ID and survives the cleared parameter object.
 */
function resolveDeclarativeRequest(parameters, inputJson = { id: ORDER_ID }) {
	const node = {
		id: 'revolut-merchant',
		name: 'Revolut Merchant',
		type: 'n8n-nodes-revolut-merchant.revolutMerchant',
		typeVersion: 1,
		position: [0, 0],
		parameters: { ...parameters },
	};
	const workflow = new Workflow({
		id: 'routing-test',
		name: 'routing test',
		nodes: [node],
		connections: {},
		active: false,
		nodeTypes,
	});
	const liveNode = workflow.getNode(node.name);
	const connectionInputData = [{ json: inputJson }];
	const runExecutionData = createEmptyRunExecutionData();
	const executeData = {
		data: { main: [connectionInputData] },
		node: liveNode,
		source: null,
	};
	const credentials = {
		environment: 'sandbox',
		secretKey: 'sk_sandbox_example',
		apiVersion: '2026-10-06',
	};

	const evaluate = (value, additionalKeys) =>
		workflow.expression.getParameterValue(
			value,
			runExecutionData,
			0,
			0,
			liveNode.name,
			connectionInputData,
			'manual',
			additionalKeys,
			executeData,
			false,
		);

	const extractedValue = (property) => {
		const raw = liveNode.parameters[property.name];
		const resolved = evaluate(raw, {});
		if (
			property.type === 'resourceLocator' &&
			resolved &&
			typeof resolved === 'object' &&
			'value' in resolved
		) {
			return resolved.value;
		}
		return resolved;
	};

	const build = (parameterKeys) => {
		const request = {};
		const assign = (source) => {
			if (!source) return;
			for (const [key, value] of Object.entries(source)) {
				if (
					value &&
					typeof value === 'object' &&
					!Array.isArray(value) &&
					request[key] &&
					typeof request[key] === 'object' &&
					!Array.isArray(request[key])
				) {
					request[key] = { ...request[key], ...value };
				} else {
					request[key] = value;
				}
			}
		};

		const defaults = nodeType.description.requestDefaults ?? {};
		for (const key of Object.keys(defaults)) {
			request[key] = evaluate(defaults[key], parameterKeys);
		}

		const visit = (property, keys) => {
			if (
				!NodeHelpers.displayParameter(
					liveNode.parameters,
					property,
					liveNode,
					nodeType.description,
					liveNode.parameters,
				)
			) {
				return;
			}

			let parameterValue;
			if (Object.prototype.hasOwnProperty.call(property, 'type') && property.name) {
				parameterValue = extractedValue(property);
			}
			const expressionKeys = { ...keys, $value: parameterValue };

			if (property.routing?.request) {
				const resolvedRequest = {};
				for (const key of Object.keys(property.routing.request)) {
					resolvedRequest[key] = evaluate(property.routing.request[key], expressionKeys);
				}
				assign(resolvedRequest);
			}

			if (property.type !== 'options' || !Array.isArray(property.options)) return;

			const optionValue = liveNode.parameters[property.name];
			const selected = property.options.find((option) => option.value === optionValue);
			if (!selected) return;
			visit(selected, { ...keys, $value: optionValue, $version: liveNode.typeVersion });
		};

		for (const property of nodeType.description.properties) {
			const raw = liveNode.parameters[property.name];
			const resolved = evaluate(raw === undefined ? [] : raw, {});
			visit(property, { ...parameterKeys, $value: resolved });
		}

		return request;
	};

	const ownedKeys = {
		$credentials: credentials,
		$version: liveNode.typeVersion,
	};
	const firstPass = build(ownedKeys);
	// Same keys RoutingNode.resolveBaseUrl passes while it re-resolves routing.
	const baseUrlCheck = build({ ...ownedKeys, $parameter: {}, $rawParameter: {} });
	return { firstPass, baseUrlCheck };
}

function locator(mode, value) {
	return { __rl: true, mode, value };
}

const idOperations = [
	['order', 'cancel', 'POST', 'orderId', (id) => `/api/orders/${id}/cancel`],
	['order', 'capture', 'POST', 'orderId', (id) => `/api/orders/${id}/capture`],
	['order', 'get', 'GET', 'orderId', (id) => `/api/orders/${id}`],
	['order', 'refund', 'POST', 'orderId', (id) => `/api/orders/${id}/refund`],
	['order', 'update', 'PATCH', 'orderId', (id) => `/api/orders/${id}`],
	['customer', 'delete', 'DELETE', 'customerId', (id) => `/api/customers/${id}`],
	['customer', 'get', 'GET', 'customerId', (id) => `/api/customers/${id}`],
	['customer', 'update', 'PATCH', 'customerId', (id) => `/api/customers/${id}`],
	['webhook', 'delete', 'DELETE', 'webhookId', (id) => `/api/webhooks/${id}`],
	['webhook', 'get', 'GET', 'webhookId', (id) => `/api/webhooks/${id}`],
	[
		'webhook',
		'rotateSecret',
		'POST',
		'webhookId',
		(id) => `/api/webhooks/${id}/rotate-signing-secret`,
	],
	['webhook', 'update', 'PATCH', 'webhookId', (id) => `/api/webhooks/${id}`],
];

function assertRequest(request, method, url) {
	assert.equal(request.method, method);
	assert.equal(request.url, url);
	assert.equal(request.baseURL, SANDBOX_BASE_URL);
}

for (const [resource, operation, method, parameterName, pathFor] of idOperations) {
	for (const [mode, value, inputJson, label] of [
		['id', ORDER_ID, { id: ORDER_ID }, 'typed id'],
		['id', '={{ $json.id }}', { id: ORDER_ID }, 'expression'],
		['list', ORDER_ID, { id: ORDER_ID }, 'list mode'],
	]) {
		test(`${resource} ${operation} uses the ${label}`, () => {
			const { firstPass, baseUrlCheck } = resolveDeclarativeRequest(
				{
					resource,
					operation,
					[parameterName]: locator(mode, value),
				},
				inputJson,
			);
			const url = pathFor(encodeURIComponent(ORDER_ID));
			assertRequest(firstPass, method, url);
			assertRequest(baseUrlCheck, method, url);
		});
	}
}

test('order get encodes an id that contains reserved characters', () => {
	const rawId = 'a/b c';
	const { firstPass, baseUrlCheck } = resolveDeclarativeRequest(
		{
			resource: 'order',
			operation: 'get',
			orderId: locator('id', rawId),
		},
		{},
	);
	const url = `/api/orders/${encodeURIComponent(rawId)}`;
	assertRequest(firstPass, 'GET', url);
	assertRequest(baseUrlCheck, 'GET', url);
});

const collectionOperations = [
	['order', 'create', 'POST', '/api/orders'],
	['order', 'getAll', 'GET', '/api/orders'],
	['customer', 'create', 'POST', '/api/customers'],
	['customer', 'getAll', 'GET', '/api/customers'],
	['webhook', 'create', 'POST', '/api/webhooks'],
	['webhook', 'getAll', 'GET', '/api/webhooks'],
];

for (const [resource, operation, method, url] of collectionOperations) {
	test(`${resource} ${operation} keeps a url without an id`, () => {
		const parameters = { resource, operation };
		if (resource === 'customer' && operation === 'create') parameters.email = 'ada@example.com';
		if (resource === 'webhook' && operation === 'create') {
			parameters.url = 'https://example.com/revolut/webhook';
			parameters.events = ['ORDER_COMPLETED'];
		}
		const { firstPass, baseUrlCheck } = resolveDeclarativeRequest(parameters, {});
		assertRequest(firstPass, method, url);
		assertRequest(baseUrlCheck, method, url);
	});
}

test('example workflow reads the order id from the trigger item', () => {
	const example = JSON.parse(
		readFileSync(
			new URL('../examples/order-completed-get-order.workflow.json', import.meta.url),
			'utf8',
		),
	);
	const merchant = example.nodes.find((node) => node.name === 'Revolut Merchant');
	const { firstPass, baseUrlCheck } = resolveDeclarativeRequest(merchant.parameters, {
		order_id: ORDER_ID,
	});
	assertRequest(firstPass, 'GET', `/api/orders/${ORDER_ID}`);
	assertRequest(baseUrlCheck, 'GET', `/api/orders/${ORDER_ID}`);
});

test('credential test still calls the orders list', () => {
	const credential = new RevolutMerchantApi();
	assert.equal(credential.test.request.method, 'GET');
	assert.equal(credential.test.request.url, '/api/orders?limit=1');
});

test('trigger node still loads', () => {
	const trigger = new RevolutMerchantTrigger();
	assert.equal(trigger.description.name, 'revolutMerchantTrigger');
	assert.equal(typeof trigger.webhook, 'function');
});
