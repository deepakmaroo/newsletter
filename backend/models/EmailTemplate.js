const mongoose = require('mongoose');

const EmailTemplateSchema = new mongoose.Schema({
  name: {
    type: String,
    required: true,
    trim: true,
    maxlength: 100
  },
  title: {
    type: String,
    trim: true,
    maxlength: 200,
    default: ''
  },
  excerpt: {
    type: String,
    trim: true,
    maxlength: 200,
    default: ''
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
  }
}, {
  timestamps: true
});

module.exports = mongoose.model('EmailTemplate', EmailTemplateSchema);
