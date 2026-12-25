const express = require('express');
const { body, validationResult } = require('express-validator');
const DatabaseAdapter = require('../utils/DatabaseAdapter');
const auth = require('../middleware/auth');
const adminAuth = require('../middleware/adminAuth');
const {
  normalizeBranding,
  renderEmailHtml,
  sanitizeNewsletterContent,
  hasRenderableContent,
  validateBranding
} = require('../utils/emailTemplateUtils');

const router = express.Router();
const db = new DatabaseAdapter();
const requireAdmin = [auth, adminAuth];
const validateTemplate = [
  body('name').isString().trim().isLength({ min: 1, max: 100 }).withMessage('Name must be between 1 and 100 characters'),
  body('title').optional().isString().isLength({ max: 200 }).withMessage('Title must be 200 characters or less'),
  body('excerpt').optional().isString().isLength({ max: 200 }).withMessage('Excerpt must be 200 characters or less'),
  body('content').isString().trim().isLength({ min: 1 }).withMessage('Content is required')
    .bail().custom(hasRenderableContent).withMessage('Content must include renderable newsletter content'),
  body('contentType').optional().isIn(['rich', 'markdown']).withMessage('Content type must be rich or markdown'),
  body('rawMarkdown').optional().isString(),
  body('branding').optional().custom(value => {
    const errors = validateBranding(value);
    if (errors.length) throw new Error(errors.join('; '));
    return true;
  })
];

function templateData(body) {
  return {
    name: body.name.trim(),
    title: typeof body.title === 'string' ? body.title.trim() : '',
    excerpt: typeof body.excerpt === 'string' ? body.excerpt.trim() : '',
    content: sanitizeNewsletterContent(body.content).cleanHtml,
    contentType: body.contentType || 'rich',
    rawMarkdown: body.rawMarkdown || '',
    branding: normalizeBranding(body.branding)
  };
}

function sendValidationErrors(req, res) {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    res.status(400).json({ errors: errors.array() });
    return true;
  }
  return false;
}

router.get('/', requireAdmin, async (req, res) => {
  try {
    res.json(db.formatArrayForClient(await db.findAllEmailTemplates()));
  } catch (error) {
    console.error(error.message);
    res.status(500).json({ message: 'Failed to load email templates' });
  }
});

router.post('/preview', [...requireAdmin,
  body('title').optional().isString(),
  body('content').isString().withMessage('Content is required')
    .bail().custom(hasRenderableContent).withMessage('Content must include renderable newsletter content'),
  body('branding').optional().custom(value => {
    const errors = validateBranding(value);
    if (errors.length) throw new Error(errors.join('; '));
    return true;
  })
], (req, res) => {
  if (sendValidationErrors(req, res)) return;
  const { cleanHtml } = sanitizeNewsletterContent(req.body.content);
  res.json({
    html: renderEmailHtml({
      title: req.body.title || '',
      content: cleanHtml,
      branding: normalizeBranding(req.body.branding),
      unsubscribeUrl: '#'
    })
  });
});

router.post('/', [...requireAdmin, ...validateTemplate], async (req, res) => {
  if (sendValidationErrors(req, res)) return;
  try {
    const template = await db.createEmailTemplate(templateData(req.body));
    res.status(201).json(db.formatIdForClient(template));
  } catch (error) {
    console.error(error.message);
    res.status(500).json({ message: 'Failed to create email template' });
  }
});

router.put('/:id', [...requireAdmin, ...validateTemplate], async (req, res) => {
  if (sendValidationErrors(req, res)) return;
  try {
    if (!await db.findEmailTemplateById(req.params.id)) {
      return res.status(404).json({ message: 'Email template not found' });
    }
    const template = await db.updateEmailTemplate(req.params.id, templateData(req.body));
    res.json(db.formatIdForClient(template));
  } catch (error) {
    console.error(error.message);
    res.status(500).json({ message: 'Failed to update email template' });
  }
});

router.delete('/:id', requireAdmin, async (req, res) => {
  try {
    if (!await db.deleteEmailTemplate(req.params.id)) {
      return res.status(404).json({ message: 'Email template not found' });
    }
    res.json({ message: 'Email template deleted successfully' });
  } catch (error) {
    console.error(error.message);
    res.status(500).json({ message: 'Failed to delete email template' });
  }
});

module.exports = router;
