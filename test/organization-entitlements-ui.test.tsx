// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { OrganizationEntitlements } from '@/components/organizations/organization-entitlements';
import { ToastProvider } from '@/components/shared/toast';
import {
	organizationEntitlementKeySchema,
	organizationEntitlementPermissions,
} from '@/lib/contracts/organization-entitlements';
import { csrf } from './fixtures';
import { organization } from './organization-fixtures';

const fetchMock = vi.fn<typeof fetch>();
const baseItem = {
	enabled: true,
	effectiveStatus: 'ENABLED' as const,
	startsAt: null,
	expiresAt: null,
	version: 1,
	updatedAt: '2026-10-30T08:00:00.000Z',
};
const catalog = organizationEntitlementKeySchema.options.map((featureKey) => ({
	...baseItem,
	featureKey,
}));

beforeEach(() => {
	fetchMock.mockReset();
	vi.stubGlobal('fetch', fetchMock);
	document.cookie = `nexcode-platform-csrf=${csrf}; path=/`;
});

afterEach(() => {
	cleanup();
	document.cookie = 'nexcode-platform-csrf=; Max-Age=0; path=/';
	vi.unstubAllGlobals();
});

describe('organization entitlement controls', () => {
	it('loads the reviewed catalog and submits one conditional audited change', async () => {
		fetchMock
			.mockResolvedValueOnce(Response.json({ organizationId: organization.id, items: catalog }))
			.mockResolvedValueOnce(
				Response.json({
					...baseItem,
					featureKey: 'organization.members.read',
					enabled: false,
					effectiveStatus: 'DISABLED',
					version: 2,
				}),
			);
		const onPendingChange = vi.fn<(pending: boolean) => void>();
		render(
			<ToastProvider>
				<OrganizationEntitlements
					organizationId={organization.id}
					permissions={Object.values(organizationEntitlementPermissions)}
					onPendingChange={onPendingChange}
				/>
			</ToastProvider>,
		);
		await screen.findByText('View members');
		const item = screen.getByText('View members').closest('li');
		if (!item) throw new Error('Expected the member capability row.');
		fireEvent.click(within(item).getByText('View members'));
		fireEvent.click(within(item).getByRole('switch'));
		fireEvent.change(within(item).getByLabelText('Reason for change'), {
			target: { value: 'Disable member viewing during the approved review.' },
		});
		const form = item.querySelector('form');
		if (!form) throw new Error('Expected the capability form.');
		fireEvent.submit(form);
		await waitFor(() => expect(onPendingChange).toHaveBeenCalledWith(false));
		expect(fetchMock.mock.calls[1]?.[0]).toBe(`/api/organizations/${organization.id}/entitlements`);
		expect(fetchMock.mock.calls[1]?.[1]).toMatchObject({
			method: 'PATCH',
			headers: expect.objectContaining({ 'If-Match': '"1"' }),
		});
		expect(screen.getByText('View members access was updated.')).toBeDefined();
	});

	it('keeps controls read-only without manage permission', async () => {
		fetchMock.mockResolvedValueOnce(
			Response.json({ organizationId: organization.id, items: catalog }),
		);
		render(
			<ToastProvider>
				<OrganizationEntitlements
					organizationId={organization.id}
					permissions={[organizationEntitlementPermissions.read]}
					onPendingChange={vi.fn()}
				/>
			</ToastProvider>,
		);
		await screen.findByText('View members');
		const item = screen.getByText('View members').closest('li');
		if (!item) throw new Error('Expected the member capability row.');
		fireEvent.click(within(item).getByText('View members'));
		expect(
			within(item).getByText('You can view this capability but cannot change it.'),
		).toBeDefined();
		expect(within(item).queryByRole('switch')).toBeNull();
	});

	it('returns to loading when the selected organization changes', async () => {
		const nextOrganizationId = '22222222-2222-4222-8222-222222222222';
		fetchMock
			.mockResolvedValueOnce(Response.json({ organizationId: organization.id, items: catalog }))
			.mockResolvedValueOnce(Response.json({ organizationId: nextOrganizationId, items: catalog }));
		const onPendingChange = vi.fn<(pending: boolean) => void>();
		const { rerender } = render(
			<ToastProvider>
				<OrganizationEntitlements
					organizationId={organization.id}
					permissions={[organizationEntitlementPermissions.read]}
					onPendingChange={onPendingChange}
				/>
			</ToastProvider>,
		);
		await screen.findByText('View members');

		rerender(
			<ToastProvider>
				<OrganizationEntitlements
					organizationId={nextOrganizationId}
					permissions={[organizationEntitlementPermissions.read]}
					onPendingChange={onPendingChange}
				/>
			</ToastProvider>,
		);

		expect(screen.getByText('Loading capabilities…')).toBeDefined();
		expect(await screen.findByText('View members')).toBeDefined();
		expect(fetchMock.mock.calls[1]?.[0]).toBe(
			`/api/organizations/${nextOrganizationId}/entitlements`,
		);
	});
});
