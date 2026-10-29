import type { Metadata } from 'next';
import { redirect } from 'next/navigation';

import { DashboardOverview } from '@/components/dashboard/dashboard-overview';
import { PageHeader } from '@/components/shared/page-header';
import { AppShell } from '@/components/shared/app-shell';
import { RecoveryState } from '@/components/shared/recovery-state';
import { routes } from '@/constants/routes';
import {
	dashboardMetricsQuerySchema,
	type DashboardMetrics,
	type DashboardMetricsQuery,
} from '@/lib/contracts/dashboard';
import { getMetrics } from '@/lib/server/endpoints/dashboard/get-metrics';
import { BffError } from '@/lib/server/http/errors';
import { requirePlatformSession, serverContext } from '@/lib/server/session';

export const metadata: Metadata = { title: 'Dashboard' };

async function loadDashboardMetrics(
	query: DashboardMetricsQuery,
): Promise<DashboardMetrics | null> {
	try {
		return await getMetrics(query, await serverContext());
	} catch (error) {
		if (error instanceof BffError && error.status === 401) redirect(routes.login);
		if (error instanceof BffError && error.status === 403) return null;
		throw error;
	}
}

export default async function DashboardPage({
	searchParams = Promise.resolve({}),
}: {
	searchParams?: Promise<Record<string, string | string[] | undefined>>;
} = {}) {
	const parsedQuery = dashboardMetricsQuerySchema.safeParse(await searchParams);
	const query = parsedQuery.success ? parsedQuery.data : {};
	const metrics = await loadDashboardMetrics(query);

	if (metrics === null) {
		return (
			<RecoveryState
				kind="403"
				title="Dashboard access required"
				description="Your session is valid, but it does not include the dashboard permission. Ask your platform operator to review your access."
			/>
		);
	}
	const session = await requirePlatformSession();

	return (
		<AppShell permissions={session.permissions} displayName={session.displayName}>
			<PageHeader
				title="Dashboard"
				description="Track organization registrations and compare growth across reporting periods."
			/>
			<DashboardOverview metrics={metrics} filterError={!parsedQuery.success} />
		</AppShell>
	);
}
