import { NextRequest, NextResponse } from 'next/server';
import { exchangeCodeForSession } from '../../../lib/supabase/auth';

export async function GET(request: NextRequest) {
  const code = request.nextUrl.searchParams.get('code');
  const next = safeNextPath(request.nextUrl.searchParams.get('next'));
  const target = request.nextUrl.clone();
  target.pathname = next;
  target.search = '';

  if (code) {
    await exchangeCodeForSession(code).catch(() => null);
  }

  return NextResponse.redirect(target);
}

function safeNextPath(value: string | null) {
  if (!value || !value.startsWith('/') || value.startsWith('//')) {
    return '/performance/overview';
  }

  return value;
}
