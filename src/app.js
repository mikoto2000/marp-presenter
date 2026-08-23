(function () {
  'use strict';
  const M = window.MarpPresenter;
  const elements = {
    file:document.querySelector('#marp-file'), presenter:document.querySelector('#presenter'), status:document.querySelector('#status'),
    stage:document.querySelector('#stage'), slideRoot:document.querySelector('#slide-root'),
    canvas:document.querySelector('#ink'), page:document.querySelector('#page'), mode:document.querySelector('#mode')
  };
  const isPresenter = new URLSearchParams(location.search).get('role') === 'presenter';
  if (isPresenter) document.body.classList.add('presenter');
  const shadow=elements.slideRoot.attachShadow({mode:'open'});
  const shellStyle=document.createElement('style');
  shellStyle.textContent='.slides{position:absolute;inset:0}.slides>svg{position:absolute!important;inset:0;margin:auto;max-width:100%!important;max-height:100%!important;width:auto!important;height:auto!important}.slides>[hidden]{display:none!important}';
  const importedStyles=document.createElement('div'),slideContainer=document.createElement('div');
  importedStyles.hidden=true;slideContainer.className='slides marpit';shadow.append(shellStyle,importedStyles,slideContainer);

  class AnnotationRenderer {
    constructor(canvas,model,rectProvider){this.canvas=canvas;this.model=model;this.rectProvider=rectProvider;this.resize();}
    resize(){const dpr=devicePixelRatio||1,r=this.canvas.getBoundingClientRect();this.canvas.width=Math.round(r.width*dpr);this.canvas.height=Math.round(r.height*dpr);this.ctx=this.canvas.getContext('2d');this.ctx.setTransform(dpr,0,0,dpr,0,0);this.render();}
    render(){const ctx=this.ctx,rect=this.rectProvider();if(!ctx)return;ctx.clearRect(0,0,this.canvas.clientWidth,this.canvas.clientHeight);if(!rect)return;const own=this.canvas.getBoundingClientRect(),local={left:rect.left-own.left,top:rect.top-own.top,width:rect.width,height:rect.height};ctx.save();ctx.beginPath();ctx.rect(local.left,local.top,local.width,local.height);ctx.clip();ctx.globalAlpha=M.HIGHLIGHTER_STYLE.alpha;ctx.lineCap='round';ctx.lineJoin='round';for(const stroke of this.model.strokes.values()){if(!stroke.points.length)continue;ctx.strokeStyle=stroke.color||M.HIGHLIGHTER_STYLE.color;const projected=M.projectStroke(stroke,local);ctx.lineWidth=projected.width;ctx.beginPath();const first=projected.points[0];ctx.moveTo(first.x,first.y);for(const q of projected.points.slice(1))ctx.lineTo(q.x,q.y);if(projected.points.length===1)ctx.lineTo(first.x+.01,first.y);ctx.stroke();}ctx.restore();}
  }

  const state=new M.PresentationState(),model=new M.AnnotationModel(),slides=new M.EmbeddedSlideAdapter(slideContainer);
  const marp=new M.MarpDocumentAdapter(new DOMParser(),document);
  let htmlSource='',presentationId='',peer=isPresenter?window.opener:null,activeId=null,pending=[],raf=0;
  const originPolicy=M.createOriginPolicy(location);
  const send=body=>{if(peer&&!peer.closed)peer.postMessage(M.envelope(body),originPolicy.targetOrigin);};
  const updateStatus=message=>{elements.status.textContent=message;elements.page.textContent=slides.getSlideCount()?`${state.slideIndex+1} / ${slides.getSlideCount()}`:'0 / 0';elements.mode.textContent=`Highlighter ${model.highlighterEnabled?'ON':'OFF'}`;};
  const controller=new M.PresentationController(state,slides,index=>{send({type:'slide-change',slideIndex:index});updateStatus('Slide changed');renderer.render();});
  const renderer=new AnnotationRenderer(elements.canvas,model,()=>slides.getCurrentSlideRect());

  function layoutSlides(){
    const bounds=slideContainer.getBoundingClientRect();
    for(const slide of slides.getSlides()){
      const values=(slide.getAttribute('viewBox')||'0 0 1280 720').trim().split(/\s+/).map(Number);
      const size=M.fitSlideSize(bounds.width,bounds.height,values[2]||1280,values[3]||720);
      slide.style.setProperty('width',`${size.width}px`,'important');
      slide.style.setProperty('height',`${size.height}px`,'important');
    }
  }

  function loadSource(source,{announce=false,id=''}={}){
    if(id&&id===presentationId)return false;
    const imported=marp.load(source,slideContainer,importedStyles);
    htmlSource=source;presentationId=id||globalThis.crypto?.randomUUID?.()||`${Date.now()}-${Math.random()}`;slides.refresh();state.slideIndex=0;cancelLocal();model.reset();model.highlighterEnabled=false;elements.canvas.classList.remove('active');controller.goTo(0,false);elements.presenter.disabled=false;if(!isPresenter)document.body.classList.add('audience-loaded');layoutSlides();renderer.resize();updateStatus(`Loaded ${imported.metadata.slideCount} Marp slides`);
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

  function trusted(event){return event.source===peer&&originPolicy.accepts(event.origin);}
  window.addEventListener('message',event=>{if(!trusted(event)||!M.isMessage(event.data))return;M.applyMessage(event.data,{
    load:m=>{try{loadSource(m.htmlSource,{id:m.presentationId});}catch(error){updateStatus(`Load failed: ${error.message}`);}},
    slide:i=>{if(slides.getSlideCount()){controller.goTo(i,false);updateStatus('Synchronized');renderer.render();}},
    start:m=>{model.start(m.strokeId,m.widthRatio,m.point,m.generation,m.color);renderer.render();},points:m=>{model.addPoints(m.strokeId,m.points,m.generation);renderer.render();},end:m=>model.end(m.strokeId,m.generation),
    clear:m=>{cancelLocal();model.clear(m.generation);renderer.render();},
    state:m=>{model.replace(m.strokes,m.generation);if(slides.getSlideCount())controller.goTo(m.slideIndex,false);renderer.render();updateStatus('State synchronized');},ready:sendInitial
  });});

  function clear(){cancelLocal();model.clear();renderer.render();send({type:'clear',generation:model.generation});updateStatus('Ink cleared');}
  function setHighlighter(enabled){if(enabled)model.enable();else{endStroke();model.disable();}elements.canvas.classList.toggle('active',enabled);updateStatus('Mode changed');}
  function editable(target){return target.matches?.('input,textarea,select,[contenteditable="true"]');}
  window.addEventListener('keydown',event=>{if(editable(event.target))return;const command=M.commandForKey(event);if(!command)return;event.preventDefault();event.stopPropagation();({'previous':()=>controller.previous(),'next':()=>controller.next(),'open-presenter':openPresenter,'enable-highlighter':()=>setHighlighter(true),'disable-highlighter':()=>setHighlighter(false),clear})[command]();});

  function pointFor(event){const rect=slides.getCurrentSlideRect();return rect&&M.normalizePoint(event.clientX,event.clientY,rect);}
  function inside(event,rect){return rect&&event.clientX>=rect.left&&event.clientX<=rect.right&&event.clientY>=rect.top&&event.clientY<=rect.bottom;}
  elements.canvas.addEventListener('pointerdown',event=>{const rect=slides.getCurrentSlideRect();if(!model.highlighterEnabled||!inside(event,rect))return;activeId=model.createId();const point=pointFor(event),style=M.HIGHLIGHTER_STYLE;model.start(activeId,style.widthRatio,point,model.generation,style.color);elements.canvas.setPointerCapture(event.pointerId);send({type:'stroke-start',strokeId:activeId,widthRatio:style.widthRatio,color:style.color,point,generation:model.generation});renderer.render();});
  elements.canvas.addEventListener('pointermove',event=>{if(!activeId)return;const point=pointFor(event);pending.push(point);model.addPoints(activeId,[point],model.generation);renderer.render();if(!raf)raf=requestAnimationFrame(()=>{const points=pending.splice(0);raf=0;if(activeId&&points.length)send({type:'stroke-points',strokeId:activeId,points,generation:model.generation});});});
  function flushPending(){if(raf){cancelAnimationFrame(raf);raf=0;}const points=pending.splice(0);if(activeId&&points.length)send({type:'stroke-points',strokeId:activeId,points,generation:model.generation});}
  function endStroke(){if(!activeId)return;flushPending();model.end(activeId,model.generation);send({type:'stroke-end',strokeId:activeId,generation:model.generation});activeId=null;}
  function cancelLocal(){if(raf)cancelAnimationFrame(raf);raf=0;pending=[];activeId=null;}
  elements.canvas.addEventListener('pointerup',endStroke);elements.canvas.addEventListener('pointercancel',endStroke);
  new ResizeObserver(()=>{layoutSlides();renderer.resize();}).observe(elements.stage);document.addEventListener('fullscreenchange',()=>{layoutSlides();renderer.resize();});
})();
