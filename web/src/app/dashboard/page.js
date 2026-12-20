import Link from 'next/link';
import { redirect } from 'next/navigation';
import Navbar from '@/components/Navbar';
import DashboardControls from '@/components/DashboardControls';
import NoteCard from '@/components/NoteCard';
import Pagination from '@/components/Pagination';
import { getCurrentUser, serverApiFetch } from '@/lib/api-server';

export const dynamic = 'force-dynamic';

export const metadata = {
  title: 'Dashboard · SnapNotes AI',
};

export default async function DashboardPage({ searchParams }) {
  const user = await getCurrentUser();
  if (!user) {
    redirect('/login');
  }

  const resolvedParams = await searchParams;
  const search = typeof resolvedParams?.search === 'string' ? resolvedParams.search.trim() : '';
  const tag = typeof resolvedParams?.tag === 'string' ? resolvedParams.tag.trim().toLowerCase() : '';
  const page = Math.max(1, Number(resolvedParams?.page) || 1);
  const limit = 9;

  const query = new URLSearchParams({
    page: String(page),
    limit: String(limit),
  });
  if (search) query.set('search', search);
  if (tag) query.set('tag', tag);

  // Also grab a small unfiltered batch to populate tag chips cleanly.
  const [notesResult, allTagsResult] = await Promise.all([
    serverApiFetch(`/api/notes?${query.toString()}`),
    serverApiFetch('/api/notes?page=1&limit=50'),
  ]);

  const notes = notesResult.ok ? notesResult.data?.notes || [] : [];
  const total = notesResult.ok ? notesResult.data?.total || 0 : 0;
  const totalPages = notesResult.ok ? notesResult.data?.totalPages || 1 : 1;

  const tagSet = new Set();
  if (allTagsResult.ok) {
    for (const n of allTagsResult.data?.notes || []) {
      for (const t of n.tags || []) tagSet.add(t);
    }
  }
  if (tag) tagSet.add(tag);
  const availableTags = Array.from(tagSet).sort();

  return (
    <div className="min-h-screen flex flex-col">
      <Navbar user={user} />

      <main className="mx-auto w-full max-w-6xl flex-1 space-y-6 px-4 py-8 sm:px-6">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-slate-900">Your notes</h1>
            <p className="mt-1 text-sm text-slate-600">
              {total} {total === 1 ? 'note' : 'notes'}
              {search ? ` matching “${search}”` : ''}
              {tag ? ` tagged #${tag}` : ''}
            </p>
          </div>
          <Link
            href="/notes/new"
            className="rounded-xl bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-indigo-700"
          >
            + New note
          </Link>
        </div>

        <DashboardControls
          initialSearch={search}
          activeTag={tag}
          availableTags={availableTags}
        />

        {!notesResult.ok ? (
          <div
            role="alert"
            className="rounded-2xl border border-red-200 bg-red-50 px-5 py-4 text-sm text-red-700"
          >
            {notesResult.error}
          </div>
        ) : notes.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-slate-300 bg-white px-6 py-16 text-center">
            <h2 className="text-base font-semibold text-slate-900">
              {search || tag ? 'No matching notes' : 'No notes yet'}
            </h2>
            <p className="mt-1 text-sm text-slate-500">
              {search || tag
                ? 'Try clearing your search or choosing a different tag.'
                : 'Create your first note to start organizing your ideas.'}
            </p>
            <Link
              href="/notes/new"
              className="mt-5 inline-flex rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white transition hover:bg-indigo-700"
            >
              Create a note
            </Link>
          </div>
        ) : (
          <>
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {notes.map((note) => (
                <NoteCard key={note._id} note={note} />
              ))}
            </div>
            <Pagination page={page} totalPages={totalPages} search={search} tag={tag} />
          </>
        )}
      </main>
    </div>
  );
}
