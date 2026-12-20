import Link from 'next/link';
import { formatDate } from '@/lib/format';

export default function NoteCard({ note }) {
  const preview = note.summary || note.content || 'No content yet.';
  const attachmentCount = Array.isArray(note.attachments) ? note.attachments.length : 0;

  return (
    <Link
      href={`/notes/${note._id}`}
      className="group flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-5 shadow-sm transition hover:-translate-y-0.5 hover:border-indigo-300 hover:shadow-md"
    >
      <div>
        <div className="flex items-start justify-between gap-2">
          <h2 className="line-clamp-1 text-base font-semibold text-slate-900 group-hover:text-indigo-700">
            {note.title}
          </h2>
          {note.summary && (
            <span className="shrink-0 rounded-full bg-indigo-50 px-2 py-0.5 text-[11px] font-medium text-indigo-700">
              AI summary
            </span>
          )}
        </div>

        <p className="mt-2 line-clamp-3 text-sm leading-relaxed text-slate-600">
          {preview}
        </p>

        {note.tags && note.tags.length > 0 && (
          <div className="mt-4 flex flex-wrap gap-1.5">
            {note.tags.slice(0, 4).map((tag) => (
              <span
                key={tag}
                className="rounded-md bg-slate-100 px-2 py-0.5 text-xs font-medium text-slate-600"
              >
                #{tag}
              </span>
            ))}
            {note.tags.length > 4 && (
              <span className="px-1 text-xs text-slate-400">+{note.tags.length - 4}</span>
            )}
          </div>
        )}
      </div>

      <div className="mt-5 flex items-center justify-between border-t border-slate-100 pt-3 text-xs text-slate-500">
        <span>{formatDate(note.updatedAt || note.createdAt)}</span>
        {attachmentCount > 0 && (
          <span className="font-medium text-slate-600">
            {attachmentCount} {attachmentCount === 1 ? 'file' : 'files'}
          </span>
        )}
      </div>
    </Link>
  );
}
