import { NextResponse } from 'next/server';
import { serverApiFetch } from '@/lib/api-server';

export async function POST(request, { params }) {
  const { id } = await params;
  let formData;
  try {
    formData = await request.formData();
  } catch {
    return NextResponse.json({ error: 'Invalid multipart upload' }, { status: 400 });
  }

  const file = formData.get('file');
  if (!file) {
    return NextResponse.json({ error: 'Please select a file to upload' }, { status: 400 });
  }

  const forwardForm = new FormData();
  forwardForm.append('file', file);

  const result = await serverApiFetch(`/api/notes/${encodeURIComponent(id)}/attachments`, {
    method: 'POST',
    body: forwardForm,
  });

  if (!result.ok) {
    return NextResponse.json({ error: result.error }, { status: result.status });
  }
  return NextResponse.json({ data: result.data }, { status: 201 });
}
