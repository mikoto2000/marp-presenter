const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { readHtmlFile, MarpDocumentAdapter, EmbeddedSlideAdapter, fitSlideSize } = require('../src/marp-document.js');

function node(name, options = {}) {
  return {
    name, textContent: options.textContent || '', children: options.children || [], removedScripts: false,
    cloneNode() { return node(name, { textContent:this.textContent, children:[...this.children] }); },
    querySelectorAll(selector) { return selector === 'script' ? this.children.filter(x => x.name === 'script') : []; },
    remove() { this.removed = true; }
  };
}

function parsed({ slides = [], styles = [] } = {}) {
  return {
    querySelector() { return null; },
    querySelectorAll(selector) {
      if (selector === 'body > svg[data-marpit-svg], .marpit > svg[data-marpit-svg]') return slides;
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
  const parser = { parseFromString: source => source === 'valid' ? parsed({ slides:[node('slide')] }) : parsed() };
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

test('fixture is actual self-contained Marp bare SVG output', () => {
  const source = fs.readFileSync(path.join(__dirname, '..', 'fixture', 'slides.html'), 'utf8');
  assert.match(source, /data-marpit-svg/);
  assert.equal((source.match(/<svg[^>]+data-marpit-svg/g) || []).length, 3);
  assert.doesNotMatch(source, /(?:src|href)=["']\.\//);
});

test('navigation uses hidden attributes that work on SVG elements', () => {
  const svg = () => ({
    attributes:new Set(),
    setAttribute(name){this.attributes.add(name);}, removeAttribute(name){this.attributes.delete(name);},
    hasAttribute(name){return this.attributes.has(name);}, getBoundingClientRect(){return {width:1280,height:720};}
  });
  const first=svg(),second=svg();
  const adapter=new EmbeddedSlideAdapter({children:[first,second]});
  adapter.refresh();adapter.showSlide(1);
  assert.equal(first.hasAttribute('hidden'),true);
  assert.equal(second.hasAttribute('hidden'),false);
  assert.equal(adapter.getCurrentSlideElement(),second);
});

test('overview reveals every slide', () => {
  const svg = () => ({ attributes:new Set(['hidden']), removeAttribute(name){this.attributes.delete(name);}, hasAttribute(name){return this.attributes.has(name);} });
  const first=svg(),second=svg(),adapter=new EmbeddedSlideAdapter({children:[first,second]});
  adapter.refresh();adapter.showAll();
  assert.equal(first.hasAttribute('hidden'),false);
  assert.equal(second.hasAttribute('hidden'),false);
});

test('fits a 16:9 SVG inside presenter bounds without zero auto size', () => {
  assert.deepEqual(fitSlideSize(1600,900,1280,720),{width:1600,height:900});
  assert.deepEqual(fitSlideSize(1000,1000,1280,720),{width:1000,height:562.5});
  assert.deepEqual(fitSlideSize(0,1000,1280,720),{width:0,height:0});
});
