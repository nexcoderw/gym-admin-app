import { NextResponse } from 'next/server';

import { getMetrics } from '@/lib/server/endpoints/dashboard/get-metrics';
import { BffError, errorResponse, privateHeaders } from '@/lib/server/http/errors';
import { readContext } from '@/lib/server/http/request';

export const runtime = 'nodejs';

export async function GET(request: Request) {
	try {
		return NextResponse.json(await getMetrics(query(request), readContext(request)), {
			headers: privateHeaders,
		});
	} catch (error) {
		return errorResponse(error);
	}
}

function query(request: Request): Record<string, string> {
	const params = new URL(request.url).searchParams;
	const result: Record<string, string> = {};
	for (const [key, value] of params) {
		if (Object.hasOwn(result, key) || !['fromDate', 'toDate', 'scope'].includes(key)) {
			throw new BffError(400, 'INVALID_INPUT', 'Choose a valid dashboard date range.');
		}
		result[key] = value;
	}
	return result;
}
