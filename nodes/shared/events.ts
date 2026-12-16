import type { INodePropertyOptions } from 'n8n-workflow';

/** Merchant webhook events from the 2026-10-06 API, sorted by display name. */
export const webhookEventOptions: INodePropertyOptions[] = [
	{
		name: 'Disbursement Completed',
		value: 'DISBURSEMENT_COMPLETED',
		description: 'A disbursement was completed',
	},
	{
		name: 'Disbursement Declined',
		value: 'DISBURSEMENT_DECLINED',
		description: 'A disbursement was declined',
	},
	{
		name: 'Disbursement Refund Completed',
		value: 'DISBURSEMENT_REFUND_COMPLETED',
		description: 'A disbursement refund was completed',
	},
	{
		name: 'Dispute Action Required',
		value: 'DISPUTE_ACTION_REQUIRED',
		description: 'A dispute needs a response',
	},
	{
		name: 'Dispute Lost',
		value: 'DISPUTE_LOST',
		description: 'A dispute was lost',
	},
	{
		name: 'Dispute Under Review',
		value: 'DISPUTE_UNDER_REVIEW',
		description: 'A dispute is under review',
	},
	{
		name: 'Dispute Won',
		value: 'DISPUTE_WON',
		description: 'A dispute was won',
	},
	{
		name: 'Order Authorised',
		value: 'ORDER_AUTHORISED',
		description: 'An order was authorised',
	},
	{
		name: 'Order Cancelled',
		value: 'ORDER_CANCELLED',
		description: 'An order was cancelled',
	},
	{
		name: 'Order Completed',
		value: 'ORDER_COMPLETED',
		description: 'An order was completed',
	},
	{
		name: 'Order Failed',
		value: 'ORDER_FAILED',
		description: 'An order failed',
	},
	{
		name: 'Order Incremental Authorisation Authorised',
		value: 'ORDER_INCREMENTAL_AUTHORISATION_AUTHORISED',
		description: 'An incremental authorisation was authorised',
	},
	{
		name: 'Order Incremental Authorisation Declined',
		value: 'ORDER_INCREMENTAL_AUTHORISATION_DECLINED',
		description: 'An incremental authorisation was declined',
	},
	{
		name: 'Order Incremental Authorisation Failed',
		value: 'ORDER_INCREMENTAL_AUTHORISATION_FAILED',
		description: 'An incremental authorisation failed',
	},
	{
		name: 'Payment Authenticated',
		value: 'ORDER_PAYMENT_AUTHENTICATED',
		description: 'The payer completed authentication',
	},
	{
		name: 'Payment Authentication Challenged',
		value: 'ORDER_PAYMENT_AUTHENTICATION_CHALLENGED',
		description: 'The payer was challenged during authentication',
	},
	{
		name: 'Payment Authorisation Started',
		value: 'ORDER_PAYMENT_AUTHORISATION_STARTED',
		description: 'The payment authorisation has started',
	},
	{
		name: 'Payment Declined',
		value: 'ORDER_PAYMENT_DECLINED',
		description: 'A payment was declined',
	},
	{
		name: 'Payment Failed',
		value: 'ORDER_PAYMENT_FAILED',
		description: 'A payment failed',
	},
	{
		name: 'Payout Completed',
		value: 'PAYOUT_COMPLETED',
		description: 'A payout was completed',
	},
	{
		name: 'Payout Failed',
		value: 'PAYOUT_FAILED',
		description: 'A payout failed',
	},
	{
		name: 'Payout Initiated',
		value: 'PAYOUT_INITIATED',
		description: 'A payout was initiated',
	},
	{
		name: 'Subscription Cancelled',
		value: 'SUBSCRIPTION_CANCELLED',
		description: 'A subscription was cancelled',
	},
	{
		name: 'Subscription Finished',
		value: 'SUBSCRIPTION_FINISHED',
		description: 'A subscription finished',
	},
	{
		name: 'Subscription Initiated',
		value: 'SUBSCRIPTION_INITIATED',
		description: 'A subscription was initiated',
	},
	{
		name: 'Subscription Overdue',
		value: 'SUBSCRIPTION_OVERDUE',
		description: 'A subscription is overdue',
	},
];
