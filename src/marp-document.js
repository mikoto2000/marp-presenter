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
      const marpit = parsed.querySelector?.('.marpit');
      const slides = Array.from(parsed.querySelectorAll?.('.marpit > svg[data-marpit-svg]') || []);
      if (!marpit || !slides.length) throw new Error('The file is not recognized as Marp bare HTML.');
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
  return { readHtmlFile, MarpDocumentAdapter };
});
