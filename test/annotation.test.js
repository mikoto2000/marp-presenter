const test = require('node:test');
const assert = require('node:assert/strict');
const { HIGHLIGHTER_PRESETS, PEN_STYLE, normalizePoint, denormalizePoint, projectStroke, AnnotationModel } = require('../src/annotation.js');

const rect = { left: 100, top: 50, width: 400, height: 200 };

test('normalizes and restores points relative to slide rect', () => {
  assert.deepEqual(normalizePoint(300, 150, rect), { x: .5, y: .5 });
  assert.deepEqual(denormalizePoint({ x: .25, y: .75 }, rect), { x: 200, y: 200 });
});

test('stroke start, points and end update the model', () => {
  const model = new AnnotationModel();
  model.start('a', .02, { x: .1, y: .2 }, 0);
  model.addPoints('a', [{ x: .2, y: .3 }], 0);
  model.end('a', 0);
  assert.deepEqual(model.strokes.get('a').points, [{ x: .1, y: .2 }, { x: .2, y: .3 }]);
  assert.equal(model.strokes.get('a').complete, true);
});

test('clear preserves highlighter mode and rejects older pending points', () => {
  const model = new AnnotationModel();
  model.highlighterEnabled = true;
  model.start('old', .02, { x: 0, y: 0 }, 0);
  model.clear(1);
  model.addPoints('old', [{ x: 1, y: 1 }], 0);
  assert.equal(model.strokes.size, 0);
  assert.equal(model.highlighterEnabled, true);
  assert.equal(model.generation, 1);
});

test('highlighter enable and disable are idempotent', () => {
  const model = new AnnotationModel();
  model.enable(); model.enable();
  assert.equal(model.highlighterEnabled, true);
  model.disable(); model.disable();
  assert.equal(model.highlighterEnabled, false);
});

test('pen and highlighter are mutually exclusive drawing tools', () => {
  const model=new AnnotationModel();
  model.enable('pen');
  assert.equal(model.activeTool,'pen');
  assert.equal(model.highlighterEnabled,false);
  model.enable('highlighter');
  assert.equal(model.activeTool,'highlighter');
  model.disable();
  assert.equal(model.activeTool,null);
  assert.deepEqual(PEN_STYLE,{color:'#ef4444',alpha:1,widthRatio:.006});
});

test('new presentation resets strokes and generation', () => {
  const model = new AnnotationModel();
  model.start('old', .02, {x:0,y:0}, 0); model.clear(4);
  model.reset();
  assert.equal(model.strokes.size, 0);
  assert.equal(model.generation, 0);
});

test('stroke captures selected color and relative width', () => {
  const model = new AnnotationModel();
  model.start('styled', .04, {x:.1,y:.2}, 0, '#7dd3fc');
  assert.equal(model.strokes.get('styled').color, '#7dd3fc');
  assert.equal(model.strokes.get('styled').widthRatio, .04);
  assert.deepEqual(HIGHLIGHTER_PRESETS.map(item=>item.name), ['Yellow','Light green','Light blue','Orange']);
});

test('stroke captures its drawing tool', () => {
  const model=new AnnotationModel();
  model.start('pen',.006,{x:.1,y:.2},0,'#ef4444','pen');
  assert.equal(model.strokes.get('pen').tool,'pen');
});

test('stroke ids are unique', () => {
  const model = new AnnotationModel(() => 'one');
  assert.equal(model.createId(), 'one');
});

test('reprojects stroke from model after resize', () => {
  const stroke = { widthRatio: .02, points: [{ x: .5, y: .5 }] };
  assert.deepEqual(projectStroke(stroke, { left:0, top:0, width:400, height:200 }), { width:8, points:[{x:200,y:100}] });
  assert.deepEqual(projectStroke(stroke, { left:0, top:0, width:800, height:400 }), { width:16, points:[{x:400,y:200}] });
});
