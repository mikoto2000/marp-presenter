const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { buildHtml } = require('../scripts/build.js');

test('builds a single self-contained presentation tool HTML', () => {
  const html = buildHtml(path.join(__dirname, '..'));
  assert.doesNotMatch(html, /<script\s+src=/i);
  assert.doesNotMatch(html, /<link[^>]+rel=["']stylesheet/i);
  assert.match(html, /class PresentationController/);
  assert.match(html, /class AnnotationModel/);
  assert.match(html, /class MarpDocumentAdapter/);
  assert.match(html, /Open Marp HTML/);
});
