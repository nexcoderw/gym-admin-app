'use client';

import { useEffect, useId, useState } from 'react';
import { RefreshIcon } from '@hugeicons/core-free-icons';

import { Button } from '@/components/shared/button';
import { browserApi, routes } from '@/constants/routes';
import { browserRequest, OrganizationRequestError } from '@/lib/client/mutations';
import {
	organizationEntitlementListSchema,
	organizationEntitlementPermissions,
	type OrganizationEntitlement,
} from '@/lib/contracts/organization-entitlements';
import { OrganizationEntitlementRow } from './organization-entitlement-row';
import styles from './organization-entitlements.module.css';

type LoadState =
	| { readonly status: 'loading'; readonly requestKey: string }
	| { readonly status: 'error'; readonly requestKey: string; readonly message: string }
	| {
			readonly status: 'ready';
			readonly requestKey: string;
			readonly items: readonly OrganizationEntitlement[];
	  };

export function OrganizationEntitlements({
	organizationId,
	permissions,
	onPendingChange,
}: {
	readonly organizationId: string;
	readonly permissions: readonly string[];
	readonly onPendingChange: (pending: boolean) => void;
}) {
	const headingId = useId();
	const [reloadKey, setReloadKey] = useState(0);
	const [busy, setBusy] = useState(false);
	const requestKey = `${organizationId}:${String(reloadKey)}`;
	const [state, setState] = useState<LoadState>({ status: 'loading', requestKey });
	const currentState: LoadState =
		state.requestKey === requestKey ? state : { status: 'loading', requestKey };
	const canManage = permissions.includes(organizationEntitlementPermissions.manage);

	useEffect(() => {
		const controller = new AbortController();
		void browserRequest(
			browserApi.organizationEntitlements(organizationId),
			'GET',
			undefined,
			organizationEntitlementListSchema,
			undefined,
			{ domain: 'organizations', expectedStatus: 200, signal: controller.signal },
		)
			.then((result) => {
				if (!controller.signal.aborted) {
					setState({ status: 'ready', requestKey, items: result.items });
				}
			})
			.catch((failure: unknown) => {
				if (controller.signal.aborted) return;
				if (failure instanceof OrganizationRequestError && failure.status === 401) {
					window.location.assign(routes.login);
					return;
				}
				setState({
					status: 'error',
					requestKey,
					message:
						failure instanceof OrganizationRequestError
							? failure.message
							: 'Capabilities could not be loaded. Try again.',
				});
			});
		return () => controller.abort();
	}, [organizationId, requestKey]);

	function pendingChange(pending: boolean) {
		setBusy(pending);
		onPendingChange(pending);
	}

	return (
		<section className={styles.panel} aria-labelledby={headingId}>
			<div className={styles.heading}>
				<div>
					<h3 id={headingId}>Manager capabilities</h3>
					<p>Control which product areas this organization may use.</p>
				</div>
				{currentState.status === 'ready' ? (
					<span className={styles.count}>
						{currentState.items.filter((item) => item.effectiveStatus === 'ENABLED').length}{' '}
						active
					</span>
				) : null}
			</div>
			{currentState.status === 'loading' ? (
				<p className={styles.loading} role="status">
					Loading capabilities…
				</p>
			) : currentState.status === 'error' ? (
				<div className={styles.problem}>
					<p role="alert">{currentState.message}</p>
					<Button
						icon={RefreshIcon}
						variant="secondary"
						size="sm"
						width="auto"
						onClick={() => setReloadKey((value) => value + 1)}
					>
						Try again
					</Button>
				</div>
			) : (
				<ul className={styles.list} aria-busy={busy}>
					{currentState.items.map((entitlement) => (
						<OrganizationEntitlementRow
							key={`${entitlement.featureKey}:${String(entitlement.version)}`}
							organizationId={organizationId}
							entitlement={entitlement}
							canManage={canManage}
							disabled={busy}
							onPendingChange={pendingChange}
							onReload={() => setReloadKey((value) => value + 1)}
							onSaved={(updated) =>
								setState((current) =>
									current.status === 'ready' && current.requestKey === requestKey
										? {
												status: 'ready',
												requestKey,
												items: current.items.map((item) =>
													item.featureKey === updated.featureKey ? updated : item,
												),
											}
										: current,
								)
							}
						/>
					))}
				</ul>
			)}
		</section>
	);
}
