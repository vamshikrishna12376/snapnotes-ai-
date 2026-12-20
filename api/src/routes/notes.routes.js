const express = require('express');
const notesController = require('../controllers/notes.controller');
const { requireAuth } = require('../middleware/auth.middleware');
const { validate } = require('../middleware/validate.middleware');
const { uploadSingleFile } = require('../middleware/upload.middleware');
const {
  createNoteSchema,
  updateNoteSchema,
  listNotesQuerySchema,
} = require('../utils/validators');

const router = express.Router();

// Every notes route requires a valid JWT and is scoped to req.user._id.
router.use(requireAuth);

router.get('/', validate(listNotesQuerySchema, 'query'), notesController.listNotes);
router.post('/', validate(createNoteSchema), notesController.createNote);
router.get('/:id', notesController.getNote);
router.put('/:id', validate(updateNoteSchema), notesController.updateNote);
router.delete('/:id', notesController.deleteNote);

router.post('/:id/attachments', uploadSingleFile, notesController.addAttachment);
router.delete('/:id/attachments/:attId', notesController.deleteAttachment);

module.exports = router;
