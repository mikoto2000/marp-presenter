const test = require('node:test');
const assert = require('node:assert/strict');
const { isMessage, applyMessage, makeStateSync, createOriginPolicy } = require('../src/sync.js');

test('validates namespace and supported message formats', () => {
  assert.equal(isMessage({ source: 'marp-presentation-poc', type: 'clear', generation: 2 }), true);
  assert.equal(isMessage({ source: 'other', type: 'clear', generation: 2 }), false);
  assert.equal(isMessage({ source: 'marp-presentation-poc', type: 'slide-change', slideIndex: 'x' }), false);
});

test('applies slide and stroke protocol messages', () => {
  const calls = [];
  const target = {
    slide: i => calls.push(['slide', i]), start: m => calls.push(['start', m.strokeId]),
    points: m => calls.push(['points', m.points.length]), end: m => calls.push(['end', m.strokeId]),
    clear: m => calls.push(['clear', m.generation]), state: m => calls.push(['state', m.slideIndex])
  };
  applyMessage({ source:'marp-presentation-poc', type:'slide-change', slideIndex:1 }, target);
  applyMessage({ source:'marp-presentation-poc', type:'stroke-start', strokeId:'s', widthRatio:.02, color:'#ffeb3b', tool:'highlighter', point:{x:0,y:0}, generation:0 }, target);
  applyMessage({ source:'marp-presentation-poc', type:'stroke-points', strokeId:'s', points:[{x:1,y:1}], generation:0 }, target);
  applyMessage({ source:'marp-presentation-poc', type:'stroke-end', strokeId:'s', generation:0 }, target);
  assert.deepEqual(calls, [['slide',1], ['start','s'], ['points',1], ['end','s']]);
});

test('validates and applies synchronized overview layouts', () => {
  const calls=[];
  for(const columns of [2,4,5,0]){
    const message={source:'marp-presentation-poc',type:'overview-change',columns};
    assert.equal(isMessage(message),true);
    applyMessage(message,{overview:value=>calls.push(value)});
  }
  assert.deepEqual(calls,[2,4,5,0]);
  assert.equal(isMessage({source:'marp-presentation-poc',type:'overview-change',columns:3}),false);
});

test('validates stroke color and drawing tool', () => {
  const base={source:'marp-presentation-poc',type:'stroke-start',strokeId:'s',widthRatio:.02,point:{x:0,y:0},generation:0};
  assert.equal(isMessage({...base,color:'#ff8800',tool:'pen'}),true);
  assert.equal(isMessage({...base,color:'javascript:red',tool:'pen'}),false);
  assert.equal(isMessage({...base,color:'#ff8800',tool:'eraser'}),false);
});

test('state-sync captures slide, strokes and generation for reconnect', () => {
  const message = makeStateSync(2, new Map([['a', { id:'a', points:[] }]]), 3);
  assert.deepEqual(message, { source:'marp-presentation-poc', type:'state-sync', slideIndex:2, strokes:[{id:'a',points:[]}], generation:3 });
});

test('validates and dispatches presentation source for presenter reconstruction', () => {
  const calls = [];
  const message = { source:'marp-presentation-poc', type:'presentation-load', presentationId:'deck-1', htmlSource:'<!doctype html>' };
  assert.equal(isMessage(message), true);
  applyMessage(message, { load:m => calls.push(m.htmlSource) });
  assert.deepEqual(calls, ['<!doctype html>']);
  assert.equal(isMessage({ ...message, htmlSource:3 }), false);
  assert.equal(isMessage({ ...message, presentationId:'' }), false);
});

test('file origin policy uses opaque target and accepts null event origin', () => {
  const policy=createOriginPolicy({protocol:'file:',origin:'file://'});
  assert.equal(policy.targetOrigin,'*');
  assert.equal(policy.accepts('null'),true);
  assert.equal(policy.accepts('https://example.com'),false);
});

test('web origin policy requires the exact origin', () => {
  const policy=createOriginPolicy({protocol:'https:',origin:'https://slides.example'});
  assert.equal(policy.targetOrigin,'https://slides.example');
  assert.equal(policy.accepts('https://slides.example'),true);
  assert.equal(policy.accepts('https://other.example'),false);
});
