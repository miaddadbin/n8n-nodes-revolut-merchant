export const PRODUCTION_BASE_URL = 'https://merchant.revolut.com';
export const SANDBOX_BASE_URL = 'https://sandbox-merchant.revolut.com';

/** Current Merchant API version from the Revolut OpenAPI spec. */
export const DEFAULT_API_VERSION = '2026-10-06';

/** Customers and webhooks were added in this version. */
export const CUSTOMERS_AND_WEBHOOKS_MIN_API_VERSION = '2024-09-01';

export const CREDENTIAL_TYPE = 'revolutMerchantApi';

export const ORDER_PAGE_SIZE = 500;
export const CUSTOMER_PAGE_SIZE = 500;

export const API_VERSIONS = [
	'2023-09-01',
	'2024-05-01',
	'2024-09-01',
	'2025-10-16',
	'2025-12-04',
	'2026-03-12',
	'2026-04-20',
	'2026-08-17',
	'2026-09-22',
	'2026-10-06',
] as const;

export function baseUrlFor(environment: unknown): string {
	return environment === 'sandbox' ? SANDBOX_BASE_URL : PRODUCTION_BASE_URL;
}
