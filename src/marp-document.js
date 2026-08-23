(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.MarpPresenter = Object.assign(root.MarpPresenter || {}, api);
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  async function readHtmlFile(file) {
    if (!file || typeof file.text !== 'function') throw new Error('Select an HTML file.');
    const htmlName = /\.html?$/i.test(file.name || '');
    const htmlType = !file.type || file.type === 'text/html';
    if (!htmlName || !htmlType) throw new Error('The selected file must be an HTML file.');
    return file.text();
  }

  class MarpDocumentAdapter {
    constructor(parser, targetDocument) {
      this.parser = parser;
      this.targetDocument = targetDocument;
    }
    parse(source) {
      if (typeof source !== 'string' || !source.trim()) throw new Error('The HTML file is empty.');
      const parsed = this.parser.parseFromString(source, 'text/html');
      const parseError = parsed.querySelector?.('parsererror');
      if (parseError) throw new Error(`HTML parse failed: ${parseError.textContent}`);
      const slides = Array.from(parsed.querySelectorAll?.('body > svg[data-marpit-svg], .marpit > svg[data-marpit-svg]') || []);
      if (!slides.length) throw new Error('The file is not recognized as Marp bare HTML.');
      const styles = Array.from(parsed.querySelectorAll?.('style') || []);
      return { slides, styles, metadata:{ slideCount:slides.length } };
    }
    import(parsedContent) {
      const slides = parsedContent.slides.map(sourceSlide => {
        const imported = this.targetDocument.importNode(sourceSlide, true);
        imported.querySelectorAll?.('script').forEach(script => script.remove());
        return imported;
      });
      const styles = parsedContent.styles.map(sourceStyle => {
        const style = this.targetDocument.createElement('style');
        style.dataset.marpImported = 'true';
        style.textContent = sourceStyle.textContent;
        return style;
      });
      return { slides, styles, metadata:parsedContent.metadata };
    }
    replace(slideRoot, styleRoot, importedContent) {
      slideRoot.replaceChildren(...importedContent.slides);
      styleRoot.replaceChildren(...importedContent.styles);
    }
    load(source, slideRoot, styleRoot) {
      const imported = this.import(this.parse(source));
      this.replace(slideRoot, styleRoot, imported);
      return imported;
    }
  }
  class EmbeddedSlideAdapter {
    constructor(root) { this.root=root; this.slides=[]; }
    refresh() { this.slides=Array.from(this.root.children); }
    getSlides() { return this.slides; }
    getSlideCount() { return this.slides.length; }
    showSlide(index) { this.slides.forEach((slide,i)=>i===index?slide.removeAttribute('hidden'):slide.setAttribute('hidden','')); }
    showAll() { this.slides.forEach(slide=>slide.removeAttribute('hidden')); }
    getCurrentSlideElement() { return this.slides.find(slide=>!slide.hasAttribute('hidden'))||null; }
    getCurrentSlideRect() { return this.getCurrentSlideElement()?.getBoundingClientRect()||null; }
  }
  function fitSlideSize(containerWidth, containerHeight, slideWidth, slideHeight) {
    if (containerWidth <= 0 || containerHeight <= 0 || slideWidth <= 0 || slideHeight <= 0) return {width:0,height:0};
    const scale=Math.min(containerWidth/slideWidth,containerHeight/slideHeight);
    return {width:slideWidth*scale,height:slideHeight*scale};
  }
  return { readHtmlFile, MarpDocumentAdapter, EmbeddedSlideAdapter, fitSlideSize };
});
