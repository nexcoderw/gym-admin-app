import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import {
	GET as listEntitlements,
	PATCH as updateEntitlement,
} from '@/app/api/organizations/[id]/entitlements/route';
import { organizationEntitlementPermissions } from '@/lib/contracts/organization-entitlements';
import { csrf, session, token } from './fixtures';
import { organization } from './organization-fixtures';

const fetchMock = vi.fn<typeof fetch>();
const params = { params: Promise.resolve({ id: organization.id }) };
const item = {
	featureKey: 'organization.members.read' as const,
	enabled: true,
	effectiveStatus: 'ENABLED' as const,
	startsAt: null,
	expiresAt: null,
	version: 1,
	updatedAt: '2026-10-30T08:00:00.000Z',
};
const featureKeys = [
	'organization.dashboard.read',
	'organization.membership-plans.read',
	'organization.membership-plans.manage',
	'organization.members.read',
	'organization.members.create',
	'organization.members.update',
	'organization.members.archive',
	'organization.member-subscriptions.read',
	'organization.member-subscriptions.manage',
	'organization.payments.read',
	'organization.payments.create',
	'organization.payments.void',
	'organization.payments.refund',
	'organization.reminders.read',
	'organization.reminders.send',
	'organization.reports.read',
	'organization.reports.export',
] as const;
const catalog = featureKeys.map((featureKey) => ({ ...item, featureKey }));

function request(method: 'GET' | 'PATCH', body?: unknown, extra: Record<string, string> = {}) {
	return new Request(`http://localhost:4000/api/organizations/${organization.id}/entitlements`, {
		method,
		headers: {
			Origin: 'http://localhost:4000',
			Cookie: `nexcode-platform-session=${token}; nexcode-platform-csrf=${csrf}`,
			'x-platform-csrf-token': csrf,
			'Content-Type': 'application/json',
			...extra,
		},
		...(body === undefined ? {} : { body: JSON.stringify(body) }),
	});
}

beforeEach(() => {
	vi.stubEnv('NODE_ENV', 'development');
	vi.stubEnv('ADMIN_ORIGIN', 'http://localhost:4000');
	vi.stubEnv('GYM_API_BASE_URL', 'http://127.0.0.1:3000');
	fetchMock.mockReset();
	vi.stubGlobal('fetch', fetchMock);
});

afterEach(() => {
	vi.unstubAllEnvs();
	vi.unstubAllGlobals();
});

describe('organization entitlement BFF boundaries', () => {
	it('lists the reviewed catalog with its exact read permission', async () => {
		fetchMock
			.mockResolvedValueOnce(
				Response.json({ ...session, permissions: [organizationEntitlementPermissions.read] }),
			)
			.mockResolvedValueOnce(Response.json({ organizationId: organization.id, items: catalog }));
		const response = await listEntitlements(request('GET'), params);
		expect(response.status).toBe(200);
		expect(response.headers.get('cache-control')).toBe('no-store');
		expect(new URL(String(fetchMock.mock.calls[1]?.[0])).pathname).toBe(
			`/api/v1/platform/organizations/${organization.id}/entitlements`,
		);
	});

	it('forwards one audited conditional update without browser authority fields', async () => {
		fetchMock
			.mockResolvedValueOnce(
				Response.json({ ...session, permissions: [organizationEntitlementPermissions.manage] }),
			)
			.mockResolvedValueOnce(
				Response.json({ ...item, enabled: false, version: 2 }, { headers: { ETag: '"2"' } }),
			);
		const response = await updateEntitlement(
			request(
				'PATCH',
				{
					featureKey: item.featureKey,
					enabled: false,
					reason: 'Disable during the approved review.',
				},
				{ 'If-Match': '"1"' },
			),
			params,
		);
		expect(response.status).toBe(200);
		expect(response.headers.get('etag')).toBe('"2"');
		const call = fetchMock.mock.calls[1];
		expect(new URL(String(call?.[0])).pathname).toBe(
			`/api/v1/platform/organizations/${organization.id}/entitlements/${item.featureKey}`,
		);
		expect(call?.[1]).toMatchObject({
			method: 'PATCH',
			headers: expect.objectContaining({ 'If-Match': '"1"' }),
			body: JSON.stringify({
				enabled: false,
				reason: 'Disable during the approved review.',
			}),
		});
	});

	it('rejects missing manage permission and malformed updates before the capability call', async () => {
		fetchMock.mockResolvedValueOnce(
			Response.json({ ...session, permissions: [organizationEntitlementPermissions.read] }),
		);
		expect(
			(
				await updateEntitlement(
					request(
						'PATCH',
						{
							featureKey: item.featureKey,
							enabled: false,
							reason: 'Disable during the approved review.',
						},
						{ 'If-Match': '"1"' },
					),
					params,
				)
			).status,
		).toBe(403);
		expect(fetchMock).toHaveBeenCalledOnce();
		fetchMock.mockClear();
		expect(
			(
				await updateEntitlement(
					request('PATCH', { featureKey: '../members', reason: 'invalid feature key' }),
					params,
				)
			).status,
		).toBe(400);
		expect(fetchMock).not.toHaveBeenCalled();
	});

	it('rejects foreign origins and invalid CSRF before contacting the session or capability', async () => {
		const body = {
			featureKey: item.featureKey,
			enabled: false,
			reason: 'Disable during the approved review.',
		};
		expect(
			(
				await updateEntitlement(
					request('PATCH', body, {
						Origin: 'https://foreign.example.invalid',
						'If-Match': '"1"',
					}),
					params,
				)
			).status,
		).toBe(403);
		expect(
			(
				await updateEntitlement(
					request('PATCH', body, {
						'x-platform-csrf-token': 'invalid',
						'If-Match': '"1"',
					}),
					params,
				)
			).status,
		).toBe(403);
		expect(fetchMock).not.toHaveBeenCalled();
	});
});
