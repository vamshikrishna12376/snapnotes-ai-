const express = require('express');
const rateLimit = require('express-rate-limit');
const notesController = require('../controllers/notes.controller');
const { requireAuth } = require('../middleware/auth.middleware');
const { validate } = require('../middleware/validate.middleware');
const { uploadSingleFile } = require('../middleware/upload.middleware');
const { env } = require('../config/env');
const {
  createNoteSchema,
  updateNoteSchema,
  listNotesQuerySchema,
} = require('../utils/validators');

const router = express.Router();

// Every notes route requires a valid JWT and is scoped to req.user._id.
router.use(requireAuth);

// Limit AI summarization per authenticated user (default: 10 summaries / hour).
const summarizeLimiter = rateLimit({
  windowMs: 60 * 60 * 1000,
  max: env.summarizeRateLimitMax,
  standardHeaders: true,
  legacyHeaders: false,
  keyGenerator: (req) => String(req.user._id),
  message: { error: 'Summary limit reached (10 per hour). Please try again later.' },
});

router.get('/', validate(listNotesQuerySchema, 'query'), notesController.listNotes);
router.post('/', validate(createNoteSchema), notesController.createNote);
router.get('/:id', notesController.getNote);
router.put('/:id', validate(updateNoteSchema), notesController.updateNote);
router.delete('/:id', notesController.deleteNote);

router.post('/:id/attachments', uploadSingleFile, notesController.addAttachment);
router.delete('/:id/attachments/:attId', notesController.deleteAttachment);
router.post('/:id/summarize', summarizeLimiter, notesController.summarizeNote);

module.exports = router;
