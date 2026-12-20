'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import DeleteConfirmModal from './DeleteConfirmModal';
import { formatBytes, formatDate, normalizeTag, resolveAttachmentUrl } from '@/lib/format';

export default function NoteEditor({ initialNote = null, publicApiUrl }) {
  const router = useRouter();
  const isNew = !initialNote;

  const [noteId, setNoteId] = useState(initialNote?._id || null);
  const [title, setTitle] = useState(initialNote?.title || '');
  const [content, setContent] = useState(initialNote?.content || '');
  const [summary, setSummary] = useState(initialNote?.summary || '');
  const [tags, setTags] = useState(initialNote?.tags || []);
  const [tagDraft, setTagDraft] = useState('');
  const [attachments, setAttachments] = useState(initialNote?.attachments || []);
  const [updatedAt, setUpdatedAt] = useState(initialNote?.updatedAt || null);

  const [saving, setSaving] = useState(false);
  const [summarizing, setSummarizing] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [showDeleteModal, setShowDeleteModal] = useState(false);
  const [error, setError] = useState('');
  const [statusMessage, setStatusMessage] = useState('');

  function addTagFromDraft() {
    const normalized = normalizeTag(tagDraft);
    if (!normalized) return;
    if (tags.includes(normalized)) {
      setTagDraft('');
      return;
    }
    if (tags.length >= 10) {
      setError('You can add up to 10 tags per note.');
      return;
    }
    setTags((prev) => [...prev, normalized]);
    setTagDraft('');
    setError('');
  }

  function handleTagKeyDown(event) {
    if (event.key === 'Enter' || event.key === ',') {
      event.preventDefault();
      addTagFromDraft();
    }
  }

  function removeTag(tagToRemove) {
    setTags((prev) => prev.filter((t) => t !== tagToRemove));
  }

  async function saveNote({ silent = false } = {}) {
    setError('');
    setStatusMessage('');

    if (!title.trim()) {
      setError('Title is required.');
      return null;
    }

    setSaving(true);
    try {
      const payload = {
        title: title.trim(),
        content,
        summary,
        tags,
      };

      const res = await fetch(noteId ? `/api/notes/${noteId}` : '/api/notes', {
        method: noteId ? 'PUT' : 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });

      const body = await res.json().catch(() => null);
      if (!res.ok) {
        setError(body?.error || 'Could not save note.');
        return null;
      }

      const saved = body.data.note;
      setNoteId(saved._id);
      setTitle(saved.title);
      setContent(saved.content);
      setSummary(saved.summary || '');
      setTags(saved.tags || []);
      setAttachments(saved.attachments || []);
      setUpdatedAt(saved.updatedAt);

      if (!silent) {
        setStatusMessage('Note saved.');
      }

      if (isNew) {
        router.replace(`/notes/${saved._id}`);
      } else {
        router.refresh();
      }
      return saved;
    } catch {
      setError('Network error while saving note.');
      return null;
    } finally {
      setSaving(false);
    }
  }

  async function handleSubmit(event) {
    event.preventDefault();
    await saveNote();
  }

  async function handleFileChange(event) {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;

    setError('');
    setStatusMessage('');

    if (!['image/png', 'image/jpeg', 'application/pdf'].includes(file.type)) {
      setError('Only PNG, JPEG, and PDF files are allowed.');
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      setError('File is too large. Maximum size is 5 MB.');
      return;
    }

    let currentId = noteId;
    if (!currentId) {
      const saved = await saveNote({ silent: true });
      if (!saved) return;
      currentId = saved._id;
    }

    setUploading(true);
    try {
      const formData = new FormData();
      formData.append('file', file);

      const res = await fetch(`/api/notes/${currentId}/attachments`, {
        method: 'POST',
        body: formData,
      });

      const body = await res.json().catch(() => null);
      if (!res.ok) {
        setError(body?.error || 'Upload failed.');
        return;
      }

      setAttachments(body.data.note.attachments || []);
      setStatusMessage('Attachment uploaded.');
    } catch {
      setError('Network error while uploading file.');
    } finally {
      setUploading(false);
    }
  }

  async function handleDeleteAttachment(attId) {
    if (!noteId) return;
    setError('');
    setStatusMessage('');

    try {
      const res = await fetch(`/api/notes/${noteId}/attachments/${attId}`, {
        method: 'DELETE',
      });
      const body = await res.json().catch(() => null);
      if (!res.ok) {
        setError(body?.error || 'Could not remove attachment.');
        return;
      }
      setAttachments(body.data.note.attachments || []);
      setStatusMessage('Attachment removed.');
    } catch {
      setError('Network error while removing attachment.');
    }
  }

  async function handleSummarize() {
    setError('');
    setStatusMessage('');

    if (!title.trim() && !content.trim()) {
      setError('Add some note content before summarizing.');
      return;
    }

    // Save latest edits first so the AI summarizes what is currently on screen.
    const saved = await saveNote({ silent: true });
    if (!saved) return;

    setSummarizing(true);
    try {
      const res = await fetch(`/api/notes/${saved._id}/summarize`, {
        method: 'POST',
      });
      const body = await res.json().catch(() => null);
      if (!res.ok) {
        setError(body?.error || 'Could not generate AI summary.');
        return;
      }

      const updated = body.data.note;
      setSummary(updated.summary || '');
      setTags(updated.tags || []);
      setUpdatedAt(updated.updatedAt);
      setStatusMessage('AI summary and suggested tags updated.');
      router.refresh();
    } catch {
      setError('Network error while generating summary.');
    } finally {
      setSummarizing(false);
    }
  }

  async function handleDeleteNote() {
    if (!noteId) return;
    setDeleting(true);
    setError('');
    try {
      const res = await fetch(`/api/notes/${noteId}`, { method: 'DELETE' });
      const body = await res.json().catch(() => null);
      if (!res.ok) {
        setError(body?.error || 'Could not delete note.');
        setShowDeleteModal(false);
        return;
      }
      router.push('/dashboard');
      router.refresh();
    } catch {
      setError('Network error while deleting note.');
      setShowDeleteModal(false);
    } finally {
      setDeleting(false);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link
          href="/dashboard"
          className="text-sm font-medium text-slate-600 transition hover:text-slate-900"
        >
          ← Back to notes
        </Link>

        <div className="flex flex-wrap items-center gap-2">
          {updatedAt && (
            <span className="mr-2 text-xs text-slate-500">
              Updated {formatDate(updatedAt)}
            </span>
          )}
          <button
            type="button"
            onClick={handleSummarize}
            disabled={summarizing || saving}
            className="rounded-lg border border-indigo-200 bg-indigo-50 px-3.5 py-2 text-sm font-semibold text-indigo-700 transition hover:bg-indigo-100 disabled:opacity-60"
          >
            {summarizing ? 'Summarizing...' : 'Summarize with AI'}
          </button>
          {noteId && (
            <button
              type="button"
              onClick={() => setShowDeleteModal(true)}
              className="rounded-lg border border-red-200 bg-white px-3.5 py-2 text-sm font-medium text-red-600 transition hover:bg-red-50"
            >
              Delete
            </button>
          )}
        </div>
      </div>

      {error && (
        <div
          role="alert"
          className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700"
        >
          {error}
        </div>
      )}

      {statusMessage && (
        <div
          role="status"
          className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-700"
        >
          {statusMessage}
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-3">
        <form
          onSubmit={handleSubmit}
          className="space-y-5 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm lg:col-span-2"
        >
          <div>
            <label htmlFor="note-title" className="block text-sm font-medium text-slate-700">
              Title
            </label>
            <input
              id="note-title"
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g., Azure Deployment Checklist"
              maxLength={200}
              className="mt-1.5 w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-base font-medium text-slate-900 shadow-sm outline-none transition focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100"
            />
          </div>

          <div>
            <label htmlFor="note-content" className="block text-sm font-medium text-slate-700">
              Content
            </label>
            <textarea
              id="note-content"
              rows={12}
              value={content}
              onChange={(e) => setContent(e.target.value)}
              placeholder="Write your note here..."
              className="mt-1.5 w-full resize-y rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm leading-relaxed text-slate-900 shadow-sm outline-none transition focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100"
            />
          </div>

          <div>
            <label htmlFor="note-tags" className="block text-sm font-medium text-slate-700">
              Tags <span className="font-normal text-slate-400">(press Enter to add, max 10)</span>
            </label>
            <div className="mt-1.5 flex gap-2">
              <input
                id="note-tags"
                type="text"
                value={tagDraft}
                onChange={(e) => setTagDraft(e.target.value)}
                onKeyDown={handleTagKeyDown}
                placeholder="e.g., azure, backend"
                className="flex-1 rounded-lg border border-slate-300 px-3.5 py-2 text-sm text-slate-900 shadow-sm outline-none transition focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100"
              />
              <button
                type="button"
                onClick={addTagFromDraft}
                className="rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-2 text-sm font-medium text-slate-700 transition hover:bg-slate-100"
              >
                Add
              </button>
            </div>

            {tags.length > 0 && (
              <div className="mt-3 flex flex-wrap gap-2">
                {tags.map((tag) => (
                  <span
                    key={tag}
                    className="inline-flex items-center gap-1.5 rounded-full bg-slate-100 px-3 py-1 text-xs font-medium text-slate-700"
                  >
                    #{tag}
                    <button
                      type="button"
                      onClick={() => removeTag(tag)}
                      aria-label={`Remove tag ${tag}`}
                      className="rounded-full text-slate-400 transition hover:text-slate-700"
                    >
                      ×
                    </button>
                  </span>
                ))}
              </div>
            )}
          </div>

          <div className="flex justify-end border-t border-slate-100 pt-4">
            <button
              type="submit"
              disabled={saving || summarizing}
              className="rounded-lg bg-indigo-600 px-5 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-indigo-700 disabled:opacity-60"
            >
              {saving ? 'Saving...' : noteId ? 'Save changes' : 'Create note'}
            </button>
          </div>
        </form>

        <aside className="space-y-6">
          <section className="rounded-2xl border border-indigo-100 bg-gradient-to-b from-indigo-50/70 to-white p-5 shadow-sm">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-semibold text-slate-900">AI Summary</h2>
              {summary && (
                <span className="rounded-full bg-indigo-100 px-2 py-0.5 text-[11px] font-medium text-indigo-700">
                  Generated
                </span>
              )}
            </div>
            {summary ? (
              <p className="mt-3 text-sm leading-relaxed text-slate-700">{summary}</p>
            ) : (
              <p className="mt-3 text-sm text-slate-500">
                Click &ldquo;Summarize with AI&rdquo; to generate a concise summary and suggested
                tags for this note.
              </p>
            )}
          </section>

          <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-semibold text-slate-900">
                Attachments ({attachments.length})
              </h2>
              <label className="cursor-pointer rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-medium text-slate-700 transition hover:bg-slate-100">
                {uploading ? 'Uploading...' : '+ Upload'}
                <input
                  type="file"
                  accept=".png,.jpg,.jpeg,.pdf,image/png,image/jpeg,application/pdf"
                  onChange={handleFileChange}
                  disabled={uploading}
                  className="sr-only"
                />
              </label>
            </div>
            <p className="mt-1 text-xs text-slate-500">PNG, JPEG, or PDF up to 5 MB.</p>

            {attachments.length === 0 ? (
              <p className="mt-4 text-sm text-slate-500">No files attached yet.</p>
            ) : (
              <ul className="mt-4 space-y-2.5">
                {attachments.map((att) => {
                  const href = resolveAttachmentUrl(att.url, publicApiUrl);
                  const isImage = att.mimeType?.startsWith('image/');
                  return (
                    <li
                      key={att._id}
                      className="flex items-center justify-between gap-3 rounded-xl border border-slate-100 bg-slate-50 p-3"
                    >
                      <div className="min-w-0 flex-1">
                        <a
                          href={href}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="block truncate text-sm font-medium text-indigo-700 hover:underline"
                        >
                          {att.filename}
                        </a>
                        <p className="text-xs text-slate-500">
                          {isImage ? 'Image' : 'PDF'} · {formatBytes(att.size)}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleDeleteAttachment(att._id)}
                        className="shrink-0 rounded-md px-2 py-1 text-xs font-medium text-red-600 transition hover:bg-red-50"
                      >
                        Remove
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
          </section>
        </aside>
      </div>

      <DeleteConfirmModal
        open={showDeleteModal}
        loading={deleting}
        onCancel={() => setShowDeleteModal(false)}
        onConfirm={handleDeleteNote}
      />
    </div>
  );
}
