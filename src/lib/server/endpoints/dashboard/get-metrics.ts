import 'server-only';

import {
	dashboardMetricsQuerySchema,
	dashboardMetricsSchema,
	type DashboardMetricsQuery,
} from '@/lib/contracts/dashboard';
import { BffError } from '../../http/errors';
import { upstream, type ForwardContext } from '../../http/upstream';
import { getSession } from '../auth/get-session';

/** Nest PlatformDashboardController.getMetrics; permission is checked here and again by Nest. */
export async function getMetrics(input: unknown, context: ForwardContext) {
	const parsed = dashboardMetricsQuerySchema.safeParse(input);
	if (!parsed.success) {
		throw new BffError(400, 'INVALID_INPUT', 'Choose a valid dashboard date range.');
	}
	const session = await getSession(context);
	if (!session.permissions.includes('platform.dashboard.read')) {
		throw new BffError(403, 'ACCESS_DENIED', 'Your account does not have dashboard access.');
	}
	const result = await upstream(
		'/api/v1/platform/dashboard/metrics',
		'GET',
		dashboardMetricsSchema,
		context,
		undefined,
		200,
		{ policy: 'resilient-read', query: metricsQuery(parsed.data) },
	);
	if (result.cookies.length > 0) {
		throw new BffError(
			502,
			'INVALID_SERVICE_RESPONSE',
			'The dashboard is temporarily unavailable.',
		);
	}
	return result.data;
}

function metricsQuery(query: DashboardMetricsQuery): URLSearchParams {
	const params = new URLSearchParams();
	if (query.fromDate) params.set('fromDate', query.fromDate);
	if (query.toDate) params.set('toDate', query.toDate);
	if (query.scope) params.set('scope', query.scope);
	return params;
}
