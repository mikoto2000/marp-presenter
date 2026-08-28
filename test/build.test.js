const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { buildHtml } = require('../scripts/build.js');

test('builds a single self-contained presentation tool HTML', () => {
  const projectRoot = path.join(__dirname, '..');
  const html = buildHtml(projectRoot, 'v9.8.7');
  assert.match(html, /^<!--\r?\nMIT License\r?\n[\s\S]+?-->\r?\n<!-- Marp Presenter version: v9\.8\.7 -->\r?\n<!doctype html>/);
  assert.match(html, /Copyright \(c\) 2026 mikoto2000/);
  assert.doesNotMatch(html, /<script\s+src=/i);
  assert.doesNotMatch(html, /<link[^>]+rel=["']stylesheet/i);
  assert.match(html, /class PresentationController/);
  assert.match(html, /class AnnotationModel/);
  assert.match(html, /class MarpDocumentAdapter/);
  assert.match(html, /Open Marp HTML/);
  assert.match(html, /id="shortcut-help"/);
  assert.match(html, /<kbd>Ctrl\+I<\/kbd>/);
  assert.match(html, /<kbd>E<\/kbd> \/ <kbd>Ctrl\+M<\/kbd>/);
  assert.match(html, /<kbd>Esc<\/kbd>/);
  assert.match(html, /same directory/i);
  assert.match(html, /<code>marp --template bare slides\.md -o slides\.html<\/code>/);
  for (const id of ['presenter-timer','next-slide-root','previous-slide','next-slide','presenter-page','enable-highlighter','enable-pen','highlighter-width','highlighter-color','highlighter-preset','pen-width','pen-color','overview-cycle','overview-exit']) {
    assert.match(html, new RegExp(`id="${id}"`));
  }
  assert.match(html, /id="highlighter-settings" class="tool-settings">/);
  assert.match(html, /id="pen-settings" class="tool-settings">/);
  assert.doesNotMatch(html, /id="ink-tool"/);
});
