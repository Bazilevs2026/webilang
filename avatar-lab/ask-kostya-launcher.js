// Shared optional Ask Kostya for lesson pages without an existing helper.
(()=>{if(window.top!==window||document.querySelector('[data-kostya-helper],#wlKostyaFab,#gender-kostya-fab,#kostyaPane'))return;
 const root=document.createElement('div');root.id='wl-universal-kostya';root.dataset.kostyaHelper='true';const css=document.createElement('style');css.textContent=`
 #wl-universal-kostya{font:14px/1.35 system-ui;color:#254638;position:relative;z-index:2147482000}
 #wl-universal-kostya button{font:700 14px system-ui;cursor:pointer}
 #wl-universal-kostya .wk-launch{position:fixed;right:18px;bottom:18px;color:white;background:#e97814;border:0;border-radius:999px;padding:14px 20px;box-shadow:0 6px 20px #0003}
 #wl-universal-kostya .wk-window{position:fixed;right:18px;bottom:76px;width:min(410px,calc(100vw - 24px));height:min(560px,calc(100dvh - 100px));display:flex;flex-direction:column;background:#fff;border:2px solid #acc7e6;border-radius:14px;overflow:hidden;box-shadow:0 12px 35px #183b5c55}
 #wl-universal-kostya [hidden]{display:none!important}
 #wl-universal-kostya .wk-bar{display:flex;align-items:center;justify-content:space-between;gap:8px;padding:9px 10px;background:#fff0df;cursor:move;touch-action:none}
 #wl-universal-kostya .wk-bar button{border:1px solid #acc7e6;border-radius:7px;background:white;padding:5px 8px;color:#234}
 #wl-universal-kostya iframe{width:100%;height:100%;min-height:0;border:0;flex:1;background:#f5f6f1}
 #wl-universal-kostya .wk-window.minimized{height:auto}#wl-universal-kostya .wk-window.minimized iframe{display:none}
 @media(max-width:600px){#wl-universal-kostya .wk-window{right:7px;bottom:68px;width:calc(100vw - 14px);height:min(560px,calc(100dvh - 85px))}#wl-universal-kostya .wk-launch{right:10px;bottom:10px}}
 `;root.append(css);root.insertAdjacentHTML('beforeend','<button class="wk-launch" type="button" aria-expanded="false">🎓 Ask Kostya</button><aside class="wk-window" hidden aria-label="Kostya AI Teacher"><div class="wk-bar"><strong>🎓 Kostya · AI Teacher</strong><span><button type="button" class="wk-min">− Minimize</button> <button type="button" class="wk-close">× Close</button></span></div></aside>');document.body.append(root);
 const button=root.querySelector('.wk-launch'),panel=root.querySelector('.wk-window'),bar=root.querySelector('.wk-bar'),min=root.querySelector('.wk-min');let frame=null,drag=null;
 function open(){panel.hidden=false;button.setAttribute('aria-expanded','true');if(!frame){frame=document.createElement('iframe');frame.title='Kostya AI teacher';frame.allow='microphone; autoplay';frame.src='/avatar-lab/realtime-english.html?pilot=kostya_teacher&character=kostya';panel.append(frame);}panel.classList.remove('minimized');min.textContent='− Minimize';}
 function close(){frame?.remove();frame=null;panel.hidden=true;button.setAttribute('aria-expanded','false');panel.classList.remove('minimized');panel.style.cssText='';button.focus();}
 button.onclick=open;root.querySelector('.wk-close').onclick=close;min.onclick=()=>{panel.classList.toggle('minimized');min.textContent=panel.classList.contains('minimized')?'□ Restore':'− Minimize';};document.addEventListener('keydown',e=>{if(e.key==='Escape'&&!panel.hidden)close()});
 bar.addEventListener('pointerdown',e=>{if(e.target.closest('button')||innerWidth<600)return;const r=panel.getBoundingClientRect();drag={id:e.pointerId,x:e.clientX,y:e.clientY,l:r.left,t:r.top};bar.setPointerCapture(e.pointerId)});
 bar.addEventListener('pointermove',e=>{if(!drag||drag.id!==e.pointerId)return;panel.style.left=Math.max(0,Math.min(innerWidth-panel.offsetWidth,drag.l+e.clientX-drag.x))+'px';panel.style.top=Math.max(0,Math.min(innerHeight-panel.offsetHeight,drag.t+e.clientY-drag.y))+'px';panel.style.right='auto';panel.style.bottom='auto'});
 bar.addEventListener('pointerup',()=>drag=null);bar.addEventListener('pointercancel',()=>drag=null);
})();
