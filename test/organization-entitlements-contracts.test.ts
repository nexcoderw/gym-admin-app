import { describe, expect, it } from 'vitest';

import {
	organizationEntitlementEtag,
	organizationEntitlementListSchema,
	organizationEntitlementSchema,
	updateOrganizationEntitlementSchema,
} from '@/lib/contracts/organization-entitlements';

const entitlement = {
	featureKey: 'organization.members.read' as const,
	enabled: true,
	effectiveStatus: 'ENABLED' as const,
	startsAt: null,
	expiresAt: null,
	version: 2,
	updatedAt: '2026-10-30T08:00:00.000Z',
};

describe('organization entitlement contracts', () => {
	it('accepts the reviewed response and derives its exact version precondition', () => {
		expect(organizationEntitlementSchema.parse(entitlement)).toEqual(entitlement);
		expect(organizationEntitlementEtag(entitlement)).toBe('"2"');
		expect(
			organizationEntitlementSchema.safeParse({ ...entitlement, internalAuditId: 'private' })
				.success,
		).toBe(false);
	});

	it('requires the complete reviewed catalog for an organization', () => {
		expect(
			organizationEntitlementListSchema.safeParse({
				organizationId: '11111111-1111-4111-8111-111111111111',
				items: [entitlement],
			}).success,
		).toBe(false);
	});

	it('normalizes audit reasons and rejects unknown mutation fields', () => {
		expect(
			updateOrganizationEntitlementSchema.parse({
				featureKey: entitlement.featureKey,
				enabled: false,
				reason: '  Disable during the approved review.  ',
			}),
		).toEqual({
			featureKey: entitlement.featureKey,
			enabled: false,
			reason: 'Disable during the approved review.',
		});
		expect(
			updateOrganizationEntitlementSchema.safeParse({
				featureKey: entitlement.featureKey,
				enabled: false,
				reason: 'Too short',
				actorId: 'forged',
			}).success,
		).toBe(false);
	});
});
