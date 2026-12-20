import { notFound, redirect } from 'next/navigation';
import Navbar from '@/components/Navbar';
import NoteEditor from '@/components/NoteEditor';
import { getCurrentUser, serverApiFetch } from '@/lib/api-server';
import { PUBLIC_API_URL } from '@/lib/config';

export const dynamic = 'force-dynamic';

export const metadata = {
  title: 'Edit note · SnapNotes AI',
};

export default async function NoteDetailPage({ params }) {
  const user = await getCurrentUser();
  if (!user) {
    redirect('/login');
  }

  const { id } = await params;
  const result = await serverApiFetch(`/api/notes/${encodeURIComponent(id)}`);

  if (result.status === 404 || result.status === 400) {
    notFound();
  }

  if (!result.ok || !result.data?.note) {
    throw new Error(result.error || 'Failed to load note');
  }

  return (
    <div className="min-h-screen flex flex-col">
      <Navbar user={user} />
      <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-8 sm:px-6">
        <NoteEditor initialNote={result.data.note} publicApiUrl={PUBLIC_API_URL} />
      </main>
    </div>
  );
}
