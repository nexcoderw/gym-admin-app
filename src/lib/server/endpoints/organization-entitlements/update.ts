import 'server-only';

import { z } from 'zod';

import {
	organizationEntitlementPermissions,
	organizationEntitlementSchema,
	updateOrganizationEntitlementSchema,
} from '@/lib/contracts/organization-entitlements';
import { organizationIdSchema } from '@/lib/contracts/organizations';
import { authorizeOrganization, organizationInput } from '../../organizations-access';
import { BffError } from '../../http/errors';
import { upstream, type ForwardContext } from '../../http/upstream';

const entitlementEtagSchema = z.string().regex(/^"(?:0|[1-9][0-9]*)"$/u);

export async function updateOrganizationEntitlement(
	inputId: unknown,
	input: unknown,
	inputEtag: unknown,
	context: ForwardContext,
) {
	const id = organizationInput(organizationIdSchema, inputId);
	const { featureKey, ...body } = organizationInput(updateOrganizationEntitlementSchema, input);
	const ifMatch = organizationInput(entitlementEtagSchema, inputEtag);
	await authorizeOrganization(context, organizationEntitlementPermissions.manage);
	const result = await upstream(
		`/api/v1/platform/organizations/${id}/entitlements/${featureKey}`,
		'PATCH',
		organizationEntitlementSchema,
		context,
		body,
		200,
		{ domain: 'organizations', ifMatch },
	);
	if (result.data.featureKey !== featureKey) {
		throw new BffError(
			502,
			'INVALID_SERVICE_RESPONSE',
			'Organization capability management returned an incompatible result.',
		);
	}
	const etag = entitlementEtagSchema.safeParse(result.etag);
	if (!etag.success || etag.data !== `"${String(result.data.version)}"`) {
		throw new BffError(
			502,
			'INVALID_SERVICE_RESPONSE',
			'Reload organization capabilities when the service is available.',
		);
	}
	return { entitlement: result.data, etag: etag.data };
}
