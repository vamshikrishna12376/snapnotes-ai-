import { NextResponse } from 'next/server';
import { serverApiFetch } from '@/lib/api-server';

export async function GET(_request, { params }) {
  const { id } = await params;
  const result = await serverApiFetch(`/api/notes/${encodeURIComponent(id)}`);
  if (!result.ok) {
    return NextResponse.json({ error: result.error }, { status: result.status });
  }
  return NextResponse.json({ data: result.data }, { status: 200 });
}

export async function PUT(request, { params }) {
  const { id } = await params;
  let body;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON body' }, { status: 400 });
  }

  const result = await serverApiFetch(`/api/notes/${encodeURIComponent(id)}`, {
    method: 'PUT',
    body: JSON.stringify(body),
  });

  if (!result.ok) {
    return NextResponse.json({ error: result.error }, { status: result.status });
  }
  return NextResponse.json({ data: result.data }, { status: 200 });
}

export async function DELETE(_request, { params }) {
  const { id } = await params;
  const result = await serverApiFetch(`/api/notes/${encodeURIComponent(id)}`, {
    method: 'DELETE',
  });

  if (!result.ok) {
    return NextResponse.json({ error: result.error }, { status: result.status });
  }
  return NextResponse.json({ data: result.data }, { status: 200 });
}
