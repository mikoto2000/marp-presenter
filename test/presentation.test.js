const test = require('node:test');
const assert = require('node:assert/strict');
const { PresentationState, PresentationController, OverviewController, formatElapsed, commandForKey, presenterPopupFeatures } = require('../src/presentation.js');

test('navigation clamps at the first and last slide', () => {
  const state = new PresentationState();
  const adapter = { getSlideCount: () => 3, showSlide: i => { state.slideIndex = i; } };
  const controller = new PresentationController(state, adapter);
  controller.previous();
  assert.equal(state.slideIndex, 0);
  controller.next(); controller.next(); controller.next();
  assert.equal(state.slideIndex, 2);
});

test('P opens Presenter View and arrows navigate', () => {
  assert.equal(commandForKey({ key: 'p', ctrlKey: false }), 'open-presenter');
  assert.equal(commandForKey({ key: 'ArrowLeft', ctrlKey: false }), 'previous');
  assert.equal(commandForKey({ key: 'ArrowRight', ctrlKey: false }), 'next');
});

test('Ctrl+I enables and Escape disables the highlighter', () => {
  assert.equal(commandForKey({ key: 'i', ctrlKey: true }), 'enable-highlighter');
  assert.equal(commandForKey({ key: 'Escape', ctrlKey: false }), 'disable-highlighter');
});

test('Ctrl+P enables the normal pen', () => {
  assert.equal(commandForKey({ key:'p', ctrlKey:true }), 'enable-pen');
});

test('Ctrl+M and E map to clear', () => {
  assert.equal(commandForKey({ key: 'm', ctrlKey: true }), 'clear');
  assert.equal(commandForKey({ key: 'e', ctrlKey: false }), 'clear');
  assert.equal(commandForKey({ key: 'e', ctrlKey: true }), null);
});

test('Presenter View requests a dedicated popup window', () => {
  assert.equal(presenterPopupFeatures({ availWidth:1920, availHeight:1080 }), 'popup=yes,width=1280,height=720,left=320,top=180');
});

test('formats presenter elapsed time as hours, minutes and seconds', () => {
  assert.equal(formatElapsed(0), '00:00:00');
  assert.equal(formatElapsed(3_661_000), '01:01:01');
});

test('overview cycles 2x2, 4x4, 5x5 and can return to presentation', () => {
  const overview = new OverviewController();
  assert.equal(overview.cycle(), 2);
  assert.equal(overview.cycle(), 4);
  assert.equal(overview.cycle(), 5);
  assert.equal(overview.cycle(), 2);
  overview.exit();
  assert.equal(overview.active, false);
});
