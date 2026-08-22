const test = require('node:test');
const assert = require('node:assert/strict');
const { PresentationState, PresentationController, commandForKey } = require('../src/presentation.js');

test('navigation clamps at the first and last slide', () => {
  const state = new PresentationState();
  const adapter = { getSlideCount: () => 3, showSlide: i => { state.slideIndex = i; } };
  const controller = new PresentationController(state, adapter);
  controller.previous();
  assert.equal(state.slideIndex, 0);
  controller.next(); controller.next(); controller.next();
  assert.equal(state.slideIndex, 2);
});

test('P toggles presentation and arrows navigate', () => {
  assert.equal(commandForKey({ key: 'p', ctrlKey: false }), 'toggle-presentation');
  assert.equal(commandForKey({ key: 'ArrowLeft', ctrlKey: false }), 'previous');
  assert.equal(commandForKey({ key: 'ArrowRight', ctrlKey: false }), 'next');
});

test('Ctrl+I and Ctrl+M map to annotation commands', () => {
  assert.equal(commandForKey({ key: 'i', ctrlKey: true }), 'toggle-highlighter');
  assert.equal(commandForKey({ key: 'm', ctrlKey: true }), 'clear');
});
