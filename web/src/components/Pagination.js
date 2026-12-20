import Link from 'next/link';

export default function Pagination({ page, totalPages, search, tag }) {
  if (totalPages <= 1) return null;

  function buildHref(targetPage) {
    const params = new URLSearchParams();
    if (search) params.set('search', search);
    if (tag) params.set('tag', tag);
    params.set('page', String(targetPage));
    return `/dashboard?${params.toString()}`;
  }

  return (
    <nav className="flex items-center justify-center gap-3 pt-4" aria-label="Pagination">
      {page > 1 ? (
        <Link
          href={buildHref(page - 1)}
          className="rounded-lg border border-slate-200 bg-white px-3.5 py-1.5 text-sm font-medium text-slate-700 transition hover:bg-slate-50"
        >
          Previous
        </Link>
      ) : (
        <span className="rounded-lg border border-slate-100 bg-slate-50 px-3.5 py-1.5 text-sm font-medium text-slate-400">
          Previous
        </span>
      )}

      <span className="text-sm text-slate-600">
        Page <strong className="font-semibold text-slate-900">{page}</strong> of{' '}
        <strong className="font-semibold text-slate-900">{totalPages}</strong>
      </span>

      {page < totalPages ? (
        <Link
          href={buildHref(page + 1)}
          className="rounded-lg border border-slate-200 bg-white px-3.5 py-1.5 text-sm font-medium text-slate-700 transition hover:bg-slate-50"
        >
          Next
        </Link>
      ) : (
        <span className="rounded-lg border border-slate-100 bg-slate-50 px-3.5 py-1.5 text-sm font-medium text-slate-400">
          Next
        </span>
      )}
    </nav>
  );
}
