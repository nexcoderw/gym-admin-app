import { NextResponse } from 'next/server';

import { updateOrganizationEntitlementSchema } from '@/lib/contracts/organization-entitlements';
import { listOrganizationEntitlements } from '@/lib/server/endpoints/organization-entitlements/list';
import { updateOrganizationEntitlement } from '@/lib/server/endpoints/organization-entitlements/update';
import { privateHeaders } from '@/lib/server/http/errors';
import { mutationContext, readContext, requestBody } from '@/lib/server/http/request';
import { organizationRouteError } from '@/lib/server/organizations-access';

export const runtime = 'nodejs';
type Context = { params: Promise<{ id: string }> };

export async function GET(request: Request, { params }: Context) {
	try {
		const context = readContext(request);
		const { id } = await params;
		const result = await listOrganizationEntitlements(id, context);
		return NextResponse.json(result, { headers: privateHeaders });
	} catch (error) {
		return organizationRouteError(request, error);
	}
}

export async function PATCH(request: Request, { params }: Context) {
	try {
		const context = mutationContext(request, true);
		const { id } = await params;
		const body = await requestBody(request, updateOrganizationEntitlementSchema);
		const result = await updateOrganizationEntitlement(
			id,
			body,
			request.headers.get('if-match'),
			context,
		);
		return NextResponse.json(result.entitlement, {
			headers: { ...privateHeaders, ETag: result.etag },
		});
	} catch (error) {
		return organizationRouteError(request, error);
	}
}
