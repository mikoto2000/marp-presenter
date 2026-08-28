(function () {
  'use strict';
  const M = window.MarpPresenter;
  const elements = {
    file:document.querySelector('#marp-file'), presenter:document.querySelector('#presenter'), status:document.querySelector('#status'),
    stage:document.querySelector('#stage'), slideRoot:document.querySelector('#slide-root'),
    canvas:document.querySelector('#ink'), page:document.querySelector('#page'), mode:document.querySelector('#mode'),
    nextSlideRoot:document.querySelector('#next-slide-root'),nextSlideEmpty:document.querySelector('#next-slide-empty'),
    timer:document.querySelector('#presenter-timer'),previous:document.querySelector('#previous-slide'),next:document.querySelector('#next-slide'),presenterPage:document.querySelector('#presenter-page'),
    enableHighlighter:document.querySelector('#enable-highlighter'),enablePen:document.querySelector('#enable-pen'),
    highlighterWidth:document.querySelector('#highlighter-width'),highlighterWidthValue:document.querySelector('#highlighter-width-value'),highlighterColor:document.querySelector('#highlighter-color'),highlighterPreset:document.querySelector('#highlighter-preset'),
    penWidth:document.querySelector('#pen-width'),penWidthValue:document.querySelector('#pen-width-value'),penColor:document.querySelector('#pen-color'),
    overviewCycle:document.querySelector('#overview-cycle'),overviewExit:document.querySelector('#overview-exit')
  };
  const isPresenter = new URLSearchParams(location.search).get('role') === 'presenter';
  if (isPresenter) document.body.classList.add('presenter');
  function createSlideSurface(host){
    const shadow=host.attachShadow({mode:'open'}),shellStyle=document.createElement('style');
    shellStyle.textContent='.slides{position:absolute;inset:0}.slides:not(.overview)>svg{position:absolute!important;inset:0;margin:auto;max-width:100%!important;max-height:100%!important;width:auto!important;height:auto!important}.slides>[hidden]{display:none!important}.slides.overview{display:grid;grid-template-columns:repeat(var(--overview-columns),minmax(0,1fr));grid-auto-rows:calc((100% - (var(--overview-columns) - 1)*.5rem)/var(--overview-columns));gap:.5rem;padding:.5rem;overflow:auto}.slides.overview>svg{position:relative!important;inset:auto!important;margin:auto;width:100%!important;height:100%!important;cursor:pointer}';
    const styles=document.createElement('div'),container=document.createElement('div');
    styles.hidden=true;container.className='slides marpit';shadow.append(shellStyle,styles,container);return {styles,container};
  }
  const mainSurface=createSlideSurface(elements.slideRoot),nextSurface=createSlideSurface(elements.nextSlideRoot);
  const importedStyles=mainSurface.styles,slideContainer=mainSurface.container;

  class AnnotationRenderer {
    constructor(canvas,model,rectProvider){this.canvas=canvas;this.model=model;this.rectProvider=rectProvider;this.resize();}
    resize(){const dpr=devicePixelRatio||1,r=this.canvas.getBoundingClientRect();this.canvas.width=Math.round(r.width*dpr);this.canvas.height=Math.round(r.height*dpr);this.ctx=this.canvas.getContext('2d');this.ctx.setTransform(dpr,0,0,dpr,0,0);this.render();}
    render(){const ctx=this.ctx,rect=this.rectProvider();if(!ctx)return;ctx.clearRect(0,0,this.canvas.clientWidth,this.canvas.clientHeight);if(!rect)return;const own=this.canvas.getBoundingClientRect(),local={left:rect.left-own.left,top:rect.top-own.top,width:rect.width,height:rect.height};ctx.save();ctx.beginPath();ctx.rect(local.left,local.top,local.width,local.height);ctx.clip();ctx.lineCap='round';ctx.lineJoin='round';for(const stroke of this.model.strokes.values()){if(!stroke.points.length)continue;const style=stroke.tool==='pen'?M.PEN_STYLE:M.HIGHLIGHTER_STYLE;ctx.globalAlpha=style.alpha;ctx.strokeStyle=stroke.color||style.color;const projected=M.projectStroke(stroke,local);ctx.lineWidth=projected.width;ctx.beginPath();const first=projected.points[0];ctx.moveTo(first.x,first.y);for(const q of projected.points.slice(1))ctx.lineTo(q.x,q.y);if(projected.points.length===1)ctx.lineTo(first.x+.01,first.y);ctx.stroke();}ctx.restore();}
  }

  const state=new M.PresentationState(),model=new M.AnnotationModel(),slides=new M.EmbeddedSlideAdapter(slideContainer),nextSlides=new M.EmbeddedSlideAdapter(nextSurface.container);
  const overview=new M.OverviewController(),toolStyles={highlighter:{...M.HIGHLIGHTER_STYLE},pen:{...M.PEN_STYLE}};
  const marp=new M.MarpDocumentAdapter(new DOMParser(),document);
  let htmlSource='',presentationId='',peer=isPresenter?window.opener:null,activeId=null,pending=[],raf=0;
  const originPolicy=M.createOriginPolicy(location);
  const send=body=>{if(peer&&!peer.closed)peer.postMessage(M.envelope(body),originPolicy.targetOrigin);};
  const updateStatus=message=>{elements.status.textContent=message;elements.page.textContent=slides.getSlideCount()?`${state.slideIndex+1} / ${slides.getSlideCount()}`:'0 / 0';elements.mode.textContent=model.activeTool?`${model.activeTool==='pen'?'Pen':'Highlighter'} ON`:'Drawing tool OFF';updatePresenterUi();};
  const controller=new M.PresentationController(state,slides,index=>{send({type:'slide-change',slideIndex:index});updateStatus('Slide changed');renderer.render();});
  const renderer=new AnnotationRenderer(elements.canvas,model,()=>slides.getCurrentSlideRect());

  function layoutAdapter(adapter,container){
    if(container.classList.contains('overview'))return;
    const bounds=container.getBoundingClientRect();
    for(const slide of adapter.getSlides()){
      const values=(slide.getAttribute('viewBox')||'0 0 1280 720').trim().split(/\s+/).map(Number);
      const size=M.fitSlideSize(bounds.width,bounds.height,values[2]||1280,values[3]||720);
      slide.style.setProperty('width',`${size.width}px`,'important');
      slide.style.setProperty('height',`${size.height}px`,'important');
    }
  }
  function layoutSlides(){layoutAdapter(slides,slideContainer);if(isPresenter)layoutAdapter(nextSlides,nextSurface.container);}

  function updatePresenterUi(){
    if(!isPresenter)return;const count=slides.getSlideCount(),hasNext=state.slideIndex+1<count;
    elements.presenterPage.textContent=count?`${state.slideIndex+1} / ${count}`:'0 / 0';elements.previous.disabled=!count||state.slideIndex===0;elements.next.disabled=!hasNext;
    nextSlides.showSlide(hasNext?state.slideIndex+1:-1);elements.nextSlideEmpty.hidden=hasNext;layoutAdapter(nextSlides,nextSurface.container);
  }

  function loadSource(source,{announce=false,id=''}={}){
    if(id&&id===presentationId)return false;
    exitOverview();
    const imported=marp.load(source,slideContainer,importedStyles);
    if(isPresenter){marp.load(source,nextSurface.container,nextSurface.styles);nextSlides.refresh();}
    htmlSource=source;presentationId=id||globalThis.crypto?.randomUUID?.()||`${Date.now()}-${Math.random()}`;slides.refresh();state.slideIndex=0;cancelLocal();model.reset();setDrawingTool(null);controller.goTo(0,false);elements.presenter.disabled=false;if(!isPresenter)document.body.classList.add('audience-loaded');layoutSlides();renderer.resize();updateStatus(`Loaded ${imported.metadata.slideCount} Marp slides`);
    if(announce){send({type:'presentation-load',presentationId,htmlSource});sendState();}
    return true;
  }
  elements.file.addEventListener('change',async()=>{const file=elements.file.files?.[0];if(!file)return;try{loadSource(await M.readHtmlFile(file),{announce:true});}catch(error){updateStatus(`Load failed: ${error.message}`);console.error(error);}});

  function sendState(){if(htmlSource)send({type:'state-sync',slideIndex:state.slideIndex,strokes:Array.from(model.strokes.values()),generation:model.generation});}
  function sendInitial(){if(htmlSource){send({type:'presentation-load',presentationId,htmlSource});sendState();}}
  function openPresenter(){if(isPresenter||!htmlSource)return;const url=new URL(location.href);url.search='';url.hash='';url.searchParams.set('role','presenter');peer=window.open(url.href,'marp-presenter-view',M.presenterPopupFeatures(screen));if(!peer)updateStatus('Presenter popup was blocked');else{peer.focus();setTimeout(sendInitial,250);}}
  elements.presenter.addEventListener('click',openPresenter);
  let readyTimer=0;
  if(isPresenter){elements.status.textContent='Waiting for Audience…';send({type:'presenter-ready'});readyTimer=setInterval(()=>{if(htmlSource){clearInterval(readyTimer);readyTimer=0;}else send({type:'presenter-ready'});},500);}

  if(isPresenter){const startedAt=Date.now();const tick=()=>{elements.timer.textContent=M.formatElapsed(Date.now()-startedAt);};tick();setInterval(tick,250);}

  function trusted(event){return event.source===peer&&originPolicy.accepts(event.origin);}
  window.addEventListener('message',event=>{if(!trusted(event)||!M.isMessage(event.data))return;M.applyMessage(event.data,{
    load:m=>{try{loadSource(m.htmlSource,{id:m.presentationId});}catch(error){updateStatus(`Load failed: ${error.message}`);}},
    slide:i=>{if(slides.getSlideCount()){controller.goTo(i,false);updateStatus('Synchronized');renderer.render();}},overview:columns=>columns?showOverview(columns):exitOverview(),
    start:m=>{model.start(m.strokeId,m.widthRatio,m.point,m.generation,m.color,m.tool);renderer.render();},points:m=>{model.addPoints(m.strokeId,m.points,m.generation);renderer.render();},end:m=>model.end(m.strokeId,m.generation),
    clear:m=>{cancelLocal();model.clear(m.generation);renderer.render();},
    state:m=>{model.replace(m.strokes,m.generation);if(slides.getSlideCount())controller.goTo(m.slideIndex,false);renderer.render();updateStatus('State synchronized');},ready:sendInitial
  });});

  function clear(){cancelLocal();model.clear();renderer.render();send({type:'clear',generation:model.generation});updateStatus('Ink cleared');}
  function setDrawingTool(tool){endStroke();if(tool)model.enable(tool);else model.disable();elements.canvas.classList.toggle('active',Boolean(tool));elements.enableHighlighter.setAttribute('aria-pressed',String(tool==='highlighter'));elements.enablePen.setAttribute('aria-pressed',String(tool==='pen'));updateStatus('Mode changed');}
  function showOverview(columns,{announce=false}={}){overview.columns=columns;document.body.classList.add('overview-active');slideContainer.classList.add('overview');slideContainer.style.setProperty('--overview-columns',columns);for(const slide of slides.getSlides()){slide.style.removeProperty('width');slide.style.removeProperty('height');}slides.showAll();elements.overviewCycle.textContent=`Slide overview: ${columns}×${columns}`;elements.overviewExit.hidden=false;renderer.render();if(announce)send({type:'overview-change',columns});}
  function exitOverview({announce=false}={}){if(!overview.active)return;overview.exit();document.body.classList.remove('overview-active');slideContainer.classList.remove('overview');slideContainer.style.removeProperty('--overview-columns');elements.overviewExit.hidden=true;elements.overviewCycle.textContent='Slide overview: 2×2';controller.goTo(state.slideIndex,false);layoutSlides();renderer.resize();if(announce)send({type:'overview-change',columns:0});}
  function cycleOverview(){showOverview(overview.cycle(),{announce:true});}
  function previous(){exitOverview({announce:true});controller.previous();}
  function next(){exitOverview({announce:true});controller.next();}
  function editable(target){return target.matches?.('input,textarea,select,[contenteditable="true"]');}
  window.addEventListener('keydown',event=>{if(editable(event.target))return;const command=M.commandForKey(event);if(!command)return;event.preventDefault();event.stopPropagation();({'previous':previous,'next':next,'open-presenter':openPresenter,'enable-highlighter':()=>setDrawingTool('highlighter'),'enable-pen':()=>setDrawingTool('pen'),'disable-highlighter':()=>setDrawingTool(null),clear})[command]();});

  elements.previous.addEventListener('click',previous);elements.next.addEventListener('click',next);elements.overviewCycle.addEventListener('click',cycleOverview);elements.overviewExit.addEventListener('click',()=>exitOverview({announce:true}));
  elements.enableHighlighter.addEventListener('click',()=>setDrawingTool('highlighter'));elements.enablePen.addEventListener('click',()=>setDrawingTool('pen'));
  elements.highlighterWidth.addEventListener('input',()=>{toolStyles.highlighter.widthRatio=Number(elements.highlighterWidth.value);elements.highlighterWidthValue.textContent=`${Number((toolStyles.highlighter.widthRatio*100).toFixed(1))}%`;});
  elements.highlighterColor.addEventListener('input',()=>{toolStyles.highlighter.color=elements.highlighterColor.value;elements.highlighterPreset.value='custom';});
  elements.highlighterPreset.addEventListener('change',()=>{if(elements.highlighterPreset.value==='custom')return;toolStyles.highlighter.color=elements.highlighterPreset.value;elements.highlighterColor.value=toolStyles.highlighter.color;});
  elements.penWidth.addEventListener('input',()=>{toolStyles.pen.widthRatio=Number(elements.penWidth.value);elements.penWidthValue.textContent=`${Number((toolStyles.pen.widthRatio*100).toFixed(1))}%`;});
  elements.penColor.addEventListener('input',()=>{toolStyles.pen.color=elements.penColor.value;});
  slideContainer.addEventListener('click',event=>{if(!overview.active)return;const slide=event.composedPath().find(node=>node instanceof SVGElement&&slides.getSlides().includes(node));if(!slide)return;const index=slides.getSlides().indexOf(slide);controller.goTo(index);exitOverview({announce:true});});

  function pointFor(event){const rect=slides.getCurrentSlideRect();return rect&&M.normalizePoint(event.clientX,event.clientY,rect);}
  function inside(event,rect){return rect&&event.clientX>=rect.left&&event.clientX<=rect.right&&event.clientY>=rect.top&&event.clientY<=rect.bottom;}
  elements.canvas.addEventListener('pointerdown',event=>{const rect=slides.getCurrentSlideRect(),tool=model.activeTool;if(overview.active||!tool||!inside(event,rect))return;activeId=model.createId();const point=pointFor(event),style=toolStyles[tool];model.start(activeId,style.widthRatio,point,model.generation,style.color,tool);elements.canvas.setPointerCapture(event.pointerId);send({type:'stroke-start',strokeId:activeId,widthRatio:style.widthRatio,color:style.color,tool,point,generation:model.generation});renderer.render();});
  elements.canvas.addEventListener('pointermove',event=>{if(!activeId)return;const point=pointFor(event);pending.push(point);model.addPoints(activeId,[point],model.generation);renderer.render();if(!raf)raf=requestAnimationFrame(()=>{const points=pending.splice(0);raf=0;if(activeId&&points.length)send({type:'stroke-points',strokeId:activeId,points,generation:model.generation});});});
  function flushPending(){if(raf){cancelAnimationFrame(raf);raf=0;}const points=pending.splice(0);if(activeId&&points.length)send({type:'stroke-points',strokeId:activeId,points,generation:model.generation});}
  function endStroke(){if(!activeId)return;flushPending();model.end(activeId,model.generation);send({type:'stroke-end',strokeId:activeId,generation:model.generation});activeId=null;}
  function cancelLocal(){if(raf)cancelAnimationFrame(raf);raf=0;pending=[];activeId=null;}
  elements.canvas.addEventListener('pointerup',endStroke);elements.canvas.addEventListener('pointercancel',endStroke);
  new ResizeObserver(()=>{layoutSlides();renderer.resize();}).observe(elements.stage);document.addEventListener('fullscreenchange',()=>{layoutSlides();renderer.resize();});
})();
