(function () {
  'use strict';
  const M = window.MarpPresenter;
  const elements = { controls:document.querySelector('#controls'), url:document.querySelector('#slide-url'), open:document.querySelector('#open'), presenter:document.querySelector('#presenter'), status:document.querySelector('#status'), stage:document.querySelector('#stage'), iframe:document.querySelector('#slides'), canvas:document.querySelector('#ink'), page:document.querySelector('#page'), mode:document.querySelector('#mode') };
  const params = new URLSearchParams(location.search);
  const isPresenter = params.get('role') === 'presenter';
  if (isPresenter) { elements.controls.hidden = true; document.body.classList.add('presenter'); }

  class MarpDocumentAdapter {
    constructor(iframe) { this.iframe = iframe; this.slides = []; }
    load() {
      const doc = this.iframe.contentDocument || this.iframe.contentWindow?.document;
      if (!doc) throw new Error('iframe document is unavailable');
      this.slides = Array.from(doc.querySelectorAll('section')).filter(section => !section.closest('section section'));
      if (!this.slides.length) this.slides = Array.from(doc.body.children).filter(el => el.matches?.('section, [data-marpit-svg]'));
      if (!this.slides.length) throw new Error('No Marp slide elements found');
      this.showSlide(0);
    }
    getSlides() { return this.slides; }
    getSlideCount() { return this.slides.length; }
    showSlide(index) { this.slides.forEach((slide, i) => { slide.hidden = i !== index; }); }
    getCurrentSlideElement() { return this.slides.find(slide => !slide.hidden) || null; }
    getCurrentSlideRect() {
      const slide = this.getCurrentSlideElement(); if (!slide) return null;
      const inner = slide.getBoundingClientRect(), frame = this.iframe.getBoundingClientRect();
      return { left:frame.left + inner.left, top:frame.top + inner.top, width:inner.width, height:inner.height };
    }
  }

  class AnnotationRenderer {
    constructor(canvas, model, rectProvider) { this.canvas=canvas; this.model=model; this.rectProvider=rectProvider; this.resize(); }
    resize() { const dpr=devicePixelRatio||1, r=this.canvas.getBoundingClientRect(); this.canvas.width=Math.round(r.width*dpr); this.canvas.height=Math.round(r.height*dpr); this.ctx=this.canvas.getContext('2d'); this.ctx.setTransform(dpr,0,0,dpr,0,0); this.render(); }
    render() {
      const ctx=this.ctx, rect=this.rectProvider(); if (!ctx) return;
      ctx.clearRect(0,0,this.canvas.clientWidth,this.canvas.clientHeight); if (!rect) return;
      const own=this.canvas.getBoundingClientRect(), local={ left:rect.left-own.left, top:rect.top-own.top, width:rect.width, height:rect.height };
      ctx.save(); ctx.beginPath(); ctx.rect(local.left,local.top,local.width,local.height); ctx.clip();
      ctx.strokeStyle=M.HIGHLIGHTER_STYLE.color; ctx.globalAlpha=M.HIGHLIGHTER_STYLE.alpha; ctx.lineCap='round'; ctx.lineJoin='round';
      for (const stroke of this.model.strokes.values()) { if (!stroke.points.length) continue; const projected=M.projectStroke(stroke,local); ctx.lineWidth=projected.width; ctx.beginPath(); const first=projected.points[0]; ctx.moveTo(first.x,first.y); for (const q of projected.points.slice(1)) ctx.lineTo(q.x,q.y); if (projected.points.length===1) ctx.lineTo(first.x+.01,first.y); ctx.stroke(); }
      ctx.restore();
    }
  }

  const state=new M.PresentationState(), model=new M.AnnotationModel(), adapter=new MarpDocumentAdapter(elements.iframe);
  let peer=null, activeId=null, pending=[], raf=0;
  const targetOrigin = location.origin === 'null' ? '*' : location.origin;
  const send = message => { if (peer && !peer.closed) peer.postMessage(M.envelope(message), targetOrigin); };
  const updateStatus=message => { elements.status.textContent=message; elements.page.textContent=`${state.slideIndex+1} / ${adapter.getSlideCount()}`; elements.mode.textContent=`Highlighter ${model.highlighterEnabled?'ON':'OFF'}`; };
  const controller=new M.PresentationController(state,adapter,index=>{ send({type:'slide-change',slideIndex:index}); updateStatus('Slide changed'); renderer.render(); });
  const renderer=new AnnotationRenderer(elements.canvas,model,()=>adapter.getCurrentSlideRect());

  function loadUrl(url) { if (!url) return; elements.url.value=url; elements.status.textContent='Loading…'; elements.iframe.src=url; }
  elements.open.addEventListener('click',()=>loadUrl(elements.url.value.trim()));
  elements.iframe.addEventListener('load',()=>{ try { adapter.load(); controller.goTo(state.slideIndex,false); updateStatus(`DOM access OK (${adapter.getSlideCount()} slides)`); renderer.render(); if(isPresenter) send({type:'presenter-ready'}); } catch(error) { elements.status.textContent=`DOM access failed: ${error.name}: ${error.message}`; console.error(error); } });

  function stateSync() { send({type:'state-sync',slideIndex:state.slideIndex,strokes:Array.from(model.strokes.values()),generation:model.generation}); }
  elements.presenter.addEventListener('click',()=>{ const presenterUrl=new URL(location.href); presenterUrl.search=''; presenterUrl.hash=''; presenterUrl.searchParams.set('role','presenter'); presenterUrl.searchParams.set('src',elements.url.value.trim()); peer=window.open(presenterUrl.href,'marp-presenter-view'); if(!peer)updateStatus('Presenter popup was blocked'); else setTimeout(stateSync,250); });
  if (isPresenter) { peer=window.opener; loadUrl(params.get('src')||''); }

  function trusted(event) { return event.source===peer && (location.origin==='null' ? event.origin==='null' : event.origin===location.origin); }
  window.addEventListener('message',event=>{ if(!trusted(event)||!M.isMessage(event.data)) return; M.applyMessage(event.data,{
    slide:i=>{controller.goTo(i,false);updateStatus('Synchronized');renderer.render();},
    start:m=>{model.start(m.strokeId,m.widthRatio,m.point,m.generation);renderer.render();}, points:m=>{model.addPoints(m.strokeId,m.points,m.generation);renderer.render();}, end:m=>model.end(m.strokeId,m.generation),
    clear:m=>{cancelLocal();model.clear(m.generation);renderer.render();},
    state:m=>{state.slideIndex=m.slideIndex;model.replace(m.strokes,m.generation);if(adapter.getSlideCount())controller.goTo(m.slideIndex,false);renderer.render();updateStatus('State synchronized');}, ready:stateSync
  }); });

  function togglePresentation() { const on=controller.togglePresentation(); document.body.classList.toggle('presentation',on); if(on) elements.stage.requestFullscreen?.().catch(()=>{}); else if(document.fullscreenElement) document.exitFullscreen?.().catch(()=>{}); setTimeout(()=>renderer.resize(),0); }
  function clear() { cancelLocal(); model.clear(); renderer.render(); send({type:'clear',generation:model.generation}); updateStatus('Ink cleared'); }
  function editable(target) { return target.matches?.('input,textarea,select,[contenteditable="true"]'); }
  window.addEventListener('keydown',event=>{ if(editable(event.target))return; const command=M.commandForKey(event); if(!command)return; event.preventDefault();event.stopPropagation(); ({previous:()=>controller.previous(),next:()=>controller.next(),'toggle-presentation':togglePresentation,'toggle-highlighter':()=>{model.toggle();elements.canvas.classList.toggle('active',model.highlighterEnabled);updateStatus('Mode changed');},clear})[command](); });

  function pointFor(event) { const rect=adapter.getCurrentSlideRect(); return rect&&M.normalizePoint(event.clientX,event.clientY,rect); }
  function inside(event,rect) { return rect&&event.clientX>=rect.left&&event.clientX<=rect.left+rect.width&&event.clientY>=rect.top&&event.clientY<=rect.top+rect.height; }
  elements.canvas.addEventListener('pointerdown',event=>{ const rect=adapter.getCurrentSlideRect(); if(!model.highlighterEnabled||!inside(event,rect))return; activeId=model.createId(); const point=pointFor(event); model.start(activeId,M.HIGHLIGHTER_STYLE.widthRatio,point,model.generation); elements.canvas.setPointerCapture(event.pointerId); send({type:'stroke-start',strokeId:activeId,widthRatio:M.HIGHLIGHTER_STYLE.widthRatio,point,generation:model.generation}); renderer.render(); });
  elements.canvas.addEventListener('pointermove',event=>{ if(!activeId)return; const point=pointFor(event); pending.push(point); model.addPoints(activeId,[point],model.generation); renderer.render(); if(!raf)raf=requestAnimationFrame(()=>{ const points=pending.splice(0);raf=0;if(activeId&&points.length)send({type:'stroke-points',strokeId:activeId,points,generation:model.generation}); }); });
  function endStroke() { if(!activeId)return; flushPending(); model.end(activeId,model.generation); send({type:'stroke-end',strokeId:activeId,generation:model.generation}); activeId=null; }
  function flushPending(){if(raf){cancelAnimationFrame(raf);raf=0;}const points=pending.splice(0);if(activeId&&points.length)send({type:'stroke-points',strokeId:activeId,points,generation:model.generation});}
  function cancelLocal(){if(raf)cancelAnimationFrame(raf);raf=0;pending=[];activeId=null;}
  elements.canvas.addEventListener('pointerup',endStroke); elements.canvas.addEventListener('pointercancel',endStroke);
  new ResizeObserver(()=>renderer.resize()).observe(elements.stage); document.addEventListener('fullscreenchange',()=>renderer.resize());
})();
