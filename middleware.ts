import { NextRequest, NextResponse } from 'next/server';
import { updateSession } from './lib/supabase/middleware';

// Keep preview opt-in so the dashboard access gate is enabled by default.
const allowUiPreviewWithoutLogin = process.env.ALLOW_UI_PREVIEW_WITHOUT_LOGIN === 'true';

export async function middleware(request: NextRequest) {
  const { response, user } = await updateSession(request);
  const { pathname, search } = request.nextUrl;
  const isApiRequest = pathname.startsWith('/api/');
  const isPublicAuthPage = ['/login', '/forgot-password', '/reset-password', '/auth/callback'].includes(pathname);
  const isLoginPage = pathname === '/login';

  if (isApiRequest) {
    return response;
  }

  if (allowUiPreviewWithoutLogin) {
    return response;
  }

  if (!user && !isPublicAuthPage) {
    const loginUrl = request.nextUrl.clone();
    loginUrl.pathname = '/login';
    loginUrl.search = '';
    loginUrl.searchParams.set('next', `${pathname}${search}`);
    return carrySessionCookies(response, NextResponse.redirect(loginUrl));
  }

  if (user && isLoginPage) {
    const workspaceUrl = request.nextUrl.clone();
    workspaceUrl.pathname = '/performance/overview';
    workspaceUrl.search = '';
    return carrySessionCookies(response, NextResponse.redirect(workspaceUrl));
  }

  return response;
}

function carrySessionCookies(source: NextResponse, target: NextResponse) {
  source.cookies.getAll().forEach(cookie => target.cookies.set(cookie));
  return target;
}

export const config = {
  matcher: [
    /*
     * Match all request paths except for the ones starting with:
     * - _next/static (static files)
     * - _next/image (image optimization files)
     * - favicon.ico (favicon file)
     * Feel free to modify this pattern to include more paths.
     */
    '/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)',
  ],
};
