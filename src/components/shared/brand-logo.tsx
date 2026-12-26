import styles from './brand-logo.module.css';

/** The N monogram is decorative alongside the accessible Albert Sans wordmark. */
export function BrandLogo({
	subtitle = 'Gym platform',
	tone = 'default',
}: {
	readonly subtitle?: string;
	/** `inverse` is for placement on the solid primary surface. */
	readonly tone?: 'default' | 'inverse';
}) {
	return (
		<div className={styles.logo} data-tone={tone}>
			<span className={styles.mark} aria-hidden="true" />
			<div className={styles.wordmark}>
				<span className={styles.name}>NEXCODE</span>
				<span className={styles.subtitle}>{subtitle}</span>
			</div>
		</div>
	);
}
