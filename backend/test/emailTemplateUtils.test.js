const test = require('node:test');
const assert = require('node:assert/strict');
const {
  normalizeBranding,
  renderEmailHtml,
  sanitizeNewsletterContent,
  hasRenderableContent,
  validateBranding
} = require('../utils/emailTemplateUtils');

test('branding accepts only safe colors and absolute HTTP(S) URLs', () => {
  const branding = normalizeBranding({
    logoUrl: 'javascript:alert(1)',
    primaryColor: 'red',
    backgroundColor: '#ffffff',
    socialLinks: [
      { label: 'Bad link', url: 'data:text/html,hello' },
      { label: 'Site', url: 'https://example.com/' }
    ]
  });

  assert.equal(branding.logoUrl, '');
  assert.equal(branding.primaryColor, '#3182ce');
  assert.equal(branding.backgroundColor, '#ffffff');
  assert.deepEqual(branding.socialLinks, [{ label: 'Site', url: 'https://example.com/' }]);
  assert.ok(validateBranding({ logoUrl: 'javascript:alert(1)' }).length > 0);
  assert.deepEqual(validateBranding({ socialLinks: [null] }).length, 1);
});

test('newsletter content removes scripts and unsafe links before rendering', () => {
  const { cleanHtml } = sanitizeNewsletterContent(
    '<script>alert(1)</script><a href="javascript:alert(1)">unsafe</a><p class="ql-align-center ql-color-red">Safe</p>'
  );

  assert.doesNotMatch(cleanHtml, /<script|javascript:/i);
  assert.match(cleanHtml, /style="text-align:center;color:#ff0000"/);
  assert.match(cleanHtml, />Safe<\/p>/);
  assert.equal(hasRenderableContent('<script>alert(1)</script>'), false);
});

test('email output escapes branding text and includes responsive-safe unsubscribe markup', () => {
  const html = renderEmailHtml({
    title: '<img src=x onerror=alert(1)>',
    content: '<p>Campaign body</p>',
    branding: {
      headerText: '<script>bad</script>',
      primaryColor: '#123abc',
      unsubscribeText: '<b>Leave</b>'
    },
    unsubscribeUrl: 'https://example.com/unsubscribe?email=a%40b.com'
  });

  assert.doesNotMatch(html, /<script(?:\s|>)/i);
  assert.match(html, /&lt;img src=x onerror=alert\(1\)&gt;/);
  assert.match(html, /&lt;script&gt;bad&lt;\/script&gt;/);
  assert.match(html, /&lt;b&gt;Leave&lt;\/b&gt;/);
  assert.match(html, /role="presentation"/);
  assert.match(html, /https:\/\/example\.com\/unsubscribe/);
  assert.match(html, /max-width:600px/);
});
