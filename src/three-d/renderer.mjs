import { T,group,mat,box,cyl,ring,clamp,geo } from './geometry.mjs';
import { createCharacter,CHARACTERS } from './characters.mjs';
import { animate } from './animation.mjs';
import { eventVisualAge } from './special-state.mjs';
import { createArena,stageFor } from './arenas.mjs';
import { Effects3D } from './effects.mjs';
import { motionStyle } from './motion.mjs';
import { BattleCamera,UNIT,worldPoint } from './camera.mjs';
import { dressArena,updateDressing,ImpactBursts } from './world-polish.mjs';

export const QUALITIES=Object.freeze({
 low:{ratio:.75,shadows:0,particles:24},medium:{ratio:1,shadows:0,particles:50},high:{ratio:1.35,shadows:1024,particles:75},ultra:{ratio:1.75,shadows:2048,particles:100}
});
const safeGet=(key,fallback)=>{try{return localStorage.getItem(key)||fallback;}catch{return fallback;}};
const safeSet=(key,value)=>{try{localStorage.setItem(key,value);}catch{}};
function lighting(scene){
 const ambient=new T.HemisphereLight(0xb9e4ff,0x655547,1.40);scene.add(ambient);
 const key=new T.DirectionalLight(0xffe5cc,3.25);key.position.set(-7,12,9);key.castShadow=true;key.shadow.camera.left=-16;key.shadow.camera.right=16;key.shadow.camera.top=12;key.shadow.camera.bottom=-10;key.shadow.camera.far=45;key.shadow.bias=-.0006;key.shadow.normalBias=.025;scene.add(key,key.target);
 const rim=new T.DirectionalLight(0x83c4ff,2.15);rim.position.set(5,7,-7);scene.add(rim);
 const pools=[];
 for(const x of [-5,5]){const spot=new T.SpotLight(0xc3e9ff,105,18,.57,.75,2);spot.position.set(x,7,-3);spot.target.position.set(x*.8,0,.7);scene.add(spot,spot.target);pools.push(spot);}
 return{ambient,key,rim,pools};
}
function environment(renderer){
 const scene=new T.Scene();scene.background=new T.Color(0x60758a);
 const panel=(c,x,y,z,sx,sy,sz)=>{const m=new T.Mesh(new T.BoxGeometry(sx,sy,sz),new T.MeshBasicMaterial({color:c}));m.position.set(x,y,z);scene.add(m);};
 panel(0xfff1d0,-6,7,4,4,8,3);panel(0x9de6ff,6,4,-2,3,8,5);panel(0xffffff,0,8,0,6,1,6);panel(0x344665,0,-5,0,12,1,12);
 const pm=new T.PMREMGenerator(renderer),target=pm.fromScene(scene,.07);pm.dispose();
 scene.traverse(o=>{if(o.isMesh){o.geometry.dispose();o.material.dispose();}});return target;
}
const shadowTexture=(()=>{const size=64,data=new Uint8Array(size*size*4);for(let y=0;y<size;y++)for(let x=0;x<size;x++){const d=Math.hypot((x-31.5)/32,(y-31.5)/32),i=(y*size+x)*4;data[i]=data[i+1]=data[i+2]=5;data[i+3]=Math.round(Math.pow(Math.max(0,1-d*d),3)*210);}const t=new T.DataTexture(data,size,size);t.magFilter=T.LinearFilter;t.needsUpdate=true;return t;})();
function disposeModel(m){m?.root.removeFromParent();m?.aura?.material.dispose();m?.shadow?.removeFromParent();m?.shadow?.material.dispose();}
function contactShadow(parent,m){
 const shade=new T.Mesh(geo('shadowplane',()=>new T.PlaneGeometry(1,1)),new T.MeshBasicMaterial({map:shadowTexture,transparent:true,depthWrite:false,opacity:.8}));
 shade.rotation.x=-Math.PI/2;shade.renderOrder=2;parent.add(shade);m.shadow=shade;
}
function disposeArena(g){if(!g)return;g.traverse(o=>{if(o.isInstancedMesh)o.dispose();});g.removeFromParent();}
function visibility(el){return el&&el.getClientRects().length>0&&getComputedStyle(el).display!=='none';}
export class ArenaRenderer{
 constructor(game,overlay){
  this.game=game;this.overlay=overlay;this.render=new T.WebGLRenderer({alpha:true,antialias:true,powerPreference:'high-performance'});
  this.render.domElement.id='arena3d';this.render.domElement.setAttribute('aria-hidden','true');this.render.domElement.style.display='none';
  game.insertBefore(this.render.domElement,overlay);
  this.render.outputColorSpace=T.SRGBColorSpace;this.render.toneMapping=T.ACESFilmicToneMapping;this.render.toneMappingExposure=1.16;
  this.render.shadowMap.type=T.PCFSoftShadowMap;
  this.scene=new T.Scene();this.light=lighting(this.scene);this.camera=new BattleCamera();
  this.environment=environment(this.render);this.scene.environment=this.environment.texture;this.scene.environmentIntensity=.65;
  this.effects=new Effects3D(this.scene);this.impacts=new ImpactBursts(this.scene);this.models=new Map();this.previewModels=new Map();this.arena=null;this.lastFrame=0;this.menuFrame=0;this.mode='menu';
  this.pref=safeGet('legendsArenaGraphicsV1','auto');if(!['auto','2d',...Object.keys(QUALITIES)].includes(this.pref))this.pref='auto';
  this.stageChoice=safeGet('legendsArenaTrainingStageV1','training');
  this.reduced=matchMedia('(prefers-reduced-motion: reduce)').matches;
  this.autoLevel=(matchMedia('(pointer:coarse)').matches||(navigator.hardwareConcurrency||4)<6)?'medium':'high';
  this.fpsSamples=[];this.autoAt=0;this.quality=null;this.lastSize='';this.failed=false;
  this.render.domElement.addEventListener('webglcontextlost',e=>{e.preventDefault();this.fail('WebGL-Kontext verloren. 2D-Modus aktiv.');});
  this.render.domElement.addEventListener('webglcontextrestored',()=>{this.fail('WebGL wieder verfügbar. Seite neu laden, um 3D zu nutzen.');});
  this.setupPreview();this.setupSettings();this.setQuality();
 }
 setQuality(){
  const q=QUALITIES[this.pref==='auto'||this.pref==='2d'?this.autoLevel:this.pref]||QUALITIES.medium;
  if(this.quality===q)return;this.quality=q;this.lastSize='';
  this.render.shadowMap.enabled=!!q.shadows;this.light.key.castShadow=!!q.shadows;
  if(q.shadows&&this.light.key.shadow.mapSize.x!==q.shadows){this.light.key.shadow.map?.dispose();this.light.key.shadow.map=null;this.light.key.shadow.mapSize.set(q.shadows,q.shadows);}
 }
 setupSettings(){
  const picker=document.querySelector('#arenaGraphics');if(picker){picker.value=this.pref;picker.addEventListener('change',()=>{this.pref=picker.value;safeSet('legendsArenaGraphicsV1',this.pref);this.setQuality();this.disable();this.previewDirty=true;this.updateStatus();});}
  const stage=document.querySelector('#arenaStage');if(stage){stage.value=this.stageChoice;stage.addEventListener('change',()=>{this.stageChoice=stage.value;safeSet('legendsArenaTrainingStageV1',this.stageChoice);});}
  this.updateStatus();
 }
 updateStatus(){const e=document.querySelector('#graphicsStatus');if(e)e.textContent=this.failed?'2D-Fallback · WebGL nicht verfügbar':this.pref==='2d'?'Klassische Darstellung':this.pref==='auto'?'Automatisch · '+this.autoLevel:'3D-Darstellung';}
 fail(message){if(this.failed)return;this.failed=true;this.disable();this.updateStatus();const status=document.querySelector('#graphicsStatus');if(status)status.textContent=message;console.warn('[Arena 3D]',message);}
 disable(){this.game.classList.remove('is-3d');this.game.dataset.renderMode='2d';this.render.domElement.style.display='none';}
 setArena(key,frame){
  const buildWidth=Math.max(24,Math.ceil(frame.width/UNIT/4)*4);
  if(this.arena?.key===key&&this.arena.buildWidth===buildWidth)return;
  disposeArena(this.arena?.root);
  const a=createArena(key,buildWidth);this.arena={...a,key,buildWidth};this.scene.add(a.root);this.arena.dressing=dressArena(a.root,key,buildWidth);
  this.scene.background=new T.Color(a.def.sky);this.scene.fog=new T.Fog(a.def.fog,22,49);
  this.light.ambient.color.set(a.def.ambient);this.light.key.color.set(a.def.key);this.light.rim.color.set(a.def.fill);for(const spot of this.light.pools)spot.color.set(a.def.key);
  this.camera.reset();
 }
 celebrate(win){
  const initial=this.lastBattleFrame;if(!initial||this.failed||this.pref==='2d')return;
  const winners=new Set(initial.fighters.filter(f=>f.hp>0&&(initial.duel?(win?f===initial.marker:f!==initial.marker):(win?f.team!=='boss':f.team==='boss'))));
  const start=performance.now(),tick=now=>{if(now-start>1900||document.querySelector('#resultbox')?.style.display!=='grid'||this.mode!=='fight')return;
   this.battle({...initial,now,dt:16.67,paused:true,winners});requestAnimationFrame(tick);
  };requestAnimationFrame(tick);
 }
 battle(frame){
  if(this.failed||this.pref==='2d'){this.disable();return null;}
  if(frame.onlineSnapshot){
   const snap=frame.onlineSnapshot,elapsed=frame.now-(frame.snapshotReceivedAt||frame.now);
   const originals=frame.fighters;
   const fighters=originals.map(f=>{
    const advance=frame.paused?0:Math.max(0,Math.min(3,elapsed*.06));
    const attack=['j','k','q'].includes(f.attackType)&&f.attack>0?Math.max(.05,f.attack-advance):f.attack;
    return {...f,attack,visualSpecialAge:eventVisualAge(snap.events,f.playerId||f.entityId||f.id,snap.tick,elapsed)};
   });
   frame={...frame,fighters,marker:fighters[originals.indexOf(frame.marker)]||null,winners:frame.winners&&new Set(fighters.filter((_,i)=>frame.winners.has(originals[i])))};
  }
  try{
   if(this.mode!=='fight'||frame.roundToken!=null&&this.roundToken!==frame.roundToken){this.roundToken=frame.roundToken;this.mode='fight';this.camera.reset();for(const m of this.models.values())disposeModel(m);this.models.clear();this.fightersRoot?.removeFromParent();this.fightersRoot=group(this.scene);this.previewDirty=true;this.lastSize='';this.effects.clear();this.impacts.clear();}
   if(!this.fightersRoot)this.fightersRoot=group(this.scene);
   if(this.pref==='auto'&&!frame.paused&&frame.dt>0){this.fpsSamples.push(frame.dt);if(this.fpsSamples.length>90)this.fpsSamples.shift();
    if(this.fpsSamples.length===90&&frame.now-this.autoAt>4000){const avg=this.fpsSamples.reduce((a,b)=>a+b,0)/90;const levels=Object.keys(QUALITIES),i=levels.indexOf(this.autoLevel);if(avg>25&&i>0){this.autoLevel=levels[i-1];this.setQuality();this.updateStatus();}this.autoAt=frame.now;this.fpsSamples.length=0;}
   }
   const key=frame.labMotion&&this.stageChoice==='final'?'final':stageFor({...frame,stageChoice:this.stageChoice});this.setArena(key,frame);
   const seen=new Set(),toWorld=(x,y)=>worldPoint(x,y,frame.width,frame.ground);
   for(let i=0;i<frame.fighters.length;i++){
    const f=frame.fighters[i];if(!f||!Number.isFinite(f.x)||!Number.isFinite(f.y)||!CHARACTERS[f.kind])continue;
    const id=f.playerId||f.entityId||f.id||f;let m=this.models.get(id);
    const cloneStyle=f.kind==='basileClone'&&f.cloneStyle===1?1:0;
    const transformed=f.kind==='hussein'&&f.hp>0&&f.mbappeTimer>0;
    if(!m||m.kind!==f.kind||(f.kind==='basileClone'&&m.cloneStyle!==cloneStyle)||!!m.transformed!==transformed){
     const previousMotion=m?.kind===f.kind?m.motion:null;disposeModel(m);m=createCharacter(f.kind,{cloneStyle,transformed});m.kind=f.kind;if(previousMotion)m.motion=previousMotion;this.models.set(id,m);this.fightersRoot.add(m.root);contactShadow(this.fightersRoot,m);
    }
    seen.add(id);const p=toWorld(f.x,f.y);m.root.position.set(p.x,p.y,0);if(m.shadow){m.shadow.position.set(p.x,.055,0);const height=Math.max(0,frame.ground-f.y),radius=.65+(m.def.height||2)*.17+height*.002;m.shadow.scale.set(radius*1.7,radius*.80,1);m.shadow.material.opacity=clamp(.8-height/300,.25,.8);}animate(m,f,frame);
    if(frame.audioEnabled&&(!frame.paused||frame.labMotion)&&!m.dummy){
     const events=m.motion?.contacts||[],audio=globalThis.ArenaAudio;
     for(const event of events)if(event.type==='step'||event.type==='turn'||frame.onlineSnapshot||frame.labMotion){
      audio?.play(event.type,{surface:key,weight:event.weight||motionStyle(f.kind).weight,pan:clamp(f.x/frame.width*2-1,-.8,.8),volume:event.type==='step'?.42:event.type==='turn'?.24:.55});
     }
    }
   }
   for(const [id,m] of this.models)if(!seen.has(id)){disposeModel(m);this.models.delete(id);}
   this.effects.update(frame,toWorld,this.quality,this.models);
   this.impacts.update(frame,toWorld,this.quality);updateDressing(this.arena.dressing,frame);
   const transform=this.camera.update(frame);this.lastBattleFrame=frame;
   const w=Math.round(frame.cssWidth),h=Math.round(frame.cssHeight),sizeKey=[w,h,this.quality.ratio].join('|');
   if(this.lastSize!==sizeKey){this.render.setPixelRatio(Math.min(devicePixelRatio||1,this.quality.ratio));this.render.setSize(w,h,false);this.render.domElement.style.width=w+'px';this.render.domElement.style.height=h+'px';this.lastSize=sizeKey;this.previewSize='';}
   this.render.setClearAlpha(1);this.render.render(this.scene,this.camera.camera);
   this.metrics={frameMs:frame.dt,drawCalls:this.render.info.render.calls,triangles:this.render.info.render.triangles,models:this.models.size};
   this.render.domElement.style.display='block';this.game.classList.add('is-3d');this.game.dataset.renderMode='3d';this.game.dataset.arenaStage=key;this.game.dataset.graphicsQuality=this.pref==='auto'?this.autoLevel:this.pref;
   return transform;
  }catch(error){this.fail('3D konnte nicht gerendert werden. 2D-Modus aktiv.');console.warn(error);return null;}
 }
 setupPreview(){
  this.previewScene=new T.Scene();this.previewScene.environment=this.environment.texture;this.previewScene.environmentIntensity=.8;
  this.previewLights=lighting(this.previewScene);this.previewLights.key.castShadow=false;
  const platform=group(this.previewScene);cyl(platform,mat(0x2a3d51,.59,.36),0,-.11,0,.78,.18);cyl(platform,mat(0x557087,.5,.36),0,-.014,0,.76,.029);
  const r=ring(platform,mat(0x8de6df,.46,.2,.2),0,.015,0,.69,.025);r.rotation.x=-Math.PI/2;
  this.previewCamera=new T.OrthographicCamera(-1.5,1.5,1.5,-1.5,.1,40);this.previewCharacter=null;this.previewKind='backu';this.previewDirty=true;this.previewAngle=.20;this.dragUntil=0;this.shopRendered=new WeakMap();
  const c=document.querySelector('#featurePortrait');
  if(c){let last=null;c.setAttribute('tabindex','0');c.setAttribute('aria-label','3D-Charaktervorschau – ziehen oder Pfeiltasten zum Drehen');c.removeAttribute('aria-hidden');
   c.addEventListener('pointerdown',e=>{last=e.clientX;c.setPointerCapture(e.pointerId);this.dragUntil=performance.now()+5000;});
   c.addEventListener('pointermove',e=>{if(last!=null){this.previewAngle+=(e.clientX-last)*.015;last=e.clientX;this.dragUntil=performance.now()+5000;}});
   for(const event of ['pointerup','pointercancel','lostpointercapture'])c.addEventListener(event,()=>{last=null;});
   c.addEventListener('keydown',e=>{if(e.key==='ArrowLeft'||e.key==='ArrowRight'){e.preventDefault();this.previewAngle+=(e.key==='ArrowLeft'?-.25:.25);this.dragUntil=performance.now()+5000;}});
  }
  this.previewTick=now=>{requestAnimationFrame(this.previewTick);if(this.failed||this.pref==='2d'||document.hidden||!visibility(document.querySelector('#menu')))return;
   if(this.mode!=='menu'){this.mode='menu';this.previewDirty=true;this.disable();}
   if(now-this.menuFrame<50)return;const dt=now-this.menuFrame||50;this.menuFrame=now;
   try{
    if(this.previewDirty){for(const pick of document.querySelectorAll('.pick[data-pick]')){const canvas=pick.querySelector('canvas');if(canvas&&CHARACTERS[pick.dataset.pick])this.paintPreview(canvas,pick.dataset.pick,.52,now,dt,true);}this.previewDirty=false;}
    for(const c of document.querySelectorAll('.shop-avatar[data-kind], .gallery-avatar[data-kind]'))if(visibility(c)){
     let data=this.shopRendered.get(c);if(!data){data={angle:.55,dirty:true,last:null};this.shopRendered.set(c,data);c.tabIndex=0;c.setAttribute('aria-label','3D-Charaktervorschau – ziehen oder Pfeiltasten zum Drehen');
      c.addEventListener('pointerdown',e=>{data.last=e.clientX;c.setPointerCapture(e.pointerId);});c.addEventListener('pointermove',e=>{if(data.last!=null){data.angle+=(e.clientX-data.last)*.015;data.last=e.clientX;data.dirty=true;}});
      for(const e of ['pointerup','pointercancel','lostpointercapture'])c.addEventListener(e,()=>{data.last=null;});
      c.addEventListener('keydown',e=>{if(e.key==='ArrowLeft'||e.key==='ArrowRight'){e.preventDefault();data.angle+=(e.key==='ArrowLeft'?-.25:.25);data.dirty=true;}});
     }if(data.dirty){this.paintPreview(c,c.dataset.kind,data.angle,now,dt,true);data.dirty=false;}
    }
    const selected=document.querySelector('.pick.selected')?.dataset.pick||this.previewKind;
    if(selected!==this.previewKind){this.previewKind=selected;this.previewAngle=.20;}
    const canvas=document.querySelector('#featurePortrait');if(canvas&&visibility(canvas))this.paintPreview(canvas,selected,this.previewAngle+(this.reduced||now<this.dragUntil?0:Math.sin(now*.00045)*.38),now,dt,false);
   }catch(error){this.fail('3D-Vorschau konnte nicht dargestellt werden.');console.warn(error);}
  };requestAnimationFrame(this.previewTick);
 }
 paintPreview(canvas,kind,angle,now,dt,thumbnail){
  if(!CHARACTERS[kind])return;
  let m=this.previewModels.get(kind);if(!m){m=createCharacter(kind);this.previewModels.set(kind,m);}
  if(this.previewCharacter!==m){this.previewCharacter?.root.removeFromParent();this.previewScene.add(m.root);this.previewCharacter=m;}
  const h=CHARACTERS[kind].height,scale=thumbnail?1.20:1.24,aspect=canvas.width/canvas.height;
  // Fit the full silhouette, including bags, hair and boss accessories, at
  // every rotation (with a fixed framing so the idle animation cannot zoom).
  const span=Math.max(h*scale,(m.previewWidth||h*.68)*1.20/aspect);
  const cam=this.previewCamera;cam.left=-span*aspect/2;cam.right=span*aspect/2;cam.top=span/2;cam.bottom=-span/2;cam.position.set(0,h*.58+.35,8);cam.lookAt(0,h*.48,0);cam.updateProjectionMatrix();
  animate(m,{x:0,y:0,hp:150,dir:1,vy:0,kind},{now,dt,ground:0},{preview:true,angle});
  const previewSize=canvas.width+'x'+canvas.height;if(this.previewSize!==previewSize){this.render.setPixelRatio(1);this.render.setSize(canvas.width,canvas.height,false);this.previewSize=previewSize;}this.render.setClearColor(0x000000,0);this.render.render(this.previewScene,cam);
  const ctx=canvas.getContext('2d');ctx.save();ctx.setTransform(1,0,0,1,0,0);ctx.clearRect(0,0,canvas.width,canvas.height);ctx.drawImage(this.render.domElement,0,0);ctx.restore();this.lastSize='';
 }
}
