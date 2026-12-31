import { T,mesh,geo,mat,group,ell,box,cyl,ring,capsule,segment,lathe,glow,seeded } from './geometry.mjs';

// Every roster entry has its own proportions, palette, face, hairstyle and garment.
export const CHARACTERS=Object.freeze({
 backu:{name:'BACKU',skin:0xc99578,coat:0x172838,trim:0x6f9cb1,hair:0x151c25,hairStyle:'crop',eyes:0x28232b,style:'jacket',height:2.38,body:1,face:.94},
 goldenBacku:{name:'GOLDENER BACKU',skin:0xffc957,coat:0xe7a833,trim:0xffe7a1,hair:0xe9ac31,hairStyle:'crop',eyes:0x9c5c0b,style:'gold',height:2.4,body:1.12,face:.94},
 lorenzo:{name:'LORENZO',skin:0xddad91,coat:0x263548,trim:0xe9e8df,hair:0x37231f,hairStyle:'curls',eyes:0x513527,style:'jersey',height:2.42,body:.94,face:.90},
 wojciech:{name:'WOJCIECH',skin:0xe8b99e,coat:0x193d65,trim:0x8dcbec,hair:0x9a7047,hairStyle:'quiff',eyes:0x3a728d,style:'track',height:2.46,body:.95,face:1.00,freckles:true},
 hussein:{name:'HUSSEIN',skin:0x925b3e,coat:0x252830,trim:0xc9a363,hair:0x15141b,hairStyle:'afro',eyes:0x39251e,style:'sport',height:2.54,body:1.05,face:1.15,glasses:'round'},
 timo:{name:'TIMO',skin:0xdfb69a,coat:0xf1f2eb,trim:0x909da9,hair:0xaf8553,hairStyle:'swept',eyes:0x4b91c8,style:'tee',height:2.45,body:.97,face:1},
 mischa:{name:'MISCHA',skin:0xdfb69a,coat:0x131a26,trim:0x566d88,hair:0x39241a,hairStyle:'sidepart',eyes:0x4b91d1,style:'jacket',height:2.43,body:.93,face:.96},
 goonmil:{name:'GOONMIL',skin:0xe1b69a,coat:0x858b91,trim:0xe0e8eb,hair:0xd9bd78,hairStyle:'fringe',eyes:0x4c91c8,style:'hoodie',height:2.44,body:1,face:1.04,glasses:'round'},
 basile:{name:'BASILE',skin:0xd9b096,coat:0x273443,trim:0x9b7653,hair:0x302016,hairStyle:'part',eyes:0x70401f,style:'jacket',height:1.24,body:.84,face:.82},
 sahur:{name:'SCHULLEITUNG SAHUR',skin:0xbd8045,coat:0x925326,trim:0xe0a363,hair:0x714322,hairStyle:'bald',eyes:0x49301f,style:'wood',height:4.75,body:.76,face:1.06},
 michelus:{name:'MICHELUS',skin:0xd1ad96,coat:0x765849,trim:0xe2e1d9,hair:0xaeb4b3,hairStyle:'silver',eyes:0x47352e,style:'coat',height:2.83,body:1.16,face:1.06,beard:'short',glasses:'round'},
 meienberger:{name:'MEIENBERGER',skin:0xd7b49e,coat:0x192634,trim:0x5a6c79,hair:0x666b69,hairStyle:'silver',eyes:0x3b302b,style:'coat',height:3.02,body:1.32,face:1.02,beard:'short'},
 siegenthaler:{name:'SIEGENTHALER',skin:0xd7b49e,coat:0xe7e5dc,trim:0x30343a,hair:0x493329,hairStyle:'balding',eyes:0x38251c,style:'coat',height:3.02,body:1.05,face:.95,glasses:'round'},
 hagrid:{name:'HAGRID',skin:0xd6a98c,coat:0x151b25,trim:0x626873,hair:0x514e49,hairStyle:'silver',eyes:0x29211e,style:'veteran',height:4.48,body:1.48,face:1.12,beard:'full',glasses:'square'},
 basileClone:{name:'KLON',skin:0xd9b096,coat:0x355575,trim:0x9fc9ee,hair:0x302016,hairStyle:'part',eyes:0x70401f,style:'jacket',height:1.24,body:.84,face:.82},
 trainingDummy:{name:'TRAININGSZIEL',height:1.75,style:'dummy'}
});
const gold=mat(0xf2b83d,.29,.76),goldLight=mat(0xffdc73,.23,.72),goldDark=mat(0xa9711a,.32,.7),black=mat(0x131c2a),white=mat(0xf5f0df,.45),sole=mat(0x121821);
const torsoProfile=[[0,0],[.71,0],[.82,.09],[.84,.24],[.95,.62],[1,.78],[.86,.92],[.52,1],[0,1]];
const faceProfile=[[0,-.40],[.18,-.39],[.32,-.30],[.43,-.15],[.47,.07],[.44,.30],[.31,.43],[0,.47]];
// Sculpted scalp mesh. The front hairline is shorter than the sides/back, and
// a smooth, slightly uneven crown follows the shape of the head.
function hairCap(style){
 return geo('hair-cap:'+style,()=>{
  const positions=[],uv=[],indices=[],steps=32,rings=12;
  for(let row=0;row<=rings;row++)for(let col=0;col<=steps;col++){
   const a=col/steps*Math.PI*2,front=Math.cos(a),max=1.62-.55*front+.10*Math.sin(a*3)*(style==='sidepart'?1:.3),p=row/rings*max;
   const variation=1+.016*Math.sin(a*9+row*.93)*Math.sin(p);
   positions.push(Math.sin(a)*Math.sin(p)*.512*variation,.079+Math.cos(p)*.505*variation,Math.cos(a)*Math.sin(p)*.455*variation);
   uv.push(col/steps,row/rings);
   if(row<rings&&col<steps){const j=row*(steps+1)+col;indices.push(j,j+steps+1,j+1,j+1,j+steps+1,j+steps+2);}
  }
  const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(positions,3));g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));g.setIndex(indices);g.computeVertexNormals();return g;
 });
}
function makeHair(head,d,m,highlight){
 const style=d.hairStyle;if(style==='bald')return;
 if(style==='balding'){
   for(const sign of [-1,1])ell(head,m,sign*.414,.14,-.06,.105,.26,.27);
   ell(head,m,0,.29,-.29,.47,.16,.16);ell(head,highlight,0,.471,-.07,.09,.025,.12);return;
 }
 // Curved cap covers the crown and back, leaving the face open.
 const cap=mesh(head,hairCap(style),m);if(style==='crop')return;
 const rand=seeded(Object.keys(CHARACTERS).indexOf(d.kind||'backu')+27);
 if(['curls','afro','quiff'].includes(style)){
  const rows=style==='afro'?4:3,rad=style==='afro'?.136:.105;
  for(let row=0;row<rows;row++)for(let i=0;i<8;i++){
   const x=(i-3.5)*.106,y=.35+row*.058+Math.sin(i*.7)*.04,z=.24-row*.15;
   ell(head,(i+row)%4===0?highlight:m,x,y,z,rad*(.84+rand()*.3),rad*(.78+rand()*.45),rad);
  }
 }else if(style==='sidepart'||style==='part'||style==='swept'||style==='silver'){
  const part=style==='sidepart'?-.22:style==='part'?0:-.12;
  for(let i=0;i<8;i++){
   const x=-.39+i*.108,span=style==='sidepart'?(i<2?.13:.23):.19;
   const tuft=ell(head,i%3===0?highlight:m,x,.35+Math.sin(i*.52)*.09,.25,span,.095,.15);
   tuft.rotation.z=(x<part?-.52:.55)+(style==='sidepart'?.19:0);
  }
  if(style==='sidepart'){const bang=ell(head,m,-.16,.20,.34,.27,.09,.08);bang.rotation.z=.49;ell(head,highlight,.08,.39,.29,.20,.045,.11).rotation.z=.45;}
 }else{
  for(let i=0;i<7;i++){const tuft=ell(head,i%3===0?highlight:m,-.35+i*.116,.30+Math.sin(i*.64)*.065,.28,.104,style==='fringe'?.13:.055,.085);tuft.rotation.z=(i-3)*.14;}
 }
}
function makeFace(p,d,skin){
 const golden=d.style==='gold',head=group(p,0,0,0);head.scale.set(d.face,1,1);
 lathe(head,skin,faceProfile,0,0,0,1,1,.84);
 const hair=golden?goldDark:mat(d.hair,.92),high=golden?goldLight:mat(new T.Color(d.hair).lerp(new T.Color(0xbda98a),.075),.87);
 for(const s of [-1,1]){
  ell(head,skin,s*.449,-.02,-.015,.095,.15,.095);
  ell(head,golden?goldDark:mat(new T.Color(d.skin).multiplyScalar(.78)),s*.482,-.025,.047,.036,.085,.022);
 }
 const lip=golden?goldDark:mat(0x875447),brow=golden?goldDark:mat(d.hair),eyeWhite=golden?goldLight:white;
 const pupils=[],lids=[];
 for(const s of [-1,1]){
  const x=s*.176,z=.331;
  ell(head,eyeWhite,x,.018,z,.091,.059,.041);
  ell(head,mat(d.eyes,.48),x+.008,.019,z+.033,.037,.043,.017);
  ell(head,black,x+.010,.02,z+.047,.018,.026,.009);
  ell(head,white,x+.02,.037,z+.055,.010,.011,.006);
  const lid=ell(head,skin,x,.02,z+.048,.095,.056,.024);lid.scale.y=.001;lids.push(lid);
  const eyebrow=ell(head,brow,x,.115,z,.112,.028,.026);eyebrow.rotation.z=s*.12;pupils.push(eyebrow);
 }
 ell(head,skin,0,-.08,.356,.073,.095,.076);
 ell(head,lip,0,-.225,.315,.100,.025,.017);
 ell(head,golden?goldLight:mat(new T.Color(d.skin).lerp(new T.Color(0xfba884),.38)),0,-.247,.307,.075,.018,.026);
 if(d.kind==='backu'||golden)for(const s of [-1,1])ell(head,golden?goldLight:mat(0xc98074),s*.27,-.14,.27,.087,.044,.032);
 if(d.freckles)for(let i=0;i<8;i++){const s=i<4?-1:1;ell(head,mat(0xa8765d),s*(.15+.04*(i%4)),-.13-(i%2)*.045,.318-(i%4)*.012,.012,.012,.008);}
 makeHair(head,d,hair,high);
 if(d.beard){
  const beard=mat(d.hair,.93);ell(head,beard,0,d.beard==='full'?-.36:-.25,.266,.32,d.beard==='full'?.35:.19,.16);
  for(const s of [-1,1]){ell(head,beard,s*.16,-.16,.31,.16,.055,.065);for(let i=0;i<3;i++)ell(head,high,s*(.065+i*.077),d.beard==='full'?-.41:-.30,.393,.035,d.beard==='full'?.17:.06,.012);}
 }
 if(d.glasses){
  const frame=mat(0x252a31,.38,.14);
  for(const s of [-1,1]){
   if(d.glasses==='square'){for(const off of [-1,1]){box(head,frame,s*.182,.018+off*.082,.403,.246,.022,.026);box(head,frame,s*.182+off*.112,.018,.403,.023,.18,.025);}}
   else ring(head,frame,s*.182,.018,.402,.125,.075).scale.y=.102;
   segment(head,frame,[s*.305,.038,.397],[s*.46,.04,.02],.013);
  }
  box(head,frame,0,.045,.397,.139,.025,.026);
 }
 return{head,lids,brows:pupils};
}
function dummy(){
 const root=new T.Group(),body=group(root),metal=mat(0x526c89,.42,.45),rubber=mat(0x24364a);
 cyl(body,metal,0,.075,0,.47,.15);cyl(body,metal,0,.61,0,.093,1.07);capsule(body,rubber,0,1.18,0,.42,1.08,.33);
 capsule(body,metal,0,1.2,.04,.37,.94,.31);box(body,mat(0x8cf2e7,.3,.3,.18),0,1.34,.32,.42,.045,.04);
 const ringMesh=ring(body,mat(0xa7dce1,.4,.4),0,1.05,.33,.16,.05);ringMesh.scale.y=.16;
 return {root,body,def:CHARACTERS.trainingDummy,dummy:true};
}
export function createCharacter(kind){
 if(kind==='trainingDummy')return dummy();
 const src=CHARACTERS[kind];if(!src)throw new Error('Unknown fighter: '+kind);
 const d={...src,kind},root=new T.Group(),body=group(root),pivot=group(body,0,.92,0);
 const golden=d.style==='gold',wood=d.style==='wood',skin=golden?gold:mat(d.skin,.78),cloth=golden?gold:mat(d.coat,.87,0,0,wood?'wood':'fabric'),trim=golden?goldLight:mat(d.trim,.67),pants=golden?goldDark:mat(0x273144,.88,0,0,'fabric'),boots=golden?goldLight:sole;
 const limbMat=wood?skin:cloth,b=d.body;
 const torso=lathe(pivot,cloth,torsoProfile,0,0,0,.43*b,.88,.28*b);
 // Seam details are actual geometry, not texture placeholders.
 if(wood){
  torso.scale.y=1.13;torso.scale.x=.30;torso.scale.z=.28;
  for(let i=0;i<7;i++){const x=(i-3)*.06;segment(pivot,trim,[x,.07,.24],[x+.035,1.05,.22],.012);}
 }else if(golden){
  for(const s of [-1,1]){
   ell(pivot,gold,s*.17,.64,.232,.195,.13,.075);
   for(let i=0;i<3;i++)ell(pivot,gold,s*.108,.19+i*.12,.246,.101,.063,.037);
  }
 }else if(d.style==='jacket'||d.style==='coat'||d.style==='veteran'){
  box(pivot,trim,0,.43,.278*b,.037,.75,.022);
  box(pivot,mat(0xc1d5de,.5,.4),.024,.72,.29*b,.041,.077,.016);
  for(const s of [-1,1]){
   const lapel=box(pivot,trim,s*.14,.69,.25*b,.11,.29,.043);lapel.rotation.z=s*.37;
   box(pivot,trim,s*.24,.22,.23*b,.19,.027,.018).rotation.z=s*.10;
  }
 }else if(d.style==='jersey'){
  box(pivot,trim,0,.44,.27*b,.26,.68,.045);
  for(const s of [-1,1])box(pivot,trim,s*.266,.68,.20*b,.07,.22,.055);
 }else if(d.style==='hoodie'){
  ell(pivot,trim,0,.785,-.155,.33,.20,.22);
  for(const s of [-1,1])segment(pivot,trim,[s*.08,.82,.28],[s*.12,.51,.31],.017);
  box(pivot,mat(0x6e7882),0,.19,.27,.39,.16,.035);
 }else{
  for(const s of [-1,1])box(pivot,trim,s*.23,.65,.237*b,.06,.31,.025);
  if(d.style==='sport'){const charm=ring(pivot,trim,0,.53,.292,.075,.10);charm.scale.y=.075;}
 }
 const belt=cyl(pivot,golden?goldDark:sole,0,.025,0,.37*b,.07);belt.scale.z=.255*b;
 box(pivot,trim,0,.028,.25*b,.15,.069,.045);
 const neckY=wood?1.19:.94;ell(pivot,skin,0,neckY,0,.135,.18,.13);
 const faceAnchor=group(pivot,0,neckY+.32,0);
 const face=makeFace(faceAnchor,d,skin);
 const arms=[],legs=[],hands=[];
 for(const s of [-1,1]){
  const shoulder=group(pivot,s*.39*b,wood?1.04:.74,0);
  ell(shoulder,limbMat,0,-.035,0,.158*b,.17,.154);
  capsule(shoulder,limbMat,0,-.25,0,.135*b,.56,.14);
  const elbow=group(shoulder,0,-.46,0);
  capsule(elbow,wood||golden?skin:cloth,0,-.18,0,.105*b,.44,.108);
  cyl(elbow,trim,0,-.29,0,.114*b,.08);
  const hand=group(elbow,0,-.40,.015);
  ell(hand,skin,0,0,0,.13*b,.16,.12);ell(hand,skin,-s*.092,.021,.04,.064,.103,.07);
  arms.push([shoulder,elbow]);hands.push(hand);
  const hip=group(body,s*.19*b,.93,0);
  capsule(hip,pants,0,-.22,0,.15*b,.54,.15);
  const knee=group(hip,0,-.43,0);
  capsule(knee,pants,0,-.19,0,.125*b,.46,.125);
  const foot=group(knee,0,-.40,0);
  ell(foot,boots,0,.022,.085,.153*b,.12,.235);
  ell(foot,golden?goldDark:mat(0x364653),0,-.056,.09,.158*b,.048,.239);
  for(let i=0;i<2;i++)box(foot,trim,0,.101,.14-i*.075,.16*b,.027,.028);
  legs.push([hip,knee,foot]);
 }
 let bread=null;
 if(kind==='timo'){
  bread=group(hands[1],.06,.02,.05);bread.rotation.z=-1.0;
  capsule(bread,mat(0xc78035,.94),0,.28,0,.09,.66,.09);
  for(let i=0;i<4;i++)ell(bread,mat(0xf4c177),0,.09+i*.12,.078,.086,.022,.022).rotation.z=.42;
  bread.visible=false;
 }
 const aura=ring(root,glow(golden?0xffce51:0x8ae7ff,.6),0,.03,0,.65,.055);aura.rotation.x=-Math.PI/2;aura.visible=golden;
 const modelHeight=wood?3.0:2.68;root.scale.setScalar(d.height/modelHeight);
 return{root,body,pivot,faceAnchor,...face,arms,legs,hands,bread,aura,def:d,baseScale:d.height/modelHeight};
}
