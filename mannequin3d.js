/* Écorché animé des exercices (corps3d.js) : un seul objet, un seul dessin par image, déformé par la puce graphique.
   MUSCLES3D.monte(nom, scene, ex) : à appeler après build() ; remplace le mannequin simple de exo3d.js si l'exercice est dans MUS, sinon ne change rien.
   Il suit le squelette calculé par exo3d.js (man.J et les réglages passés à man.set), sans toucher aux mouvements.
   Attention : le côté « R » de exo3d.js est celui de +x, qui est la gauche du modèle anatomique. */
window.MUSCLES3D=(function(){
// muscles allumés par exercice (0 à 1) ; un exercice absent garde l'ancien mannequin
const SQ={"Vastes":1,"Droit fémoral":.8,"Grand fessier":.85,"Adducteurs":.45,"Ischios":.2,"Lombaires":.25}, HI={"Ischios":1,"Grand fessier":.9,"Adducteurs":.3,"Lombaires":.4}, FE={"Grand fessier":1,"Vastes":.85,"Droit fémoral":.6,"Moyen fessier":.4,"Adducteurs":.4,"Ischios":.25};
const HD={"Milieu du dos":1,"Trapèzes":.8,"Deltoïde postérieur":.8,"Grand dorsal":.5,"Brachial":.3}, DO={"Grand dorsal":1,"Milieu du dos":.5,"Trapèzes":.3,"Deltoïde postérieur":.3,"Brachial":.4,"Biceps longue portion":.3,"Biceps courte portion":.3}, PO={"Grand dorsal":1,"Triceps longue portion":.45,"Deltoïde postérieur":.2}, AR={"Deltoïde postérieur":1,"Trapèzes":.5,"Milieu du dos":.5}, BI={"Biceps courte portion":1,"Biceps longue portion":.75,"Brachial":.5,"Brachio-radial":.25}, AB={"Grand droit":1,"Obliques":.45};
const PE={"Pec milieu":1,"Pec bas":.6,"Pec haut":.45,"Deltoïde antérieur":.5,"Triceps latéral et médial":.5,"Triceps longue portion":.3}, PH={"Pec haut":1,"Pec milieu":.5,"Deltoïde antérieur":.7,"Triceps latéral et médial":.45,"Triceps longue portion":.3}, EP={"Deltoïde antérieur":1,"Deltoïde latéral":.65,"Triceps latéral et médial":.5,"Triceps longue portion":.35,"Pec haut":.3}, LA={"Deltoïde latéral":1,"Deltoïde antérieur":.3,"Trapèzes":.25};
const TP={"Triceps latéral et médial":1,"Triceps longue portion":.7}, TL={"Triceps longue portion":1,"Triceps latéral et médial":.65}, DP={"Pec bas":1,"Pec milieu":.5,"Triceps latéral et médial":.7,"Triceps longue portion":.5,"Deltoïde antérieur":.45};
const MUS={"Squat barre":SQ,"Squat Smith":SQ,"Hack squat":{...SQ,"Grand fessier":.6,"Lombaires":0},"Presse à cuisses":{...SQ,"Grand fessier":.6,"Lombaires":0},"Leg extension":{"Droit fémoral":1,"Vastes":1},"Leg curl assis":{"Ischios":1,"Gastrocnémiens":.3},"Leg curl allongé":{"Ischios":1,"Gastrocnémiens":.3},
  "Soulevé de terre Smith":HI,"Soulevé de terre roumain haltères":HI,"Fentes bulgares":FE,"Fentes marchées haltères":FE,"Adducteurs machine":{"Adducteurs":1},"Abducteurs machine":{"Moyen fessier":1,"Abducteurs":.9,"Grand fessier":.4,"#bande":.3},"Mollets debout":{"Gastrocnémiens":1,"Soléaire":.6},"Mollets assis":{"Soléaire":1,"Gastrocnémiens":.35},
  "Rowing T poitrine appuyée coudes ouverts":HD,"Rowing T poitrine appuyée coudes à 45°":{...DO,"Milieu du dos":.8},"Rowing haltères buste appuyé":HD,"Rowing machine assis poitrine appuyée":{...DO,"Milieu du dos":.8},"Rowing haltère unilatéral":DO,"Tirage horizontal coudes serrés":{...DO,"Milieu du dos":.8},
  "Tirage vertical prise neutre serrée":DO,"Tirage vertical prise large":DO,"Tractions (poids du corps)":DO,"Pull-over poulie":PO,"Pull-over haltère":{...PO,"Pec bas":.5,"Pec milieu":.3},
  "Face pull":AR,"Oiseau haltères buste appuyé":AR,"Reverse pec deck":AR,"Shrugs haltères":{"Trapèzes":1,"Milieu du dos":.45,"Fléchisseurs et extenseurs":.25},
  "Curl haltères debout":BI,"Curl marteau":{"Brachial":1,"Brachio-radial":.9,"Biceps longue portion":.5,"Biceps courte portion":.4},"Curl inversé barre EZ":{"Brachio-radial":1,"Brachial":.8,"Fléchisseurs et extenseurs":.5,"Biceps longue portion":.3,"Biceps courte portion":.3},"Curl incliné haltères":{...BI,"Biceps longue portion":1,"Biceps courte portion":.7},"Curl pupitre":BI,"Spider curl":BI,
  "Crunch poulie":AB,"Crunch machine":AB,"Relevés de jambes suspendu":{...AB,"Droit fémoral":.4},"Relevés de genoux chaise romaine":{...AB,"Droit fémoral":.4},
  "Développé couché Smith":PE,"Développé couché haltères":PE,"Chest press":PE,"Développé incliné Smith":PH,"Développé incliné haltères":PH,"Développé incliné machine":PH,
  "Écartés poulie haute vers basse":{"Pec bas":1,"Pec milieu":.6,"Deltoïde antérieur":.25},"Écartés poulie basse vers haute":{"Pec haut":1,"Pec milieu":.4,"Deltoïde antérieur":.6},"Écartés haltères banc incliné":{"Pec haut":1,"Pec milieu":.5,"Deltoïde antérieur":.45},"Pec deck":{"Pec milieu":1,"Pec bas":.6,"Pec haut":.45,"Deltoïde antérieur":.35},
  "Développé épaules machine":EP,"Développé épaules haltères assis":EP,"Élévations latérales poulie":LA,"Élévations latérales haltères":LA,"Élévations latérales machine":LA,
  "Pushdown corde":TP,"Pushdown unilatéral prise supination":TP,"Pushdown unilatéral prise neutre":TP,"Kickback haltère":{...TL,"Triceps latéral et médial":.8},"Extension triceps overhead poulie":TL,"Extension triceps overhead unilatérale poulie":TL,"Extension nuque haltère deux mains":TL,"Extension nuque unilatérale haltère":TL,
  "Dips machine assis":{...TP,"Pec bas":.45,"Deltoïde antérieur":.3},"Dips lestés":DP,"Dips (poids du corps)":DP,
  // étirements : muscles étirés
  "Étirement pectoral à la porte":{cote:"R","Pec milieu":1,"Pec haut":.7,"Pec bas":.6,"Deltoïde antérieur":.6},"Étirement épaule bras croisé":{cote:"R","Deltoïde postérieur":1,"Milieu du dos":.5,"Trapèzes":.3},
  "Étirement triceps au-dessus de la tête":{cote:"R","Triceps longue portion":1,"Triceps latéral et médial":.5,"Grand dorsal":.4},"Livre ouvert (rotation thoracique)":{cote:"R","Obliques":.8,"Pec milieu":.6,"Pec haut":.4,"Milieu du dos":.5},
  "Suspension passive":{"Grand dorsal":1,"Pec bas":.4,"Fléchisseurs et extenseurs":.5},"Posture de l'enfant latérale":{"Grand dorsal":1,"Obliques":.6,"Lombaires":.5},
  "Étirement biceps au mur":{cote:"R","Biceps longue portion":1,"Biceps courte portion":.8,"Deltoïde antérieur":.5,"Pec milieu":.3},"Étirement avant-bras":{cote:"R","Fléchisseurs et extenseurs":1,"Brachio-radial":.4},
  "Chat-vache":{"Lombaires":1,"Milieu du dos":.6,"Grand droit":.5},"Fente basse (fléchisseurs de hanche)":{cote:"R","Droit fémoral":1,"Adducteurs":.3,"Grand droit":.3},"Étirement quadriceps debout":{cote:"R","Droit fémoral":1,"Vastes":.8},
  "Étirement ischios sur banc":{cote:"R","Ischios":1,"Gastrocnémiens":.4},"Pigeon":{cote:"R","Grand fessier":1,"Moyen fessier":.7,"Abducteurs":.4},"Papillon":{"Adducteurs":1},"Genou vers le mur (cheville)":{cote:"L","Soléaire":1,"Gastrocnémiens":.7}};
const C=window.CORPS3D, ECH=1.05;       // le modèle est 5 % plus petit que le squelette de exo3d.js
const V=(x,y,z)=>new THREE.Vector3(x,y,z), Q=()=>new THREE.Quaternion(), vec=a=>V(a[0],a[1],a[2]), RAD=Math.PI/180;
const OS=C.os.map(o=>({...o,o:vec(o.o)})), N=Object.fromEntries(OS.map((o,i)=>[o.n,i])), REF=V(0,N&&OS[N.thigh_l].o.y+.04/ECH,OS[N.thigh_l].o.z);
const base=(x,y,z)=>Q().setFromRotationMatrix(new THREE.Matrix4().makeBasis(x,y,z));
// repère : a = direction, b = second axe redressé
const rep=(a,b)=>{ const x=a.clone().normalize(), y=b.clone().addScaledVector(x,-b.dot(x)).normalize(); return base(x,y,V(0,0,0).crossVectors(x,y)); };
const passe=(a0,b0,a,b)=>rep(a,b).multiply(rep(a0,b0).invert());       // rotation qui amène (a0,b0) sur (a,b)
const tour=(axe,deg)=>Q().setFromAxisAngle(vec(axe).normalize(),deg*RAD);
// articulation du milieu d'un membre, avec les vraies longueurs du corps
function milieu(A,B,l1,l2,pole){ const v=B.clone().sub(A), d=Math.max(Math.abs(l1-l2)+.001,Math.min(l1+l2-.001,v.length())); v.normalize(); const a=(l1*l1-l2*l2+d*d)/(2*d), p=pole.clone().addScaledVector(v,-pole.dot(v)).normalize(); return A.clone().addScaledVector(v,a).addScaledVector(p,Math.sqrt(Math.max(0,l1*l1-a*a))); }
const lit=(s,T)=>new T(Uint8Array.from(atob(s),c=>c.charCodeAt(0)).buffer);
let geo=null, id, om; function geometrie(){ if(geo) return geo; geo=new THREE.BufferGeometry(); id=lit(C.id,Uint8Array); om=lit(C.om,Uint8Array);
  geo.setAttribute("position",new THREE.BufferAttribute(Float32Array.from(lit(C.pos,Int16Array),v=>v/18000),3)); geo.setAttribute("normal",new THREE.BufferAttribute(lit(C.nor,Int8Array),3,true));
  geo.setAttribute("skinIndex",new THREE.BufferAttribute(lit(C.jo,Uint8Array),4)); geo.setAttribute("skinWeight",new THREE.BufferAttribute(lit(C.po,Uint8Array),4,true)); geo.setIndex(new THREE.BufferAttribute(lit(C.ix,Uint16Array),1)); return geo; }
function habille(scene,man){ const g0=geometrie(), g=new THREE.BufferGeometry(), n=OS.length, os=[], inv=OS.map(o=>new THREE.Matrix4().makeTranslation(-o.o.x,-o.o.y,-o.o.z)), cache=new THREE.MeshBasicMaterial({visible:false}); for(const k in g0.attributes) g.setAttribute(k,g0.attributes[k]); g.setIndex(g0.index);
  scene.traverse(o=>{ if(o.isMesh&&o.material.color.getHex()===0xb7b7b7) o.material=cache; });       // ancien corps (MAT.body de exo3d.js) : caché, il sert toujours au calcul
  const set=man.set; let P=null; man.set=p=>{ P=p; return set(p); };
  for(let i=0;i<n;i++){ const b=new THREE.Bone(); b.matrixAutoUpdate=false; os.push(b); }
  const col=new Uint8Array(id.length*3); g.setAttribute("color",new THREE.BufferAttribute(col,3,true));
  const mesh=new THREE.SkinnedMesh(g,new THREE.MeshStandardMaterial({vertexColors:true,roughness:.5,metalness:.05,side:THREE.DoubleSide})); mesh.frustumCulled=false; mesh.bindMode="detached"; mesh.bind(new THREE.Skeleton(os,inv),new THREE.Matrix4()); scene.add(mesh);
  function muscles(on,couleur){ const a=new THREE.Color(couleur||"#FF3B30"), t=C.noms.map((nom,i)=>{ const c=i===1||i===2?[.66,.66,.69]:[.38,.38,.42], k=(on||{})[nom]||0; return k?[a.r,a.g,a.b].map((v,q)=>c[q]*(.55-.55*k)+v*(.45+.55*k)):c; });
    const px=g.attributes.position.array, cote=on&&on.cote==='R'?1:on&&on.cote==='L'?-1:0, gris=t.map((x,i)=>i===1||i===2?[.66,.66,.69]:[.38,.38,.42]);       // cote : un seul côté allumé (« R » de exo3d.js = +x)
    for(let i=0;i<id.length;i++){ const c=cote&&px[i*3]*cote<0?gris[id[i]]:t[id[i]], o=.16+.84*om[i]/255; for(let q=0;q<3;q++) col[i*3+q]=Math.min(255,c[q]*o*255); } g.attributes.color.needsUpdate=true; }
  const q=OS.map(Q), p=OS.map(()=>V(0,0,0)), ech=V(ECH,ECH,ECH);       // pose de chaque os, dans le monde
  const place=i=>{ const a=OS[i].p; return p[i].copy(OS[i].o).sub(OS[a].o).multiplyScalar(ECH).applyQuaternion(q[a]).add(p[a]); };
  const long=(a,b)=>OS[a].o.distanceTo(OS[b].o)*ECH, dir=(a,b)=>OS[b].o.clone().sub(OS[a].o);
  function membre(a,b,c,A,B,pole){ const M=milieu(A,B,long(a,b),long(b,c),pole), u=M.clone().sub(A), f=B.clone().sub(M), axe=V(0,0,0).crossVectors(pole,B.clone().sub(A)).normalize(), ax0=vec(OS[b].d.flexion); q[a].copy(passe(dir(a,b),ax0,u,axe)); p[a].copy(A); q[b].copy(passe(dir(b,c),ax0,f,axe)); p[b].copy(M); }
  // ce que tient la main : barre, poignée ou haltère qui passe par elle
  const tenus=[]; scene.traverse(o=>{ if(o.isMesh&&o.geometry.type==="CylinderGeometry"&&o.material!==cache&&o.geometry.parameters.radiusTop<=.02) tenus.push(o); });
  function tenu(H,haut){ let b=null, d0=.035; for(const o of tenus){ if(o.userData.cable) continue; o.updateWorldMatrix(true,false); const e=o.matrixWorld.elements, c=V(e[12],e[13],e[14]), a=V(e[4],e[5],e[6]), l=a.length()*o.geometry.parameters.height/2; a.normalize(); const v=H.clone().sub(c), t=Math.max(-l,Math.min(l,v.dot(a))), d=v.addScaledVector(a,-t).length(); if(d<d0){ d0=d; b=a; } } return b; }
  function suit(){ const J=man.J, qt=base(J.right,J.up,J.fwd), qu=base(V(0,0,0).crossVectors(J.cu,J.cn),J.cu,J.cn);
    p[0].copy(J.pelvis).addScaledVector(REF.clone().multiplyScalar(ECH).applyQuaternion(qt),-1); q[0].copy(qt); q[1].copy(qt); place(1);
    for(let i=1;i<6;i++){ const k=N["spine_0"+i]; q[k].copy(qt).slerp(qu,Math.min(1,i/4)); place(k); }
    const leve=Math.min(32,.5*Math.acos(Math.max(-1,Math.min(1,J.cu.y)))/RAD)*Math.max(-1,Math.min(1,-J.cn.y*4))*(P.tete===undefined?1:P.tete);       // buste penché : la tête se relève en partie, sans à-coup
    [["neck_01",.3],["neck_02",.6],["head",1]].forEach(([k,x])=>{ const i=N[k]; q[i].copy(qu).multiply(tour([1,0,0],-leve*x)); place(i); });
    for(const [k,c,s] of [["R","_l",1],["L","_r",-1]]){ const o=x=>N[x+c], sp=N.spine_05, qs=q[sp], sc=o("scapula"), ua=o("upper_arm"), fa=o("forearm"), ra=o("radius"), ha=o("hand");
      /* main : le poing ferme sur la barre ; pouces vers l'intérieur si elle est en travers, paumes vers le corps sinon ; P.pouce impose la direction du pouce, P.plat ouvre la main */
      const H=J["H"+k], pole=P.elbow&&P.elbow[k]?J["E"+k].clone().sub(J["S"+k]).addScaledVector(J.cn,-.02):(P.elbowPole&&P.elbowPole[k])||J["E"+k].clone().sub(J["S"+k]), pm=C.paume[c], t0=vec(pm.along).negate(), h0=dir(ha,o("middle_01")).normalize();
      const plat=P.plat&&P.plat[k]||P.palm&&P.palm[k]&&{dir:P.palm[k].dir,dos:P.palm[k].normal.clone().negate()}, impose=P.pouce&&P.pouce[k], pouce=impose?impose.clone():tenu(H)||J.cn.clone(), xt=pouce.dot(J.right), dd=H.clone().sub(J["E"+k]);
      if(!impose&&(Math.abs(xt)>.6?xt*s>0:vec(pm.back).applyQuaternion(passe(t0,h0,pouce,dd)).dot(J.right)*s<0)) pouce.negate();
      const qh=Q(), M=H.clone(); let d=H.clone().sub(J["E"+k]);
      /* omoplate et clavicule suivent le bras levé */
      const S0=OS[ua].o.clone().sub(OS[sp].o).multiplyScalar(ECH).applyQuaternion(qs).add(p[sp]).addScaledVector(J.cu,P.shrug||0);
      const fixe=P.elbow&&P.elbow[k]?S0.clone().add(J["E"+k].clone().sub(S0).setLength(long(ua,fa))):null;       // coude imposé : il ne bouge pas, c'est la main qui s'aligne
      const vise=()=>{ for(let i=0;i<3;i++){ qh.copy(plat?passe(h0,vec(pm.back),plat.dir,plat.dos):passe(t0,h0,pouce,d)); M.copy(H).sub(vec(pm.offset).multiplyScalar(ECH).applyQuaternion(qh)); if(fixe) M.sub(fixe).setLength(long(fa,ha)).add(fixe); d=M.clone().sub(fixe||milieu(S0,M,long(ua,fa),long(fa,ha),pole)); } }; vise();
      const E0=fixe?fixe.clone():milieu(S0,M,long(ua,fa),long(fa,ha),pole), l=E0.sub(S0).normalize().applyQuaternion(qs.clone().invert()), R=C.rythme, r=x=>Math.max(0,Math.min(R.limit,(x-R.from)*R.share));
      const up=r(Math.acos(Math.max(-1,Math.min(1,-l.y)))/RAD)-2*r(Math.max(0,Math.asin(Math.max(-1,Math.min(1,-l.z)))/RAD)), ql=tour(OS[sc].d.upward,up); q[sc].copy(qs).multiply(ql); place(sc).addScaledVector(J.cu,P.shrug||0);
      const cl=o("clavicle"), pt=V(Math.abs(C.cle[0])*s,C.cle[1],C.cle[2]), pt2=pt.clone().sub(OS[sc].o).applyQuaternion(ql).add(OS[sc].o); pt2.y+=(P.shrug||0)/ECH; q[cl].copy(qs).multiply(Q().setFromUnitVectors(pt.sub(OS[cl].o).normalize(),pt2.sub(OS[cl].o).normalize())); place(cl);
      const S=place(ua).clone(); if(fixe){ fixe.sub(S0).add(S); vise(); pole.copy(fixe).sub(S).addScaledVector(J.cn,-.02); } membre(ua,fa,ha,S,M,pole);
      const ax=vec(OS[ra].d.supination).normalize(), rl=q[fa].clone().invert().multiply(qh), tw=2*Math.atan2(V(rl.x,rl.y,rl.z).dot(ax),rl.w), t=Math.atan2(Math.sin(tw+Math.PI/2),Math.cos(tw+Math.PI/2))-Math.PI/2; q[ra].copy(q[fa]).multiply(Q().setFromAxisAngle(ax,t)); place(ra); q[ha].copy(qh); p[ha].copy(M);
      for(const f of ["index_0","middle_0","ring_0","little_0","thumb_0"]) for(let j=1;j<4;j++){ const i=o(f+j); q[i].copy(q[OS[i].p]).multiply(plat?Q().slerp(Q().fromArray(C.poing[f+j+c]),.12):Q().fromArray(C.poing[f+j+c])); place(i); }
      /* jambe */
      const th=o("thigh"), sh=o("shin"), ft=o("foot"), to=o("toes"), A=J["A"+k]; membre(th,sh,ft,place(th).clone(),A,P.kneePole[k]);
      // pied : orteils à plat quand l'avant-pied est posé ; dessus vers le haut, sauf jambe en l'air ou couchée où il reste dans le prolongement du tibia
      const fd=P.footDir&&P.footDir[k]?P.footDir[k].clone().normalize():V(0,0,1), tib=p[sh].clone().sub(A).normalize(), orth=v=>v.addScaledVector(fd,-v.dot(fd)), y=orth(V(0,1,0)), yt=orth(tib.clone().addScaledVector(P.kneePole[k].clone().normalize(),.15)), fu=(y.lengthSq()>.05&&y.dot(yt)>0?y:yt).normalize();
      q[ft].copy(base(V(0,0,0).crossVectors(fu,fd),fu,fd)).multiply(tour([0,1,0],-PIED*s)); p[ft].copy(A); const penche=Math.asin(Math.max(-1,Math.min(1,-fd.y)))/RAD, pointe=P.orteils?penche*(P.orteils[k]===undefined?1:P.orteils[k]):fu.y>.2&&A.y<.2?Math.max(0,penche):0; q[to].copy(q[ft]).multiply(tour(OS[to].d.extension,Math.min(60,pointe))); place(to); }
    OS.forEach((o,i)=>{ if(o.e){ const b=o.e[0], a=OS[b].p; q[i].copy(q[a]).multiply(Q().slerp(q[a].clone().invert().multiply(q[b]),o.e[1])); p[i].copy(p[b]); } });       // articulations souples : une partie de la rotation
    for(let i=0;i<n;i++) os[i].matrixWorld.compose(p[i],q[i],ech); }
  muscles({}); return {suit,muscles,mesh}; }
const PIED=17;       // ouverture des pieds dans la pose de repos du modèle
function monte(nom,scene,ex){ const m=MUS[nom]; if(!m||!C||!ex.man) return ex; const corps=habille(scene,ex.man), pose=ex.pose; corps.muscles(m); ex.pose=t=>{ pose(t); corps.suit(); }; return ex; }
return {monte,MUS};
})();
