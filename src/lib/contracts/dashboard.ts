import { z } from 'zod';

const count = z.number().int().nonnegative().max(Number.MAX_SAFE_INTEGER);
const total = z.object({ total: count });

export const summarySchema = z
	.object({
		generatedAt: z.string().datetime(),
		globalUsers: total,
		platformStaff: z.object({
			total: count,
			pending: count,
			active: count,
			suspended: count,
			revoked: count,
		}),
		platformRoles: total,
		platformPermissions: total,
	})
	.refine(
		({ platformStaff }) =>
			platformStaff.total ===
			platformStaff.pending +
				platformStaff.active +
				platformStaff.suspended +
				platformStaff.revoked,
	);

export type DashboardSummary = z.infer<typeof summarySchema>;

const dashboardDateSchema = z
	.string()
	.regex(/^\d{4}-\d{2}-\d{2}$/u)
	.refine((value) => {
		const date = new Date(`${value}T00:00:00.000Z`);
		return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
	});

export const dashboardMetricsQuerySchema = z
	.object({
		fromDate: dashboardDateSchema.optional(),
		toDate: dashboardDateSchema.optional(),
		scope: z.literal('all-time').optional(),
	})
	.strict()
	.refine((value) => (value.fromDate === undefined) === (value.toDate === undefined))
	.refine((value) => value.scope === undefined || value.fromDate === undefined)
	.refine((value) => value.fromDate === undefined || value.fromDate <= (value.toDate ?? ''));

const metricChangeSchema = z
	.object({
		direction: z.enum(['UP', 'DOWN', 'UNCHANGED', 'NEW', 'NOT_APPLICABLE']),
		percent: z.number().finite().nullable(),
	})
	.strict();

export const dashboardMetricsSchema = z
	.object({
		generatedAt: z.string().datetime(),
		period: z
			.object({
				mode: z.enum(['CURRENT_MONTH', 'CUSTOM', 'ALL_TIME']),
				fromDate: dashboardDateSchema.nullable(),
				toDate: dashboardDateSchema.nullable(),
				comparisonFromDate: dashboardDateSchema.nullable(),
				comparisonToDate: dashboardDateSchema.nullable(),
				timeZone: z.literal('Africa/Kigali'),
			})
			.strict(),
		metrics: z
			.object({
				organizations: z
					.object({
						current: count,
						previous: count.nullable(),
						change: metricChangeSchema,
					})
					.strict(),
			})
			.strict(),
	})
	.strict();

export type DashboardMetricsQuery = z.infer<typeof dashboardMetricsQuerySchema>;
export type DashboardMetrics = z.infer<typeof dashboardMetricsSchema>;
