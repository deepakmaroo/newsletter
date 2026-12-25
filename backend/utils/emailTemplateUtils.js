const sanitizeHtml = require('sanitize-html');
const { convert } = require('html-to-text');

const QUILL_COLORS = {
  red: '#ff0000',
  blue: '#0000ff',
  green: '#008000',
  black: '#000000',
  white: '#ffffff',
  yellow: '#fff500',
  orange: '#ffa500',
  purple: '#800080',
  pink: '#ffc0cb',
  brown: '#964b00',
  gray: '#808080'
};

const DEFAULT_BRANDING = {
  headerText: '',
  footerText: '',
  logoUrl: '',
  primaryColor: '#3182ce',
  backgroundColor: '#f4f4f7',
  unsubscribeText: 'Unsubscribe',
  socialLinks: []
};

function sanitizeNewsletterContent(html) {
  const cleanHtml = sanitizeHtml(html || '', {
    allowedTags: [
      'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'blockquote', 'p', 'a', 'ul', 'ol', 'li',
      'b', 'i', 'strong', 'em', 'img', 'br', 'span', 'div', 'hr', 'pre', 'code',
      'table', 'thead', 'tbody', 'tr', 'th', 'td'
    ],
    allowedAttributes: {
      a: ['href', 'name', 'target', 'rel'],
      img: ['src', 'alt', 'width', 'height', 'style'],
      '*': ['style', 'class']
    },
    allowedStyles: {
      '*': {
        color: [/^#[0-9a-fA-F]{3,6}$/, /^rgb\((\d{1,3},\s*){2}\d{1,3}\)$/, /^rgba\((\d{1,3},\s*){3}\d(\.\d+)?\)$/],
        'background-color': [/^#[0-9a-fA-F]{3,6}$/, /^rgb\((\d{1,3},\s*){2}\d{1,3}\)$/, /^rgba\((\d{1,3},\s*){3}\d(\.\d+)?\)$/],
        'text-align': [/^left$/, /^right$/, /^center$/, /^justify$/],
        'font-weight': [/^normal$/, /^bold$/, /^bolder$/, /^lighter$/, /^[1-9]00$/],
        'font-size': [/^\d+(px|em|rem|%)$/],
        'font-family': [/^[a-zA-Z0-9,\s\-]+$/],
        width: [/^\d+(px|%)$/],
        height: [/^\d+(px|%)$/],
        border: [/^none$/, /^(\d+px\s)?(solid|dashed|dotted)\s#[0-9a-fA-F]{3,6}$/],
        margin: [/^\d+(px|%)$/],
        padding: [/^\d+(px|%)$/],
        display: [/^block$/, /^inline$/, /^inline-block$/]
      }
    },
    allowedSchemes: ['http', 'https', 'mailto'],
    allowedSchemesByTag: { img: ['http', 'https'] },
    allowProtocolRelative: false,
    transformTags: {
      '*': (tagName, attributes) => {
        const classes = (attributes.class || '').split(/\s+/);
        const styles = [];
        const alignment = classes.find(className => /^ql-align-(left|right|center|justify)$/.test(className));
        if (alignment) styles.push(`text-align:${alignment.slice('ql-align-'.length)}`);
        classes.forEach(className => {
          const colorMatch = className.match(/^ql-(color|background)-([a-z]+)$/);
          if (colorMatch && QUILL_COLORS[colorMatch[2]]) {
            const property = colorMatch[1] === 'color' ? 'color' : 'background-color';
            styles.push(`${property}:${QUILL_COLORS[colorMatch[2]]}`);
          }
        });
        if (styles.length) {
          attributes.style = [attributes.style, ...styles].filter(Boolean).join(';');
        }
        return { tagName, attribs: attributes };
      }
    }
  });
  return { cleanHtml, text: convert(cleanHtml, { wordwrap: 100 }) };
}

function hasRenderableContent(html) {
  return sanitizeNewsletterContent(html).cleanHtml.trim().length > 0;
}

function validateBranding(branding) {
  if (!branding || typeof branding !== 'object' || Array.isArray(branding)) {
    return ['Branding must be an object'];
  }
  const errors = [];
  for (const [field, limit] of [['headerText', 200], ['footerText', 500], ['unsubscribeText', 80]]) {
    if (branding[field] !== undefined && (typeof branding[field] !== 'string' || branding[field].length > limit)) {
      errors.push(`${field} must be text no longer than ${limit} characters`);
    }
  }
  for (const field of ['primaryColor', 'backgroundColor']) {
    if (branding[field] !== undefined && !/^#[0-9a-fA-F]{6}$/.test(branding[field])) {
      errors.push(`${field} must be a six-digit hex color`);
    }
  }
  const isHttpUrl = value => {
    try {
      return ['http:', 'https:'].includes(new URL(value).protocol);
    } catch {
      return false;
    }
  };
  if (branding.logoUrl !== undefined && branding.logoUrl !== '' && (typeof branding.logoUrl !== 'string' || !isHttpUrl(branding.logoUrl))) {
    errors.push('logoUrl must be an absolute HTTP(S) URL');
  }
  if (branding.socialLinks !== undefined) {
    if (!Array.isArray(branding.socialLinks) || branding.socialLinks.length > 8) {
      errors.push('socialLinks must be an array with at most 8 links');
    } else {
      branding.socialLinks.forEach((link, index) => {
        if (!link || typeof link !== 'object' || typeof link.label !== 'string' || !link.label.trim() || link.label.length > 40 ||
            typeof link.url !== 'string' || !isHttpUrl(link.url)) {
          errors.push(`socialLinks[${index}] must include a label and an absolute HTTP(S) URL`);
        }
      });
    }
  }
  return errors;
}

function normalizeBranding(branding = {}) {
  const input = branding && typeof branding === 'object' ? branding : {};
  const validColor = value => /^#[0-9a-fA-F]{6}$/.test(value || '');
  const safeUrl = value => {
    if (!value) return '';
    try {
      const url = new URL(value);
      return ['http:', 'https:'].includes(url.protocol) ? url.href : '';
    } catch {
      return '';
    }
  };

  return {
    headerText: typeof input.headerText === 'string' ? input.headerText.trim().slice(0, 200) : '',
    footerText: typeof input.footerText === 'string' ? input.footerText.trim().slice(0, 500) : '',
    logoUrl: safeUrl(input.logoUrl),
    primaryColor: validColor(input.primaryColor) ? input.primaryColor : DEFAULT_BRANDING.primaryColor,
    backgroundColor: validColor(input.backgroundColor) ? input.backgroundColor : DEFAULT_BRANDING.backgroundColor,
    unsubscribeText: typeof input.unsubscribeText === 'string' && input.unsubscribeText.trim()
      ? input.unsubscribeText.trim().slice(0, 80)
      : DEFAULT_BRANDING.unsubscribeText,
    socialLinks: Array.isArray(input.socialLinks)
      ? input.socialLinks.slice(0, 8).filter(link => link && typeof link === 'object').map(link => ({
        label: typeof link.label === 'string' ? link.label.trim().slice(0, 40) : '',
        url: safeUrl(link.url)
      })).filter(link => link.label && link.url)
      : []
  };
}

function escapeHtml(value) {
  return String(value || '').replace(/[&<>"']/g, character => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;'
  }[character]));
}

function renderEmailHtml({ title, content, branding, unsubscribeUrl }) {
  const safeBranding = normalizeBranding(branding);
  const safeTitle = escapeHtml(title);
  const headerText = escapeHtml(safeBranding.headerText);
  const footerText = escapeHtml(safeBranding.footerText);
  const unsubscribeText = escapeHtml(safeBranding.unsubscribeText);
  const logo = safeBranding.logoUrl
    ? `<img src="${escapeHtml(safeBranding.logoUrl)}" alt="" style="display:block;max-width:180px;max-height:80px;margin:0 auto 16px;">`
    : '';
  const socialLinks = safeBranding.socialLinks.map(link =>
    `<a href="${escapeHtml(link.url)}" style="color:${safeBranding.primaryColor};margin:0 8px;">${escapeHtml(link.label)}</a>`
  ).join('');
  const safeUnsubscribeUrl = escapeHtml(unsubscribeUrl);

  return `<!doctype html>
<html lang="en">
<head><meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${safeTitle}</title></head>
<body style="margin:0;padding:0;background-color:${safeBranding.backgroundColor};font-family:Arial,sans-serif;">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="background-color:${safeBranding.backgroundColor};">
    <tr><td align="center" style="padding:24px 12px;">
      <table role="presentation" width="600" cellspacing="0" cellpadding="0" border="0" style="width:100%;max-width:600px;background-color:#ffffff;">
        <tr><td style="padding:28px 24px;color:#333333;">
          ${logo}
          ${headerText ? `<p style="margin:0 0 16px;text-align:center;color:${safeBranding.primaryColor};">${headerText}</p>` : ''}
          <h1 style="margin:0 0 24px;text-align:center;color:${safeBranding.primaryColor};font-size:26px;">${safeTitle}</h1>
          <div>${content}</div>
          ${footerText || socialLinks ? `<div style="margin-top:32px;padding-top:20px;border-top:1px solid #eeeeee;text-align:center;color:#666666;font-size:14px;">${footerText ? `<p>${footerText}</p>` : ''}${socialLinks}</div>` : ''}
          <p style="margin:24px 0 0;text-align:center;color:#777777;font-size:12px;">You are receiving this email because you subscribed to our newsletter.<br><a href="${safeUnsubscribeUrl}" style="color:${safeBranding.primaryColor};">${unsubscribeText}</a></p>
        </td></tr>
      </table>
    </td></tr>
  </table>
</body>
</html>`;
}

module.exports = {
  DEFAULT_BRANDING,
  hasRenderableContent,
  normalizeBranding,
  renderEmailHtml,
  sanitizeNewsletterContent,
  validateBranding
};
