const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const fs = require('node:fs');
const { buildHtml } = require('../scripts/build.js');

test('builds a single self-contained presentation tool HTML', () => {
  const projectRoot = path.join(__dirname, '..');
  const html = buildHtml(projectRoot);
  assert.match(html, /^<!--\r?\nMIT License\r?\n/);
  assert.match(html, /Copyright \(c\) 2026 mikoto2000/);
  assert.doesNotMatch(html, /<script\s+src=/i);
  assert.doesNotMatch(html, /<link[^>]+rel=["']stylesheet/i);
  assert.match(html, /class PresentationController/);
  assert.match(html, /class AnnotationModel/);
  assert.match(html, /class MarpDocumentAdapter/);
  assert.match(html, /Open Marp HTML/);
  assert.match(html, /id="shortcut-help"/);
  assert.match(html, /<kbd>Ctrl\+I<\/kbd>/);
  assert.match(html, /<kbd>Esc<\/kbd>/);
  assert.match(html, /same directory/i);
  assert.match(html, /<code>marp --template bare slides\.md -o slides\.html<\/code>/);
  assert.equal(fs.readFileSync(path.join(projectRoot, 'dist', 'marp-presenter.html'), 'utf8'), html);
});
