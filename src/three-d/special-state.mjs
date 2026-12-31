// Presentation only. Simulation and server events remain the source of truth.
// Local specials are 150 simulation frames, but the online server activates
// abilities immediately. Replay a shorter cosmetic wind-up on the latter.
const durations={backu:64,goldenBacku:64,lorenzo:66,wojciech:58,mischa:48,goonmil:62,basile:58,hussein:56,timo:35,sahur:44,michelus:48,meienberger:48,siegenthaler:48};
export const RELEASE={backu:46,goldenBacku:46,lorenzo:82,wojciech:58,mischa:28,goonmil:60,basile:28,hussein:72,timo:18,sahur:25,michelus:25,meienberger:35,siegenthaler:35};
export const smooth=t=>{const x=Math.max(0,Math.min(1,t));return x*x*(3-2*x);};
export function specialState(f){
 if(!f||f.hp<=0)return null;
 if(f.kind==='hagrid'&&f.hagridPhase){
  const phase=f.hagridPhase,remaining=f.hagridTimer||0;
  const total={spellCharge:54,spellBurst:22,spellRecover:38,charge:48,roll:48,recover:38}[phase]||38;
  return {kind:'hagrid',phase,progress:smooth(1-remaining/total),charge:phase==='spellCharge'||phase==='charge'?smooth(1-remaining/total):0,impact:phase==='spellBurst'||phase==='roll'?1:0,age:total-remaining};
 }
 const k=f.kind,release=RELEASE[k]||35;
 let age=f.attackType==='l'&&f.attack>0?Math.max(0,f.specialAnim??(f.attackMax-f.attack)):null;
 let online=false;
 if(Number.isFinite(f.visualSpecialAge)&&f.visualSpecialAge>=0&&f.visualSpecialAge<(durations[k]||48)){
  const a=f.visualSpecialAge;online=true;
  // The projectile/hit already exists in an authoritative online snapshot.
  // The short wind-up is solely a visual effect; never delay a network hit.
  const windup=k==='backu'||k==='goldenBacku'?12:k==='hussein'?1:8;
  age=a<windup?release*a/windup:release+(a-windup)*1.8;
 }
 if(k==='timo'&&f.baguetteSwing&&f.attack>0)age=release+Math.max(0,f.attackMax-f.attack)*1.6;
 if(age===null&&k==='hussein'&&f.mbappeTimer>0)return{kind:k,phase:'boost',age:72,progress:1,charge:0,impact:0};
 if(age===null&&k==='timo'&&f.baguetteReady)return{kind:k,phase:'ready',age:0,progress:0,charge:1,impact:0};
 if(age===null)return null;
 const charge=age<release?smooth(age/release):0;
 const impact=age>=release?smooth((age-release+5)/8)*(1-smooth((age-release-17)/26)):0;
 return{kind:k,age,release,online,phase:age<release?'charge':age<release+38?'release':'recover',progress:Math.min(1,age/150),charge,impact};
}
// All participants see the same event-derived phase; old replayed events do
// not start a fresh animation on reconnect. Tick length is 3 frames at 20 Hz.
export function eventVisualAge(events,id,tick,elapsedMs=0){
 if(!id||!Number.isFinite(tick))return -1;
 for(let i=(events?.length||0)-1;i>=0;i--){
  const e=events[i];
  if((e.ownerId===id&&['special_activated','special_armed','projectile_spawned'].includes(e.type))||
     (e.bossId===id&&e.type==='enemy_special')){
   const age=(tick-e.tick)*3+Math.max(0,Math.min(100,elapsedMs))*.06;
   return age>=0&&age<=90?age:-1;
  }
 }
 return -1;
}
