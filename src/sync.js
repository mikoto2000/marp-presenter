(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.MarpPresenter = Object.assign(root.MarpPresenter || {}, api);
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  const SOURCE = 'marp-presentation-poc';
  const TYPES = new Set(['state-sync','slide-change','overview-change','stroke-start','stroke-points','stroke-end','clear','presenter-ready','presentation-load']);
  const point = p => p && Number.isFinite(p.x) && Number.isFinite(p.y);
  const color = value => typeof value === 'string' && /^#[0-9a-f]{6}$/i.test(value);
  function isMessage(m) {
    if (!m || m.source !== SOURCE || !TYPES.has(m.type)) return false;
    if (m.type === 'slide-change') return Number.isInteger(m.slideIndex);
    if (m.type === 'overview-change') return [0,2,4,5].includes(m.columns);
    if (m.type === 'clear') return Number.isInteger(m.generation);
    if (m.type === 'stroke-start') return typeof m.strokeId === 'string' && Number.isFinite(m.widthRatio) && m.widthRatio > 0 && m.widthRatio <= .1 && color(m.color) && ['highlighter','pen'].includes(m.tool) && point(m.point) && Number.isInteger(m.generation);
    if (m.type === 'stroke-points') return typeof m.strokeId === 'string' && Array.isArray(m.points) && m.points.every(point) && Number.isInteger(m.generation);
    if (m.type === 'stroke-end') return typeof m.strokeId === 'string' && Number.isInteger(m.generation);
    if (m.type === 'state-sync') return Number.isInteger(m.slideIndex) && Array.isArray(m.strokes) && Number.isInteger(m.generation);
    if (m.type === 'presentation-load') return typeof m.presentationId === 'string' && m.presentationId.length > 0 && typeof m.htmlSource === 'string' && m.htmlSource.length > 0;
    return true;
  }
  function applyMessage(message, target) {
    if (!isMessage(message)) return false;
    if (message.type === 'slide-change') {
      target.slide?.(message.slideIndex);
      return true;
    }
    if (message.type === 'overview-change') {
      target.overview?.(message.columns);
      return true;
    }
    const routes = { 'slide-change':'slide', 'stroke-start':'start', 'stroke-points':'points', 'stroke-end':'end', clear:'clear', 'state-sync':'state', 'presenter-ready':'ready', 'presentation-load':'load' };
    target[routes[message.type]]?.(message);
    return true;
  }
  const envelope = body => ({ source: SOURCE, ...body });
  function makeStateSync(slideIndex, strokes, generation) {
    return envelope({ type:'state-sync', slideIndex, strokes:Array.from(strokes.values()).map(s => ({...s, points:s.points.map(p => ({...p}))})), generation });
  }
  function createOriginPolicy(locationLike) {
    const file = locationLike.protocol === 'file:';
    return {
      targetOrigin: file ? '*' : locationLike.origin,
      accepts: eventOrigin => file ? eventOrigin === 'null' : eventOrigin === locationLike.origin
    };
  }
  return { SOURCE, isMessage, applyMessage, envelope, makeStateSync, createOriginPolicy };
});
