import { NextRequest } from 'next/server';
import { UnauthorizedError } from '../api/errors';

export function requireAutomationToken(request: NextRequest) {
  const expected = process.env.AUTOMATION_API_TOKEN;
  const authHeader = request.headers.get('authorization') || '';

  if (!expected) {
    throw new UnauthorizedError('AUTOMATION_API_TOKEN is not configured.');
  }

  if (authHeader !== `Bearer ${expected}`) {
    throw new UnauthorizedError('Invalid automation token.');
  }
}
