/* Original synthetic Foley / non-musical effects. No downloaded recordings,
 * no music, no external dependencies. Event-driven, shared by 2D, 3D and lab. */
(function(root,factory){const api=factory();if(typeof module==='object'&&module.exports)module.exports=api;else root.ArenaAudio=api;})(typeof globalThis!=='undefined'?globalThis:this,function(){
 'use strict';
 const clamp=(x,l,h)=>Math.max(l,Math.min(h,x)),TAU=2*Math.PI;
 const groups={box:'combat',kick:'combat',hit:'combat',heavy:'combat',boom:'combat',block:'combat',step:'footsteps',jump:'footsteps',land:'footsteps',turn:'footsteps',special:'abilities',specialRelease:'abilities',charge:'abilities',roll:'abilities',ui:'ui',confirm:'ui',win:'ui',lose:'ui',laugh:'abilities',ambient:'ambient'};
 const abilities={
  backu:[.38,3800,920,1,155],goldenBacku:[.42,4600,1100,.96,410],lorenzo:[.18,1800,700,.8,120],hussein:[.37,460,3450,.48,265],
  timo:[.19,1450,290,.92,105],mischa:[.23,3300,850,.45,440],goonmil:[.34,950,310,.86,195],wojciech:[.27,2600,530,.70,170],
  basile:[.41,780,1900,.38,300],sahur:[.26,1100,260,.86,88],michelus:[.24,1750,420,.75,122],meienberger:[.29,1550,3100,.32,580],
  siegenthaler:[.22,1300,420,.85,96],hagrid:[.43,440,170,.68,66]
 };
 const surfaces={school:[1350,.72],gym:[950,.63],science:[1800,.65],forest:[720,.95],final:[1200,.9],rooftop:[1900,.64],stadium:[810,.9],training:[1450,.65]};
 const defaults={master:.78,combat:.78,footsteps:.55,abilities:.75,ui:.54,ambient:.3};
 function random(seed){let x=seed|0;return()=>{x^=x<<13;x^=x>>>17;x^=x<<5;return(x>>>0)/4294967296;};}
 // These short, layered generated samples are rendered once per variant,
 // resampled by the audio engine, and cached. No per-frame allocations.
 function sample(type,{character='',surface='training',variant=0,rate=22050,weight=1}={}){
  const special=type==='special'||type==='specialRelease',a=abilities[character]||[.23,1350,450,.7,150];
  const length=special?a[0]:({box:.16,kick:.22,hit:.20,heavy:.27,boom:.38,block:.16,step:.15,jump:.12,land:.24,turn:.13,charge:.33,roll:.36,ui:.065,confirm:.12,win:.22,lose:.19,laugh:.34,ambient:.5}[type]||.12);
  const n=Math.ceil(rate*length),data=new Float32Array(n),rng=random(14291+variant*4229+type.length*119+Array.from(character).reduce((s,c)=>s+c.charCodeAt(0),0));
  let lp=0,slow=0,phase=0,phase2=0;
  const surfaceSpec=surfaces[surface]||surfaces.training;
  for(let i=0;i<n;i++){
   const t=i/rate,u=t/length,noise=rng()*2-1,fade=Math.min(1,t/.004)*Math.min(1,(length-t)/.018);
   let frequency=900,low=70,env=Math.exp(-u*6),noiseGain=.5,toneGain=.3,base=0,ring=0;
   if(type==='step'||type==='land'||type==='turn'){
    frequency=surfaceSpec[0]*(1+.06*variant)*(1-.45*u);noiseGain=surfaceSpec[1]*(type==='turn'?.95:.54);
    low=(type==='land'?79:104)/Math.sqrt(weight);toneGain=type==='land'?.55:.28;
    env=(Math.exp(-u*15)+.28*Math.exp(-(((u-.29)*12)**2)))*Math.min(1,u*45);
   }else if(type==='box'||type==='kick'||type==='jump'){
    // Swish only, no transient thud in a miss. Smooth air and cloth layers.
    frequency=(type==='kick'?1000:1900)*(1.2-.65*u);noiseGain=.95;toneGain=0;
    env=Math.pow(Math.sin(Math.PI*u),1.9)*(.9+.1*Math.sin(u*30));low=140;
   }else if(['hit','heavy','boom','block'].includes(type)){
    const heavy=type==='heavy'||type==='boom';frequency=type==='block'?2700:heavy?890:1550;
    low=heavy?67:type==='block'?145:105;noiseGain=heavy?.61:.78;toneGain=heavy?.85:.50;
    env=Math.exp(-u*(heavy?5:8));ring=type==='block'?.15:0;
   }else if(special){
    const release=type==='specialRelease';frequency=a[1]*Math.pow(a[2]/a[1],u);if(!release)frequency=a[2]*Math.pow(a[1]/a[2],u);
    noiseGain=a[3];toneGain=.62*(1-a[3]);low=a[4]*(release?1.25:.75)*(release?1-.55*u:1+.65*u);
    env=release?Math.sin(Math.PI*u)**.7*Math.exp(-u*1.4):Math.sin(Math.PI*u)**1.2;
    if(character==='goonmil')env*=.78+.22*Math.sin(u*44);
    if(character==='backu'||character==='goldenBacku'){noiseGain=release?1:.86;toneGain=0;env=release?Math.sin(Math.PI*u)**.75*Math.exp(-u*.8):Math.sin(Math.PI*u)**1.5;}
    if(['mischa','siegenthaler','timo','lorenzo'].includes(character)&&release)env*=.62+.38*Math.exp(-u*11);
    if(['basile','hussein','meienberger','hagrid'].includes(character))ring=.19;
   }else if(type==='charge'||type==='roll'){
    frequency=type==='roll'?690:420+u*1200;low=type==='roll'?67:96+u*58;noiseGain=.58;toneGain=.42;env=Math.sin(Math.PI*u)**.65;
   }else if(type==='ambient'){
    frequency=surfaceSpec[0]/2;noiseGain=.6;toneGain=0;env=Math.sin(Math.PI*u)**2;
   }else{
    frequency=type==='ui'?2900:2100;low=type==='lose'?210*(1-.4*u):type==='confirm'||type==='win'?450*(1+.6*u):430;
    noiseGain=.24;toneGain=.47;env=Math.exp(-u*6);ring=type==='confirm'?.14:0;
   }
   const coefficient=1-Math.exp(-TAU*clamp(frequency,80,rate*.40)/rate);
   lp+=coefficient*(noise-lp);slow+=(1-Math.exp(-TAU*100/rate))*(noise-slow);
   phase+=TAU*low/rate;phase2+=TAU*low*2.17/rate;
   base=(lp-slow)*noiseGain+Math.sin(phase)*toneGain+Math.sin(phase2)*ring;
   // Short original arcade Foley layers; keep misses distinct from impacts.
   if(['hit','heavy','boom','block'].includes(type)){
    const thump=Math.sin(TAU*(type==='hit'?115:74)*t)*Math.exp(-t*55);
    const snap=(noise-lp)*Math.exp(-t*120);
    base+=thump*.26+snap*.22;
   }
   if(type==='kick'||type==='box')base+=(noise-lp)*.18*Math.sin(Math.PI*u)**3;
   if(special&&['hagrid','basile','meienberger','hussein','wojciech'].includes(character)){
    const crackle=(noise-lp)*Math.pow(Math.max(0,Math.sin(u*58+variant)),5);
    base+=crackle*.23;
   }
   data[i]=Math.tanh(base*env*fade*1.25)*.83;
  }
  return data;
 }
 class AudioManager{
  constructor({contextFactory,storage}={}){
   this.contextFactory=contextFactory||(()=>{const C=globalThis.AudioContext||globalThis.webkitAudioContext;return C?new C():null;});
   this.storage=storage;try{this.storage??=globalThis.localStorage;}catch{}
   this.levels={...defaults};try{const s=JSON.parse(this.storage?.getItem('legendsArenaAudioV2')||'{}');for(const k of Object.keys(defaults))if(Number.isFinite(s[k]))this.levels[k]=clamp(s[k],0,1);}catch{}
   this.enabled=true;this.context=null;this.cache=new Map();this.voices=new Set();this.variant=0;this.events=new Map();this.steps=new Map();this.stats={played:0,dropped:0,byType:{}};
  }
  unlock(){
   if(!this.enabled)return Promise.resolve(false);
   try{if(!this.context){const c=this.contextFactory();if(!c)return Promise.resolve(false);this.context=c;
     this.master=c.createGain();this.master.gain.value=this.levels.master;this.limiter=c.createDynamicsCompressor();
     this.limiter.threshold.value=-15;this.limiter.knee.value=15;this.limiter.ratio.value=5;this.limiter.attack.value=.003;this.limiter.release.value=.12;
     this.master.connect(this.limiter);this.limiter.connect(c.destination);this.buses={};
     for(const k of Object.keys(defaults).filter(k=>k!=='master')){const g=c.createGain();g.gain.value=this.levels[k];g.connect(this.master);this.buses[k]=g;}
    }
    return Promise.resolve(this.context.state==='suspended'?this.context.resume():undefined).then(()=>this.context.state==='running').catch(()=>false);
   }catch{return Promise.resolve(false);}
  }
  setVolume(name,value){if(!(name in defaults)||!Number.isFinite(Number(value)))return;this.levels[name]=clamp(Number(value),0,1);const g=name==='master'?this.master:this.buses?.[name];if(g)g.gain.setTargetAtTime(this.levels[name],this.context.currentTime,.015);try{this.storage?.setItem('legendsArenaAudioV2',JSON.stringify(this.levels));}catch{}}
  setEnabled(enabled){this.enabled=!!enabled;if(!this.enabled)this.stop();}
  stop(){for(const voice of this.voices){try{voice.source.stop();voice.source.disconnect();voice.gain.disconnect();voice.pan?.disconnect();}catch{}}this.voices.clear();this.steps.clear();}
  reset(){this.stop();this.events.clear();}
  play(type,options={}){
   const c=this.context,group=groups[type];if(!this.enabled||!c||c.state!=='running'||!group||!this.levels[group]||!this.levels.master)return false;
   if(options.eventId!=null){const key=String(options.eventId);if(this.events.has(key))return false;this.events.set(key,true);if(this.events.size>256)this.events.delete(this.events.keys().next().value);}
   const importance=group==='footsteps'?0:group==='ambient'?0:group==='ui'?1:2;
   if(this.voices.size>=20){const quiet=[...this.voices].find(v=>v.importance<importance);if(!quiet){this.stats.dropped++;return false;}try{quiet.source.stop();}catch{}this.voices.delete(quiet);}
   const variant=this.variant++%4,character=(type==='special'||type==='specialRelease')?options.character||'':'',surface=group==='footsteps'?options.surface||'training':'training',weight=clamp(Number(options.weight)||1,.6,1.4),bucket=weight>.99?1.25:.8;
   const key=[type,character,surface,variant,bucket].join(':');
   let buffer=this.cache.get(key);if(!buffer){const data=sample(type,{character,surface,variant,rate:22050,weight:bucket});buffer=c.createBuffer(1,data.length,22050);buffer.copyToChannel(data,0);this.cache.set(key,buffer);if(this.cache.size>180)this.cache.delete(this.cache.keys().next().value);}
   const source=c.createBufferSource(),gain=c.createGain();source.buffer=buffer;source.playbackRate.value=clamp((options.pitch||1)*(.94+variant*.04),.65,1.8);
   gain.gain.value=clamp((options.volume??(group==='footsteps'?.42:.85))*(group==='footsteps'?weight:1),0,1);
   const pan=typeof c.createStereoPanner==='function'?c.createStereoPanner():null;
   source.connect(gain);if(pan){pan.pan.value=clamp(options.pan||0,-.8,.8);gain.connect(pan);pan.connect(this.buses[group]);}else gain.connect(this.buses[group]);
   const voice={source,gain,pan,importance};this.voices.add(voice);source.onended=()=>{this.voices.delete(voice);try{source.disconnect();gain.disconnect();pan?.disconnect();}catch{}};
   source.start(c.currentTime+clamp(Number(options.delay)||0,0,.15));this.stats.played++;this.stats.byType[type]=(this.stats.byType[type]||0)+1;return true;
  }
  // Fallback for the classic Canvas mode: distance accumulated per fighter,
  // not an interval or a repeated key event. 3D uses real gait contacts.
  observe2D(frame,stage){
   const seen=new Set(),now=Number.isFinite(frame.now)?frame.now:(globalThis.performance?.now()||0);
   for(const f of frame.fighters||[]){
    const id=f.playerId||f.entityId||f.id||f;seen.add(id);
    const old=this.steps.get(id),grounded=frame.ground-f.y<3,signed=old?f.x-old.x:0,dx=Math.abs(signed);
    let distance=old?.distance||0,lastMove=old?.lastMove??now,moving=!!old?.moving,dir=old?.dir||0;
    const active=!frame.paused&&grounded&&f.hp>0&&!f.stun&&dx<45;
    const pan=2*f.x/frame.width-1;
    if(frame.online&&!frame.paused&&!old?.grounded&&old&&grounded)this.play('land',{surface:stage,pan,volume:.35});
    if(active&&old?.grounded){
     if(dx>.025){
      const next=Math.sign(signed);if(moving&&dir&&next!==dir)this.play('turn',{surface:stage,pan,volume:.20});
      dir=next;moving=true;lastMove=now;distance+=dx;
      if(distance>=34){this.play('step',{surface:stage,pan});distance%=34;}
     }else if(moving&&now-lastMove>=55){moving=false;this.play('turn',{surface:stage,pan,volume:.20});}
    }else {moving=false;distance=0;lastMove=now;}
    this.steps.set(id,{x:f.x,distance,grounded,lastMove,moving,dir});
   }for(const id of this.steps.keys())if(!seen.has(id))this.steps.delete(id);
  }
 }
 const engine=new AudioManager();
 return {AudioManager,sample,groups,abilities,surfaces,engine,unlock:()=>engine.unlock(),play:(...args)=>engine.play(...args),stop:()=>engine.stop(),reset:()=>engine.reset(),setEnabled:v=>engine.setEnabled(v),setVolume:(...args)=>engine.setVolume(...args),observe2D:(...args)=>engine.observe2D(...args)};
});
