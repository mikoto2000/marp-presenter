(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.MarpPresenter = Object.assign(root.MarpPresenter || {}, api);
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  const HIGHLIGHTER_STYLE = Object.freeze({ color: '#ffeb3b', alpha: 0.32, widthRatio: 0.025 });
  const PEN_STYLE = Object.freeze({ color: '#ef4444', alpha: 1, widthRatio: 0.006 });
  const HIGHLIGHTER_PRESETS = Object.freeze([
    Object.freeze({ name:'Yellow', color:'#ffeb3b' }),
    Object.freeze({ name:'Light green', color:'#86efac' }),
    Object.freeze({ name:'Light blue', color:'#7dd3fc' }),
    Object.freeze({ name:'Orange', color:'#fb923c' })
  ]);

  function normalizePoint(clientX, clientY, rect) {
    return {
      x: Math.max(0, Math.min(1, (clientX - rect.left) / rect.width)),
      y: Math.max(0, Math.min(1, (clientY - rect.top) / rect.height))
    };
  }
  function denormalizePoint(point, rect) {
    return { x: rect.left + point.x * rect.width, y: rect.top + point.y * rect.height };
  }
  function projectStroke(stroke, rect) {
    return { width: rect.width * stroke.widthRatio, points: stroke.points.map(p => denormalizePoint(p, rect)) };
  }

  class AnnotationModel {
    constructor(idFactory) {
      this.strokes = new Map();
      this.generation = 0;
      this.activeTool = null;
      this.idFactory = idFactory || (() => globalThis.crypto?.randomUUID?.() || `${Date.now()}-${Math.random()}`);
    }
    createId() { return this.idFactory(); }
    get highlighterEnabled() { return this.activeTool === 'highlighter'; }
    set highlighterEnabled(enabled) { this.activeTool = enabled ? 'highlighter' : null; }
    enable(tool = 'highlighter') { this.activeTool = tool; return tool; }
    disable() { this.activeTool = null; return false; }
    reset() { this.strokes.clear(); this.generation = 0; this.activeTool = null; }
    start(id, widthRatio, point, generation, color = HIGHLIGHTER_STYLE.color, tool = 'highlighter') {
      if (generation !== this.generation) return false;
      this.strokes.set(id, { id, widthRatio, color, tool, points: [point], complete: false, generation });
      return true;
    }
    addPoints(id, points, generation) {
      const stroke = this.strokes.get(id);
      if (!stroke || generation !== this.generation || stroke.generation !== generation) return false;
      stroke.points.push(...points);
      return true;
    }
    end(id, generation) {
      const stroke = this.strokes.get(id);
      if (!stroke || generation !== this.generation) return false;
      stroke.complete = true;
      return true;
    }
    clear(generation = this.generation + 1) {
      if (generation < this.generation) return false;
      this.generation = generation;
      this.strokes.clear();
      return true;
    }
    replace(strokes, generation) {
      if (generation < this.generation) return false;
      this.generation = generation;
      this.strokes = new Map(strokes.map(s => [s.id, { ...s, points: s.points.map(p => ({ ...p })) }]));
      return true;
    }
  }

  return { HIGHLIGHTER_STYLE, HIGHLIGHTER_PRESETS, PEN_STYLE, normalizePoint, denormalizePoint, projectStroke, AnnotationModel };
});
