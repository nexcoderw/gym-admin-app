import 'server-only';

import {
	organizationEntitlementListSchema,
	organizationEntitlementPermissions,
} from '@/lib/contracts/organization-entitlements';
import { organizationIdSchema } from '@/lib/contracts/organizations';
import { authorizeOrganization, organizationInput } from '../../organizations-access';
import { BffError } from '../../http/errors';
import { upstream, type ForwardContext } from '../../http/upstream';

export async function listOrganizationEntitlements(inputId: unknown, context: ForwardContext) {
	const id = organizationInput(organizationIdSchema, inputId);
	await authorizeOrganization(context, organizationEntitlementPermissions.read);
	const result = await upstream(
		`/api/v1/platform/organizations/${id}/entitlements`,
		'GET',
		organizationEntitlementListSchema,
		context,
		undefined,
		200,
		{ domain: 'organizations' },
	);
	if (result.data.organizationId !== id) {
		throw new BffError(
			502,
			'INVALID_SERVICE_RESPONSE',
			'Organization capabilities returned an incompatible organization.',
		);
	}
	return result.data;
}
