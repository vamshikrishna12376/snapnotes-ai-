'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useDebounce } from '@/hooks/useDebounce';

export default function DashboardControls({ initialSearch, activeTag, availableTags }) {
  const router = useRouter();
  const [searchInput, setSearchInput] = useState(initialSearch || '');
  const debouncedSearch = useDebounce(searchInput, 350);

  // Sync debounced search text into URL params so the Server Component re-fetches.
  useEffect(() => {
    const trimmed = debouncedSearch.trim();
    if (trimmed === (initialSearch || '').trim()) return;

    const params = new URLSearchParams();
    if (trimmed) params.set('search', trimmed);
    if (activeTag) params.set('tag', activeTag);
    params.set('page', '1');

    const query = params.toString();
    router.push(query ? `/dashboard?${query}` : '/dashboard');
  }, [debouncedSearch, initialSearch, activeTag, router]);

  function selectTag(tag) {
    const params = new URLSearchParams();
    const trimmed = searchInput.trim();
    if (trimmed) params.set('search', trimmed);
    if (tag && tag !== activeTag) params.set('tag', tag);
    params.set('page', '1');

    const query = params.toString();
    router.push(query ? `/dashboard?${query}` : '/dashboard');
  }

  function clearAll() {
    setSearchInput('');
    router.push('/dashboard');
  }

  const hasFilters = Boolean(searchInput.trim() || activeTag);

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
        <div className="relative flex-1">
          <label htmlFor="notes-search" className="sr-only">
            Search notes
          </label>
          <input
            id="notes-search"
            type="search"
            value={searchInput}
            onChange={(e) => setSearchInput(e.target.value)}
            placeholder="Search notes by title or content..."
            className="w-full rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm text-slate-900 shadow-sm outline-none transition placeholder:text-slate-400 focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100"
          />
        </div>

        {hasFilters && (
          <button
            type="button"
            onClick={clearAll}
            className="rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-medium text-slate-600 transition hover:bg-slate-50 hover:text-slate-900"
          >
            Clear filters
          </button>
        )}
      </div>

      {availableTags.length > 0 && (
        <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Filter by tag">
          <button
            type="button"
            onClick={() => selectTag('')}
            className={`rounded-full px-3 py-1 text-xs font-medium transition ${
              !activeTag
                ? 'bg-indigo-600 text-white shadow-sm'
                : 'border border-slate-200 bg-white text-slate-600 hover:border-slate-300 hover:text-slate-900'
            }`}
          >
            All
          </button>
          {availableTags.map((tag) => {
            const isSelected = activeTag === tag;
            return (
              <button
                key={tag}
                type="button"
                onClick={() => selectTag(tag)}
                className={`rounded-full px-3 py-1 text-xs font-medium transition ${
                  isSelected
                    ? 'bg-indigo-600 text-white shadow-sm'
                    : 'border border-slate-200 bg-white text-slate-600 hover:border-indigo-300 hover:text-indigo-700'
                }`}
              >
                #{tag}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
