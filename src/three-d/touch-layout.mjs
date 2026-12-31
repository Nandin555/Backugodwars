const KEY='legendsArenaTouchLayoutV1';
export const DEFAULT_LAYOUT={joystick:{x:13,y:79,size:1,opacity:.94},w:{x:66,y:84,size:1,opacity:.94},j:{x:75,y:84,size:1,opacity:.94},k:{x:84,y:84,size:1,opacity:.94},l:{x:92,y:84,size:1,opacity:.94}};
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
export function sanitizeLayout(value){
 return Object.fromEntries(Object.entries(DEFAULT_LAYOUT).map(([key,base])=>{
  const v=value?.[key]||{},n=(x,a,b,f)=>Number.isFinite(x)?clamp(x,a,b):f;
  return [key,{x:n(v.x,8,92,base.x),y:n(v.y,13,87,base.y),size:n(v.size,.75,1.5,1),opacity:n(v.opacity,.35,1,.94)}];
 }));
}
export function setupTouchLayout(){
 const editor=document.querySelector('#controlEditor'),area=document.querySelector('#touchLayout'),game=document.querySelector('#game'),open=document.querySelector('#editControls');
 if(!editor||!area||!game||!open)return;
 let saved=null,layout=sanitizeLayout(null),selected='joystick';try{saved=JSON.parse(localStorage.getItem(KEY)||'null');if(saved)layout=sanitizeLayout(saved);}catch{}
 const nodes=[...area.querySelectorAll('[data-control]')],size=document.querySelector('#controlSize'),opacity=document.querySelector('#controlOpacity');
 const update=(target,v,joystick,preview)=>{target.style.setProperty('--x',v.x+'%');target.style.setProperty('--y',v.y+'%');target.style.setProperty('--s',preview?((joystick?15:8)*v.size)+'%':'clamp('+(joystick?82:45)*v.size+'px,'+(joystick?14:7.5)*v.size+'cqw,'+(joystick?142:73)*v.size+'px)');target.style.setProperty('--opacity',String(v.opacity));};
 function render(){for(const n of nodes){const k=n.dataset.control;update(n,layout[k],k==='joystick',true);n.setAttribute('aria-pressed',String(k===selected));}size.value=layout[selected].size;opacity.value=layout[selected].opacity;}
 function apply(enabled){game.classList.toggle('custom-touch',enabled);if(!enabled)return;game.style.containerType='inline-size';for(const [k,v] of Object.entries(layout)){const node=k==='joystick'?game.querySelector('#joystick'):game.querySelector('[data-key="'+k+'"]');if(node)update(node,v,k==='joystick',false);}}
 if(saved)apply(true);
 open.addEventListener('click',()=>{render();editor.showModal();});
 let pointer=null;
 for(const n of nodes){
  const k=n.dataset.control;n.addEventListener('pointerdown',e=>{selected=k;pointer=e.pointerId;n.setPointerCapture(e.pointerId);render();});
  n.addEventListener('pointermove',e=>{if(pointer!==e.pointerId||selected!==k)return;const r=area.getBoundingClientRect();layout[k].x=clamp((e.clientX-r.left)/r.width*100,8,92);layout[k].y=clamp((e.clientY-r.top)/r.height*100,13,87);render();});
  for(const e of ['pointerup','pointercancel','lostpointercapture'])n.addEventListener(e,()=>{pointer=null;});
  n.addEventListener('keydown',e=>{if(!e.key.startsWith('Arrow'))return;e.preventDefault();selected=k;layout[k].x=clamp(layout[k].x+(e.key==='ArrowRight'?2:e.key==='ArrowLeft'?-2:0),8,92);layout[k].y=clamp(layout[k].y+(e.key==='ArrowDown'?2:e.key==='ArrowUp'?-2:0),13,87);render();});
 }
 size.addEventListener('input',()=>{layout[selected].size=Number(size.value);render();});
 opacity.addEventListener('input',()=>{layout[selected].opacity=Number(opacity.value);render();});
 document.querySelector('#controlReset').addEventListener('click',()=>{layout=sanitizeLayout(null);render();});
 document.querySelector('#controlDone').addEventListener('click',()=>{saved=sanitizeLayout(layout);try{localStorage.setItem(KEY,JSON.stringify(saved));}catch{}apply(true);editor.close();});
 editor.addEventListener('cancel',()=>{layout=sanitizeLayout(saved);});
}
