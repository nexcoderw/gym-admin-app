'use client';

import { useState, type FormEvent } from 'react';
import { FloppyDiskIcon, RefreshIcon } from '@hugeicons/core-free-icons';

import { Button } from '@/components/shared/button';
import { useToast } from '@/components/shared/toast';
import { browserApi, routes } from '@/constants/routes';
import { browserCsrf, browserRequest, OrganizationRequestError } from '@/lib/client/mutations';
import {
	organizationEntitlementEtag,
	organizationEntitlementSchema,
	type OrganizationEntitlement,
} from '@/lib/contracts/organization-entitlements';
import styles from './organization-entitlements.module.css';

const labels: Record<OrganizationEntitlement['featureKey'], string> = {
	'organization.dashboard.read': 'Dashboard',
	'organization.membership-plans.read': 'View membership plans',
	'organization.membership-plans.manage': 'Manage membership plans',
	'organization.members.read': 'View members',
	'organization.members.create': 'Add members',
	'organization.members.update': 'Edit members',
	'organization.members.archive': 'Archive members',
	'organization.member-subscriptions.read': 'View subscriptions',
	'organization.member-subscriptions.manage': 'Manage subscriptions',
	'organization.payments.read': 'View payments',
	'organization.payments.create': 'Record payments',
	'organization.payments.void': 'Void payments',
	'organization.payments.refund': 'Refund payments',
	'organization.reminders.read': 'View reminders',
	'organization.reminders.send': 'Send reminders',
	'organization.reports.read': 'View reports',
	'organization.reports.export': 'Export reports',
};

export function OrganizationEntitlementRow({
	organizationId,
	entitlement,
	canManage,
	disabled,
	onPendingChange,
	onSaved,
	onReload,
}: {
	readonly organizationId: string;
	readonly entitlement: OrganizationEntitlement;
	readonly canManage: boolean;
	readonly disabled: boolean;
	readonly onPendingChange: (pending: boolean) => void;
	readonly onSaved: (entitlement: OrganizationEntitlement) => void;
	readonly onReload: () => void;
}) {
	const toast = useToast();
	const [enabled, setEnabled] = useState(entitlement.enabled);
	const [startsAt, setStartsAt] = useState(toLocalDateTime(entitlement.startsAt));
	const [expiresAt, setExpiresAt] = useState(toLocalDateTime(entitlement.expiresAt));
	const [reason, setReason] = useState('');
	const [pending, setPending] = useState(false);
	const [error, setError] = useState<string>();
	const [stale, setStale] = useState(false);

	async function save(event: FormEvent<HTMLFormElement>) {
		event.preventDefault();
		if (pending || disabled) return;
		setError(undefined);
		setStale(false);
		const normalizedReason = reason.trim();
		if (normalizedReason.length < 10) {
			setError('Explain this change in at least 10 characters for the audit record.');
			return;
		}
		const start = toUtc(startsAt);
		const expiry = toUtc(expiresAt);
		if (start && expiry && Date.parse(start) >= Date.parse(expiry)) {
			setError('The end date must be later than the start date.');
			return;
		}
		const csrf = browserCsrf();
		if (!csrf) {
			setError('Your security proof is unavailable. Refresh the page before saving.');
			return;
		}
		setPending(true);
		onPendingChange(true);
		try {
			const updated = await browserRequest(
				browserApi.organizationEntitlements(organizationId),
				'PATCH',
				{
					featureKey: entitlement.featureKey,
					enabled,
					startsAt: start,
					expiresAt: expiry,
					reason: normalizedReason,
				},
				organizationEntitlementSchema,
				csrf,
				{
					domain: 'organizations',
					expectedStatus: 200,
					ifMatch: organizationEntitlementEtag(entitlement),
				},
			);
			onSaved(updated);
			setReason('');
			toast.success(`${labels[updated.featureKey]} access was updated.`);
		} catch (failure) {
			if (failure instanceof OrganizationRequestError && failure.status === 401) {
				window.location.assign(routes.login);
				return;
			}
			setStale(failure instanceof OrganizationRequestError && failure.status === 412);
			setError(
				failure instanceof OrganizationRequestError
					? failure.message
					: 'The capability change could not be confirmed. Reload before retrying.',
			);
		} finally {
			setPending(false);
			onPendingChange(false);
		}
	}

	return (
		<li className={styles.item} data-status={entitlement.effectiveStatus}>
			<details className={styles.disclosure}>
				<summary className={styles.summary}>
					<span className={styles.capability}>{labels[entitlement.featureKey]}</span>
					<span className={styles.status}>{statusLabel(entitlement.effectiveStatus)}</span>
				</summary>
				{canManage ? (
					<form className={styles.form} onSubmit={save}>
						<label className={styles.switchRow}>
							<span>
								<strong>Allow this capability</strong>
								<small>Permission checks still apply inside the organization.</small>
							</span>
							<input
								type="checkbox"
								role="switch"
								checked={enabled}
								disabled={disabled || pending}
								onChange={(event) => setEnabled(event.target.checked)}
							/>
						</label>
						<div className={styles.windowFields}>
							<label>
								<span>Starts</span>
								<input
									type="datetime-local"
									value={startsAt}
									disabled={disabled || pending}
									onChange={(event) => setStartsAt(event.target.value)}
								/>
							</label>
							<label>
								<span>Ends</span>
								<input
									type="datetime-local"
									value={expiresAt}
									disabled={disabled || pending}
									onChange={(event) => setExpiresAt(event.target.value)}
								/>
							</label>
						</div>
						<label className={styles.reason}>
							<span>Reason for change</span>
							<textarea
								value={reason}
								rows={3}
								minLength={10}
								maxLength={500}
								required
								disabled={disabled || pending}
								aria-invalid={Boolean(error)}
								onChange={(event) => setReason(event.target.value)}
							/>
						</label>
						{error ? (
							<div className={styles.formError}>
								<p className="error-message" role="alert">
									{error}
								</p>
								{stale ? (
									<Button
										icon={RefreshIcon}
										variant="secondary"
										size="sm"
										width="auto"
										onClick={onReload}
									>
										Reload capabilities
									</Button>
								) : null}
							</div>
						) : null}
						<div className={styles.save}>
							<Button
								type="submit"
								icon={FloppyDiskIcon}
								width="auto"
								size="sm"
								pending={pending}
								disabled={disabled}
							>
								Save capability
							</Button>
						</div>
					</form>
				) : (
					<p className={styles.readOnly}>You can view this capability but cannot change it.</p>
				)}
			</details>
		</li>
	);
}

function toLocalDateTime(value: string | null): string {
	if (!value) return '';
	const date = new Date(value);
	const offset = date.getTimezoneOffset() * 60_000;
	return new Date(date.getTime() - offset).toISOString().slice(0, 16);
}

function toUtc(value: string): string | null {
	return value ? new Date(value).toISOString() : null;
}

function statusLabel(status: OrganizationEntitlement['effectiveStatus']): string {
	return { DISABLED: 'Off', SCHEDULED: 'Scheduled', ENABLED: 'On', EXPIRED: 'Expired' }[status];
}
