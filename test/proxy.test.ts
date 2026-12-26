import { NextRequest } from 'next/server';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { proxy } from '@/proxy';

afterEach(() => vi.unstubAllEnvs());

describe('admin content security policy', () => {
	it('replaces supplied nonces and reports a fresh production policy per page', () => {
		vi.stubEnv('NODE_ENV', 'production');
		const request = new NextRequest('https://admin.example.com/login', {
			headers: { 'x-nonce': 'untrusted', 'Content-Security-Policy': "script-src 'unsafe-inline'" },
		});
		const first = proxy(request).headers;
		const second = proxy(request).headers;
		const policy = first.get('content-security-policy-report-only');
		const nonce = first.get('x-middleware-request-x-nonce');
		expect(nonce).toBeTruthy();
		expect(nonce).not.toBe('untrusted');
		expect(second.get('x-middleware-request-x-nonce')).not.toBe(nonce);
		expect(policy).toContain(`'nonce-${nonce}' 'strict-dynamic'`);
		expect(policy).toContain(`style-src 'self' 'nonce-${nonce}'`);
		expect(policy).toContain("frame-ancestors 'none'");
		expect(policy).not.toMatch(/unsafe-inline|unsafe-eval/u);
		expect(first.get('x-middleware-request-content-security-policy')).toContain(`'nonce-${nonce}'`);
		expect(first.get('cache-control')).toContain('no-store');
	});
});
