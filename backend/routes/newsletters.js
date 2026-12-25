const express = require('express');
const { body, validationResult } = require('express-validator');
const DatabaseAdapter = require('../utils/DatabaseAdapter');
const auth = require('../middleware/auth');
const adminAuth = require('../middleware/adminAuth');
const nodemailer = require('nodemailer');
const { convert } = require('html-to-text');
const {
  normalizeBranding,
  renderEmailHtml,
  sanitizeNewsletterContent,
  hasRenderableContent,
  validateBranding
} = require('../utils/emailTemplateUtils');

const router = express.Router();
const db = new DatabaseAdapter();

// Get all newsletters (public)
router.get('/', async (req, res) => {
  try {
    const newsletters = await db.findPublishedNewsletters();
    res.json(db.formatArrayForClient(newsletters));
  } catch (error) {
    console.error(error.message);
    res.status(500).json({ message: 'Server error' });
  }
});

// Get newsletter by ID (public)
router.get('/:id', async (req, res) => {
  try {
    const newsletter = await db.findNewsletterById(req.params.id);
    
    if (!newsletter) {
      return res.status(404).json({ message: 'Newsletter not found' });
    }
    
    res.json(db.formatIdForClient(newsletter));
  } catch (error) {
    console.error(error.message);
    res.status(500).json({ message: 'Server error' });
  }
});

// Get all newsletters for admin
router.get('/admin/all', [auth, adminAuth], async (req, res) => {
  try {
    const newsletters = await db.findAllNewsletters();
    res.json(db.formatArrayForClient(newsletters));
  } catch (error) {
    console.error(error.message);
    res.status(500).json({ message: 'Server error' });
  }
});

// Create newsletter (admin only)
router.post('/', [
  auth,
  adminAuth,
  body('title').trim().isLength({ min: 1 }).withMessage('Title is required'),
  body('content').trim().isLength({ min: 1 }).withMessage('Content is required')
    .bail().custom(hasRenderableContent).withMessage('Content must include renderable newsletter content'),
  body('excerpt').trim().isLength({ min: 1 }).withMessage('Excerpt is required'),
  body('contentType').optional().isIn(['rich', 'markdown']),
  body('rawMarkdown').optional().isString(),
  body('templateId').optional({ nullable: true }).custom(value =>
    typeof value === 'string' && (/^[a-f\d]{24}$/i.test(value) || /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value))
  ).withMessage('Template ID is invalid'),
  body('branding').optional().custom(value => {
    const errors = validateBranding(value);
    if (errors.length) throw new Error(errors.join('; '));
    return true;
  })
], async (req, res) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({ errors: errors.array() });
    }

    const { title, content, excerpt, published } = req.body;

    const newsletterData = {
      title,
      content,
      excerpt,
      contentType: req.body.contentType === 'markdown' ? 'markdown' : 'rich',
      rawMarkdown: typeof req.body.rawMarkdown === 'string' ? req.body.rawMarkdown : '',
      branding: normalizeBranding(req.body.branding),
      templateId: req.body.templateId || null,
      published: published || false,
      publishedAt: published ? new Date() : null
    };

    const newsletter = await db.createNewsletter(newsletterData);
    res.status(201).json(db.formatIdForClient(newsletter));
  } catch (error) {
    console.error(error.message);
    res.status(500).json({ message: 'Server error' });
  }
});

// Update newsletter (admin only)
router.put('/:id', [
  auth,
  adminAuth,
  body('title').trim().isLength({ min: 1 }).withMessage('Title is required'),
  body('content').trim().isLength({ min: 1 }).withMessage('Content is required')
    .bail().custom(hasRenderableContent).withMessage('Content must include renderable newsletter content'),
  body('excerpt').trim().isLength({ min: 1 }).withMessage('Excerpt is required'),
  body('contentType').optional().isIn(['rich', 'markdown']),
  body('rawMarkdown').optional().isString(),
  body('templateId').optional({ nullable: true }).custom(value =>
    typeof value === 'string' && (/^[a-f\d]{24}$/i.test(value) || /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value))
  ).withMessage('Template ID is invalid'),
  body('branding').optional().custom(value => {
    const errors = validateBranding(value);
    if (errors.length) throw new Error(errors.join('; '));
    return true;
  })
], async (req, res) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({ errors: errors.array() });
    }

    const { title, content, excerpt, published } = req.body;
    
    let newsletter = await db.findNewsletterByIdForUpdate(req.params.id);
    if (!newsletter) {
      return res.status(404).json({ message: 'Newsletter not found' });
    }

    const updateData = {
      title,
      content,
      excerpt,
      published,
      contentType: req.body.contentType === 'markdown' ? 'markdown' : 'rich',
      rawMarkdown: typeof req.body.rawMarkdown === 'string' ? req.body.rawMarkdown : '',
      branding: normalizeBranding(req.body.branding),
      templateId: req.body.templateId || null
    };

    // If publishing for the first time
    if (published && !newsletter.published) {
      updateData.publishedAt = new Date();
    }

    const updatedNewsletter = await db.updateNewsletter(req.params.id, updateData);
    res.json(db.formatIdForClient(updatedNewsletter));
  } catch (error) {
    console.error(error.message);
    res.status(500).json({ message: 'Server error' });
  }
});

// Delete newsletter (admin only)
router.delete('/:id', [auth, adminAuth], async (req, res) => {
  try {
    const newsletter = await db.findNewsletterByIdForUpdate(req.params.id);
    if (!newsletter) {
      return res.status(404).json({ message: 'Newsletter not found' });
    }

    await db.deleteNewsletter(req.params.id);
    res.json({ message: 'Newsletter deleted successfully' });
  } catch (error) {
    console.error(error.message);
    res.status(500).json({ message: 'Server error' });
  }
});

// Send newsletter to all subscribers (admin only)
router.post('/:id/send', [auth, adminAuth], async (req, res) => {
  try {
    const newsletter = await db.findNewsletterById(req.params.id);
    if (!newsletter || !newsletter.published) {
      return res.status(404).json({ message: 'Published newsletter not found' });
    }
    const subscribers = await db.findActiveSubscriptions();
    if (!subscribers.length) {
      return res.status(400).json({ message: 'No active subscribers to send to' });
    }

    // Setup Nodemailer transporter
    const transporter = nodemailer.createTransport({
      host: process.env.SMTP_HOST,
      port: parseInt(process.env.SMTP_PORT, 10),
      secure: false,
      auth: {
        user: process.env.SMTP_USER,
        pass: process.env.SMTP_PASS
      },
      tls: {
        rejectUnauthorized: false
      }
    });

    const { cleanHtml } = sanitizeNewsletterContent(newsletter.content);
    const baseUrl = (process.env.BASE_URL || '').replace(/\/$/, '');
    const sendResults = await Promise.allSettled(subscribers.map(sub => {
      const html = renderEmailHtml({
        title: newsletter.title,
        content: cleanHtml,
        branding: newsletter.branding,
        unsubscribeUrl: `${baseUrl}/unsubscribe?email=${encodeURIComponent(sub.email)}`
      });
      return transporter.sendMail({
        from: process.env.FROM_EMAIL,
        to: sub.email,
        subject: newsletter.title,
        text: convert(html, { wordwrap: 100 }),
        html
      });
    }));

    // Collect failed emails and reasons
    const failedEmails = sendResults
      .map((r, i) => r.status === 'rejected' ? { email: subscribers[i].email, reason: r.reason && r.reason.message ? r.reason.message : String(r.reason) } : null)
      .filter(Boolean);
    const successCount = sendResults.length - failedEmails.length;
    const failCount = failedEmails.length;
    if (failCount > 0) {
      failedEmails.forEach(f => console.error(`Failed to send to ${f.email}: ${f.reason}`));
    }
    res.json({
      message: `Newsletter sent to ${successCount} subscribers. Failed: ${failCount}`,
      failedEmails
    });
  } catch (error) {
    console.error(error.message);
    res.status(500).json({ message: 'Failed to send newsletter' });
  }
});

// Send newsletter to a specific email (admin only)
router.post('/:id/test-send', [auth, adminAuth], async (req, res) => {
  const { id } = req.params;
  const { email } = req.body;
  if (!email) return res.status(400).json({ message: 'Email is required' });
  try {
    const newsletter = await db.findNewsletterById(id);
    if (!newsletter || !newsletter.published) {
      return res.status(404).json({ message: 'Published newsletter not found' });
    }

    // Setup Nodemailer transporter
    const transporter = nodemailer.createTransport({
      host: process.env.SMTP_HOST,
      port: process.env.SMTP_PORT,
      secure: false,
      auth: {
        user: process.env.SMTP_USER,
        pass: process.env.SMTP_PASS
      },
      tls: {
        rejectUnauthorized: false
      }
    });

    const { cleanHtml } = sanitizeNewsletterContent(newsletter.content);
    const html = renderEmailHtml({
      title: newsletter.title,
      content: cleanHtml,
      branding: newsletter.branding,
      unsubscribeUrl: `${(process.env.BASE_URL || '').replace(/\/$/, '')}/unsubscribe?email=${encodeURIComponent(email)}`
    });

    await transporter.sendMail({
      from: process.env.FROM_EMAIL,
      to: email,
      subject: newsletter.title,
      text: convert(html, { wordwrap: 100 }),
      html
    });

    res.json({ message: `Newsletter sent to ${email}` });
  } catch (error) {
    console.error('Failed to send newsletter to email', email, ':', error);
    res.status(500).json({ message: 'Failed to send newsletter to email' });
  }
});

module.exports = router;
