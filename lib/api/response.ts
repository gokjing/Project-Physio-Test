import { NextResponse } from 'next/server';

export function ok<T>(data: T, meta?: any) {
  return NextResponse.json({ data, meta }, { status: 200 });
}

export function created<T>(data: T) {
  return NextResponse.json({ data }, { status: 201 });
}

export function paginated<T>(data: T[], total: number, page: number, limit: number) {
  return NextResponse.json({
    data,
    meta: {
      total,
      page,
      limit,
      pages: Math.ceil(total / limit)
    }
  }, { status: 200 });
}

export function err(error: any) {
  const status = error.statusCode || 500;
  const message = error.message || 'Internal Server Error';
  const code = error.code || 'INTERNAL_SERVER_ERROR';
  const details = error.details || undefined;

  return NextResponse.json({
    error: {
      message,
      code,
      details
    }
  }, { status });
}
