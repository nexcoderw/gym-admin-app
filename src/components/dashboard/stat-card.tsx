import {
	ArrowDown02Icon,
	ArrowUp02Icon,
	Building03Icon,
	MinusSignIcon,
} from '@hugeicons/core-free-icons';
import { HugeiconsIcon, type IconSvgElement } from '@hugeicons/react';

import type { DashboardMetrics } from '@/lib/contracts/dashboard';
import { Card } from '@/components/shared/card';
import styles from './stat-card.module.css';

type OrganizationMetric = DashboardMetrics['metrics']['organizations'];

export function StatCard({
	metric,
	comparisonLabel,
}: {
	metric: OrganizationMetric;
	comparisonLabel: string;
}) {
	const trend = trendPresentation(metric);
	return (
		<Card className={styles.card}>
			<div className={styles.header}>
				<span className={styles.icon} aria-hidden="true">
					<HugeiconsIcon icon={Building03Icon} size={20} color="currentColor" />
				</span>
				<p className={styles.label}>Organizations</p>
			</div>
			<p className={styles.value}>{new Intl.NumberFormat('en-RW').format(metric.current)}</p>
			<p className={styles.description}>Gyms registered in the selected period.</p>
			<div className={styles.comparison} data-direction={metric.change.direction}>
				<span className={styles.trend}>
					<HugeiconsIcon icon={trend.icon} size={16} color="currentColor" />
					{trend.label}
				</span>
				<span className={styles.period}>{comparisonLabel}</span>
			</div>
		</Card>
	);
}

function trendPresentation(metric: OrganizationMetric): { icon: IconSvgElement; label: string } {
	if (metric.change.direction === 'NOT_APPLICABLE') {
		return { icon: MinusSignIcon, label: 'Lifetime total' };
	}
	if (metric.change.direction === 'NEW') {
		return { icon: ArrowUp02Icon, label: 'New from zero' };
	}
	const percent = metric.change.percent ?? 0;
	return {
		icon:
			metric.change.direction === 'UP'
				? ArrowUp02Icon
				: metric.change.direction === 'DOWN'
					? ArrowDown02Icon
					: MinusSignIcon,
		label: `${percent > 0 ? '+' : ''}${new Intl.NumberFormat('en-RW', {
			maximumFractionDigits: 1,
		}).format(percent)}%`,
	};
}
