import { NextResponse } from 'next/server';
import { serverApiFetch } from '@/lib/api-server';

export async function POST(_request, { params }) {
  const { id } = await params;
  const result = await serverApiFetch(`/api/notes/${encodeURIComponent(id)}/summarize`, {
    method: 'POST',
  });

  if (!result.ok) {
    return NextResponse.json({ error: result.error }, { status: result.status });
  }
  return NextResponse.json({ data: result.data }, { status: 200 });
}
