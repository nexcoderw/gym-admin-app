import { z } from 'zod';

export const organizationEntitlementPermissions = {
	read: 'platform.organizations.entitlements.read',
	manage: 'platform.organizations.entitlements.manage',
} as const;
export type OrganizationEntitlementPermission =
	(typeof organizationEntitlementPermissions)[keyof typeof organizationEntitlementPermissions];

export const organizationEntitlementKeySchema = z.enum([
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
]);

const timestampSchema = z.string().datetime({ offset: true });
export const organizationEntitlementSchema = z
	.object({
		featureKey: organizationEntitlementKeySchema,
		enabled: z.boolean(),
		effectiveStatus: z.enum(['DISABLED', 'SCHEDULED', 'ENABLED', 'EXPIRED']),
		startsAt: timestampSchema.nullable(),
		expiresAt: timestampSchema.nullable(),
		version: z.number().int().min(0),
		updatedAt: timestampSchema.nullable(),
	})
	.strict();

export const organizationEntitlementListSchema = z
	.object({
		organizationId: z.string().uuid(),
		items: z.array(organizationEntitlementSchema).length(17),
	})
	.strict();

const reasonSchema = z
	.string()
	.transform((value) => value.replace(/^[\s\u0085]+|[\s\u0085]+$/gu, ''))
	.pipe(
		z
			.string()
			.min(10)
			.max(500)
			.refine((value) => !value.includes('\u0000')),
	);

export const updateOrganizationEntitlementSchema = z
	.object({
		featureKey: organizationEntitlementKeySchema,
		enabled: z.boolean().optional(),
		startsAt: timestampSchema.nullable().optional(),
		expiresAt: timestampSchema.nullable().optional(),
		reason: reasonSchema,
	})
	.strict();

export type OrganizationEntitlement = z.infer<typeof organizationEntitlementSchema>;
export type OrganizationEntitlementKey = z.infer<typeof organizationEntitlementKeySchema>;
export type UpdateOrganizationEntitlement = z.infer<typeof updateOrganizationEntitlementSchema>;

export function organizationEntitlementEtag(entitlement: OrganizationEntitlement): string {
	return `"${String(entitlement.version)}"`;
}
