import { Calendar03Icon, FilterIcon } from '@hugeicons/core-free-icons';

import type { DashboardMetrics } from '@/lib/contracts/dashboard';
import { Button } from '@/components/shared/button';
import { ButtonLink } from '@/components/shared/button-link';
import { Card } from '@/components/shared/card';
import { Input } from '@/components/shared/input';
import { StatCard } from './stat-card';
import styles from './dashboard-overview.module.css';

export function DashboardOverview({
	metrics,
	filterError = false,
}: {
	metrics: DashboardMetrics;
	filterError?: boolean;
}) {
	const isAllTime = metrics.period.mode === 'ALL_TIME';
	const today = kigaliDate(metrics.generatedAt);
	return (
		<div className={styles.overview}>
			<Card className={styles.filters}>
				<div className={styles.filterHeading}>
					<h2>Reporting period</h2>
					<p>{periodText(metrics)}</p>
				</div>
				<form action="/dashboard" method="get" className={styles.form}>
					<div className={styles.dateField}>
						<Input
							id="dashboard-from-date"
							name="fromDate"
							type="date"
							label="From date"
							icon={Calendar03Icon}
							className={styles.dateInput}
							max={today}
							defaultValue={metrics.period.fromDate ?? ''}
							error={filterError ? 'Choose two valid dates.' : undefined}
						/>
					</div>
					<div className={styles.dateField}>
						<Input
							id="dashboard-to-date"
							name="toDate"
							type="date"
							label="To date"
							icon={Calendar03Icon}
							className={styles.dateInput}
							max={today}
							defaultValue={metrics.period.toDate ?? ''}
						/>
					</div>
					<Button type="submit" icon={FilterIcon} width="auto">
						Apply dates
					</Button>
					<ButtonLink
						href={isAllTime ? '/dashboard' : '/dashboard?scope=all-time'}
						icon={Calendar03Icon}
						variant="secondary"
						width="auto"
					>
						{isAllTime ? 'Current month' : 'All time'}
					</ButtonLink>
				</form>
			</Card>
			<section aria-label="Dashboard metrics" className={styles.metrics}>
				<StatCard
					metric={metrics.metrics.organizations}
					comparisonLabel={comparisonText(metrics)}
				/>
			</section>
			<p className={styles.timestamp}>
				Updated{' '}
				<time dateTime={metrics.generatedAt}>
					{new Intl.DateTimeFormat('en-RW', {
						dateStyle: 'medium',
						timeStyle: 'short',
						timeZone: 'Africa/Kigali',
					}).format(new Date(metrics.generatedAt))}
				</time>{' '}
				CAT
			</p>
		</div>
	);
}

function periodText(metrics: DashboardMetrics): string {
	if (metrics.period.mode === 'ALL_TIME') return 'All registered organizations';
	return `${formatDate(metrics.period.fromDate)} – ${formatDate(metrics.period.toDate)}`;
}

function comparisonText(metrics: DashboardMetrics): string {
	if (metrics.period.mode === 'ALL_TIME') return 'No comparison period';
	const previous = metrics.metrics.organizations.previous ?? 0;
	return `vs ${new Intl.NumberFormat('en-RW').format(previous)} from ${formatDate(metrics.period.comparisonFromDate)} – ${formatDate(metrics.period.comparisonToDate)}`;
}

function formatDate(value: string | null): string {
	if (value === null) return '';
	return new Intl.DateTimeFormat('en-RW', {
		day: 'numeric',
		month: 'short',
		year: 'numeric',
		timeZone: 'Africa/Kigali',
	}).format(new Date(`${value}T12:00:00.000Z`));
}

function kigaliDate(value: string): string {
	return new Date(Date.parse(value) + 2 * 60 * 60 * 1_000).toISOString().slice(0, 10);
}
