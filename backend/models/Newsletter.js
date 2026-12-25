const mongoose = require('mongoose');

const NewsletterSchema = new mongoose.Schema({
  title: {
    type: String,
    required: true,
    trim: true
  },
  content: {
    type: String,
    required: true
  },
  contentType: {
    type: String,
    enum: ['rich', 'markdown'],
    default: 'rich'
  },
  rawMarkdown: {
    type: String,
    default: ''
  },
  branding: {
    headerText: { type: String, default: '' },
    footerText: { type: String, default: '' },
    logoUrl: { type: String, default: '' },
    primaryColor: { type: String, default: '#3182ce' },
    backgroundColor: { type: String, default: '#f4f4f7' },
    unsubscribeText: { type: String, default: 'Unsubscribe' },
    socialLinks: [{
      label: { type: String, trim: true },
      url: { type: String, trim: true }
    }]
  },
  templateId: {
    type: String,
    default: null
  },
  excerpt: {
    type: String,
    required: true,
    trim: true,
    maxlength: 200
  },
  published: {
    type: Boolean,
    default: false
  },
  publishedAt: {
    type: Date,
    default: null
  },
  slug: {
    type: String,
    unique: true,
    sparse: true
  }
}, {
  timestamps: true
});

// Create slug from title before saving
NewsletterSchema.pre('save', function(next) {
  if (this.title && !this.slug) {
    this.slug = this.title
      .toLowerCase()
      .replace(/[^a-zA-Z0-9]/g, '-')
      .replace(/-+/g, '-')
      .replace(/^-|-$/g, '');
  }
  next();
});

module.exports = mongoose.model('Newsletter', NewsletterSchema);
