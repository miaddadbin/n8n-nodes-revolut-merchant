import type { IDataObject, IExecuteSingleFunctions, INodeExecutionData } from 'n8n-workflow';

import { asRecord, text } from '../shared/http';

interface Fee {
	amount?: number;
	currency?: string;
}

interface PaymentMethod {
	type?: string;
	card_brand?: string;
	card_last_four?: string;
	card_country_code?: string;
}

interface Payment {
	id?: string;
	state?: string;
	currency?: string;
	settled_amount?: number;
	settled_currency?: string;
	risk_level?: string;
	fees?: Fee[];
	payment_method?: PaymentMethod;
	payer?: { email?: string; phone?: string };
}

interface Order {
	id?: string;
	token?: string;
	type?: string;
	state?: string;
	created_at?: string;
	updated_at?: string;
	description?: string;
	amount?: number;
	currency?: string;
	outstanding_amount?: number;
	refunded_amount?: number;
	settled_amount?: number;
	settled_currency?: string;
	checkout_url?: string;
	customer?: { id?: string; full_name?: string; email?: string; phone?: string };
	merchant_order_data?: { reference?: string };
	payments?: Payment[];
}

const PREFERRED_PAYMENT_STATES = [
	'completed',
	'captured',
	'authorised',
	'authorisation_passed',
	'completing',
];

function pickPayment(payments: Payment[]): Payment | undefined {
	for (const state of PREFERRED_PAYMENT_STATES) {
		const match = payments.find((payment) => payment.state === state);
		if (match) return match;
	}
	return payments.length > 0 ? payments[payments.length - 1] : undefined;
}

function sumFees(fees: Fee[] | undefined): { amount: number | null; currency: string | null } {
	if (!fees || fees.length === 0) return { amount: null, currency: null };

	const currencies = new Set(
		fees.map((fee) => fee.currency).filter((currency): currency is string => Boolean(currency)),
	);
	if (currencies.size !== 1) return { amount: null, currency: null };

	const amount = fees.reduce((total, fee) => {
		return total + (typeof fee.amount === 'number' ? fee.amount : 0);
	}, 0);
	return { amount, currency: [...currencies][0] ?? null };
}

/**
 * Flat order fields for a payment notification.
 * Amounts stay in minor currency units. List responses omit payments, so card, fee, and risk are null until Get.
 */
export function simplifyOrder(value: unknown): IDataObject {
	const order = asRecord(value) as Order;
	const payments = Array.isArray(order.payments) ? order.payments : [];
	const payment = pickPayment(payments);
	const method = payment?.payment_method;
	const fees = sumFees(payment?.fees);
	const customer = order.customer;

	let net: number | null = null;
	let netCurrency: string | null = null;
	if (typeof payment?.settled_amount === 'number') {
		net = payment.settled_amount;
		netCurrency = payment.settled_currency ?? payment.currency ?? null;
	} else if (typeof order.settled_amount === 'number') {
		net = order.settled_amount;
		netCurrency = order.settled_currency ?? order.currency ?? null;
	} else if (typeof order.amount === 'number') {
		net = fees.amount !== null && fees.currency === order.currency ? order.amount - fees.amount : order.amount;
		netCurrency = order.currency ?? null;
	}

	const id = text(order.id) ?? null;

	return {
		id,
		orderId: id,
		token: text(order.token) ?? null,
		type: text(order.type) ?? null,
		state: text(order.state) ?? null,
		createdAt: text(order.created_at) ?? null,
		updatedAt: text(order.updated_at) ?? null,
		description: text(order.description) ?? null,
		amount: typeof order.amount === 'number' ? order.amount : null,
		currency: text(order.currency) ?? null,
		outstandingAmount: typeof order.outstanding_amount === 'number' ? order.outstanding_amount : null,
		refundedAmount: typeof order.refunded_amount === 'number' ? order.refunded_amount : null,
		settledAmount: typeof order.settled_amount === 'number' ? order.settled_amount : null,
		settledCurrency: text(order.settled_currency) ?? null,
		checkoutUrl: text(order.checkout_url) ?? null,
		customerId: text(customer?.id) ?? null,
		customerName: text(customer?.full_name) ?? null,
		email: text(customer?.email) ?? text(payment?.payer?.email) ?? null,
		phone: text(customer?.phone) ?? text(payment?.payer?.phone) ?? null,
		merchantOrderExtRef: text(order.merchant_order_data?.reference) ?? null,
		paymentId: text(payment?.id) ?? null,
		paymentState: text(payment?.state) ?? null,
		paymentMethod: text(method?.type) ?? null,
		cardBrand: text(method?.card_brand) ?? null,
		cardLast4: text(method?.card_last_four) ?? null,
		cardCountry: text(method?.card_country_code) ?? null,
		riskLevel: text(payment?.risk_level) ?? null,
		fee: fees.amount,
		feeCurrency: fees.currency,
		net,
		netCurrency,
	};
}

export async function simplifyOrderResponse(
	this: IExecuteSingleFunctions,
	items: INodeExecutionData[],
): Promise<INodeExecutionData[]> {
	const simplify = this.getNodeParameter('simplify', true) !== false;
	if (!simplify) return items;

	return items.map((item) => ({
		json: simplifyOrder(item.json),
		pairedItem: item.pairedItem,
	}));
}
