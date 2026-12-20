import { NextResponse } from 'next/server';
import { serverApiFetch } from '@/lib/api-server';

export async function DELETE(_request, { params }) {
  const { id, attId } = await params;
  const result = await serverApiFetch(
    `/api/notes/${encodeURIComponent(id)}/attachments/${encodeURIComponent(attId)}`,
    { method: 'DELETE' }
  );

  if (!result.ok) {
    return NextResponse.json({ error: result.error }, { status: result.status });
  }
  return NextResponse.json({ data: result.data }, { status: 200 });
}
