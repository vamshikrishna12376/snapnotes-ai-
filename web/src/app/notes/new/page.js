import { redirect } from 'next/navigation';
import Navbar from '@/components/Navbar';
import NoteEditor from '@/components/NoteEditor';
import { getCurrentUser } from '@/lib/api-server';
import { PUBLIC_API_URL } from '@/lib/config';

export const dynamic = 'force-dynamic';

export const metadata = {
  title: 'New note · SnapNotes AI',
};

export default async function NewNotePage() {
  const user = await getCurrentUser();
  if (!user) {
    redirect('/login');
  }

  return (
    <div className="min-h-screen flex flex-col">
      <Navbar user={user} />
      <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-8 sm:px-6">
        <NoteEditor initialNote={null} publicApiUrl={PUBLIC_API_URL} />
      </main>
    </div>
  );
}
