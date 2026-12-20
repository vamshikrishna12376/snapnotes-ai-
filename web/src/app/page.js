import Link from 'next/link';
import Navbar from '@/components/Navbar';
import { getCurrentUser } from '@/lib/api-server';

export const dynamic = 'force-dynamic';

const features = [
  {
    title: 'Fast, searchable notes',
    description: 'Write notes with tags and find anything quickly using full-text search and filters.',
  },
  {
    title: 'Images & PDF attachments',
    description: 'Attach diagrams, screenshots, or reference PDFs directly to your notes (up to 5 MB).',
  },
  {
    title: 'One-click AI summaries',
    description: 'Turn long notes into crisp summaries and suggested tags powered by your chosen LLM.',
  },
];

export default async function HomePage() {
  const user = await getCurrentUser();

  return (
    <div className="min-h-screen flex flex-col">
      <Navbar user={user} />

      <main className="mx-auto flex w-full max-w-6xl flex-1 flex-col justify-center px-4 py-16 sm:px-6">
        <section className="mx-auto max-w-3xl text-center">
          <span className="inline-flex items-center rounded-full border border-indigo-200 bg-indigo-50 px-3 py-1 text-xs font-semibold text-indigo-700">
            Simple cloud notes, powered by AI
          </span>
          <h1 className="mt-6 text-4xl font-extrabold tracking-tight text-slate-900 sm:text-5xl">
            Capture ideas, attach files, and summarize in one click.
          </h1>
          <p className="mt-4 text-lg leading-relaxed text-slate-600">
            SnapNotes AI keeps your notes organized, searchable, and concise—backed by Express,
            MongoDB, Azure Blob Storage, and provider-agnostic AI summarization.
          </p>

          <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
            {user ? (
              <Link
                href="/dashboard"
                className="rounded-xl bg-indigo-600 px-6 py-3 text-sm font-semibold text-white shadow-sm transition hover:bg-indigo-700"
              >
                Go to your dashboard
              </Link>
            ) : (
              <>
                <Link
                  href="/register"
                  className="rounded-xl bg-indigo-600 px-6 py-3 text-sm font-semibold text-white shadow-sm transition hover:bg-indigo-700"
                >
                  Create free account
                </Link>
                <Link
                  href="/login"
                  className="rounded-xl border border-slate-200 bg-white px-6 py-3 text-sm font-semibold text-slate-700 shadow-sm transition hover:bg-slate-50"
                >
                  Log in
                </Link>
              </>
            )}
          </div>
        </section>

        <section className="mt-16 grid gap-6 sm:grid-cols-3">
          {features.map((feature) => (
            <div
              key={feature.title}
              className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm"
            >
              <h2 className="text-base font-semibold text-slate-900">{feature.title}</h2>
              <p className="mt-2 text-sm leading-relaxed text-slate-600">
                {feature.description}
              </p>
            </div>
          ))}
        </section>
      </main>
    </div>
  );
}
