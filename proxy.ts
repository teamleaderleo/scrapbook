import { type NextRequest } from 'next/server';
import { NextResponse } from 'next/server';
import {
  MACHINE_DASHBOARD_OAUTH_RETURN_COOKIE,
  recoverMachineDashboardOAuthCallback,
} from '@/app/lib/machine-dashboard-oauth';
import { updateSession } from '@/utils/supabase/middleware';

export async function proxy(request: NextRequest) {
  const recoveredCallback = recoverMachineDashboardOAuthCallback(
    request.nextUrl,
    request.cookies.get(MACHINE_DASHBOARD_OAUTH_RETURN_COOKIE)?.value
  );
  if (recoveredCallback) return NextResponse.redirect(recoveredCallback, 307);

  return await updateSession(request);
}

export const config = {
  matcher: [
    { source: '/', has: [{ type: 'query', key: 'code' }] },
    '/auth/:path*',
    '/space/:path*',
    '/machine-health/:path*',
    '/api/machine-health/activity',
    '/api/machine-health/agent-usage/summary',
  ],
};
