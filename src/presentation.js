(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.MarpPresenter = Object.assign(root.MarpPresenter || {}, api);
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  class PresentationState {
    constructor() {
      this.slideIndex = 0;
      this.strokes = new Map();
      this.generation = 0;
    }
  }

  class PresentationController {
    constructor(state, adapter, onChange = () => {}) {
      this.state = state;
      this.adapter = adapter;
      this.onChange = onChange;
      this.presentationMode = false;
    }
    goTo(index, notify = true) {
      const last = Math.max(0, this.adapter.getSlideCount() - 1);
      const next = Math.max(0, Math.min(index, last));
      this.adapter.showSlide(next);
      this.state.slideIndex = next;
      if (notify) this.onChange(next);
      return next;
    }
    previous() { return this.goTo(this.state.slideIndex - 1); }
    next() { return this.goTo(this.state.slideIndex + 1); }
    togglePresentation() { this.presentationMode = !this.presentationMode; return this.presentationMode; }
  }

  function commandForKey(event) {
    const key = event.key.toLowerCase();
    if (!event.ctrlKey && key === 'p') return 'open-presenter';
    if (!event.ctrlKey && event.key === 'ArrowLeft') return 'previous';
    if (!event.ctrlKey && event.key === 'ArrowRight') return 'next';
    if (event.ctrlKey && key === 'i') return 'enable-highlighter';
    if (event.ctrlKey && key === 'm') return 'clear';
    if (!event.ctrlKey && event.key === 'Escape') return 'disable-highlighter';
    return null;
  }

  function presenterPopupFeatures(screenLike) {
    const width = Math.min(1280, screenLike.availWidth);
    const height = Math.min(720, screenLike.availHeight);
    const left = Math.max(0, Math.round((screenLike.availWidth - width) / 2));
    const top = Math.max(0, Math.round((screenLike.availHeight - height) / 2));
    return `popup=yes,width=${width},height=${height},left=${left},top=${top}`;
  }

  return { PresentationState, PresentationController, commandForKey, presenterPopupFeatures };
});
