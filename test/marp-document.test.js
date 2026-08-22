const test = require('node:test');
const assert = require('node:assert/strict');
const { readHtmlFile, MarpDocumentAdapter } = require('../src/marp-document.js');

function node(name, options = {}) {
  return {
    name, textContent: options.textContent || '', children: options.children || [], removedScripts: false,
    cloneNode() { return node(name, { textContent:this.textContent, children:[...this.children] }); },
    querySelectorAll(selector) { return selector === 'script' ? this.children.filter(x => x.name === 'script') : []; },
    remove() { this.removed = true; }
  };
}

function parsed({ marpit = true, slides = [], styles = [] } = {}) {
  return {
    querySelector(selector) { return selector === '.marpit' && marpit ? {} : null; },
    querySelectorAll(selector) {
      if (selector === '.marpit > svg[data-marpit-svg]') return slides;
      if (selector === 'style') return styles;
      return [];
    }
  };
}

function targetDocument() {
  return {
    importNode(value) { return value.cloneNode(true); },
    createElement(name) { return { name, textContent:'', dataset:{} }; }
  };
}

test('reads an HTML File through File.text()', async () => {
  assert.equal(await readHtmlFile({ name:'slides.html', type:'text/html', text:async()=>'<html></html>' }), '<html></html>');
});

test('accepts Marp bare structure and rejects arbitrary HTML', () => {
  const parser = { parseFromString: source => source === 'valid' ? parsed({ slides:[node('slide')] }) : parsed({ marpit:false }) };
  const adapter = new MarpDocumentAdapter(parser, targetDocument());
  assert.equal(adapter.parse('valid').slides.length, 1);
  assert.throws(() => adapter.parse('invalid'), /Marp bare HTML/);
});

test('imports cloned slides and styles while excluding scripts', () => {
  const script = node('script');
  const parser = { parseFromString: () => parsed({ slides:[node('slide',{children:[script]})], styles:[node('style',{textContent:'section{}'})] }) };
  const adapter = new MarpDocumentAdapter(parser, targetDocument());
  const result = adapter.parse('valid');
  const imported = adapter.import(result);
  assert.equal(imported.slides[0].querySelectorAll('script')[0].removed, true);
  assert.equal(imported.styles[0].textContent, 'section{}');
});

test('replace clears old slide DOM and styles before importing new content', () => {
  const root = { children:[node('old')], replaceChildren(...items){this.children=items;} };
  const styleRoot = { children:[node('old-style')], replaceChildren(...items){this.children=items;} };
  const adapter = new MarpDocumentAdapter({ parseFromString:()=>{} }, targetDocument());
  adapter.replace(root, styleRoot, { slides:[node('new')], styles:[node('new-style')] });
  assert.deepEqual(root.children.map(x=>x.name), ['new']);
  assert.deepEqual(styleRoot.children.map(x=>x.name), ['new-style']);
});
