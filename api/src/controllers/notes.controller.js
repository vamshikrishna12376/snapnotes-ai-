const mongoose = require('mongoose');
const Note = require('../models/Note');
const storageService = require('../services/storage.service');
const aiService = require('../services/ai.service');
const ApiError = require('../utils/ApiError');
const asyncHandler = require('../utils/asyncHandler');

function ensureValidObjectId(id, label = 'note') {
  if (!mongoose.Types.ObjectId.isValid(id)) {
    throw new ApiError(400, `Invalid ${label} ID`);
  }
}

/**
 * Resolve read URLs for attachments so Azure Blob can return time-limited SAS URLs
 * without mutating the stored URL in MongoDB.
 */
async function presentNote(noteDoc) {
  const note = noteDoc.toJSON ? noteDoc.toJSON() : { ...noteDoc };
  if (Array.isArray(note.attachments) && note.attachments.length > 0) {
    note.attachments = await Promise.all(
      note.attachments.map(async (att) => ({
        ...att,
        url: await storageService.getReadUrl(att.storedName, att.url),
      }))
    );
  }
  return note;
}

function escapeRegex(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function isTextIndexUnsupported(err) {
  const msg = String(err?.message || '').toLowerCase();
  return (
    err?.code === 27 ||
    err?.codeName === 'IndexNotFound' ||
    msg.includes('text index required') ||
    msg.includes('text search is not supported') ||
    msg.includes('index is missing')
  );
}

/**
 * GET /api/notes?search=&tag=&page=1&limit=10
 */
const listNotes = asyncHandler(async (req, res) => {
  const { search, tag, page, limit } = req.query;

  // Always scope queries to the authenticated user.
  const baseFilter = { user: req.user._id };

  if (tag) {
    baseFilter.tags = tag;
  }

  const filter = search ? { ...baseFilter, $text: { $search: search } } : baseFilter;
  const skip = (page - 1) * limit;

  let rawNotes;
  let total;

  try {
    [rawNotes, total] = await Promise.all([
      Note.find(filter).sort({ createdAt: -1 }).skip(skip).limit(limit),
      Note.countDocuments(filter),
    ]);
  } catch (err) {
    // Cosmos DB for MongoDB tiers/versions sometimes disallow $text queries or lack text indexes.
    // Fall back gracefully to an escaped case-insensitive regex search on title and content.
    if (search && isTextIndexUnsupported(err)) {
      const regex = new RegExp(escapeRegex(search), 'i');
      const regexFilter = {
        ...baseFilter,
        $or: [{ title: regex }, { content: regex }],
      };
      [rawNotes, total] = await Promise.all([
        Note.find(regexFilter).sort({ createdAt: -1 }).skip(skip).limit(limit),
        Note.countDocuments(regexFilter),
      ]);
    } else {
      throw err;
    }
  }

  const notes = await Promise.all(rawNotes.map((n) => presentNote(n)));
  const totalPages = total === 0 ? 1 : Math.ceil(total / limit);

  return res.status(200).json({
    data: {
      notes,
      page,
      limit,
      total,
      totalPages,
    },
  });
});

/**
 * POST /api/notes
 */
const createNote = asyncHandler(async (req, res) => {
  const { title, content, summary, tags } = req.body;

  const note = await Note.create({
    user: req.user._id,
    title,
    content,
    summary: summary || '',
    tags,
  });

  return res.status(201).json({ data: { note: await presentNote(note) } });
});

/**
 * GET /api/notes/:id
 */
const getNote = asyncHandler(async (req, res) => {
  ensureValidObjectId(req.params.id, 'note');

  // Returning 404 (not 403) avoids revealing whether another user's note exists.
  const note = await Note.findOne({ _id: req.params.id, user: req.user._id });
  if (!note) {
    throw new ApiError(404, 'Note not found');
  }

  return res.status(200).json({ data: { note: await presentNote(note) } });
});

/**
 * PUT /api/notes/:id
 */
const updateNote = asyncHandler(async (req, res) => {
  ensureValidObjectId(req.params.id, 'note');

  const updates = {};
  for (const field of ['title', 'content', 'summary', 'tags']) {
    if (req.body[field] !== undefined) {
      updates[field] = req.body[field];
    }
  }

  const note = await Note.findOneAndUpdate(
    { _id: req.params.id, user: req.user._id },
    { $set: updates },
    { new: true, runValidators: true }
  );

  if (!note) {
    throw new ApiError(404, 'Note not found');
  }

  return res.status(200).json({ data: { note: await presentNote(note) } });
});

/**
 * DELETE /api/notes/:id
 */
const deleteNote = asyncHandler(async (req, res) => {
  ensureValidObjectId(req.params.id, 'note');

  const note = await Note.findOneAndDelete({ _id: req.params.id, user: req.user._id });
  if (!note) {
    throw new ApiError(404, 'Note not found');
  }

  // Clean up all attached files from disk or Blob Storage.
  await Promise.all(note.attachments.map((att) => storageService.remove(att.storedName)));

  return res.status(200).json({ data: { deleted: true, id: String(note._id) } });
});

/**
 * POST /api/notes/:id/attachments (multipart, field name "file")
 */
const addAttachment = asyncHandler(async (req, res) => {
  ensureValidObjectId(req.params.id, 'note');

  if (!req.file) {
    throw new ApiError(400, 'Please attach a file using the "file" field');
  }

  // Verify ownership BEFORE writing the uploaded buffer to storage.
  const note = await Note.findOne({ _id: req.params.id, user: req.user._id });
  if (!note) {
    throw new ApiError(404, 'Note not found');
  }

  const { storedName, url } = await storageService.save(req.file);

  note.attachments.push({
    // Keep original name strictly for display (sanitized of directory segments).
    filename: req.file.originalname.replace(/^.*[/\\]/, '').slice(0, 255) || storedName,
    storedName,
    mimeType: req.file.mimetype,
    size: req.file.size,
    url,
  });

  await note.save();

  return res.status(201).json({ data: { note: await presentNote(note) } });
});

/**
 * DELETE /api/notes/:id/attachments/:attId
 */
const deleteAttachment = asyncHandler(async (req, res) => {
  ensureValidObjectId(req.params.id, 'note');
  ensureValidObjectId(req.params.attId, 'attachment');

  const note = await Note.findOne({ _id: req.params.id, user: req.user._id });
  if (!note) {
    throw new ApiError(404, 'Note not found');
  }

  const attachment = note.attachments.id(req.params.attId);
  if (!attachment) {
    throw new ApiError(404, 'Attachment not found');
  }

  const { storedName } = attachment;
  attachment.deleteOne();
  await note.save();

  await storageService.remove(storedName);

  return res.status(200).json({ data: { note: await presentNote(note) } });
});

/**
 * POST /api/notes/:id/summarize
 */
const summarizeNote = asyncHandler(async (req, res) => {
  ensureValidObjectId(req.params.id, 'note');

  const note = await Note.findOne({ _id: req.params.id, user: req.user._id });
  if (!note) {
    throw new ApiError(404, 'Note not found');
  }

  if (!note.content || !note.content.trim()) {
    throw new ApiError(400, 'Add some note content before summarizing');
  }

  const { summary, tags: suggestedTags } = await aiService.summarizeNote({
    title: note.title,
    content: note.content,
  });

  // Merge suggested tags with existing tags, deduplicate, and cap at 10.
  const mergedTags = Array.from(new Set([...(note.tags || []), ...suggestedTags])).slice(0, 10);

  note.summary = summary;
  note.tags = mergedTags;
  await note.save();

  return res.status(200).json({ data: { note: await presentNote(note) } });
});

module.exports = {
  listNotes,
  createNote,
  getNote,
  updateNote,
  deleteNote,
  addAttachment,
  deleteAttachment,
  summarizeNote,
  presentNote,
};
