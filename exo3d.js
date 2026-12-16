// =====================================================================
//  Muscu PPL — visuels 3D des exercices (Three.js)
//  Chaque exercice = build(scene) -> { pose(t) } ; t = 0 départ, 1 fin de la phase concentrique.
//  Le mannequin est piloté par des points (bassin, orientation du buste, mains, pieds) ;
//  bras et jambes sont calculés par cinématique inverse (coudes/genoux orientés par un "pole").
// =====================================================================
(function(){
const D = Math.PI/180;
const V = (x,y,z)=>new THREE.Vector3(x,y,z);
const lerp=(a,b,t)=>a+(b-a)*t;
const MAT = {
  body: new THREE.MeshStandardMaterial({color:0xb7b7b7, roughness:0.55, metalness:0.05}),
  steel: new THREE.MeshStandardMaterial({color:0x50545a, roughness:0.35, metalness:0.6}),
  dark: new THREE.MeshStandardMaterial({color:0x2a2a2a, roughness:0.7}),
  pad: new THREE.MeshStandardMaterial({color:0x7a3b2e, roughness:0.85}),
  floor: new THREE.MeshStandardMaterial({color:0x8f8f8f, roughness:0.95}),
  cable: new THREE.MeshStandardMaterial({color:0x6b717a, roughness:0.6}),
  cadre: new THREE.MeshStandardMaterial({color:0x7d8590, roughness:0.45, metalness:0.25}),
  chrome: new THREE.MeshStandardMaterial({color:0xd5dae0, roughness:0.22, metalness:0.35}),
  cuir: new THREE.MeshStandardMaterial({color:0x3a3f4b, roughness:0.6}),
  fonte: new THREE.MeshStandardMaterial({color:0x2c2e33, roughness:0.55, metalness:0.2, side:THREE.DoubleSide}),
  rope: new THREE.MeshStandardMaterial({color:0xa3988a, roughness:0.8})
};
function cyl(r1,r2,len,m,seg=20){ return new THREE.Mesh(new THREE.CylinderGeometry(r1,r2,len,seg), m); }
function sph(r,m){ return new THREE.Mesh(new THREE.SphereGeometry(r,22,16), m); }
function box(x,y,z,m){ return new THREE.Mesh(new THREE.BoxGeometry(x,y,z), m); }
function between(mesh,a,b){ const d=new THREE.Vector3().subVectors(b,a), l=Math.max(1e-4,d.length());
  mesh.position.copy(a).addScaledVector(d,0.5); mesh.scale.set(1,l,1);
  mesh.quaternion.setFromUnitVectors(V(0,1,0), d.normalize()); mesh.userData.a=a.clone(); mesh.userData.b=b.clone(); }
function rod(scene,r,m){ const c=cyl(r,r,1,m,14); scene.add(c); return c; }
function cable(scene){ const c=rod(scene,0.006,MAT.cable); c.userData.cable=true; return c; }
function fixed(scene,r,a,b,m){ const c=rod(scene,r,m||MAT.steel); between(c,a,b); return c; }
function basisQuat(right,up,fwd){ return new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(right,up,fwd)); }
function ik3(A,B,l1,l2,pole){
  const AB=new THREE.Vector3().subVectors(B,A); let d=AB.length(); d=Math.min(Math.max(d,Math.abs(l1-l2)+1e-3), l1+l2-1e-3);
  const dir=AB.normalize(); const a=(l1*l1-l2*l2+d*d)/(2*d), h=Math.sqrt(Math.max(0,l1*l1-a*a));
  const p=pole.clone().addScaledVector(dir,-pole.dot(dir)); if(p.lengthSq()<1e-6) p.set(0,0,1); p.normalize();
  return A.clone().addScaledVector(dir,a).addScaledVector(p,h);
}
// direction interpolée sur la sphère (trajectoires en arc)
function slerpDir(a,b,t){ const qa=new THREE.Quaternion().setFromUnitVectors(a.clone().normalize(), b.clone().normalize()); const q=new THREE.Quaternion().slerp(qa,t); return a.clone().normalize().applyQuaternion(q); }
const BODY={ua:0.29, fa:0.30, th:0.43, sh:0.42};

// ---------------- Mannequin ----------------
function Man(scene){
  const torso=new THREE.Group(); scene.add(torso);
  const hipM=sph(0.15,MAT.body); hipM.scale.set(1.15,0.75,0.8); torso.add(hipM);
  const abd=cyl(0.13,0.14,0.26,MAT.body); abd.position.y=0.15; abd.scale.z=0.75; torso.add(abd);
  const upper=new THREE.Group(); upper.position.y=0.25; torso.add(upper); // haut du buste (peut s'arrondir / se cambrer)
  const chest=sph(0.19,MAT.body); chest.position.y=0.15; chest.scale.set(1.08,1.05,0.72); upper.add(chest);
  const neck=cyl(0.05,0.055,0.12,MAT.body); neck.position.y=0.35; upper.add(neck);
  const head=sph(0.11,MAT.body); head.position.set(0,0.48,0.01); head.scale.set(0.9,1.08,1); upper.add(head);
  const parts={}; const caps=[];
  for(const k of ['L','R']){
    parts['sh'+k]=sph(0.072,MAT.body); parts['el'+k]=sph(0.048,MAT.body); parts['hd'+k]=sph(0.045,MAT.body);
    parts['ua'+k]=cyl(0.045,0.058,1,MAT.body); parts['fa'+k]=cyl(0.034,0.045,1,MAT.body);
    parts['hp'+k]=sph(0.085,MAT.body); parts['kn'+k]=sph(0.06,MAT.body);
    parts['th'+k]=cyl(0.06,0.085,1,MAT.body); parts['sn'+k]=cyl(0.042,0.058,1,MAT.body);
    parts['ft'+k]=box(0.09,0.06,0.22,MAT.body);
    parts['pm'+k]=box(0.09,0.03,0.12,MAT.body); parts['pm'+k].visible=false;
    for(const n of ['sh','el','hd','ua','fa','hp','kn','th','sn','ft','pm']) scene.add(parts[n+k]);
  }
  const J={};
  function set(P){
    const up=P.up.clone().normalize(), fwd=P.fwd.clone().normalize(), right=new THREE.Vector3().crossVectors(up,fwd).normalize();
    const f2=new THREE.Vector3().crossVectors(right,up).normalize();
    torso.position.copy(P.pelvis); torso.quaternion.copy(basisQuat(right,up,f2)); upper.rotation.set(P.bend||0,P.twist||0,0); torso.updateMatrixWorld(true);
    J.up=up; J.fwd=f2; J.right=right; J.pelvis=P.pelvis.clone();
    const uq=upper.getWorldQuaternion(new THREE.Quaternion()); J.cn=V(0,0,1).applyQuaternion(uq); J.cu=V(0,1,0).applyQuaternion(uq);
    J.neck=upper.localToWorld(V(0,0.30,0)); J.head=upper.localToWorld(V(0,0.48,0.01)); J.chest=upper.localToWorld(V(0,0.13,0)); J.abd=torso.localToWorld(V(0,0.12,0));
    for(const [k,s] of [['L',-1],['R',1]]){
      const S=upper.localToWorld(V(0.2*s,0.25+(P.shrug||0),0)), H=P.hand[k];
      const E=P.elbow&&P.elbow[k] ? P.elbow[k] : ik3(S,H,BODY.ua,BODY.fa,P.elbowPole[k]);
      parts['sh'+k].position.copy(S); parts['el'+k].position.copy(E); parts['hd'+k].position.copy(H);
      between(parts['ua'+k],S,E); between(parts['fa'+k],E,H);
      const pm=P.palm&&P.palm[k]; parts['pm'+k].visible=!!pm; parts['hd'+k].visible=!pm;
      if(pm){ const d=pm.dir.clone().normalize(), n=pm.normal.clone().addScaledVector(d,-pm.normal.dot(d)).normalize(), r=new THREE.Vector3().crossVectors(n,d).normalize();
        parts['pm'+k].quaternion.copy(basisQuat(r,n,d)); parts['pm'+k].position.copy(H).addScaledVector(d,0.04); }
      const Hp=torso.localToWorld(V(0.1*s,-0.04,0)), A=P.foot[k];
      const K=ik3(Hp,A,BODY.th,BODY.sh,P.kneePole[k]);
      parts['hp'+k].position.copy(Hp); parts['kn'+k].position.copy(K);
      between(parts['th'+k],Hp,K); between(parts['sn'+k],K,A);
      const fd=(P.footDir&&P.footDir[k])?P.footDir[k].clone().normalize():V(0,0,1);
      const ref=Math.abs(fd.y)>0.95?V(0,0,1):V(0,1,0);
      const fr=new THREE.Vector3().crossVectors(ref,fd).normalize(), fu=new THREE.Vector3().crossVectors(fd,fr).normalize();
      parts['ft'+k].quaternion.copy(basisQuat(fr,fu,fd));
      parts['ft'+k].position.copy(A).addScaledVector(fd,0.06).addScaledVector(fu,-0.035);
      Object.assign(J,{['S'+k]:S,['E'+k]:E,['H'+k]:H.clone(),['Hp'+k]:Hp,['K'+k]:K,['A'+k]:A.clone()});
    }
    return J;
  }
  // capsules approximant le corps (contrôle des collisions)
  function capsules(){ const c=[{a:J.pelvis,b:J.chest,r:0.15,n:'buste'},{a:J.head,b:J.head,r:0.115,n:'tête'},{a:J.chest,b:J.neck,r:0.13,n:'poitrine'}];
    for(const k of ['L','R']){ c.push({a:J['S'+k],b:J['E'+k],r:0.05,n:'bras'+k},{a:J['E'+k],b:J['H'+k],r:0.04,n:'avant-bras'+k},{a:J['Hp'+k],b:J['K'+k],r:0.075,n:'cuisse'+k},{a:J['K'+k],b:J['A'+k],r:0.05,n:'tibia'+k}); }
    return c; }
  return {set, capsules, J};
}

// ---------------- Matériel ----------------
function floor(scene){ const f=new THREE.Mesh(new THREE.CircleGeometry(2.0,48),MAT.floor); f.rotation.x=-Math.PI/2; scene.add(f); }
function dumbbell(scene){ const g=new THREE.Group(); g.add(cyl(0.014,0.014,0.16,MAT.chrome)); for(const y of [-0.095,0.095]){ const p=cyl(0.058,0.058,0.055,MAT.fonte,6), b=cyl(0.04,0.04,0.065,MAT.fonte,12); p.position.y=b.position.y=y; g.add(p,b); } scene.add(g); return g; }
function placeDB(db,pos,axis){ db.position.copy(pos); db.quaternion.setFromUnitVectors(V(0,1,0),axis.clone().normalize()); }
// poste à poulie : montant + poulie à la hauteur h, au point (x,z)
function tower(scene,x,z,h,stackSide){ fixed(scene,0.04,V(x,0,z),V(x,2.15,z)); const st=box(0.24,0.9,0.18,MAT.dark); st.position.set(x+(stackSide||0),0.47,z); scene.add(st);
  const p=cyl(0.05,0.05,0.03,MAT.steel); p.rotation.z=Math.PI/2; p.position.set(x,h,z); scene.add(p); return V(x,h,z); }
// banc réglable : assise + dossier incliné (angle en degrés, 0 = plat). Tête vers -z.
function bench(scene,incl,hinge){ hinge=hinge||V(0,0.44,0);
  const seat=box(0.30,0.07,0.40,MAT.pad); seat.position.set(hinge.x,hinge.y,hinge.z+0.2); scene.add(seat);
  const g=new THREE.Group(); g.position.copy(hinge); g.rotation.x=incl*D; scene.add(g);
  const back=box(0.30,0.07,0.85,MAT.pad); back.position.set(0,0,-0.43); g.add(back);
  fixed(scene,0.035,V(hinge.x,hinge.y-0.04,hinge.z+0.15),V(hinge.x,0,hinge.z+0.15));
  g.updateMatrixWorld(true); const top=g.localToWorld(V(0,0,-0.7));
  if(incl>5) fixed(scene,0.03,top.clone().add(V(0,-0.04,0)),V(top.x,0,top.z)); else fixed(scene,0.035,V(hinge.x,hinge.y-0.04,hinge.z-0.6),V(hinge.x,0,hinge.z-0.6));
  const f=box(0.42,0.04,1.3,MAT.steel); f.position.set(hinge.x,0.02,hinge.z-0.2); scene.add(f);
  return g; }
// repère d'une personne allongée/assise sur le dossier incliné : up = vers la tête, fwd = côté poitrine
function benchFrame(incl,hinge){ const a=incl*D; const up=V(0,Math.sin(a),-Math.cos(a)), fwd=V(0,Math.cos(a),Math.sin(a));
  const pelvis=hinge.clone().addScaledVector(up,0.10).addScaledVector(fwd,0.15); return {up,fwd,pelvis}; }
// cheville d'un pied qui pivote sur l'avant-pied posé en b (point de flexion des orteils, 1,6 cm au-dessus du support) ; fd = direction du pied
const surPointe=(b,fd)=>V(b.x,b.y-fd.y*0.12+fd.z*0.053,b.z-fd.z*0.12-fd.y*0.053);
// poignées de machine de chaque côté de l'assise, tenues par les mains en (±x, y, z)
function poignees(scene,x,y,z,bas){ for(const s of [-1,1]){ fixed(scene,0.016,V(s*x,y,z-0.09),V(s*x,y,z+0.09)); fixed(scene,0.016,V(s*x,y,z-0.09),V(s*Math.min(x,0.19),y-(bas||0.08),z-0.09)); } }
// ---------------- Pièces de machine (exercices de jambes et Smith) ----------------
// coussin aux bords arrondis : largeur x, hauteur y, épaisseur z ; le corps s'appuie sur sa face +z
function coussin(scene,nom,w,h,e){ const a=w/2-0.01, b=h/2-0.01, q=Math.min(0.035,a*0.9,b*0.9), f=new THREE.Shape();
  f.moveTo(-a+q,-b); f.lineTo(a-q,-b); f.quadraticCurveTo(a,-b,a,-b+q); f.lineTo(a,b-q); f.quadraticCurveTo(a,b,a-q,b); f.lineTo(-a+q,b); f.quadraticCurveTo(-a,b,-a,b-q); f.lineTo(-a,-b+q); f.quadraticCurveTo(-a,-b,-a+q,-b);
  const g=new THREE.ExtrudeGeometry(f,{depth:e-0.02,bevelSize:0.01,bevelThickness:0.01,bevelSegments:2,curveSegments:4}); g.translate(0,0,0.01-e/2); const m=new THREE.Mesh(g,MAT.cuir); m.name=nom; scene.add(m); return m; }
// pose un coussin : c = point du corps visé, n = direction du coussin vers le corps, d = distance entre ce point et la surface
function appui(m,c,n,d,e,haut){ const z=n.clone().normalize(), x=V(1,0,0), y=new THREE.Vector3().crossVectors(z,x); if(haut&&y.dot(haut)<0){ x.negate(); y.negate(); } m.quaternion.copy(basisQuat(x,y,z)); m.position.copy(c).addScaledVector(z,-d-e/2); return m; }
// tubes carrés soudés bout à bout
function chassis(scene,l,...pts){ const out=[]; for(let i=1;i<pts.length;i++){ const a=V(...pts[i-1]), b=V(...pts[i]), u=b.clone().sub(a).normalize().multiplyScalar(l*0.45); const m=box(l,1,l,MAT.cadre); between(m,a.sub(u),b.add(u)); scene.add(m); out.push(m); } return out; }
const tube=(scene,l)=>{ const m=box(l,1,l,MAT.cadre); scene.add(m); return m; };
// disque de fonte avec rebord et moyeu, axe le long de x
function disque(scene,r,e){ const g=new THREE.Group(), p=[[0.02,-0.3],[0.42,-0.3],[0.5,-0.22],[0.8,-0.22],[0.86,-0.5],[0.97,-0.5],[1,-0.35],[1,0.35],[0.97,0.5],[0.86,0.5],[0.8,0.22],[0.5,0.22],[0.42,0.3],[0.02,0.3]].map(a=>new THREE.Vector2(Math.max(0.02,a[0]*r),a[1]*e));
  g.add(new THREE.Mesh(new THREE.LatheGeometry(p,36),MAT.fonte),cyl(0.032,0.032,e*0.8,MAT.chrome)); g.rotation.z=Math.PI/2; scene.add(g); return g; }
// boudin de mousse sur son axe, le long de x
function boudin(scene,nom,r,w){ const g=new THREE.Group(), m=cyl(r,r,w,MAT.cuir,26); m.name=nom; g.add(m,cyl(0.021,0.021,w+0.05,MAT.chrome)); g.rotation.z=Math.PI/2; scene.add(g); return g; }
// colonne de charges : renvoie leve(h) qui monte les plaques sélectionnées
function pile(scene,x,z,tourne,haut0){ const g=new THREE.Group(), H=haut0||1.42, n=16, k=6, pl=new THREE.BoxGeometry(0.25,0.029,0.11), M=new THREE.Matrix4(); g.position.set(x,0,z); g.rotation.y=tourne||0; scene.add(g);
  chassis(g,0.05,[-0.17,0.03,0],[-0.17,H,0],[0.17,H,0],[0.17,0.03,0]); chassis(g,0.06,[-0.17,0.03,-0.14],[-0.17,0.03,0.14]); chassis(g,0.06,[0.17,0.03,-0.14],[0.17,0.03,0.14]); chassis(g,0.05,[-0.17,0.05,0],[0.17,0.05,0]);
  for(const a of [-0.085,0.085]) fixed(g,0.009,V(a,0.06,0),V(a,H,0),MAT.chrome);
  const bas=new THREE.InstancedMesh(pl,MAT.fonte,n-k), haut=new THREE.InstancedMesh(pl,MAT.fonte,k); for(let i=0;i<n;i++) (i<n-k?bas:haut).setMatrixAt(i<n-k?i:i-n+k,M.makeTranslation(0,0.10+i*0.033,0)); g.add(bas,haut); const c=cable(g);
  return h=>{ haut.position.y=h; between(c,V(0,0.10+n*0.033+h,0),V(0,H,0)); }; }
function poulie(scene,x,y,z){ const c=cyl(0.05,0.05,0.026,MAT.fonte,24); c.rotation.z=Math.PI/2; c.position.set(x,y,z); scene.add(c); return V(x,y,z); }
// poste à poulie réglable : colonne de charges et chariot de poulie à la hauteur y, tourné vers -z
function poste(scene,z,y){ const leve=pile(scene,0,z,0,2.15), b=box(0.09,0.14,0.07,MAT.fonte); b.position.set(0,y,z-0.06); scene.add(b); chassis(scene,0.05,[-0.17,y,z],[0.17,y,z]); return {P:poulie(scene,0,y,z-0.13),leve}; }
// point de l'épaule du corps détaillé ; k : 1 = côté right, -1 = l'autre
const epaule=(pelvis,up,fwd,k)=>pelvis.clone().addScaledVector(up,0.489).addScaledVector(new THREE.Vector3().crossVectors(up,fwd).normalize(),0.169*k);
const COTES=[["L",-1],["R",1]], BRAS=0.284, AVB=0.333;
// curl : bras fixe (direction ua), avant-bras plié de a dans le plan vertical  ; paumeHaut : 1 = paume vers le haut, 0 = prise marteau, la même tout le long
function curl(S,s,ua,a,dx,paumeHaut){ const E=S.clone().addScaledVector(ua,BRAS), H=E.clone().add(V(dx*s,-AVB*Math.cos(a),AVB*Math.sin(a))), q=paumeHaut*Math.PI/2; return {E,H,pouce:V(0,Math.sin(a),Math.cos(a)).multiplyScalar(Math.cos(q)).add(V(s*Math.sin(q),0,0))}; }
// barre EZ : pos(c, penche) ; les mains se posent à ±0,185 de chaque côté
function barreEZ(scene){ const g=new THREE.Group(), P=[[-0.58,0],[-0.27,0],[-0.10,0.045],[-0.04,0],[0.04,0],[0.10,0.045],[0.27,0],[0.58,0]]; for(let i=1;i<P.length;i++) fixed(g,0.014,V(P[i-1][0],P[i-1][1]-0.0225,0),V(P[i][0],P[i][1]-0.0225,0),MAT.chrome);
  for(const x of [-0.47,-0.435,0.435,0.47]){ const d=disque(g,0.12,0.032); d.position.set(x,-0.0225,0); } scene.add(g); return (c,a)=>{ g.position.copy(c); g.rotation.x=a; }; }
// banc inclinable : articulation en (0,yb,z), dossier relevé de inc degrés vers -z
function bancR(scene,inc,yb,z,assise){ const a=inc*D, u=V(0,Math.sin(a),-Math.cos(a)), n=V(0,Math.cos(a),Math.sin(a)), h=V(0,yb,z), d=appui(coussin(scene,"dossier",0.25,0.80,0.07),h.clone().addScaledVector(u,0.42),n,0,0.07,u); if(assise) appui(coussin(scene,"assise",0.30,0.34,0.07),V(0,yb,z+0.18),V(0,1,0),0,0.07);
  const zr=d.position.z-0.10, q=d.position.clone().addScaledVector(n,-0.06).addScaledVector(u,inc>5?0.12:0.22); chassis(scene,0.06,[0,0.04,z+0.30],[0,0.04,z-0.75]); for(const w of [z+0.30,z-0.75]) chassis(scene,0.06,[-0.24,0.04,w],[0.24,0.04,w]); chassis(scene,0.06,[0,0.04,z+0.12],[0,yb-0.10,z+0.12]); chassis(scene,0.05,[0,yb-0.10,z+0.28],[0,yb-0.10,z-0.04]); chassis(scene,0.05,[0,0.04,q.z],q.toArray()); return {u,n}; }
function smithFrame(scene,zb){ for(const x of [-0.62,0.62]){ chassis(scene,0.07,[x,0.035,zb+0.42],[x,0.035,zb-0.42]); chassis(scene,0.07,[x,0.035,zb-0.17],[x,2.08,zb-0.17],[x,2.08,zb+0.05]); fixed(scene,0.021,V(x,0.05,zb),V(x,2.06,zb),MAT.chrome); }
  chassis(scene,0.07,[-0.62,2.08,zb-0.17],[0.62,2.08,zb-0.17]); chassis(scene,0.06,[-0.62,0.035,zb-0.40],[0.62,0.035,zb-0.40]);
  const bar=rod(scene,0.016,MAT.chrome), car=[cyl(0.038,0.038,0.13,MAT.fonte),cyl(0.038,0.038,0.13,MAT.fonte)]; car.forEach(c=>scene.add(c));
  const plates=[-0.74,-0.785,0.74,0.785].map(x=>{ const p=disque(scene,0.2,0.04); p.userData.x=x; return p; });
  return function(y){ between(bar,V(-0.92,y,zb),V(0.92,y,zb)); car[0].position.set(-0.62,y,zb); car[1].position.set(0.62,y,zb); plates.forEach(p=>p.position.set(p.userData.x,y,zb)); }; }
function tiltVecs(deg){ const a=deg*D; return {up:V(0,Math.cos(a),Math.sin(a)), fwd:V(0,-Math.sin(a),Math.cos(a))}; }
const STAND={pelvis:V(0,0.93,0), up:V(0,1,0), fwd:V(0,0,1)};
const feetStand=(w,z)=>({L:V(-(w||0.14),0.07,z||0),R:V(w||0.14,0.07,z||0)});
const kneeFwd={L:V(-0.15,0,1),R:V(0.15,0,1)};
const toesOut={L:V(-0.15,0,1),R:V(0.15,0,1)};

// =====================================================================
//  EXERCICES (clé = nom exact dans l'appli)
// =====================================================================
const EX={};
// distance entre l'axe du corps et la surface des coussins, mesurée sur le corps détaillé (tools/test_machines.py)
const APP={hackDos:0.116,hackEp:0.555,presseDos:0.118,presseAss:0.14,assis:0.149,assisDos:0.117,ext:0.072,curl:0.087,curlCou:0.095,maintien:0.142,couBuste:0.162,couCuisse:0.095,coupied:0.03,cuisseInt:0.092,cuisseExt:0.097,molEp:0.553,tirCuisse:0.651,pupitre:0.066,cheville:0.09,coude:0.045,genou:0.077};
// épaulière posée sur le dessus de l'épaule : c = centre de sa face d'appui
function poseEp(m,c,fwd,up){ const z=up.clone().negate(); m.quaternion.copy(basisQuat(new THREE.Vector3().crossVectors(fwd,z),fwd,z)); m.position.copy(c).addScaledVector(up,0.03); }


// rowing T : debout sur la plateforme, poitrine sur le coussin ; levier articulé derrière les pieds.
// V.x = écart des mains, V.u = hauteur des mains le long du buste en fin de tirage (0 = épaules), V.inc = angle des poignées (0 = en travers, 90 = dans l'axe), V.pole = direction du coude
function rowingT(G){ return { cam:{target:V(0,0.80,-0.12),dist:3.6,h:2.15,ang:146}, build(scene){
  floor(scene); const man=Man(scene), T=tiltVecs(50), pelvis=V(0,0.97,-0.36); const pad=appui(coussin(scene,"buste",0.26,0.42,0.07),pelvis.clone().addScaledVector(T.up,0.30),T.fwd.clone().negate(),APP.couBuste,0.07), b=pad.position.clone().addScaledVector(T.fwd,0.06);
  for(const k of [-1,1]){ chassis(scene,0.05,[k*0.20,0.04,b.z+0.10],[k*0.20,b.y-0.12,b.z+0.10],[k*0.09,b.y,b.z]); chassis(scene,0.06,[k*0.20,0.04,-1.22],[k*0.20,0.04,0.42]); } for(const z of [-1.22,0.42]) chassis(scene,0.06,[-0.20,0.04,z],[0.20,0.04,z]);
  const fd=V(0,0.26,0.966), fn=V(0,0.966,-0.26), ank=V(0,0.24,-0.62); for(const k of [-1,1]){ const f=box(0.14,0.03,0.30,MAT.fonte); f.position.copy(ank).addScaledVector(fd,0.05).addScaledVector(fn,-0.085).setX(k*0.14); f.quaternion.copy(basisQuat(V(1,0,0),fn,fd)); scene.add(f); chassis(scene,0.05,[k*0.20,0.04,-0.60],[k*0.16,0.12,-0.60]); }
  const P0=V(0,0.12,-1.10); chassis(scene,0.06,[0,0.04,-1.22],[0,0.12,-1.10]); const pv=cyl(0.05,0.05,0.12,MAT.fonte); pv.rotation.z=Math.PI/2; pv.position.copy(P0); scene.add(pv);
  // fin du tirage, puis départ : le levier descend jusqu'à ce que les bras soient tendus
  const S=epaule(pelvis,T.up,T.fwd,1), fin=S.clone().setX(0).addScaledVector(T.up,G.u).addScaledVector(T.fwd,G.f).sub(P0), rho=fin.length(), a1=Math.atan2(fin.y,fin.z), en=a=>V(0,P0.y+rho*Math.sin(a),P0.z+rho*Math.cos(a)); let a0=a1; while(en(a0).setX(G.x).distanceTo(S)<0.565) a0-=0.002;
  const R=0.28, L=Math.sqrt(rho*rho-R*R), dec=Math.atan2(R,L), ci=Math.cos(G.inc*D), si=Math.sin(G.inc*D);
  const lever=tube(scene,0.055), sleeve=rod(scene,0.026,MAT.chrome), br=[tube(scene,0.035),tube(scene,0.035)], co=[tube(scene,0.035),tube(scene,0.035)], gr=[rod(scene,0.018,MAT.chrome),rod(scene,0.018,MAT.chrome)], pl=[0,1].map(()=>disque(scene,0.18,0.04));
  return { man, pose(t){ const a=lerp(a0,a1,t), phi=a-dec, d=V(0,Math.sin(phi),Math.cos(phi)), n=V(0,Math.cos(phi),-Math.sin(phi)), E=P0.clone().addScaledVector(d,L), h={}, pc={};
    between(lever,P0,E.clone().addScaledVector(d,0.06)); between(sleeve,E.clone().addScaledVector(d,0.04),E.clone().addScaledVector(d,0.34)); pl.forEach((p,i)=>{ p.position.copy(E).addScaledVector(d,0.14+i*0.045); p.quaternion.setFromUnitVectors(V(0,1,0),d); });
    COTES.forEach(([k,s],i)=>{ const H=en(a).setX(s*G.x), ax=V(-s*ci,0,0).addScaledVector(d,si); h[k]=H; pc[k]=ax; const ext=H.clone().addScaledVector(ax,-0.09), bas=ext.clone().addScaledVector(n,-0.20); between(gr[i],ext,H.clone().addScaledVector(ax,0.09)); between(br[i],E,bas); between(co[i],bas,ext); });
    const po=s=>T.up.clone().multiplyScalar(G.pole[1]).addScaledVector(T.fwd,-G.pole[2]).add(V(s*G.pole[0],0,0));
    man.set({pelvis, up:T.up, fwd:T.fwd, hand:h, pouce:pc, foot:{L:ank.clone().setX(-0.14),R:ank.clone().setX(0.14)}, elbowPole:{L:po(-1),R:po(1)}, kneePole:kneeFwd, footDir:{L:fd.clone().setX(-0.08),R:fd.clone().setX(0.08)}}); }};
}}; }
EX["Rowing T poitrine appuyée coudes ouverts"]=rowingT({x:0.35,u:-0.02,f:0.17,inc:0,pole:[1,0.05,0.5]});
EX["Rowing T poitrine appuyée coudes à 45°"]=rowingT({x:0.285,u:-0.21,f:0.17,inc:50,pole:[0.62,-0.7,0.8]});
EX["Développé couché Smith"]={ cam:{target:V(0,0.7,0),dist:3.3,h:1.5,ang:55}, build(scene){
  floor(scene); const man=Man(scene); const hinge=V(0,0.44,0.40); bench(scene,0,hinge); const F=benchFrame(0,hinge);
  const zb=F.pelvis.z-0.42; const setBar=smithFrame(scene,zb);
  return { man, pose(t){ const y=lerp(1.10,0.775,t); setBar(y);
    man.set({pelvis:F.pelvis, up:F.up, fwd:F.fwd, hand:{L:V(-0.37,y,zb),R:V(0.37,y,zb)}, foot:{L:V(-0.26,0.07,F.pelvis.z+0.50),R:V(0.26,0.07,F.pelvis.z+0.50)},
      elbowPole:{L:V(-1,-0.9,0.25),R:V(1,-0.9,0.25)}, kneePole:{L:V(-0.2,1,0.2),R:V(0.2,1,0.2)}, footDir:toesOut}); }};
}};

EX["Développé incliné Smith"]={ cam:{target:V(0,0.85,0),dist:3.4,h:1.55,ang:55}, build(scene){
  floor(scene); const man=Man(scene); const inc=35, hinge=V(0,0.44,0.35); bench(scene,inc,hinge); const F=benchFrame(inc,hinge);
  const upper=F.pelvis.clone().addScaledVector(F.up,0.33).addScaledVector(F.fwd,0.14); const zb=upper.z; const setBar=smithFrame(scene,zb);
  const S=F.pelvis.clone().addScaledVector(F.up,0.5); const yb=upper.y+0.03, yt=S.y+Math.sqrt(0.585*0.585-Math.pow(zb-S.z,2)-0.17*0.17);
  return { man, pose(t){ const y=lerp(yt,yb,t); setBar(y);
    man.set({pelvis:F.pelvis, up:F.up, fwd:F.fwd, hand:{L:V(-0.37,y,zb),R:V(0.37,y,zb)}, foot:{L:V(-0.26,0.07,F.pelvis.z+0.50),R:V(0.26,0.07,F.pelvis.z+0.50)},
      elbowPole:{L:V(-1,-0.8,0.5),R:V(1,-0.8,0.5)}, kneePole:{L:V(-0.2,1,0.2),R:V(0.2,1,0.2)}, footDir:toesOut}); }};
}};

EX["Développé incliné haltères"]={ cam:{target:V(0,0.95,0),dist:3.1,h:1.45,ang:62}, build(scene){
  floor(scene); const man=Man(scene); const inc=35, hinge=V(0,0.44,0.25); bench(scene,inc,hinge); const F=benchFrame(inc,hinge);
  const C=F.pelvis.clone().addScaledVector(F.up,0.5), dbs=[dumbbell(scene),dumbbell(scene)];
  return { man, pose(t){ const h={};
    for(const [k,s] of [['L',-1],['R',1]]){ const S=C.clone().add(V(0.2*s,0,0));
      // départ : haltères au niveau du haut des pectoraux ; arrivée : bras verticaux au-dessus des épaules (trajet vers le plafond, pas dans l'axe du banc)
      const A=S.clone().add(V(0.14*s,0,0)).addScaledVector(F.fwd,0.13).addScaledVector(F.up,-0.10), B=S.clone().add(V(-0.07*s,0.565,0.03));
      const e=ease(t); h[k]=A.clone().lerp(B,e); h[k].x=lerp(A.x,B.x,Math.min(1,e*1.15)); }
    placeDB(dbs[0],h.L,V(1,0,0)); placeDB(dbs[1],h.R,V(1,0,0));
    man.set({pelvis:F.pelvis, up:F.up, fwd:F.fwd, hand:h, foot:{L:V(-0.26,0.07,F.pelvis.z+0.50),R:V(0.26,0.07,F.pelvis.z+0.50)},
      elbowPole:{L:V(-1,0,0).addScaledVector(F.fwd,-1.0).addScaledVector(F.up,-0.3),R:V(1,0,0).addScaledVector(F.fwd,-1.0).addScaledVector(F.up,-0.3)},
      kneePole:{L:V(-0.2,1,0.2),R:V(0.2,1,0.2)}, footDir:toesOut}); }};
}};

// Dips : épaules qui passent devant les mains en bas, coudes vers l'arrière, buste penché ~25°, genoux fléchis pieds derrière

EX["Écartés poulie haute vers basse"]={ cam:{target:V(0,1.1,0),dist:3.6,h:1.45,ang:28}, build(scene){
  floor(scene); const man=Man(scene); const pL=tower(scene,-1.0,-0.25,1.95,-0.15), pR=tower(scene,1.0,-0.25,1.95,0.15);
  fixed(scene,0.035,V(-1,2.15,-0.25),V(1,2.15,-0.25)); const c=[cable(scene),cable(scene)], hd=[rod(scene,0.02,MAT.dark),rod(scene,0.02,MAT.dark)];
  const T=tiltVecs(10), pelvis=V(0,0.92,0.05);
  return { man, pose(t){ const C=pelvis.clone().addScaledVector(T.up,0.5); const h={};
    for(const [k,s,i] of [['L',-1,0],['R',1,1]]){ const S=C.clone().add(V(0.2*s,0,0)); const d=slerpDir(V(s*0.97,0.05,0.2),V(-s*0.28,-0.62,0.73),t); h[k]=S.clone().addScaledVector(d,0.56);
      between(c[i],i?pR:pL,h[k]); between(hd[i],h[k].clone().add(V(0,-0.05,0)),h[k].clone().add(V(0,0.05,0))); }
    man.set({pelvis, up:T.up, fwd:T.fwd, hand:h, foot:{L:V(-0.15,0.07,0.15),R:V(0.15,0.07,-0.15)},
      elbowPole:{L:V(-0.4,0.4,-1),R:V(0.4,0.4,-1)}, kneePole:kneeFwd, footDir:toesOut}); }};
}};

EX["Écartés poulie basse vers haute"]={ cam:{target:V(0,1.0,0),dist:3.6,h:1.3,ang:28}, build(scene){
  floor(scene); const man=Man(scene); const pL=tower(scene,-1.0,-0.25,0.15,-0.15), pR=tower(scene,1.0,-0.25,0.15,0.15);
  fixed(scene,0.035,V(-1,2.15,-0.25),V(1,2.15,-0.25)); const c=[cable(scene),cable(scene)], hd=[rod(scene,0.02,MAT.dark),rod(scene,0.02,MAT.dark)];
  const T=tiltVecs(4), pelvis=V(0,0.92,0.08);
  return { man, pose(t){ const C=pelvis.clone().addScaledVector(T.up,0.5); const h={};
    for(const [k,s,i] of [['L',-1,0],['R',1,1]]){ const S=C.clone().add(V(0.2*s,0,0)); const d=slerpDir(V(s*0.55,-0.83,0.12),V(-s*0.22,-0.05,0.97),t); h[k]=S.clone().addScaledVector(d,0.56);
      between(c[i],i?pR:pL,h[k]); between(hd[i],h[k].clone().add(V(0,-0.05,0)),h[k].clone().add(V(0,0.05,0))); }
    man.set({pelvis, up:T.up, fwd:T.fwd, hand:h, foot:{L:V(-0.15,0.07,0.12),R:V(0.15,0.07,-0.12)},
      elbowPole:{L:V(-1,-0.6,-0.4),R:V(1,-0.6,-0.4)}, kneePole:kneeFwd, footDir:toesOut}); }};
}};

EX["Élévations latérales poulie"]={ cam:{target:V(-0.05,1.0,0),dist:3.4,h:1.25,ang:20}, build(scene){
  floor(scene); const man=Man(scene); const P=tower(scene,-0.7,0.0,0.16,-0.2); const pul=V(-0.62,0.16,0.34); fixed(scene,0.02,V(-0.7,0.16,0),pul);
  const c=cable(scene), hd=rod(scene,0.02,MAT.dark);
  return { man, pose(t){ const S=V(0.2,1.43,0), al=lerp(-14,84,t)*D, r=0.575, sc=20*D;
    const hand=V(S.x+r*Math.sin(al)*Math.cos(sc), S.y-r*Math.cos(al), S.z+0.16+r*Math.abs(Math.sin(al))*Math.sin(sc));
    between(c,pul,hand); between(hd,hand.clone().add(V(0,-0.05,0)),hand.clone().add(V(0,0.05,0)));
    man.set({...STAND, hand:{L:V(-0.24,0.98,0.06),R:hand}, foot:feetStand(0.14), elbowPole:{L:V(-1,0,-0.3),R:V(0.6,0.4,-0.6)}, kneePole:kneeFwd, footDir:toesOut}); }};
}};

EX["Élévations latérales haltères"]={ cam:{target:V(0,1.0,0),dist:3.2,h:1.25,ang:15}, build(scene){
  floor(scene); const man=Man(scene); const dbs=[dumbbell(scene),dumbbell(scene)];
  return { man, pose(t){ const h={}; let i=0;
    for(const [k,s] of [['L',-1],['R',1]]){ const S=V(0.2*s,1.43,0), al=lerp(8,84,t)*D, r=0.575, sc=20*D;
      h[k]=V(S.x+s*r*Math.sin(al)*Math.cos(sc), S.y-r*Math.cos(al), S.z+0.06+r*Math.sin(al)*Math.sin(sc)); placeDB(dbs[i++],h[k],V(0,0,1)); }
    man.set({...STAND, hand:h, foot:feetStand(0.14), elbowPole:{L:V(-0.6,0.4,-0.6),R:V(0.6,0.4,-0.6)}, kneePole:kneeFwd, footDir:toesOut}); }};
}};

EX["Extension triceps overhead poulie"]={ cam:{target:V(0,1.05,-0.2),dist:3.4,h:1.3,ang:70}, build(scene){
  floor(scene); const man=Man(scene); const P=tower(scene,0,-0.95,1.95,0); const c=cable(scene), r1=rod(scene,0.012,MAT.rope), r2=rod(scene,0.012,MAT.rope);
  const T=tiltVecs(45), pelvis=V(0,0.86,-0.05);
  return { man, pose(t){
    const right=new THREE.Vector3().crossVectors(T.up,T.fwd).normalize(); const C=pelvis.clone().addScaledVector(T.up,0.5); const h={}, el={};
    const ext=lerp(135,5,t)*D;
    for(const [k,s] of [['L',-1],['R',1]]){ const S=C.clone().addScaledVector(right,0.2*s);
      const E=C.clone().addScaledVector(right,0.10*s).addScaledVector(T.up,0.27).addScaledVector(T.fwd,0.10); el[k]=E;
      const u=new THREE.Vector3().subVectors(E,S).normalize(); const back=T.fwd.clone().negate();
      h[k]=E.clone().addScaledVector(u,0.30*Math.cos(ext)).addScaledVector(back,0.30*Math.sin(ext)).addScaledVector(right,-0.04*s); }
    const knot=h.L.clone().add(h.R).multiplyScalar(0.5).addScaledVector(T.up,-0.10).addScaledVector(T.fwd,-0.03);
    between(c,P,knot); between(r1,knot,h.L); between(r2,knot,h.R);
    man.set({pelvis, up:T.up, fwd:T.fwd, hand:h, elbow:el, foot:{L:V(-0.13,0.07,0.38),R:V(0.13,0.10,-0.45)},
      elbowPole:{L:V(0,0,1),R:V(0,0,1)}, kneePole:{L:V(-0.1,0,1),R:V(0.1,-0.3,1)}, footDir:{L:V(-0.1,0,1),R:V(0.1,-0.5,1)}}); }};
}};

EX["Pushdown corde"]={ cam:{target:V(0,1.1,0.1),dist:3.3,h:1.35,ang:60}, build(scene){
  floor(scene); const man=Man(scene); const P=tower(scene,0,0.62,2.0,0); const c=cable(scene), r1=rod(scene,0.012,MAT.rope), r2=rod(scene,0.012,MAT.rope);
  const T=tiltVecs(12), pelvis=V(0,0.91,0.0);
  return { man, pose(t){ const right=new THREE.Vector3().crossVectors(T.up,T.fwd).normalize(); const C=pelvis.clone().addScaledVector(T.up,0.5); const h={}, el={};
    const ang=lerp(-10,88,t)*D; // 0 = avant-bras horizontal vers l'avant, 90 = vertical vers le bas
    for(const [k,s] of [['L',-1],['R',1]]){ const E=C.clone().addScaledVector(right,0.19*s).add(V(0,-0.28,0)).addScaledVector(T.fwd,0.03); el[k]=E;
      const spread=lerp(0.06,0.14,t); h[k]=E.clone().add(V(0,-0.30*Math.sin(ang),0)).add(new THREE.Vector3(T.fwd.x,0,T.fwd.z).normalize().multiplyScalar(0.30*Math.cos(ang))).addScaledVector(right,(spread-0.19)*s); }
    const knot=h.L.clone().add(h.R).multiplyScalar(0.5).add(V(0,0.12,0.02)); between(c,P,knot); between(r1,knot,h.L); between(r2,knot,h.R);
    man.set({pelvis, up:T.up, fwd:T.fwd, hand:h, elbow:el, foot:feetStand(0.15), elbowPole:{L:V(0,0,-1),R:V(0,0,-1)}, kneePole:kneeFwd, footDir:toesOut}); }};
}};

EX["Pushdown unilatéral prise supination"]={ cam:{target:V(0,1.1,0.1),dist:3.3,h:1.35,ang:60}, build(scene){
  floor(scene); const man=Man(scene); const P=tower(scene,0.15,0.62,2.0,0); const c=cable(scene), hd=rod(scene,0.02,MAT.dark);
  const pelvis=V(0,0.93,0.0);
  return { man, pose(t){ const ang=lerp(0,88,t)*D; const E=V(0.19,1.15,0.03);
    const H=E.clone().add(V(0,-0.30*Math.sin(ang),0.30*Math.cos(ang)));
    between(c,P,H.clone().add(V(0,0.03,0))); between(hd,H.clone().add(V(-0.05,0,0)),H.clone().add(V(0.05,0,0)));
    man.set({...STAND, hand:{L:V(-0.24,0.98,0.06),R:H}, elbow:{R:E}, foot:feetStand(0.15), elbowPole:{L:V(-1,0,-0.3),R:V(0,0,-1)}, kneePole:kneeFwd, footDir:toesOut}); }};
}};

EX["Pushdown unilatéral prise neutre"]={ cam:{target:V(0,1.1,0.1),dist:3.3,h:1.35,ang:60}, build(scene){
  floor(scene); const man=Man(scene); const P=tower(scene,0.15,0.62,2.0,0); const c=cable(scene), hd=rod(scene,0.02,MAT.dark);
  return { man, pose(t){ const ang=lerp(0,88,t)*D; const E=V(0.19,1.15,0.03);
    const H=E.clone().add(V(0,-0.30*Math.sin(ang),0.30*Math.cos(ang)));
    const ax=V(0,Math.cos(ang),Math.sin(ang)); // prise marteau : la poignée suit l'axe du pouce
    between(c,P,H.clone().addScaledVector(ax,0.07)); between(hd,H.clone().addScaledVector(ax,-0.055),H.clone().addScaledVector(ax,0.055));
    man.set({...STAND, hand:{L:V(-0.24,0.98,0.06),R:H}, elbow:{R:E}, foot:feetStand(0.15), elbowPole:{L:V(-1,0,-0.3),R:V(0,0,-1)}, kneePole:kneeFwd, footDir:toesOut}); }};
}};

EX["Extension triceps overhead unilatérale poulie"]={ cam:{target:V(0,1.05,-0.2),dist:3.4,h:1.3,ang:70}, build(scene){
  floor(scene); const man=Man(scene); const P=tower(scene,0.18,-0.95,1.95,0); const c=cable(scene), hd=rod(scene,0.02,MAT.dark);
  const T=tiltVecs(45), pelvis=V(0,0.86,-0.05);
  return { man, pose(t){
    const right=new THREE.Vector3().crossVectors(T.up,T.fwd).normalize(); const C=pelvis.clone().addScaledVector(T.up,0.5);
    const ext=lerp(135,5,t)*D, S=C.clone().addScaledVector(right,0.2);
    const E=C.clone().addScaledVector(right,0.12).addScaledVector(T.up,0.27).addScaledVector(T.fwd,0.10);
    const u=new THREE.Vector3().subVectors(E,S).normalize(), back=T.fwd.clone().negate();
    const H=E.clone().addScaledVector(u,0.30*Math.cos(ext)).addScaledVector(back,0.30*Math.sin(ext));
    const fd=H.clone().sub(E).normalize(), ax=new THREE.Vector3().crossVectors(fd,right).normalize(); // prise neutre
    const tip=H.clone().addScaledVector(fd,0.05); between(c,P,tip); between(hd,H.clone().addScaledVector(ax,-0.055),H.clone().addScaledVector(ax,0.055)); // câble accroché au bout du poing
    const HL=C.clone().addScaledVector(right,-0.24).addScaledVector(T.up,-0.38).addScaledVector(T.fwd,0.12); // main libre posée sur la cuisse avant
    man.set({pelvis, up:T.up, fwd:T.fwd, hand:{L:HL,R:H}, elbow:{R:E}, foot:{L:V(-0.13,0.07,0.38),R:V(0.13,0.10,-0.45)},
      elbowPole:{L:V(-1,0,-0.3),R:V(0,0,1)}, kneePole:{L:V(-0.1,0,1),R:V(0.1,-0.3,1)}, footDir:{L:V(-0.1,0,1),R:V(0.1,-0.5,1)}}); }};
}};

EX["Chest press"]={ cam:{target:V(0,1.05,0.15),dist:3.5,h:1.4,ang:62}, build(scene){
  floor(scene); const man=Man(scene);
  const seat=box(0.38,0.07,0.38,MAT.pad); seat.position.set(0,0.47,0.05); scene.add(seat); fixed(scene,0.035,V(0,0.44,0.05),V(0,0,0.05));
  const back=box(0.38,0.8,0.07,MAT.pad); back.position.set(0,0.96,-0.19); back.rotation.x=-6*D; scene.add(back);
  fixed(scene,0.04,V(0,0,-0.34),V(0,1.9,-0.34)); fixed(scene,0.035,V(-0.5,1.9,-0.34),V(0.5,1.9,-0.34));
  for(const x of [-0.5,0.5]) fixed(scene,0.035,V(x,1.9,-0.34),V(x,1.62,-0.34));
  const arms=[rod(scene,0.026,MAT.steel),rod(scene,0.026,MAT.steel)], hdl=[rod(scene,0.022,MAT.dark),rod(scene,0.022,MAT.dark)];
  const T=tiltVecs(-6), pelvis=V(0,0.6,0.0);
  return { man, pose(t){ const h={}; let i=0; const e=t<=0?0:t>=1?1:t*t*(3-2*t);
    for(const [k,s] of [['L',-1],['R',1]]){ h[k]=V(s*lerp(0.27,0.2,e),lerp(1.17,1.2,e),lerp(0.2,0.62,e));
      between(arms[i],V(s*0.5,1.62,-0.34),h[k].clone().add(V(s*0.05,0.08,-0.02)));
      between(hdl[i],h[k].clone().add(V(0,-0.075,0)),h[k].clone().add(V(0,0.075,0))); i++; }
    man.set({pelvis, up:T.up, fwd:T.fwd, hand:h, foot:{L:V(-0.18,0.07,0.45),R:V(0.18,0.07,0.45)}, elbowPole:{L:V(-1,-0.6,-0.4),R:V(1,-0.6,-0.4)}, kneePole:kneeFwd, footDir:toesOut}); }};
}};

EX["Développé épaules machine"]={ cam:{target:V(0,1.15,0),dist:3.4,h:1.4,ang:50}, build(scene){
  floor(scene); const man=Man(scene);
  const seat=box(0.36,0.07,0.36,MAT.pad); seat.position.set(0,0.47,0.05); scene.add(seat); fixed(scene,0.035,V(0,0.44,0.05),V(0,0,0.05));
  const back=box(0.36,0.75,0.07,MAT.pad); back.position.set(0,0.95,-0.17); back.rotation.x=-8*D; scene.add(back);
  for(const x of [-0.42,0.42]) fixed(scene,0.035,V(x,0,-0.32),V(x,2.0,-0.32)); fixed(scene,0.035,V(-0.42,2.0,-0.32),V(0.42,2.0,-0.32));
  const arms=[rod(scene,0.025,MAT.steel),rod(scene,0.025,MAT.steel)], hdl=[rod(scene,0.022,MAT.dark),rod(scene,0.022,MAT.dark)], car=[box(0.07,0.1,0.07,MAT.steel),box(0.07,0.1,0.07,MAT.steel)]; car.forEach(c=>scene.add(c));
  const T=tiltVecs(-8), pelvis=V(0,0.60,0.0);
  return { man, pose(t){ const C=pelvis.clone().addScaledVector(T.up,0.5); const h={}; let i=0;
    for(const [k,s] of [['L',-1],['R',1]]){ h[k]=C.clone().add(V(s*lerp(0.34,0.24,t),lerp(0.02,0.55,t),lerp(0.14,0.06,t)));
      car[i].position.set(0.42*s,h[k].y,-0.32); between(arms[i],V(0.42*s,h[k].y,-0.32),h[k].clone().add(V(0.06*s,0,-0.02))); between(hdl[i],h[k].clone().add(V(0,0,-0.07)),h[k].clone().add(V(0,0,0.07))); i++; }
    man.set({pelvis, up:T.up, fwd:T.fwd, hand:h, foot:{L:V(-0.18,0.07,0.45),R:V(0.18,0.07,0.45)}, elbowPole:{L:V(-1,-1,0.35),R:V(1,-1,0.35)}, kneePole:kneeFwd, footDir:toesOut}); }};
}};

EX["Squat barre"]={ cam:{target:V(0,0.85,0),dist:3.4,h:1.25,ang:58}, build(scene){
  floor(scene); const man=Man(scene); const bar=rod(scene,0.016,MAT.steel); const plates=[];
  for(const x of [-0.86,-0.91,0.86,0.91]){ const p=disque(scene,0.225,0.045); p.userData.x=x; plates.push(p); }
  return { man, pose(t){ const tilt=lerp(8,42,t), T=tiltVecs(tilt), a=tilt*D;
    const pelvis=V(0,lerp(0.95,0.50,t),0.03-0.5*Math.sin(a)+0.08*Math.cos(a)); const barC=pelvis.clone().addScaledVector(T.up,0.53).addScaledVector(T.fwd,-0.09);
    between(bar,barC.clone().add(V(-1.05,0,0)),barC.clone().add(V(1.05,0,0))); plates.forEach(p=>p.position.set(p.userData.x,barC.y,barC.z));
    man.set({pelvis, up:T.up, fwd:T.fwd, hand:{L:barC.clone().add(V(-0.43,0,0)),R:barC.clone().add(V(0.43,0,0))}, foot:{L:V(-0.17,0.07,0),R:V(0.17,0.07,0)},
      elbowPole:{L:V(-1.2,-1,-0.35),R:V(1.2,-1,-0.35)}, kneePole:{L:V(-0.35,0,1),R:V(0.35,0,1)}, footDir:{L:V(-0.27,0,1),R:V(0.27,0,1)}}); }};
}};

function tirageVertical(scene){ floor(scene); const man=Man(scene), pelvis=V(0,0.585,-0.05), ys=pelvis.y-APP.assis-0.09, yr=APP.tirCuisse; appui(coussin(scene,"assise",0.38,0.28,0.07),V(0,pelvis.y,-0.07),V(0,1,0),APP.assis,0.07);
  const leve=pile(scene,0,0.86,0,2.25); chassis(scene,0.06,[0,0.04,-0.28],[0,0.04,0.86]); chassis(scene,0.06,[-0.26,0.04,-0.28],[0.26,0.04,-0.28]); chassis(scene,0.07,[0,0.04,-0.03],[0,ys,-0.03]); chassis(scene,0.06,[0,2.25,0.86],[0,2.25,0.06]); const P=poulie(scene,0,2.18,0.08);
  const tp=boudin(scene,"maintien",0.055,0.42); tp.position.set(0,yr,0.22); chassis(scene,0.05,[0,0.04,0.62],[0,yr+0.06,0.62],[0,yr+0.06,0.30],[0,yr,0.22]);
  return {man,pelvis,P,leve,c:cable(scene),bas:{foot:{L:V(-0.14,0.07,0.40),R:V(0.14,0.07,0.40)}, kneePole:{L:V(-0.1,0.3,1),R:V(0.1,0.3,1)}, footDir:toesOut}}; }
EX["Tirage vertical prise neutre serrée"]={ cam:{target:V(0,1.15,0.15),dist:3.9,h:1.6,ang:132}, build(scene){
  const M=tirageVertical(scene), g=[0,1].map(()=>rod(scene,0.016,MAT.chrome)), v=[0,1].map(()=>rod(scene,0.011,MAT.chrome));
  return { man:M.man, pose(t){ const T=tiltVecs(lerp(-5,-17,t)), hc=V(0,lerp(1.63,1.02,t),lerp(0.05,0.07,t)), top=hc.clone().add(V(0,0.13,0)), h={}, pc={}; between(M.c,M.P,top); M.leve(0.05+0.6*t);
    COTES.forEach(([k,s],i)=>{ h[k]=hc.clone().setX(s*0.065); pc[k]=V(0,0,-1); between(g[i],h[k].clone().add(V(0,0,-0.075)),h[k].clone().add(V(0,0,0.075))); between(v[i],h[k].clone().add(V(0,0,0.07)),top); });
    M.man.set({pelvis:M.pelvis, up:T.up, fwd:T.fwd, tete:0.3, hand:h, pouce:pc, ...M.bas, elbowPole:{L:V(-0.45,-1,0.1),R:V(0.45,-1,0.1)}}); }};
}};
// =====================================================================
//  Lot 2 : alternatives Push, Pull, Legs, abdos
// =====================================================================
function barbell(scene,len,pr,n){ const bar=rod(scene,0.016,MAT.steel); const pl=[];
  for(let i=0;i<(n||1);i++) for(const s of [-1,1]){ const p=cyl(pr,pr,0.04,MAT.dark); p.userData.o=s*(len/2-0.15-i*0.045); scene.add(p); pl.push(p); }
  return function(c,axis){ axis=(axis||V(1,0,0)).clone().normalize(); between(bar,c.clone().addScaledVector(axis,-len/2),c.clone().addScaledVector(axis,len/2));
    pl.forEach(p=>{ p.position.copy(c).addScaledVector(axis,p.userData.o); p.quaternion.setFromUnitVectors(V(0,1,0),axis); }); }; }
function frameOf(up,fwd){ const r=new THREE.Vector3().crossVectors(up,fwd).normalize(); return r; }
function seatBox(scene,y,z,w){ const s=box(w||0.38,0.07,0.38,MAT.pad); s.position.set(0,y,z); scene.add(s); fixed(scene,0.035,V(0,y-0.03,z),V(0,0,z)); return s; }
function backPad(scene,center,angDeg,h){ const b=box(0.36,h||0.7,0.07,MAT.pad); b.position.copy(center); b.rotation.x=-angDeg*D; scene.add(b); return b; }
const ARMS_SIDE={L:V(-0.25,0.86,0.02),R:V(0.25,0.86,0.02)};
const legsSeated=(pz)=>({L:V(-0.18,0.07,pz),R:V(0.18,0.07,pz)});

// ---------- PUSH : alternatives ----------
EX["Développé couché haltères"]={ cam:{target:V(0,0.7,0),dist:3.0,h:1.45,ang:50}, build(scene){
  floor(scene); const man=Man(scene); const hinge=V(0,0.44,0.40); bench(scene,0,hinge); const F=benchFrame(0,hinge);
  const C=F.pelvis.clone().addScaledVector(F.up,0.5), dbs=[dumbbell(scene),dumbbell(scene)];
  return { man, pose(t){ const h={};
    for(const [k,s] of [['L',-1],['R',1]]) h[k]=C.clone().add(V(s*lerp(0.33,0.12,t),0,0)).addScaledVector(F.fwd,lerp(0.15,0.575,t)).addScaledVector(F.up,lerp(-0.12,-0.06,t));
    placeDB(dbs[0],h.L,V(1,0,0)); placeDB(dbs[1],h.R,V(1,0,0));
    man.set({pelvis:F.pelvis, up:F.up, fwd:F.fwd, hand:h, foot:{L:V(-0.26,0.07,F.pelvis.z+0.50),R:V(0.26,0.07,F.pelvis.z+0.50)},
      elbowPole:{L:V(-1,-1,0.2),R:V(1,-1,0.2)}, kneePole:{L:V(-0.2,1,0.2),R:V(0.2,1,0.2)}, footDir:toesOut}); }};
}};

EX["Développé incliné machine"]={ cam:{target:V(0,1.05,0.1),dist:3.4,h:1.5,ang:55}, build(scene){
  floor(scene); const man=Man(scene); seatBox(scene,0.47,0.02); const T=tiltVecs(-28), pelvis=V(0,0.60,-0.02);
  backPad(scene,pelvis.clone().addScaledVector(T.up,0.4).addScaledVector(T.fwd,-0.17),28,0.75);
  for(const x of [-0.45,0.45]){ fixed(scene,0.04,V(x,0,-0.45),V(x,1.95,-0.45)); }
  const piv={L:V(-0.45,1.85,-0.45),R:V(0.45,1.85,-0.45)}; const arms=[rod(scene,0.03,MAT.steel),rod(scene,0.03,MAT.steel)], gr=[rod(scene,0.022,MAT.dark),rod(scene,0.022,MAT.dark)];
  return { man, pose(t){ const right=frameOf(T.up,T.fwd), C=pelvis.clone().addScaledVector(T.up,0.5); const h={}; let i=0;
    for(const [k,s] of [['L',-1],['R',1]]){ h[k]=C.clone().addScaledVector(right,s*lerp(0.33,0.17,t)).addScaledVector(T.fwd,lerp(0.14,0.50,t)).addScaledVector(T.up,lerp(-0.10,0.26,t));
      between(arms[i],piv[k],h[k].clone().add(V(0.07*s,0,0))); between(gr[i],h[k].clone().add(V(-0.06,0,0)),h[k].clone().add(V(0.06,0,0))); i++; }
    man.set({pelvis, up:T.up, fwd:T.fwd, hand:h, foot:legsSeated(0.48), elbowPole:{L:V(-1,-1,0),R:V(1,-1,0)}, kneePole:kneeFwd, footDir:toesOut}); }};
}};

EX["Pec deck"]={ cam:{target:V(0,1.1,0.05),dist:3.4,h:1.5,ang:30}, build(scene){
  floor(scene); const man=Man(scene); seatBox(scene,0.50,0.0); const T=tiltVecs(-4), pelvis=V(0,0.63,-0.02);
  backPad(scene,pelvis.clone().addScaledVector(T.up,0.42).add(V(0,0,-0.17)),4,0.8); fixed(scene,0.04,V(0,0,-0.30),V(0,2.0,-0.30)); fixed(scene,0.035,V(-0.3,2.0,-0.30),V(0.3,2.0,-0.30));
  const arms=[rod(scene,0.03,MAT.steel),rod(scene,0.03,MAT.steel)], hd=[rod(scene,0.022,MAT.dark),rod(scene,0.022,MAT.dark)];
  return { man, pose(t){ const C=pelvis.clone().addScaledVector(T.up,0.5); const h={}; let i=0;
    for(const [k,s] of [['L',-1],['R',1]]){ const S=C.clone().add(V(0.2*s,0,0)); const d=slerpDir(V(s*0.98,-0.05,0.15),V(-s*0.2,-0.05,0.98),t); h[k]=S.clone().addScaledVector(d,0.56);
      const piv=V(0.25*s,2.0,-0.30); between(arms[i],piv,h[k].clone().add(V(0,0.12,0))); between(hd[i],h[k].clone().add(V(0,-0.07,0)),h[k].clone().add(V(0,0.12,0))); i++; }
    man.set({pelvis, up:T.up, fwd:T.fwd, hand:h, foot:legsSeated(0.45), elbowPole:{L:V(-0.4,-0.3,-1),R:V(0.4,-0.3,-1)}, kneePole:kneeFwd, footDir:toesOut}); }};
}};

EX["Écartés haltères banc incliné"]={ cam:{target:V(0,0.8,0),dist:3.1,h:1.5,ang:40}, build(scene){
  floor(scene); const man=Man(scene); const inc=30, hinge=V(0,0.44,0.25); bench(scene,inc,hinge); const F=benchFrame(inc,hinge);
  const C=F.pelvis.clone().addScaledVector(F.up,0.5), right=frameOf(F.up,F.fwd), dbs=[dumbbell(scene),dumbbell(scene)];
  return { man, pose(t){ const h={}; let i=0;
    for(const [k,s] of [['L',-1],['R',1]]){ const S=C.clone().addScaledVector(right,0.2*s);
      const a=right.clone().multiplyScalar(s*0.96).addScaledVector(F.fwd,0.08).addScaledVector(F.up,-0.22), b=right.clone().multiplyScalar(-s*0.16).addScaledVector(F.fwd,0.99);
      h[k]=S.clone().addScaledVector(slerpDir(a,b,t),0.55); placeDB(dbs[i++],h[k],F.up); }
    man.set({pelvis:F.pelvis, up:F.up, fwd:F.fwd, hand:h, foot:{L:V(-0.26,0.07,F.pelvis.z+0.50),R:V(0.26,0.07,F.pelvis.z+0.50)},
      elbowPole:{L:right.clone().negate().addScaledVector(F.fwd,-0.6),R:right.clone().addScaledVector(F.fwd,-0.6)}, kneePole:{L:V(-0.2,1,0.2),R:V(0.2,1,0.2)}, footDir:toesOut}); }};
}};

EX["Développé épaules haltères assis"]={ cam:{target:V(0,1.15,0),dist:3.2,h:1.45,ang:35}, build(scene){
  floor(scene); const man=Man(scene); const inc=82, hinge=V(0,0.44,0.15); bench(scene,inc,hinge); const F=benchFrame(inc,hinge);
  const C=F.pelvis.clone().addScaledVector(F.up,0.5), dbs=[dumbbell(scene),dumbbell(scene)];
  return { man, pose(t){ const h={}; let i=0;
    for(const [k,s] of [['L',-1],['R',1]]){ h[k]=C.clone().add(V(s*lerp(0.36,0.13,t),0,0)).addScaledVector(F.up,lerp(0.06,0.56,t)).addScaledVector(F.fwd,lerp(0.10,0.04,t)); placeDB(dbs[i++],h[k],V(1,0,0)); }
    man.set({pelvis:F.pelvis, up:F.up, fwd:F.fwd, hand:h, foot:legsSeated(F.pelvis.z+0.48), elbowPole:{L:V(-1,-1,0.15),R:V(1,-1,0.15)}, kneePole:kneeFwd, footDir:toesOut}); }};
}};

EX["Élévations latérales machine"]={ cam:{target:V(0,1.1,0),dist:3.3,h:1.5,ang:155}, build(scene){
  floor(scene); const man=Man(scene); seatBox(scene,0.50,0.02); const pelvis=V(0,0.63,0), up=V(0,1,0), fwd=V(0,0,1);
  const chestPad=box(0.32,0.45,0.07,MAT.pad); chestPad.position.set(0,1.05,0.22); scene.add(chestPad); fixed(scene,0.035,V(0,0.83,0.27),V(0,0,0.27));
  const pads=[cyl(0.05,0.05,0.16,MAT.pad),cyl(0.05,0.05,0.16,MAT.pad)]; pads.forEach(p=>scene.add(p)); const lev=[rod(scene,0.025,MAT.steel),rod(scene,0.025,MAT.steel)];
  return { man, pose(t){ const h={}, el={}; let i=0; const C=V(0,1.13,0);
    for(const [k,s] of [['L',-1],['R',1]]){ const S=C.clone().add(V(0.2*s,0,0)); const ab=lerp(10,85,t)*D;
      el[k]=S.clone().add(V(s*0.29*Math.sin(ab),-0.29*Math.cos(ab),0.04)); h[k]=el[k].clone().add(V(0,0,0.28)).add(V(-0.05*s,0.02,0));
      const pd=el[k].clone().add(V(0.06*s,0.05*Math.sin(ab),0)).addScaledVector(S.clone().sub(el[k]).normalize(),-0.02); pads[i].position.copy(el[k].clone().add(V(s*0.06*Math.cos(ab),0.06*Math.sin(ab),-0.02)));
      pads[i].quaternion.setFromUnitVectors(V(0,1,0),S.clone().sub(el[k]).normalize()); between(lev[i],S.clone().add(V(0,0,-0.12)),pads[i].position.clone().add(V(0,0,-0.06))); i++; }
    man.set({pelvis, up, fwd, hand:h, elbow:el, foot:legsSeated(0.45), elbowPole:{L:V(-1,0,0),R:V(1,0,0)}, kneePole:kneeFwd, footDir:toesOut}); }};
}};

function overheadDB(scene,oneArm){ floor(scene); const man=Man(scene);
  seatBox(scene,0.48,0.0,0.40); const pelvis=V(0,0.62,0.0), up=V(0,1,0), fwd=V(0,0,1), right=V(1,0,0);
  backPad(scene,V(0,0.86,-0.17),0,0.42); fixed(scene,0.035,V(0,0.66,-0.21),V(0,0.44,-0.10));
  const db=dumbbell(scene); const C=pelvis.clone().addScaledVector(up,0.5);
  return { man, pose(t){ const ext=lerp(125,5,ease(t))*D, h={}, el={}; const u=V(0,1,0.18).normalize(), w=V(0,0.18,-1).normalize();
    if(!oneArm){
      for(const [k,s] of [['L',-1],['R',1]]){ el[k]=C.clone().add(V(0.125*s,0.26,0.08));
        h[k]=el[k].clone().addScaledVector(u,0.30*Math.cos(ext)).addScaledVector(w,0.30*Math.sin(ext)); h[k].x=0.045*s; }
      const mid=h.L.clone().add(h.R).multiplyScalar(0.5); placeDB(db,mid.clone().add(V(0,-0.085,0)),V(0,1,0)); // tenu sous le disque du haut, l'haltère pend à la verticale
      man.set({pelvis, up, fwd, hand:h, elbow:el, foot:legsSeated(0.46), elbowPole:{L:V(0,0,1),R:V(0,0,1)}, kneePole:kneeFwd, footDir:toesOut});
    } else {
      el.R=C.clone().add(V(0.12,0.26,0.07)); const dir=V(-0.45,0,-1).normalize(); // l'avant-bras descend derrière la tête, vers l'épaule opposée
      h.R=el.R.clone().addScaledVector(u,0.30*Math.cos(ext)).addScaledVector(dir,0.30*Math.sin(ext)); const fd=h.R.clone().sub(el.R).normalize();
      const ax=V(0,0,1).addScaledVector(fd,-fd.z).normalize(); placeDB(db,h.R,ax);
      h.L=el.R.clone().add(V(-0.04,-0.09,0.06));
      man.set({pelvis, up, fwd, hand:h, elbow:{R:el.R}, foot:legsSeated(0.46), elbowPole:{L:V(-1,-0.5,0.8),R:V(0,0,1)}, kneePole:kneeFwd, footDir:toesOut}); } }};
}
EX["Extension nuque haltère deux mains"]={ cam:{target:V(0,1.2,0),dist:3.3,h:1.55,ang:125}, build(scene){ return overheadDB(scene,false); }};
EX["Extension nuque unilatérale haltère"]={ cam:{target:V(0,1.2,0),dist:3.3,h:1.55,ang:125}, build(scene){ return overheadDB(scene,true); }};

EX["Dips machine assis"]={ cam:{target:V(0,0.95,0),dist:3.2,h:1.35,ang:55}, build(scene){
  floor(scene); const man=Man(scene); seatBox(scene,0.50,0.02); const T=tiltVecs(-6), pelvis=V(0,0.63,0);
  backPad(scene,pelvis.clone().addScaledVector(T.up,0.4).add(V(0,0,-0.17)),6,0.75);
  const lev=[rod(scene,0.03,MAT.steel),rod(scene,0.03,MAT.steel)], gr=[rod(scene,0.022,MAT.dark),rod(scene,0.022,MAT.dark)];
  return { man, pose(t){ const C=pelvis.clone().addScaledVector(T.up,0.5); const h={}; let i=0;
    for(const [k,s] of [['L',-1],['R',1]]){ h[k]=C.clone().add(V(s*0.30,lerp(-0.26,-0.56,t),lerp(0.08,0.05,t)));
      between(lev[i],V(0.42*s,1.05,-0.35),h[k].clone().add(V(0.06*s,0,-0.06))); between(gr[i],h[k].clone().add(V(0,0,-0.07)),h[k].clone().add(V(0,0,0.07))); i++; }
    man.set({pelvis, up:T.up, fwd:T.fwd, hand:h, foot:legsSeated(0.45), elbowPole:{L:V(-0.2,0,-1),R:V(0.2,0,-1)}, kneePole:kneeFwd, footDir:toesOut}); }};
}};

// appui genou + main sur banc plat (kickback, rowing unilatéral)
function benchSupport(scene){ const b=box(0.30,0.07,1.2,MAT.pad); b.position.set(-0.16,0.46,0.0); scene.add(b);
  for(const z of [-0.45,0.45]) fixed(scene,0.035,V(-0.16,0.42,z),V(-0.16,0,z)); const f=box(0.4,0.04,1.2,MAT.steel); f.position.set(-0.16,0.02,0); scene.add(f);
  const up=V(0,0.12,1).normalize(), fwd=V(0,-1,0.12).normalize(); const pelvis=V(-0.02,0.78,-0.28);
  return {up,fwd,pelvis, foot:{L:V(-0.14,0.55,-0.72),R:V(0.28,0.07,-0.30)}, footDir:{L:V(0,-0.15,-1),R:V(0.1,0,1)}, kneePole:{L:V(0,-1,0.4),R:V(0.3,0,1)}, handL:V(-0.18,0.50,0.30)}; }
EX["Kickback haltère"]={ cam:{target:V(0,0.75,0),dist:3.1,h:1.3,ang:80}, build(scene){
  floor(scene); const man=Man(scene); const B=benchSupport(scene); const db=dumbbell(scene);
  return { man, pose(t){ const right=frameOf(B.up,B.fwd); const C=B.pelvis.clone().addScaledVector(B.up,0.5); const S=C.clone().addScaledVector(right,0.2);
    const E=S.clone().addScaledVector(B.up,-0.27).addScaledVector(B.fwd,-0.10); const ang=lerp(90,0,t)*D; // 90 = avant-bras vertical, 0 = tendu vers l'arrière
    const H=E.clone().add(V(0,-0.30*Math.sin(ang),0)).add(V(0,0,-0.30*Math.cos(ang))); placeDB(db,H,V(0,-Math.cos(ang),Math.sin(ang)));
    man.set({pelvis:B.pelvis, up:B.up, fwd:B.fwd, hand:{L:B.handL,R:H}, elbow:{R:E}, foot:B.foot, elbowPole:{L:V(-0.5,0,-1),R:V(0,1,0)}, kneePole:B.kneePole, footDir:B.footDir}); }};
}};
// genou et main gauches sur le banc, pied droit au sol ; l'haltère monte vers la hanche
EX["Rowing haltère unilatéral"]={ cam:{target:V(0,0.72,0),dist:3.2,h:1.7,ang:112}, build(scene){
  floor(scene); const man=Man(scene), yb=0.44, xb=-0.15, db=dumbbell(scene), b=appui(coussin(scene,"banc",0.28,1.15,0.07),V(xb,yb,0.06),V(0,1,0),0,0.07);
  for(const z of [-0.38,0.50]){ chassis(scene,0.05,[xb,0.04,z],[xb,yb-0.10,z]); chassis(scene,0.05,[xb-0.18,0.04,z],[xb+0.18,0.04,z]); } chassis(scene,0.05,[xb,yb-0.10,-0.42],[xb,yb-0.10,0.54]);
  const T=tiltVecs(80), pelvis=V(0,0.91,-0.25), bas=V(0.20,0.43,0.23), haut=V(0.215,0.83,-0.05);
  return { man, pose(t){ const H=bas.clone().lerp(haut,t); H.z-=0.05*Math.sin(Math.PI*t); placeDB(db,H,V(0.1,0,1));
    man.set({pelvis, up:T.up, fwd:T.fwd, twist:0.10*t, hand:{L:V(-0.17,yb+0.028,0.30),R:H}, plat:{L:{dir:V(0.15,0,1),dos:V(0,1,0)}}, pouce:{R:V(0.1,0,1)}, foot:{L:V(-0.12,yb+0.062,-0.43),R:V(0.17,0.07,-0.30)}, elbowPole:{L:V(-0.6,0,-1),R:V(0.2,0.6,-1)}, kneePole:{L:V(0,-0.4,1),R:V(0.1,0,1)}, footDir:{L:V(0,-0.1,-1),R:V(0.12,0,1)}}); }};
}};
function dipStation(scene,weighted){ floor(scene); const man=Man(scene); const by=1.27;
  for(const x of [-0.27,0.27]){ fixed(scene,0.025,V(x,by-0.02,-0.40),V(x,by-0.02,0.40)); fixed(scene,0.035,V(x,0,-0.40),V(x,by-0.02,-0.40)); fixed(scene,0.035,V(x,0,0.40),V(x,by-0.02,0.40)); }
  let chain=null, plate=null, belt=null; if(weighted){ chain=rod(scene,0.008,MAT.steel); plate=cyl(0.16,0.16,0.04,MAT.dark); scene.add(plate); belt=cyl(0.16,0.16,0.05,MAT.dark); belt.scale.set(1.05,1,0.82); scene.add(belt); }
  return { man, pose(t){ const e=ease(t); const tilt=lerp(6,26,e), T=tiltVecs(tilt); const hand={L:V(-0.27,by,0),R:V(0.27,by,0)};
    const C=V(0,lerp(by+0.565,by+0.33,e),lerp(-0.02,0.17,e)); const pelvis=C.clone().addScaledVector(T.up,-0.5);
    const A={L:pelvis.clone().add(V(-0.06,-0.64,-0.30)),R:pelvis.clone().add(V(0.02,-0.66,-0.36))};
    if(weighted){ belt.position.copy(pelvis.clone().addScaledVector(T.up,0.02)); belt.quaternion.setFromUnitVectors(V(0,1,0),T.up);
      const w=pelvis.clone().addScaledVector(T.fwd,0.11); const pc=V(0,pelvis.y-0.60,pelvis.z+0.17); between(chain,w,pc.clone().add(V(0,0.16,0))); plate.position.copy(pc); plate.rotation.set(0,0,Math.PI/2); }
    man.set({pelvis, up:T.up, fwd:T.fwd, hand, foot:A, elbowPole:{L:V(-0.25,0.1,-1),R:V(0.25,0.1,-1)}, kneePole:{L:V(0,-0.5,1),R:V(0,-0.5,1)}, footDir:{L:V(0,-0.8,-0.5),R:V(0,-0.8,-0.5)}}); }};
}
EX["Dips lestés"]={ cam:{target:V(0,1.15,0),dist:3.8,h:1.45,ang:72}, build(scene){ return dipStation(scene,true); }};
EX["Dips (poids du corps)"]={ cam:{target:V(0,1.15,0),dist:3.8,h:1.45,ang:72}, build(scene){ return dipStation(scene,false); }};

// Extensions nuque : assis buste droit, dossier court (s'arrête sous les épaules) pour que l'haltère passe derrière la tête

// ---------- PULL ----------
EX["Tirage vertical prise large"]={ cam:{target:V(0,1.15,0.15),dist:3.9,h:1.6,ang:150}, build(scene){
  const M=tirageVertical(scene), b=[0,1,2].map(()=>rod(scene,0.016,MAT.chrome));
  return { man:M.man, pose(t){ const T=tiltVecs(lerp(-4,-15,t)), y=lerp(1.615,1.10,t), z=lerp(0.03,0.04,t); between(M.c,M.P,V(0,y,z)); M.leve(0.05+0.52*t);
    between(b[0],V(-0.28,y,z),V(0.28,y,z)); between(b[1],V(-0.28,y,z),V(-0.56,y-0.07,z)); between(b[2],V(0.28,y,z),V(0.56,y-0.07,z));
    M.man.set({pelvis:M.pelvis, up:T.up, fwd:T.fwd, tete:0.3, hand:{L:V(-0.40,y-0.03,z),R:V(0.40,y-0.03,z)}, ...M.bas, elbowPole:{L:V(-0.8,-1,-0.25),R:V(0.8,-1,-0.25)}}); }};
}};
function portique(scene,by,xh){ for(const x of [-0.72,0.72]){ chassis(scene,0.07,[x,0.04,-0.50],[x,0.04,0.50]); chassis(scene,0.07,[x,0.04,0],[x,by+0.02,0]); } chassis(scene,0.06,[-0.72,0.04,-0.50],[0.72,0.04,-0.50]); fixed(scene,0.018,V(-0.72,by,0),V(0.72,by,0),MAT.chrome); for(const s of [-1,1]){ const g=cyl(0.0195,0.0195,0.16,MAT.cuir); g.rotation.z=Math.PI/2; g.position.set(s*xh,by,0); scene.add(g); } }
EX["Tractions (poids du corps)"]={ cam:{target:V(0,1.45,0),dist:4.4,h:1.7,ang:150}, build(scene){
  floor(scene); const man=Man(scene), by=2.28; portique(scene,by,0.38);
  return { man, pose(t){ const T=tiltVecs(lerp(-2,-12,t)), S=V(0,lerp(by-0.552,by-0.20,t),lerp(-0.02,-0.17,t)), pelvis=S.clone().addScaledVector(T.up,-0.489);
    man.set({pelvis, up:T.up, fwd:T.fwd, tete:0.2, hand:{L:V(-0.38,by,0),R:V(0.38,by,0)}, foot:{L:pelvis.clone().add(V(-0.06,-0.64,-0.36)),R:pelvis.clone().add(V(0.10,-0.60,-0.40))}, elbowPole:{L:V(-1,-1,0.1),R:V(1,-1,0.1)}, kneePole:{L:V(0,0,1),R:V(0,0,1)}, footDir:{L:V(0,-0.7,-0.7),R:V(0,-0.7,-0.7)}}); }};
}};

EX["Tirage horizontal coudes serrés"]={ cam:{target:V(0,0.72,0.35),dist:4.0,h:1.45,ang:104}, build(scene){
  floor(scene); const man=Man(scene), pelvis=V(0,0.64,-0.16), ys=pelvis.y-APP.assis, yb=ys-0.10; appui(coussin(scene,"assise",0.32,0.66,0.07),V(0,pelvis.y,-0.16),V(0,1,0),APP.assis,0.07);
  // banc : poutre sous l'assise, deux pieds en T
  chassis(scene,0.07,[0,yb,-0.46],[0,yb,0.12]); for(const z of [-0.40]){ chassis(scene,0.07,[0,yb,z],[0,0.04,z]); chassis(scene,0.07,[-0.28,0.04,z],[0.28,0.04,z]); } chassis(scene,0.08,[0,0.04,-0.40],[0,0.04,1.20]); chassis(scene,0.07,[0,yb,0.08],[0,0.04,0.22]);
  // plateforme de pieds : deux larges cales antidérapantes, de chaque côté de la poulie
  const fd=V(0,0.94,0.34), fn=V(0,0.34,-0.94), ank=V(0,0.36,0.64); for(const k of [-1,1]){ const f=box(0.19,0.025,0.36,MAT.fonte); f.position.copy(ank).addScaledVector(fd,0.045).addScaledVector(fn,-0.0825).setX(k*0.17); f.quaternion.copy(basisQuat(V(1,0,0),fn,fd)); scene.add(f); const q=f.position.clone().addScaledVector(fn,-0.035), h=q.clone().addScaledVector(fd,0.13); chassis(scene,0.05,[k*0.17,0.04,0.94],h.toArray()); chassis(scene,0.05,[k*0.17,0.04,0.94],q.clone().addScaledVector(fd,-0.12).toArray()); }
  chassis(scene,0.07,[-0.30,0.04,0.94],[0.30,0.04,0.94]);
  // colonne de charges carénée, poulie basse entre les pieds, câble qui remonte derrière
  const zt=1.24, leve=pile(scene,0,zt,0,1.95), car=box(0.40,1.95,0.02,MAT.dark); car.position.set(0,1.0,zt+0.10); scene.add(car); const P=poulie(scene,0,0.50,0.92); chassis(scene,0.05,[0.035,0.04,1.0],[0.035,0.50,0.94]); chassis(scene,0.05,[-0.035,0.04,1.0],[-0.035,0.50,0.94]);
  const c=cable(scene), g=[0,1].map(()=>rod(scene,0.0175,MAT.cuir)), v=[0,1].map(()=>rod(scene,0.010,MAT.chrome)), w=[0,1].map(()=>rod(scene,0.010,MAT.chrome)), an=fixed(scene,0.016,V(0,0,0),V(0,1,0),MAT.chrome); between(cable(scene),V(0,0.45,0.92),V(0,0.45,zt));
  return { man, pose(t){ const T=tiltVecs(lerp(13,-5,t)), hc=V(0,lerp(0.93,0.815,t),lerp(0.515,0.045,t)), l=P.clone().sub(hc).normalize(), top=hc.clone().addScaledVector(l,0.16), n=V(0,l.z,-l.y), h={}, pc={}; between(c,P,top); leve(0.03+0.47*t); between(an,top.clone().addScaledVector(l,-0.03),top.clone().addScaledVector(l,0.02));
    // poignée double : deux prises parallèles, réunies en triangle vers le câble
    COTES.forEach(([k,s],i)=>{ h[k]=hc.clone().setX(s*0.075); pc[k]=n.clone().add(V(-s*0.12,0,0)).normalize(); const a=h[k].clone().addScaledVector(pc[k],0.07), b=h[k].clone().addScaledVector(pc[k],-0.07); between(g[i],b,a); between(v[i],a,top); between(w[i],b,top); });
    man.set({pelvis, up:T.up, fwd:T.fwd, tete:0.4, hand:h, pouce:pc, foot:{L:ank.clone().setX(-0.16),R:ank.clone().setX(0.16)}, elbowPole:{L:V(-0.22,-0.55,-1),R:V(0.22,-0.55,-1)}, kneePole:{L:V(-0.2,1,0.2),R:V(0.2,1,0.2)}, footDir:{L:fd.clone().setX(-0.12),R:fd.clone().setX(0.12)}}); }};
}};
EX["Pull-over poulie"]={ cam:{target:V(0,1.05,0.15),dist:4.0,h:1.5,ang:112}, build(scene){
  floor(scene); const man=Man(scene), {P,leve}=poste(scene,1.12,2.0), c=cable(scene), bar=rod(scene,0.016,MAT.chrome), et=[0,1].map(()=>rod(scene,0.006,MAT.cable));
  return { man, pose(t){ const T=tiltVecs(lerp(42,28,t)), pelvis=V(0,0.90,lerp(-0.26,-0.17,t)), S=pelvis.clone().addScaledVector(T.up,0.489), an=lerp(38,-72,t)*D, H=S.clone().add(V(0,Math.sin(an),Math.cos(an)).multiplyScalar(0.585)); between(bar,H.clone().setX(-0.30),H.clone().setX(0.30));
    const k0=H.clone().addScaledVector(P.clone().sub(H).normalize(),0.14); between(c,P,k0); between(et[0],k0,H.clone().setX(-0.12)); between(et[1],k0,H.clone().setX(0.12)); leve(0.04+0.6*t);
    man.set({pelvis, up:T.up, fwd:T.fwd, hand:{L:H.clone().setX(-0.19),R:H.clone().setX(0.19)}, foot:{L:V(-0.14,0.07,-0.02),R:V(0.14,0.07,-0.02)}, elbowPole:{L:V(-1,0.1,-0.4),R:V(1,0.1,-0.4)}, kneePole:kneeFwd, footDir:toesOut}); }};
}};

// allongé en long sur le banc, l'haltère tenu par un disque entre les deux paumes
EX["Pull-over haltère"]={ cam:{target:V(0,0.72,-0.1),dist:3.4,h:1.5,ang:112}, build(scene){
  floor(scene); const man=Man(scene), yb=0.44, B=bancR(scene,0,yb,0.28,true), up=B.u, fwd=B.n, pelvis=V(0,yb+APP.assisDos,0.22), db=dumbbell(scene);
  return { man, pose(t){ const S=pelvis.clone().addScaledVector(up,0.489), an=lerp(172,82,t)*D, d=V(0,Math.sin(an),Math.cos(an)), G=S.clone().addScaledVector(d,0.535), h={}, pl={};
    placeDB(db,G.clone().addScaledVector(d,-0.005),d); for(const [k,s] of COTES){ h[k]=G.clone().add(V(0.058*s,0,0)).addScaledVector(d,-0.005); const dir=V(-s*0.8,0,0).addScaledVector(d,0.6); pl[k]={dir,dos:d.clone().multiplyScalar(-0.8).add(V(-s*0.6,0,0))}; }
    man.set({pelvis, up, fwd, tete:0.15, hand:h, plat:pl, foot:{L:V(-0.24,0.07,0.72),R:V(0.24,0.07,0.72)}, elbowPole:{L:V(-1,0,0),R:V(1,0,0)}, kneePole:{L:V(-0.25,1,0.3),R:V(0.25,1,0.3)}, footDir:toesOut}); }};
}};

EX["Face pull"]={ cam:{target:V(0,1.2,0.22),dist:3.9,h:1.75,ang:122}, build(scene){
  floor(scene); const man=Man(scene), {P,leve}=poste(scene,1.22,1.74), c=cable(scene), co=[0,1].map(()=>rod(scene,0.015,MAT.rope)), bt=[0,1].map(()=>rod(scene,0.015,MAT.rope)), bo=[0,1].map(()=>{ const b=sph(0.025,MAT.fonte); scene.add(b); return b; }), no=sph(0.02,MAT.chrome); scene.add(no);
  return { man, pose(t){ const pelvis=V(0,0.94,-0.02), T=tiltVecs(lerp(2,-5,t)), h={}, pc={}, a={};
    for(const [k,s] of COTES){ h[k]=V(s*lerp(0.07,0.33,Math.pow(t,1.15)),lerp(1.50,1.69,t),lerp(0.55,0.04,t)); pc[k]=V(s*lerp(0,0.45,t),lerp(0.9,0.05,t),lerp(-0.45,-0.9,t)).normalize(); a[k]=h[k].clone().addScaledVector(pc[k],-0.05); }
    const m=a.L.clone().add(a.R).multiplyScalar(0.5), k0=m.clone().addScaledVector(P.clone().sub(m).normalize(),Math.sqrt(Math.max(0.01,0.38*0.38-a.R.x*a.R.x))); between(c,P,k0); no.position.copy(k0); leve(0.04+0.45*t);
    COTES.forEach(([k,s],i)=>{ const f=h[k].clone().addScaledVector(pc[k],0.07); between(co[i],k0,a[k]); between(bt[i],a[k],f); bo[i].position.copy(f); });
    man.set({pelvis, up:T.up, fwd:T.fwd, tete:0.3, hand:h, pouce:pc, foot:{L:V(-0.14,0.07,0.17),R:V(0.14,0.07,-0.17)}, elbowPole:{L:V(-1,-0.42,-0.35),R:V(1,-0.42,-0.35)}, kneePole:kneeFwd, footDir:toesOut}); }};
}};
// à plat ventre sur un banc incliné, pieds au sol derrière
function ventre(scene,inc){ floor(scene); const man=Man(scene), T=tiltVecs(90-inc), pelvis=V(0,0.86,-0.28), pad=appui(coussin(scene,"buste",0.26,0.56,0.07),pelvis.clone().addScaledVector(T.up,0.27),T.fwd.clone().negate(),APP.couBuste,0.07), b=pad.position.clone().addScaledVector(T.fwd,0.06), q=b.clone().addScaledVector(T.up,-0.20);
  chassis(scene,0.06,[0,0.04,q.z-0.10],[0,0.04,b.z+0.42]); for(const z of [q.z-0.10,b.z+0.42]) chassis(scene,0.06,[-0.22,0.04,z],[0.22,0.04,z]); chassis(scene,0.06,[0,0.04,b.z+0.05],b.toArray()); chassis(scene,0.05,[0,0.04,q.z],q.toArray()); chassis(scene,0.05,q.toArray(),b.clone().addScaledVector(T.up,0.2).toArray());
  return {man,up:T.up,fwd:T.fwd,pelvis,S:s=>epaule(pelvis,T.up,T.fwd,s),bas:{foot:{L:V(-0.16,0.07,-0.56),R:V(0.16,0.07,-0.56)}, kneePole:{L:V(-0.1,0,1),R:V(0.1,0,1)}, footDir:toesOut}}; }
EX["Oiseau haltères buste appuyé"]={ cam:{target:V(0,0.85,0),dist:3.5,h:1.9,ang:150}, build(scene){
  const P=ventre(scene,38), dbs=[dumbbell(scene),dumbbell(scene)];
  return { man:P.man, pose(t){ const h={}, pc={}; COTES.forEach(([k,s],i)=>{ const a=lerp(8,92,t)*D, d=V(s*Math.sin(a),-Math.cos(a),lerp(0.04,0.10,t)).normalize(); h[k]=P.S(s).addScaledVector(d,lerp(0.59,0.57,t)); pc[k]=V(0,0,1); placeDB(dbs[i],h[k],pc[k]); });
    P.man.set({pelvis:P.pelvis, up:P.up, fwd:P.fwd, hand:h, pouce:pc, ...P.bas, elbowPole:{L:V(-0.3,1,-0.4),R:V(0.3,1,-0.4)}}); }};
}};
EX["Rowing haltères buste appuyé"]={ cam:{target:V(0,0.85,0),dist:3.5,h:1.8,ang:128}, build(scene){
  const P=ventre(scene,38), dbs=[dumbbell(scene),dumbbell(scene)];
  return { man:P.man, pose(t){ const h={}, pc={}; COTES.forEach(([k,s],i)=>{ const S=P.S(s); h[k]=S.clone().add(V(0.04*s,-0.59,0.03)).lerp(S.clone().add(V(0.17*s,-0.22,-0.07)),t); pc[k]=V(-s*0.75,0,0.66); placeDB(dbs[i],h[k],pc[k]); });
    P.man.set({pelvis:P.pelvis, up:P.up, fwd:P.fwd, hand:h, pouce:pc, ...P.bas, elbowPole:{L:V(-0.9,0.8,-0.6),R:V(0.9,0.8,-0.6)}}); }};
}};

// rowing machine à disques : deux leviers articulés en bas, poitrine contre le coussin
EX["Rowing machine assis poitrine appuyée"]={ cam:{target:V(0,0.8,0.12),dist:3.9,h:1.7,ang:132}, build(scene){
  floor(scene); const man=Man(scene), T=tiltVecs(8), pelvis=V(0,0.65,-0.16), ys=pelvis.y-APP.assis-0.09; appui(coussin(scene,"assise",0.36,0.32,0.07),V(0,pelvis.y,-0.16),V(0,1,0),APP.assis,0.07);
  const pad=appui(coussin(scene,"buste",0.26,0.36,0.07),pelvis.clone().addScaledVector(T.up,0.34),T.fwd.clone().negate(),APP.couBuste,0.07), b=pad.position.clone().addScaledVector(T.fwd,0.06);
  for(const x of [-0.46,0.46]){ chassis(scene,0.06,[x,0.04,-0.50],[x,0.04,0.88]); chassis(scene,0.06,[x,0.04,0.28],[x,0.32,0.28]); chassis(scene,0.05,[x,0.04,0.62],[x,0.30,0.30]); } for(const z of [-0.50,0.88]) chassis(scene,0.06,[-0.46,0.04,z],[0.46,0.04,z]);
  chassis(scene,0.07,[0,0.04,-0.50],[0,0.04,0.88]); chassis(scene,0.07,[0,0.04,-0.16],[0,ys,-0.16]); chassis(scene,0.06,[0,0.04,0.40],[0,0.60,0.40],b.toArray()); const fb=box(0.60,0.03,0.17,MAT.fonte); fb.position.set(0,0.135,0.36); scene.add(fb); for(const x of [-0.2,0.2]) chassis(scene,0.04,[x,0.04,0.36],[x,0.12,0.36]);
  const R=0.72, a0=15.5*D, a1=-19*D, G=COTES.map(([k,s])=>{ const hub=cyl(0.06,0.06,0.09,MAT.fonte,24); hub.rotation.z=Math.PI/2; hub.position.set(0.46*s,0.34,0.28); scene.add(hub); return {k,s,P:V(0.46*s,0.34,0.28),lev:tube(scene,0.055),con:tube(scene,0.04),des:tube(scene,0.035),grip:rod(scene,0.017,MAT.chrome),horn:tube(scene,0.05),axe:rod(scene,0.024,MAT.chrome),d:[0,1].map(()=>disque(scene,0.19,0.04))}; });
  return { man, pose(t){ const a=lerp(a0,a1,t), h={}, pc={}; for(const g of G){ const H=g.P.clone().add(V(0,Math.cos(a)*R,Math.sin(a)*R)); H.x=0.24*g.s; h[g.k]=H; pc[g.k]=V(0,1,0); const Q=V(0.46*g.s,H.y+0.10,H.z); between(g.lev,g.P,Q); between(g.con,Q,H.clone().add(V(0,0.10,0))); between(g.des,H.clone().add(V(0,0.10,0)),H.clone().add(V(0,0.065,0))); between(g.grip,H.clone().add(V(0,-0.075,0)),H.clone().add(V(0,0.08,0)));
      const e=g.P.clone().add(V(0,-Math.sin(a+0.15),Math.cos(a+0.15)).multiplyScalar(0.32)); between(g.horn,g.P,e); between(g.axe,e,e.clone().add(V(0.19*g.s,0,0))); g.d.forEach((d,i)=>d.position.copy(e).add(V((0.06+0.045*i)*g.s,0,0))); }
    man.set({pelvis, up:T.up, fwd:T.fwd, hand:h, pouce:pc, foot:{L:V(-0.20,0.22,0.32),R:V(0.20,0.22,0.32)}, elbowPole:{L:V(-0.4,-0.4,-1),R:V(0.4,-0.4,-1)}, kneePole:{L:V(-0.3,0.6,1),R:V(0.3,0.6,1)}, footDir:toesOut}); }};
}};

// bras horizontaux articulés au-dessus des épaules, poignées verticales
EX["Reverse pec deck"]={ cam:{target:V(0,1.05,0.1),dist:3.8,h:1.75,ang:150}, build(scene){
  floor(scene); const man=Man(scene), T=tiltVecs(5), pelvis=V(0,0.585,-0.12), ys=pelvis.y-APP.assis-0.09; appui(coussin(scene,"assise",0.36,0.32,0.07),V(0,pelvis.y,-0.12),V(0,1,0),APP.assis,0.07);
  const pad=appui(coussin(scene,"buste",0.26,0.44,0.07),pelvis.clone().addScaledVector(T.up,0.32),T.fwd.clone().negate(),APP.couBuste,0.07), b=pad.position.clone().addScaledVector(T.fwd,0.06), leve=pile(scene,0,0.62,0,1.80);
  chassis(scene,0.06,[0,0.04,-0.42],[0,0.04,0.62]); chassis(scene,0.06,[-0.26,0.04,-0.42],[0.26,0.04,-0.42]); chassis(scene,0.07,[0,0.04,-0.12],[0,ys,-0.12]); chassis(scene,0.05,[0,b.y,0.62],b.toArray());
  const S=s=>epaule(pelvis,T.up,T.fwd,s), z0=S(1).z, ya=1.72; chassis(scene,0.06,[0,1.80,0.62],[0,1.80,z0]); chassis(scene,0.06,[-0.17,1.80,z0],[0.17,1.80,z0]); const G=COTES.map(([k,s])=>{ const c=cyl(0.04,0.04,0.12,MAT.fonte,24); c.position.set(0.169*s,1.77,z0); scene.add(c); return {k,s,br:tube(scene,0.04),de:tube(scene,0.035),g:rod(scene,0.017,MAT.chrome)}; });
  return { man, pose(t){ const h={}, pc={}; leve(0.04+0.45*t); for(const g of G){ const a=lerp(-4,100,t)*D, d=V(g.s*Math.sin(a),0,Math.cos(a)), H=S(g.s).addScaledVector(d,0.575).add(V(0,-0.03,0)); h[g.k]=H; pc[g.k]=V(0,1,0); const e=V(H.x,ya,H.z); between(g.br,V(0.169*g.s,ya,z0),e); between(g.de,e,H.clone().add(V(0,0.08,0))); between(g.g,H.clone().add(V(0,-0.07,0)),H.clone().add(V(0,0.10,0))); }
    man.set({pelvis, up:T.up, fwd:T.fwd, hand:h, pouce:pc, foot:{L:V(-0.19,0.07,0.26),R:V(0.19,0.07,0.26)}, elbowPole:{L:V(-0.5,-0.2,-1),R:V(0.5,-0.2,-1)}, kneePole:{L:V(-0.3,0.4,1),R:V(0.3,0.4,1)}, footDir:toesOut}); }};
}};

EX["Shrugs haltères"]={ cam:{target:V(0,1.05,0),dist:3.3,h:1.6,ang:148}, build(scene){
  floor(scene); const man=Man(scene), dbs=[dumbbell(scene),dumbbell(scene)], pelvis=V(0,0.95,0);
  return { man, pose(t){ const sh=0.06*t, h={}, pc={}; COTES.forEach(([k,s],i)=>{ h[k]=V(0.25*s,0.838+sh,0.01); pc[k]=V(0,0,1); placeDB(dbs[i],h[k],pc[k]); });
    man.set({pelvis, up:V(0,1,0), fwd:V(0,0,1), shrug:sh, hand:h, pouce:pc, foot:feetStand(0.13), elbowPole:{L:V(-0.4,0,-1),R:V(0.4,0,-1)}, kneePole:kneeFwd, footDir:toesOut}); }};
}};
// ---------- Curls : le bras reste fixe, seul l'avant-bras bouge ----------
const DEBOUT={pelvis:V(0,0.95,0), up:V(0,1,0), fwd:V(0,0,1), foot:feetStand(0.13), kneePole:kneeFwd, footDir:toesOut};
function curlDebout(paumeHaut,fin){ return function(scene){ floor(scene); const man=Man(scene), dbs=[dumbbell(scene),dumbbell(scene)];
  return { man, pose(t){ const h={}, el={}, pc={}; COTES.forEach(([k,s],i)=>{ const c=curl(epaule(DEBOUT.pelvis,DEBOUT.up,DEBOUT.fwd,s),s,V((paumeHaut?0.26:0.10)*s,-1,0.02).normalize(),lerp(10,fin,t)*D,paumeHaut?0.08:0.04,paumeHaut); h[k]=c.H; el[k]=c.E; pc[k]=c.pouce; placeDB(dbs[i],c.H,c.pouce); });
    man.set({...DEBOUT, hand:h, elbow:el, pouce:pc}); }}; }; }
EX["Curl haltères debout"]={ cam:{target:V(0,1.0,0),dist:3.2,h:1.3,ang:42}, build:curlDebout(1,132) };
EX["Curl marteau"]={ cam:{target:V(0,1.0,0),dist:3.2,h:1.3,ang:48}, build:curlDebout(0,128) };
EX["Curl inversé barre EZ"]={ cam:{target:V(0,1.0,0),dist:3.2,h:1.35,ang:42}, build(scene){
  floor(scene); const man=Man(scene), bar=barreEZ(scene);
  return { man, pose(t){ const a=lerp(22,122,t)*D, h={}, el={}, pc={}; for(const [k,s] of COTES){ const E=epaule(DEBOUT.pelvis,DEBOUT.up,DEBOUT.fwd,s).addScaledVector(V(0.32*s,-1,0.03).normalize(),BRAS); el[k]=E; h[k]=V(0.185*s,E.y-AVB*Math.cos(a),E.z+AVB*Math.sin(a)); pc[k]=V(-0.967*s,0.256*Math.sin(a),0.256*Math.cos(a)); }
    bar(h.R.clone().setX(0),a-Math.PI/2); man.set({...DEBOUT, hand:h, elbow:el, pouce:pc}); }};
}};
EX["Curl incliné haltères"]={ cam:{target:V(0,0.8,-0.05),dist:3.3,h:1.35,ang:62}, build(scene){
  floor(scene); const man=Man(scene), yb=0.44, B=bancR(scene,55,yb,0,true), dbs=[dumbbell(scene),dumbbell(scene)], pelvis=V(0,yb,0).addScaledVector(B.u,0.09).addScaledVector(B.n,APP.assisDos);
  return { man, pose(t){ const h={}, el={}, pc={}; COTES.forEach(([k,s],i)=>{ const c=curl(epaule(pelvis,B.u,B.n,s),s,V(0.26*s,-1,0).normalize(),lerp(8,122,t)*D,0.09,1); h[k]=c.H; el[k]=c.E; pc[k]=c.pouce; placeDB(dbs[i],c.H,c.pouce); });
    man.set({pelvis, up:B.u, fwd:B.n, hand:h, elbow:el, pouce:pc, foot:{L:V(-0.18,0.07,pelvis.z+0.50),R:V(0.18,0.07,pelvis.z+0.50)}, kneePole:{L:V(-0.15,1,0.6),R:V(0.15,1,0.6)}, footDir:toesOut}); }};
}};
// pupitre : les bras reposent sur le plan incliné, aisselles contre le haut du coussin
EX["Curl pupitre"]={ cam:{target:V(0,0.85,0.12),dist:3.3,h:1.4,ang:60}, build(scene){
  floor(scene); const man=Man(scene), T=tiltVecs(20), pelvis=V(0,0.59,-0.24), ys=pelvis.y-APP.assis-0.09, an=50*D, ua=V(0,-Math.sin(an),Math.cos(an)), n=V(0,Math.cos(an),Math.sin(an)), S0=pelvis.clone().addScaledVector(T.up,0.489);
  appui(coussin(scene,"assise",0.36,0.32,0.07),V(0,pelvis.y,-0.24),V(0,1,0),APP.assis,0.07); const pu=appui(coussin(scene,"pupitre",0.50,0.27,0.06),S0.clone().addScaledVector(ua,0.35),n,APP.pupitre,0.06), q=pu.position.clone().addScaledVector(n,-0.05);
  chassis(scene,0.06,[0,0.04,-0.45],[0,0.04,0.50]); for(const z of [-0.45,0.50]) chassis(scene,0.06,[-0.26,0.04,z],[0.26,0.04,z]); chassis(scene,0.07,[0,0.04,-0.24],[0,ys,-0.24]); chassis(scene,0.06,[0,0.04,q.z+0.06],[0,q.y-0.06,q.z+0.06],q.toArray()); const bar=barreEZ(scene);
  return { man, pose(t){ const a=lerp(23,120,t)*D, h={}, el={}, pc={}, d=ua.clone().multiplyScalar(Math.cos(a)).addScaledVector(n,Math.sin(a)); for(const [k,s] of COTES){ const E=S0.clone().addScaledVector(ua,BRAS).setX(0.18*s); el[k]=E; h[k]=E.clone().addScaledVector(d,AVB).add(V(0,0.007,0)).setX(0.185*s); pc[k]=V(s,0,0); } bar(h.R.clone().setX(0),-Math.atan2(d.y,d.z)+Math.PI);
    man.set({pelvis, up:T.up, fwd:T.fwd, hand:h, elbow:el, pouce:pc, foot:{L:V(-0.20,0.07,0.20),R:V(0.20,0.07,0.20)}, kneePole:{L:V(-0.35,0.4,1),R:V(0.35,0.4,1)}, footDir:toesOut}); }};
}};
EX["Spider curl"]={ cam:{target:V(0,0.8,0.05),dist:3.4,h:1.35,ang:70}, build(scene){
  const P=ventre(scene,45), dbs=[dumbbell(scene),dumbbell(scene)];
  return { man:P.man, pose(t){ const h={}, el={}, pc={}; COTES.forEach(([k,s],i)=>{ const c=curl(P.S(s),s,V(0.20*s,-1,0.06).normalize(),lerp(26,125,t)*D,0.05,1); h[k]=c.H; el[k]=c.E; pc[k]=c.pouce; placeDB(dbs[i],c.H,c.pouce); });
    P.man.set({pelvis:P.pelvis, up:P.up, fwd:P.fwd, hand:h, elbow:el, pouce:pc, ...P.bas}); }};
}};
// ---------- LEGS ----------
EX["Squat Smith"]={ cam:{target:V(0,0.95,0),dist:3.6,h:1.35,ang:60}, build(scene){
  floor(scene); const man=Man(scene); const zb=-0.05; const setBar=smithFrame(scene,zb);
  return { man, pose(t){ const tilt=lerp(4,26,t), T=tiltVecs(tilt), a=tilt*D; const py=lerp(0.94,0.50,t);
    const pelvis=V(0,py,zb-0.53*Math.sin(a)+0.09*Math.cos(a)); const barC=pelvis.clone().addScaledVector(T.up,0.53).addScaledVector(T.fwd,-0.09); setBar(barC.y);
    man.set({pelvis, up:T.up, fwd:T.fwd, hand:{L:V(-0.43,barC.y,zb),R:V(0.43,barC.y,zb)}, foot:{L:V(-0.18,0.07,zb+0.16),R:V(0.18,0.07,zb+0.16)},
      elbowPole:{L:V(-1.2,-1,-0.35),R:V(1.2,-1,-0.35)}, kneePole:{L:V(-0.35,0,1),R:V(0.35,0,1)}, footDir:{L:V(-0.25,0,1),R:V(0.25,0,1)}}); }};
}};

EX["Hack squat"]={ cam:{target:V(0,0.85,0),dist:3.6,h:1.3,ang:66}, build(scene){
  floor(scene); const man=Man(scene), up=V(0,Math.cos(36*D),-Math.sin(36*D)), fwd=V(0,Math.sin(36*D),Math.cos(36*D)), P0=V(0,0.87,-0.16), right=V(1,0,0);       // rails à 36° ; pieds avancés et plateforme inclinée, pour que le tibia reste presque d'équerre avec elle
  // rails inclinés, jambes de force et plateforme
  const R=(x,u,f)=>P0.clone().add(V(x,0,0)).addScaledVector(up,u).addScaledVector(fwd,f).toArray();
  for(const x of [-0.27,0.27]){ chassis(scene,0.06,R(x,-0.72,-0.33),R(x,0.92,-0.33)); fixed(scene,0.021,V(...R(x,-0.68,-0.285)),V(...R(x,0.90,-0.285)),MAT.chrome); const h=R(x,0.90,-0.33), b=R(x,-0.70,-0.33); chassis(scene,0.06,h,[x,0.04,h[2]-0.12]); chassis(scene,0.06,[x,0.04,h[2]-0.15],[x,0.04,0.78]); chassis(scene,0.06,b,[x,0.04,b[2]]); }
  const h=R(0,0.90,-0.33); chassis(scene,0.06,[-0.27,h[1],h[2]],[0.27,h[1],h[2]]); chassis(scene,0.06,[-0.27,0.04,h[2]-0.15],[0.27,0.04,h[2]-0.15]); chassis(scene,0.06,[-0.27,0.04,0.78],[0.27,0.04,0.78]);
  const plat=box(0.66,0.04,0.50,MAT.fonte); const pa=26*D, fp=V(0,Math.sin(pa),Math.cos(pa)), ank=P0.clone().addScaledVector(up,-0.864).addScaledVector(fwd,0.20); plat.position.copy(ank).addScaledVector(fp,0.06).add(V(0,-Math.cos(pa),Math.sin(pa)).multiplyScalar(0.0885)); plat.rotation.x=-pa; scene.add(plat); for(const x of [-0.27,0.27]) chassis(scene,0.05,[x,0.04,0.74],[x,plat.position.y+Math.tan(pa)*(0.74-plat.position.z)-0.04,0.74]);
  // chariot : dossier, épaulières, poignées, disques
  const back=coussin(scene,"dossier",0.36,0.80,0.07), ep=[-1,1].map(()=>coussin(scene,"épaulière",0.11,0.24,0.06)), pg=[rod(scene,0.016,MAT.chrome),rod(scene,0.016,MAT.chrome)], br=[tube(scene,0.045),tube(scene,0.045)], tr=[tube(scene,0.05),tube(scene,0.05)], eq=[tube(scene,0.035),tube(scene,0.035)], axe=rod(scene,0.024,MAT.chrome), dq=[-0.37,-0.415,0.37,0.415].map(x=>{ const p=disque(scene,0.19,0.04); p.userData.x=x; return p; });
  return { man, pose(t){ const pelvis=P0.clone().addScaledVector(up,-lerp(0.0,0.385,t)), A=(x,u,f)=>pelvis.clone().add(V(x,0,0)).addScaledVector(up,u).addScaledVector(fwd,f);
    appui(back,A(0,0.30,0),fwd,APP.hackDos,0.07,up); const hd={L:A(-0.27,0.50,0.27),R:A(0.27,0.50,0.27)};
    [-1,1].forEach((s,i)=>{ poseEp(ep[i],A(s*0.15,APP.hackEp,-0.02),fwd,up); between(br[i],A(s*0.15,APP.hackEp+0.085,-0.24),A(s*0.15,APP.hackEp+0.085,0.02)); between(eq[i],A(s*0.15,APP.hackEp+0.03,0.09),A(s*0.27,0.50,0.17)); between(pg[i],A(s*0.27,0.50,0.16),A(s*0.27,0.50,0.35)); });
    between(tr[0],A(-0.27,0.64,-0.24),A(0.27,0.64,-0.24)); between(tr[1],A(-0.27,0.02,-0.24),A(0.27,0.02,-0.24)); const g=A(0,0.02,-0.24); between(axe,g.clone().add(V(-0.45,0,0)),g.clone().add(V(0.45,0,0))); dq.forEach(p=>p.position.copy(g).setX(p.userData.x));
    man.set({pelvis, up, fwd, hand:hd, foot:{L:ank.clone().setX(-0.16),R:ank.clone().setX(0.16)}, elbowPole:{L:V(-0.35,-1,0.4),R:V(0.35,-1,0.4)}, kneePole:{L:V(-0.22,0.3,1),R:V(0.22,0.3,1)}, footDir:{L:fp.clone().setX(-0.2),R:fp.clone().setX(0.2)}}); }};
}};

EX["Presse à cuisses"]={ cam:{target:V(0,0.8,0.35),dist:3.8,h:1.4,ang:72}, build(scene){
  floor(scene); const man=Man(scene); const s=V(0,Math.sin(45*D),Math.cos(45*D)), pn=V(0,Math.cos(45*D),-Math.sin(45*D)), right=V(1,0,0);
  const T={up:V(0,Math.sin(48*D),-Math.cos(48*D)),fwd:V(0,Math.cos(48*D),Math.sin(48*D))}, pelvis=V(0,0.60,-0.05);
  const back=appui(coussin(scene,"dossier",0.44,0.80,0.08),pelvis.clone().addScaledVector(T.up,0.36),T.fwd,APP.presseDos,0.08,T.up);
  const sn=V(0,Math.cos(14*D),Math.sin(14*D)), seat=appui(coussin(scene,"assise",0.44,0.34,0.08),pelvis.clone().add(V(0,0,0.06)),sn,APP.presseAss,0.08);
  // bâti : longerons, rails chromés, supports du siège
  const r0=V(0,0.22,0.20), rl=(x,l,d)=>r0.clone().add(V(x,0,0)).addScaledVector(s,l).addScaledVector(pn,d||0).toArray(), bd=back.position.clone().addScaledVector(T.fwd,-0.06);
  for(const x of [-0.40,0.40]){ chassis(scene,0.06,[x,0.04,-0.75],[x,0.04,1.50]); chassis(scene,0.07,rl(x,-0.2),rl(x,1.72)); fixed(scene,0.022,V(...rl(x,-0.05,0.05)),V(...rl(x,1.70,0.05)),MAT.chrome); const h=rl(x,1.68); chassis(scene,0.06,h,[x,0.04,h[2]]); }
  const hh=rl(0,1.70); chassis(scene,0.06,[-0.40,hh[1],hh[2]],[0.40,hh[1],hh[2]]); for(const z of [-0.75,1.50]) chassis(scene,0.06,[-0.40,0.04,z],[0.40,0.04,z]);
  chassis(scene,0.06,[0,0.04,-0.75],[0,bd.y-0.05,-0.62],bd.toArray()); chassis(scene,0.06,[-0.40,0.04,0.05],[0.40,0.04,0.05]); chassis(scene,0.06,[0,0.04,0.05],seat.position.clone().addScaledVector(sn,-0.07).toArray());
  // chariot : plateau, patins sur les rails, disques
  const sled=box(0.72,0.035,0.56,MAT.fonte), dos=[tube(scene,0.05),tube(scene,0.05)], lat=[tube(scene,0.05),tube(scene,0.05)], pat=[0,1].map(()=>{ const b=box(0.09,0.26,0.07,MAT.fonte); scene.add(b); return b; }), axe=rod(scene,0.024,MAT.chrome), pls=[-0.48,-0.525,0.48,0.525].map(x=>{ const p=disque(scene,0.22,0.042); p.userData.x=x; return p; }); scene.add(sled);
  poignees(scene,0.29,pelvis.y-0.02,pelvis.z+0.12,0.12);
  return { man, pose(t){ const hip=pelvis.clone().add(V(0,-0.04,0.02)), ft=hip.clone().addScaledVector(s,lerp(0.80,0.42,t)).add(V(0,0.02,0.02));
    const c=ft.clone().addScaledVector(s,0.0875); sled.position.copy(c); sled.quaternion.copy(basisQuat(right,s,pn.clone().negate())); const g=c.clone().addScaledVector(s,0.20), a=c.clone().sub(r0), bas=a.dot(pn)-0.05;
    [-1,1].forEach((k,i)=>{ between(dos[i],c.clone().addScaledVector(s,0.045).addScaledVector(pn,0.26).setX(k*0.22),c.clone().addScaledVector(s,0.045).addScaledVector(pn,-0.26).setX(k*0.22)); between(lat[i],g.clone().setX(k*0.33),c.clone().addScaledVector(s,0.045).addScaledVector(pn,-bas).setX(k*0.36)); pat[i].position.copy(c).addScaledVector(s,0.045).addScaledVector(pn,-bas).setX(k*0.40); pat[i].quaternion.copy(basisQuat(right,s,pn.clone().negate())); });
    between(axe,g.clone().setX(-0.56),g.clone().setX(0.56)); pls.forEach(p=>p.position.copy(g).setX(p.userData.x));
    man.set({pelvis, up:T.up, fwd:T.fwd, hand:{L:pelvis.clone().add(V(-0.29,-0.02,0.12)),R:pelvis.clone().add(V(0.29,-0.02,0.12))}, foot:{L:ft.clone().add(V(-0.15,0,0)),R:ft.clone().add(V(0.15,0,0))},
      elbowPole:{L:V(-1,0,0),R:V(1,0,0)}, kneePole:{L:V(-0.2,0.7,-0.7),R:V(0.2,0.7,-0.7)}, footDir:{L:pn.clone().add(V(-0.15,0,0)),R:pn.clone().add(V(0.15,0,0))}}); }};
}};
// leg extension et leg curl assis : siège, dossier, pivot du levier à hauteur du genou, colonne de charges derrière
function legMachine(scene,T,pelvis){ floor(scene); const man=Man(scene);
  appui(coussin(scene,"assise",0.42,0.40,0.07),V(0,pelvis.y,0.10),V(0,1,0),APP.assis,0.07); const back=appui(coussin(scene,"dossier",0.40,0.68,0.07),pelvis.clone().addScaledVector(T.up,0.36),T.fwd,APP.assisDos,0.07,T.up), b=back.position.clone().addScaledVector(T.fwd,-0.06), ys=pelvis.y-APP.assis-0.09;
  chassis(scene,0.06,[0,0.04,-0.50],[0,0.04,0.42]); for(const z of [-0.50,0.42]) chassis(scene,0.06,[-0.30,0.04,z],[0.30,0.04,z]);
  chassis(scene,0.06,[0,0.04,0.10],[0,ys,0.10]); chassis(scene,0.05,[0,ys,0.20],[0,ys,-0.30],b.toArray()); chassis(scene,0.05,[0,ys,0.18],[-0.30,ys,0.18],[-0.30,0.60,0.42]); chassis(scene,0.05,[-0.30,0.04,0.42],[-0.30,0.60,0.42]);
  const came=cyl(0.075,0.075,0.03,MAT.fonte,28); came.rotation.z=Math.PI/2; came.position.set(-0.335,0.60,0.42); scene.add(came); chassis(scene,0.05,[0,0.04,-0.12],[-0.60,0.04,-0.12]); const leve=pile(scene,-0.64,-0.12,Math.PI/2);
  poignees(scene,0.28,0.58,0.05); return {man,leve}; }
const mainsSiege={L:V(-0.28,0.58,0.05),R:V(0.28,0.58,0.05)};
EX["Leg extension"]={ cam:{target:V(0,0.62,0.12),dist:3.3,h:1.15,ang:68}, build(scene){
  const T=tiltVecs(-10), pelvis=V(0,0.63,-0.03), {man,leve}=legMachine(scene,T,pelvis), pad=boudin(scene,"boudin",0.05,0.36), lev=tube(scene,0.045), axe=rod(scene,0.021,MAT.chrome);
  return { man, pose(t){ const K=V(0,0.60,0.42), th=lerp(0,82,t)*D, d=V(0,-Math.cos(th),Math.sin(th)), n=V(0,Math.sin(th),Math.cos(th)), ank=K.clone().addScaledVector(d,0.42);
    // le boudin repose sur le devant du tibia, au-dessus de la cheville (pas sur le pied)
    pad.position.copy(K).addScaledVector(d,0.32).addScaledVector(n,APP.ext); between(lev,V(-0.30,0.60,0.42),pad.position.clone().setX(-0.30)); between(axe,pad.position.clone().setX(-0.32),pad.position.clone().setX(0.2)); leve(0.30*t);
    man.set({pelvis, up:T.up, fwd:T.fwd, hand:mainsSiege, foot:{L:ank.clone().setX(-0.11),R:ank.clone().setX(0.11)},
      elbowPole:{L:V(-1,0,0),R:V(1,0,0)}, kneePole:{L:V(0,1,0.2),R:V(0,1,0.2)}, footDir:{L:n.clone().addScaledVector(d,0.15),R:n.clone().addScaledVector(d,0.15)}}); }};
}};
EX["Leg curl assis"]={ cam:{target:V(0,0.62,0.12),dist:3.3,h:1.15,ang:68}, build(scene){
  const T=tiltVecs(-14), pelvis=V(0,0.63,-0.03), {man,leve}=legMachine(scene,T,pelvis), tp=boudin(scene,"maintien",0.055,0.38), pad=boudin(scene,"boudin",0.05,0.36), lev=tube(scene,0.045), axe=rod(scene,0.021,MAT.chrome);
  tp.position.set(0,0.60+APP.maintien,0.27); chassis(scene,0.045,[-0.30,0.60,0.42],[-0.30,0.60+APP.maintien,0.27]); fixed(scene,0.021,V(-0.31,0.60+APP.maintien,0.27),V(0.2,0.60+APP.maintien,0.27),MAT.chrome);
  return { man, pose(t){ const K=V(0,0.60,0.42), th=lerp(12,100,t)*D, d=V(0,-Math.sin(th),Math.cos(th)), n=V(0,Math.cos(th),Math.sin(th)), ank=K.clone().addScaledVector(d,0.42);
    pad.position.copy(K).addScaledVector(d,0.345).addScaledVector(n,-APP.curl); between(lev,V(-0.30,0.60,0.42),pad.position.clone().setX(-0.30)); between(axe,pad.position.clone().setX(-0.32),pad.position.clone().setX(0.2)); leve(0.30*t);
    man.set({pelvis, up:T.up, fwd:T.fwd, hand:mainsSiege, foot:{L:ank.clone().setX(-0.11),R:ank.clone().setX(0.11)},
      elbowPole:{L:V(-1,0,0),R:V(1,0,0)}, kneePole:{L:V(0,1,0.2),R:V(0,1,0.2)}, footDir:{L:n.clone().addScaledVector(d,0.15),R:n.clone().addScaledVector(d,0.15)}}); }};
}};
// banc cassé à la hanche : le buste descend vers l'avant, les cuisses vers les genoux, qui dépassent du coussin dans l'axe du levier
EX["Leg curl allongé"]={ cam:{target:V(0,0.72,0),dist:3.5,h:1.45,ang:68}, build(scene){
  floor(scene); const man=Man(scene), a=14*D, c=8*D, up=V(0,-Math.sin(a),-Math.cos(a)), fwd=V(0,-Math.cos(a),Math.sin(a)), pelvis=V(0,0.90,0.08), P=(x,u,f)=>pelvis.clone().add(V(x,0,0)).addScaledVector(up,u).addScaledVector(fwd,f);
  const hip=P(0,-0.04,0), cu=V(0,-Math.sin(c),Math.cos(c)), K=hip.clone().addScaledVector(cu,0.443), cn=V(0,Math.cos(c),Math.sin(c));
  const bu=appui(coussin(scene,"buste",0.27,0.56,0.07),P(0,0.24,0),fwd.clone().negate(),APP.couBuste,0.07), cs=appui(coussin(scene,"cuisses",0.40,0.30,0.07),hip.clone().addScaledVector(cu,0.17),cn,APP.couCuisse,0.07);
  const b1=bu.position.clone().addScaledVector(fwd,0.06), b2=cs.position.clone().addScaledVector(cn,-0.06);
  chassis(scene,0.06,[0,0.04,-0.62],[0,0.04,0.62]); for(const z of [-0.62,0.62]) chassis(scene,0.06,[-0.30,0.04,z],[0.30,0.04,z]); chassis(scene,0.06,[0,0.04,b1.z],b1.toArray(),b2.toArray(),[0,0.04,b2.z]);
  chassis(scene,0.05,[0,0.04,K.z],[-0.28,0.04,K.z],[-0.28,K.y,K.z]); const came=cyl(0.075,0.075,0.03,MAT.fonte,28); came.rotation.z=Math.PI/2; came.position.set(-0.315,K.y,K.z); scene.add(came); chassis(scene,0.05,[0,0.04,0.02],[-0.60,0.04,0.02]); const leve=pile(scene,-0.64,0.02,Math.PI/2);
  // poignées sous l'avant du banc
  const m={L:P(0.25,0.60,0.34),R:P(-0.25,0.60,0.34)};       // sur le ventre, la gauche du corps est du côté +x
  for(const g of [m.L,m.R]){ fixed(scene,0.016,g.clone().addScaledVector(up,-0.09),g.clone().addScaledVector(up,0.08),MAT.chrome); const q=g.clone().addScaledVector(up,-0.09); fixed(scene,0.016,q,V(0,q.y,q.z),MAT.chrome); } { const q=m.L.clone().addScaledVector(up,-0.09); chassis(scene,0.05,[0,q.y,q.z],b1.toArray()); }
  const pad=boudin(scene,"boudin",0.05,0.34), lev=tube(scene,0.045), axe=rod(scene,0.021,MAT.chrome);
  return { man, pose(t){ const th=lerp(6,112,t)*D-c, d=V(0,Math.sin(th),Math.cos(th)), n=V(0,-Math.cos(th),Math.sin(th)), ank=K.clone().addScaledVector(d,0.42);
    pad.position.copy(K).addScaledVector(d,0.345).addScaledVector(n,-APP.curlCou); between(lev,V(-0.28,K.y,K.z),pad.position.clone().setX(-0.28)); between(axe,pad.position.clone().setX(-0.30),pad.position.clone().setX(0.19)); leve(0.32*t);
    const fd=n.clone().addScaledVector(d,0.35); man.set({pelvis, up, fwd, tete:0.35, hand:m, foot:{L:ank.clone().setX(0.10),R:ank.clone().setX(-0.10)}, elbowPole:{L:V(1,0.1,0.5),R:V(-1,0.1,0.5)}, kneePole:{L:V(0,-1,0),R:V(0,-1,0)}, footDir:{L:fd,R:fd.clone()}}); }};
}};
function hinge(scene,smith){ floor(scene); const man=Man(scene); const zf=0.0, zb=0.13; let setBar=null, dbs=null;
  if(smith) setBar=smithFrame(scene,zb); else dbs=[dumbbell(scene),dumbbell(scene)];
  return { man, pose(t){ const tilt=lerp(3,74,t), T=tiltVecs(tilt); const pelvis=V(0,lerp(0.95,0.86,t),lerp(zf-0.02,zf-0.30,t));
    const C=pelvis.clone().addScaledVector(T.up,0.5); const L=0.575; const hz=zb; const h={};
    for(const [k,s] of [['L',-1],['R',1]]){ const S=C.clone().add(V(0.2*s,0,0)); const dz=hz-S.z, dx=0.03*s; const hy=S.y-Math.sqrt(Math.max(0.01,L*L-dz*dz-dx*dx)); h[k]=V(S.x-dx,hy,hz); }
    if(smith){ setBar(h.L.y); h.L.x=-0.22; h.R.x=0.22; } else { h.L.x=-0.17; h.R.x=0.17; placeDB(dbs[0],h.L,V(1,0,0)); placeDB(dbs[1],h.R,V(1,0,0)); }
    man.set({pelvis, up:T.up, fwd:T.fwd, hand:h, foot:{L:V(-0.13,0.07,zf-0.03),R:V(0.13,0.07,zf-0.03)}, elbowPole:{L:V(-0.3,0,-1),R:V(0.3,0,-1)}, kneePole:{L:V(-0.1,0,1),R:V(0.1,0,1)}, footDir:{L:V(-0.08,0,1),R:V(0.08,0,1)}}); }}; }
EX["Soulevé de terre Smith"]={ cam:{target:V(0,0.85,0),dist:3.7,h:1.3,ang:50}, build(scene){ return hinge(scene,true); }};
EX["Soulevé de terre roumain haltères"]={ cam:{target:V(0,0.85,0),dist:3.4,h:1.3,ang:72}, build(scene){ return hinge(scene,false); }};

EX["Fentes bulgares"]={ cam:{target:V(0,0.8,-0.05),dist:3.4,h:1.25,ang:75}, build(scene){
  floor(scene); const man=Man(scene), yb=0.44; appui(coussin(scene,"banc",1.05,0.27,0.08),V(0,yb,-0.64),V(0,1,0),0,0.08);       // banc plat en travers, le dessus du pied arrière posé dessus
  for(const x of [-0.36,0.36]){ chassis(scene,0.05,[x,0.03,-0.64],[x,yb-0.10,-0.64]); chassis(scene,0.05,[x,0.03,-0.82],[x,0.03,-0.46]); } chassis(scene,0.05,[-0.45,yb-0.10,-0.64],[0.45,yb-0.10,-0.64]); const dbs=[dumbbell(scene),dumbbell(scene)];
  return { man, pose(t){ const T=tiltVecs(lerp(6,16,t)), pelvis=V(0,lerp(0.885,0.56,t),lerp(0.02,-0.07,t)), C=pelvis.clone().addScaledVector(T.up,0.5);
    const h={L:C.clone().add(V(-0.28,-0.57,0.03)),R:C.clone().add(V(0.28,-0.57,0.03))}; placeDB(dbs[0],h.L,V(0,0,1)); placeDB(dbs[1],h.R,V(0,0,1));
    man.set({pelvis, up:T.up, fwd:T.fwd, hand:h, foot:{L:V(-0.12,0.07,0.27),R:V(0.12,yb+APP.coupied,-0.50)}, elbowPole:{L:V(-1,0,-0.3),R:V(1,0,-0.3)}, kneePole:{L:V(-0.1,0,1),R:V(0,-1,0.3)}, footDir:{L:V(-0.1,0,1),R:V(0,-0.12,-1)}}); }};
}};
// un pas = du bas d'une fente au bas de la suivante, sans arrêt debout ; le corps reste au centre et le sol défile sous lui
EX["Fentes marchées haltères"]={ loop:5.6, cam:{target:V(0,0.75,0),dist:3.9,h:1.3,ang:72}, build(scene){
  floor(scene); const man=Man(scene), dbs=[dumbbell(scene),dumbbell(scene)], SL=0.88, doux=x=>{ x=Math.max(0,Math.min(1,x)); return x*x*(3-2*x); };
  const raies=Array.from({length:9},()=>{ const b=box(1,0.004,0.025,MAT.fonte); scene.add(b); return b; });
  const avance=s=>SL*(s-0.5*Math.sin(2*Math.PI*s)/(2*Math.PI));       // plus lent en bas de la fente
  // pied posé en z depuis « age » pas : à plat, puis le talon se lève et le pied pivote sur l'avant-pied
  const appuiPied=(z,age)=>{ const a=66*D*doux((age-0.5)/0.72), d=V(0,-Math.sin(a),Math.cos(a)); return {p:surPointe(V(0,0.016,z+0.12),d),d}; };
  return { man, pose(t){ const pas=(t%1)*2, gauche=pas<1, s=pas%1, av=avance(s), LEVE=0.22, POSE=0.80;
    const avant=appuiPied(SL,s); let arr, pli=1;       // pli : orteils à plat au sol (1) ou relâchés en l'air (0)
    if(s<LEVE) arr=appuiPied(0,1+s);
    else if(s<POSE){ const u=(s-LEVE)/(POSE-LEVE); pli=1-doux(u/0.4); const o=appuiPied(0,1+LEVE), f=appuiPied(2*SL,0), k=doux(u), a=66*D*(1-doux(u/0.75))-14*D*Math.sin(Math.PI*doux((u-0.45)/0.55)); arr={p:o.p.lerp(f.p,k).add(V(0,0.13*Math.sin(Math.PI*u),0)),d:V(0,-Math.sin(a),Math.cos(a))}; }
    else arr=appuiPied(2*SL,0);
    const z0=0.47+av, T=tiltVecs(5), pelvis=V(0,0.565+0.385*Math.sin(Math.PI*s)**2,0), C=pelvis.clone().addScaledVector(T.up,0.5), A=gauche?"L":"R", B=gauche?"R":"L", x={L:-0.11,R:0.11}, foot={}, fd={};
    for(const [k,q] of [[A,avant],[B,arr]]){ foot[k]=q.p.clone().add(V(x[k],0,-z0)); fd[k]=q.d; }
    raies.forEach((b,i)=>{ const z=((i*SL/2-z0)%(4.5*SL)+4.5*SL)%(4.5*SL)-2.25*SL, w=Math.min(1.1,2*Math.sqrt(Math.max(0,3.4-z*z))); b.position.set(0,0.002,z); b.scale.x=Math.max(0.001,w); });
    const h={L:C.clone().add(V(-0.28,-0.57,0.03)),R:C.clone().add(V(0.28,-0.57,0.03))}; placeDB(dbs[0],h.L,V(0,0,1)); placeDB(dbs[1],h.R,V(0,0,1));
    man.set({pelvis, up:T.up, fwd:T.fwd, hand:h, foot, elbowPole:{L:V(-1,0,-0.3),R:V(1,0,-0.3)}, kneePole:{L:V(0,0,1),R:V(0,0,1)}, footDir:fd, orteils:{[A]:1,[B]:pli}}); }};
}};

// Soulevé de terre roumain : genoux légèrement fléchis et fixes, hanches vers l'arrière, dos plat, charge qui frôle les jambes

// adducteurs / abducteurs : bras pivotant sous la hanche, coussin contre la cuisse et repose-pied au bout
function adMachine(scene,abduct){ floor(scene); const man=Man(scene), T=tiltVecs(-12), pelvis=V(0,0.63,-0.02), e=abduct?1:-1, ep=abduct?APP.cuisseExt:APP.cuisseInt;
  appui(coussin(scene,"assise",0.40,0.36,0.07),V(0,pelvis.y,0.04),V(0,1,0),APP.assis,0.07); const back=appui(coussin(scene,"dossier",0.40,0.70,0.07),pelvis.clone().addScaledVector(T.up,0.37),T.fwd,APP.assisDos,0.07,T.up), b=back.position.clone().addScaledVector(T.fwd,-0.06), ys=pelvis.y-APP.assis-0.09;
  chassis(scene,0.06,[0,0.04,-0.62],[0,0.04,0.30]); chassis(scene,0.06,[-0.28,0.04,0.30],[0.28,0.04,0.30]); chassis(scene,0.07,[0,0.04,0.04],[0,ys,0.04]); chassis(scene,0.05,[0,ys,0.10],[0,ys,-0.32],b.toArray()); const leve=pile(scene,0,-0.62,0);
  const pads=[0,1].map(()=>coussin(scene,"cuisse",0.22,0.17,0.06)), bras=[tube(scene,0.045),tube(scene,0.045)], mont=[tube(scene,0.04),tube(scene,0.04)], desc=[tube(scene,0.035),tube(scene,0.035)], pied=[0,1].map(()=>{ const m=box(0.12,0.025,0.27,MAT.fonte); scene.add(m); return m; }); poignees(scene,0.29,0.57,0.02);
  return { man, pose(t){ const ph=(abduct?lerp(8,38,t):lerp(38,12,t))*D, f={}, fd={}, kp={}; leve(0.28*t);
    [["L",-1],["R",1]].forEach(([k,s],i)=>{ const hip=V(0.092*s,0.591,-0.012), u=V(s*Math.sin(ph),0,Math.cos(ph)), l=V(s*Math.cos(ph),0,-Math.sin(ph)), K=hip.clone().addScaledVector(u,0.443), c=hip.clone().addScaledVector(u,0.33); f[k]=K.clone().add(V(0,-0.405,0)).addScaledVector(u,0.10); fd[k]=u; kp[k]=V(0,1,0).addScaledVector(u,0.3);
      const n=l.clone().multiplyScalar(-e), q=c.clone().addScaledVector(n,-ep-0.03); pads[i].position.copy(q); pads[i].quaternion.copy(basisQuat(new THREE.Vector3().crossVectors(V(0,1,0),n),V(0,1,0),n));
      const o=c.clone().addScaledVector(n,-ep-0.03), bas=V(o.x,ys-0.03,o.z), p=V(0.05*s,ys-0.03,0.06); between(bras[i],p,bas); between(mont[i],bas.clone().add(V(0,-0.02,0)),o); pied[i].position.copy(f[k]).add(V(0,-0.0825,0)).addScaledVector(u,0.05); pied[i].rotation.y=s*ph; between(desc[i],bas,pied[i].position.clone().add(V(0,-0.02,0)).addScaledVector(n,-0.05)); });
    man.set({pelvis, up:T.up, fwd:T.fwd, hand:{L:V(-0.29,0.57,0.02),R:V(0.29,0.57,0.02)}, foot:f, elbowPole:{L:V(-1,0,0),R:V(1,0,0)}, kneePole:kp, footDir:fd}); }}; }
EX["Adducteurs machine"]={ cam:{target:V(0,0.7,0.2),dist:3.2,h:1.6,ang:20}, build(scene){ return adMachine(scene,false); }};
EX["Abducteurs machine"]={ cam:{target:V(0,0.7,0.2),dist:3.2,h:1.6,ang:48}, build(scene){ return adMachine(scene,true); }};

// ---------- ABDOS : le bassin ne bouge presque pas, c'est le dos qui s'enroule (bend) ----------
// la corde monte toujours vers la poulie : pouces en haut, boules sous les poings ; main, avant-bras et coude gardent toute la répétition la position qu'ils ont en bas, c'est le dos qui s'enroule
EX["Crunch poulie"]={ cam:{target:V(0,0.8,0.2),dist:3.8,h:1.4,ang:62}, build(scene){
  floor(scene); const man=Man(scene), {P,leve}=poste(scene,0.98,2.0), c=cable(scene), co=[0,1].map(()=>rod(scene,0.016,MAT.rope)), bo=[0,1].map(()=>{ const b=sph(0.026,MAT.fonte); scene.add(b); return b; }), no=sph(0.022,MAT.chrome), tapis=box(0.62,0.02,0.95,MAT.cuir); tapis.position.set(0,0.01,-0.22); scene.add(tapis,no);
  const bas={pelvis:V(0,0.545,-0.06), foot:{L:V(-0.12,0.085,-0.47),R:V(0.12,0.085,-0.47)}, kneePole:{L:V(-0.05,-1,1),R:V(0.05,-1,1)}, footDir:{L:V(0,-0.35,-1),R:V(0,-0.35,-1)}, tete:0};
  const buste=t=>{ const T=tiltVecs(lerp(10,26,t)), q={...bas, up:T.up, fwd:T.fwd, bend:lerp(4,48,t)*D}, J=man.set({...q,hand:{L:V(-0.1,1,0.3),R:V(0.1,1,0.3)},elbowPole:{L:V(-1,-1,0.5),R:V(1,-1,0.5)}}), B=J.pelvis.clone().addScaledVector(T.up,0.25); return {q,J,A:(x,u,f)=>B.clone().addScaledVector(J.right,x).addScaledVector(J.cu,u).addScaledVector(J.cn,f)}; };
  const noeud=m=>m.clone().addScaledVector(P.clone().sub(m).normalize(),0.46), R={}; { const {J,A}=buste(1), k0=noeud(A(0,0.48,0.18)); for(const [k,s] of COTES){ const S=A(0.169*s,0.239,0), H=A(0.165*s,0.48,0.18), po=J.right.clone().multiplyScalar(0.8*s).addScaledVector(J.cu,-0.6).addScaledVector(J.cn,0.25), d=k0.clone().sub(H).normalize(), a=H.clone().sub(ik3(S,H,BRAS,AVB,po)).normalize(); R[k]={dh:H.clone().sub(S),po,pc:slerpDir(d,d.clone().addScaledVector(a,-d.dot(a)).normalize(),0.42)}; } }
  return { man, pose(t){ const {q,A}=buste(t), h={}; for(const [k,s] of COTES) h[k]=A(0.169*s,0.239,0).add(R[k].dh); const k0=noeud(h.L.clone().add(h.R).multiplyScalar(0.5));
    COTES.forEach(([k,s],i)=>{ const f=h[k].clone().addScaledVector(k0.clone().sub(h[k]).normalize(),-0.08); between(co[i],k0,f); bo[i].position.copy(f); }); no.position.copy(k0); between(c,P,k0); leve(0.04+0.3*t);
    man.set({...q,hand:h,pouce:{L:R.L.pc,R:R.R.pc},elbowPole:{L:R.L.po,R:R.R.po}}); }};
}};
// un cadre rigide articulé à hauteur du nombril porte le coussin du haut du dos et les poignées qui passent par-dessus les épaules ; le dos s'enroule avec lui
EX["Crunch machine"]={ cam:{target:V(0,0.86,0.0),dist:3.7,h:1.4,ang:62}, build(scene){
  floor(scene); const man=Man(scene), pelvis=V(0,0.65,-0.06), ti=-4, T=tiltVecs(ti), ys=pelvis.y-APP.assis-0.09, pv=pelvis.clone().addScaledVector(T.up,0.199).addScaledVector(T.fwd,-0.024); appui(coussin(scene,"assise",0.38,0.38,0.07),V(0,pelvis.y,0.02),V(0,1,0),APP.assis,0.07);
  // bâti : socle, siège, deux montants qui portent l'axe, colonne de charges derrière
  const zt=-0.72, leve=pile(scene,0,zt,0,1.55); for(const x of [-0.31,0.31]){ chassis(scene,0.06,[x,0.04,zt],[x,0.04,0.56]); chassis(scene,0.06,[x,0.04,pv.z],[x,pv.y,pv.z]); chassis(scene,0.05,[x,0.04,zt+0.12],[x,pv.y-0.12,pv.z]); } for(const z of [zt,0.56]) chassis(scene,0.06,[-0.31,0.04,z],[0.31,0.04,z]); chassis(scene,0.07,[0,0.04,zt],[0,0.04,0.56]); chassis(scene,0.08,[0,0.04,0.02],[0,ys,0.02]);
  const lo=appui(coussin(scene,"lombaires",0.28,0.15,0.06),pelvis.clone().addScaledVector(T.up,0.085),T.fwd,APP.assisDos,0.06,T.up); chassis(scene,0.05,[0,ys,-0.06],[0,ys,lo.position.z-0.05],[0,lo.position.y,lo.position.z-0.05]);
  // pieds sur la plateforme, chevilles derrière le boudin
  const pf=box(0.46,0.03,0.30,MAT.fonte); pf.position.set(0,0.125,0.37); scene.add(pf); const rl=boudin(scene,"chevilles",0.045,0.40); rl.position.set(0,0.31,0.32+APP.cheville); for(const x of [-0.22,0.22]) chassis(scene,0.04,[x,0.08,0.52],[x,0.31,0.32+APP.cheville]);
  const g=new THREE.Group(), m=new THREE.Group(); g.position.copy(pv); m.position.set(0,0.051,0.024); g.add(m); scene.add(g); for(const s of [-1,1]){ const c=cyl(0.06,0.06,0.05,MAT.fonte,24); c.rotation.z=Math.PI/2; c.position.set(0.31*s,0,0); g.add(c); chassis(m,0.045,[0.265*s,-0.051,-0.024],[0.265*s,0.22,-0.235],[0.22*s,0.44,-0.20],[0.22*s,0.44,0.05]); fixed(m,0.0175,V(0.22*s,0.44,0.06),V(0.22*s,0.44,0.25),MAT.cuir); } chassis(m,0.045,[-0.265,0.22,-0.235],[0.265,0.22,-0.235]);
  appui(coussin(m,"dossier",0.34,0.22,0.07),V(0,0.20,0),V(0,0,1),APP.assisDos,0.07,V(0,1,0)); const came=cyl(0.12,0.12,0.025,MAT.fonte,30); came.rotation.z=Math.PI/2; came.position.set(0.36,0,0); g.add(came); const pr=poulie(scene,0.36,pv.y+0.12,zt); chassis(scene,0.04,[0.17,pr.y,zt],[0.34,pr.y,zt]); between(cable(scene),V(0.36,pv.y+0.12,pv.z),pr);
  return { man, pose(t){ const b=lerp(0,52,t)*D, h={}, pc={}; g.rotation.x=ti*D+b; g.updateMatrixWorld(true); for(const [k,s] of COTES){ h[k]=m.localToWorld(V(0.22*s,0.44,0.16)); pc[k]=V(0,0,-1).applyQuaternion(g.quaternion); } leve(0.04+0.38*t); const po=s=>V(0.35*s,-1,0.45).applyQuaternion(g.quaternion);
    man.set({pelvis, up:T.up, fwd:T.fwd, bend:b, tete:0, hand:h, pouce:pc, foot:{L:V(-0.13,0.21,0.32),R:V(0.13,0.21,0.32)}, elbowPole:{L:po(-1),R:po(1)}, kneePole:{L:V(-0.15,0.6,1),R:V(0.15,0.6,1)}, footDir:toesOut}); }};
}};
EX["Relevés de jambes suspendu"]={ cam:{target:V(0,1.35,0.05),dist:4.4,h:1.5,ang:58}, build(scene){
  floor(scene); const man=Man(scene), by=2.28; portique(scene,by,0.28);
  return { man, pose(t){ const T=tiltVecs(lerp(2,-26,t)), b=lerp(0,30,t)*D; const cu=V(0,0.25,0).applyAxisAngle(V(1,0,0),b), dz=T.up.clone().multiplyScalar(0.25).addScaledVector(T.up,0.239*Math.cos(b)).addScaledVector(T.fwd,0.239*Math.sin(b)); const S=V(0,by-0.586,lerp(0,-0.06,t)), pelvis=S.clone().sub(dz), ph=lerp(-3,96,t)*D, d=V(0,-Math.cos(ph),Math.sin(ph)), n=V(0,Math.sin(ph),Math.cos(ph)), f={}; for(const [k,s] of COTES) f[k]=pelvis.clone().addScaledVector(T.up,-0.04).add(V(0.085*s,0,0)).addScaledVector(d,0.852);
    const fd=n.clone().addScaledVector(d,0.7); man.set({pelvis, up:T.up, fwd:T.fwd, bend:b, tete:0.4, hand:{L:V(-0.28,by,0),R:V(0.28,by,0)}, foot:f, elbowPole:{L:V(-1,0,-0.2),R:V(1,0,-0.2)}, kneePole:{L:n,R:n}, footDir:{L:fd,R:fd}}); }};
}};
EX["Relevés de genoux chaise romaine"]={ cam:{target:V(0,1.15,0.05),dist:4.0,h:1.45,ang:58}, build(scene){
  floor(scene); const man=Man(scene), pelvis0=V(0,1.10,-0.02), yc=pelvis0.y+0.489-BRAS; appui(coussin(scene,"dossier",0.32,0.62,0.07),V(0,pelvis0.y+0.26,pelvis0.z),V(0,0,1),APP.assisDos,0.07,V(0,1,0)); const zb=pelvis0.z-APP.assisDos-0.13;
  for(const x of [-0.30,0.30]){ chassis(scene,0.06,[x,0.04,-0.45],[x,0.04,0.50]); chassis(scene,0.06,[x,0.04,zb],[x,1.62,zb]); appui(coussin(scene,"coude",0.10,0.30,0.06),V(x*0.80,yc,0.13),V(0,1,0),APP.coude,0.06); chassis(scene,0.05,[x,yc-APP.coude-0.085,zb],[x*0.80,yc-APP.coude-0.085,0.02],[x*0.80,yc-APP.coude-0.085,0.34]); fixed(scene,0.017,V(x*0.80,yc-APP.coude-0.085,0.335),V(x*0.80,yc+0.10,0.335),MAT.chrome); }
  chassis(scene,0.06,[-0.30,1.62,zb],[0.30,1.62,zb]); chassis(scene,0.06,[-0.30,1.30,zb],[0.30,1.30,zb]); chassis(scene,0.06,[-0.30,0.04,-0.45],[0.30,0.04,-0.45]);
  return { man, pose(t){ const ti=lerp(0,-14,t), T=tiltVecs(ti), b=lerp(0,16,t)*D, pelvis=pelvis0.clone().add(V(0,0.01*t,0.05*t)), ph=lerp(4,108,t)*D, sh=lerp(6,28,t)*D, f={}, h={}, el={}, pc={}; for(const [k,s] of COTES){ const K=pelvis.clone().addScaledVector(T.up,-0.04).add(V(0.092*s,-0.443*Math.cos(ph),0.443*Math.sin(ph))); f[k]=K.add(V(0,-0.418*Math.cos(sh),-0.418*Math.sin(sh)*(1-t)+0.02*t)); h[k]=V(0.24*s,yc+0.035,0.335); el[k]=V(0.24*s,yc,0); pc[k]=V(0,1,0); }
    man.set({pelvis, up:T.up, fwd:T.fwd, bend:b, tete:0.5, hand:h, elbow:el, pouce:pc, foot:f, kneePole:{L:V(0,0.4,1),R:V(0,0.4,1)}, footDir:{L:V(0,-0.4,1),R:V(0,-0.4,1)}}); }};
}};
EX["Mollets debout"]={ cam:{target:V(0,0.9,-0.05),dist:3.5,h:1.3,ang:62}, build(scene){
  floor(scene); const man=Man(scene), right=V(1,0,0), up=V(0,1,0), fwd=V(0,0,1); const step=box(0.56,0.12,0.20,MAT.fonte); step.position.set(0,0.06,0.207); scene.add(step);
  for(const x of [-0.27,0.27]){ chassis(scene,0.06,[x,0.04,-0.72],[x,0.04,0.28]); chassis(scene,0.06,[x,0.04,-0.34],[x,2.02,-0.34]); } chassis(scene,0.06,[-0.27,2.02,-0.34],[0.27,2.02,-0.34]); chassis(scene,0.06,[-0.27,0.04,-0.34],[0.27,0.04,-0.34]); const leve=pile(scene,0,-0.52,0);
  const ep=[0,1].map(()=>coussin(scene,"épaulière",0.11,0.24,0.06)), br=[tube(scene,0.045),tube(scene,0.045)], tr=tube(scene,0.06), pg=[rod(scene,0.016,MAT.chrome),rod(scene,0.016,MAT.chrome)], eq=[tube(scene,0.035),tube(scene,0.035)];
  return { man, pose(t){ const b=lerp(22,-38,t)*D, ball={L:V(-0.12,0.136,0.13),R:V(0.12,0.136,0.13)}, A={}, fd={};
    for(const k of ['L','R']){ fd[k]=V(0,Math.sin(b),Math.cos(b)); A[k]=surPointe(ball[k],fd[k]); }
    const pelvis=V(0,A.L.y+0.88,A.L.z+0.02), B=(x,u,f)=>pelvis.clone().add(V(x,u,f)), hd={L:B(-0.27,0.47,0.26),R:B(0.27,0.47,0.26)}, zm=-0.27-pelvis.z;
    [-1,1].forEach((s,i)=>{ poseEp(ep[i],B(s*0.15,APP.molEp,0),fwd,up); between(br[i],B(s*0.15,APP.molEp+0.085,zm),B(s*0.15,APP.molEp+0.085,0.02)); between(eq[i],B(s*0.15,APP.molEp+0.03,0.11),B(s*0.27,0.47,0.16)); between(pg[i],B(s*0.27,0.47,0.15),B(s*0.27,0.47,0.34)); }); between(tr,B(-0.30,APP.molEp+0.085,zm),B(0.30,APP.molEp+0.085,zm)); leve(0.02+0.14*t);
    man.set({pelvis, up, fwd, hand:hd, foot:A, elbowPole:{L:V(-0.5,-1,0),R:V(0.5,-1,0)}, kneePole:kneeFwd, footDir:fd, orteils:true}); }};
}};
// le coussin, au bout d'un levier chargé de disques, pousse sur les genoux ; les mains restent sur les poignées fixes du siège
EX["Mollets assis"]={ cam:{target:V(0,0.6,0.22),dist:3.1,h:1.15,ang:66}, build(scene){
  floor(scene); const man=Man(scene), pelvis=V(0,0.61,-0.04); appui(coussin(scene,"assise",0.38,0.32,0.07),V(0,pelvis.y,0),V(0,1,0),APP.assis,0.07); const ys=pelvis.y-APP.assis-0.09;
  const plat=box(0.50,0.06,0.18,MAT.fonte); plat.position.set(0,0.13,0.527); scene.add(plat); chassis(scene,0.06,[0,0.04,-0.28],[0,0.04,0.92]); for(const z of [-0.28,0.92]) chassis(scene,0.06,[-0.28,0.04,z],[0.28,0.04,z]); chassis(scene,0.07,[0,0.04,0],[0,ys,0]); for(const x of [-0.2,0.2]) chassis(scene,0.05,[0,0.04,0.53],[x,0.08,0.53]);
  const pv=V(0,0.56,0.86); chassis(scene,0.06,[0,0.04,0.86],[0,0.56,0.86]); const ax=cyl(0.04,0.04,0.11,MAT.chrome); ax.rotation.z=Math.PI/2; ax.position.copy(pv); scene.add(ax);
  const kp=coussin(scene,"genoux",0.42,0.15,0.07), lev=tube(scene,0.05), axe=rod(scene,0.022,MAT.chrome), dq=[-0.09,-0.13,0.09,0.13].map(x=>{ const p=disque(scene,0.15,0.036); p.userData.x=x; return p; }); poignees(scene,0.26,0.56,0.04);
  return { man, pose(t){ const b=lerp(20,-34,t)*D, ball={L:V(-0.12,0.176,0.46),R:V(0.12,0.176,0.46)}, A={}, fd={};
    for(const k of ['L','R']){ fd[k]=V(0,Math.sin(b),Math.cos(b)); A[k]=surPointe(ball[k],fd[k]); }
    const J=man.set({pelvis, up:V(0,1,0), fwd:V(0,0,1), hand:{L:V(-0.26,0.56,0.04),R:V(0.26,0.56,0.04)}, foot:A, elbowPole:{L:V(-1,0,-0.6),R:V(1,0,-0.6)}, kneePole:{L:V(0,1,0.2),R:V(0,1,0.2)}, footDir:fd, orteils:true});
    const K=J.KL.clone().setX(0), u=K.clone().sub(pelvis).setX(0).normalize(), n=V(0,-u.z,u.y); appui(kp,K.clone().addScaledVector(u,-0.07),n,APP.genou,0.07); const h=kp.position.clone().addScaledVector(n,-0.06); between(lev,pv,h); const g=pv.clone().lerp(h,0.34).add(V(0,0.02,0)); between(axe,g.clone().setX(-0.17),g.clone().setX(0.17)); dq.forEach(p=>p.position.copy(g).setX(p.userData.x)); }};
}};
// =====================================================================
//  ÉTIREMENTS ET MOBILITÉ (côté droit montré pour les étirements unilatéraux)
// =====================================================================
function wall(scene,x,z,w,dir){ const b=box(dir==='x'?0.06:(w||1.4),2.2,dir==='x'?(w||1.4):0.06,MAT.floor); b.position.set(x,1.1,z); scene.add(b); }
const breath=t=>t; // t va de 0 à 1 : on accentue légèrement l'étirement
EX["Étirement pectoral à la porte"]={ cam:{target:V(0.1,1.1,0),dist:3.3,h:1.6,ang:-35}, build(scene){
  floor(scene); const man=Man(scene); fixed(scene,0.05,V(0.52,0,0.02),V(0.52,2.1,0.02)); fixed(scene,0.05,V(-0.52,0,0.02),V(-0.52,2.1,0.02)); fixed(scene,0.05,V(-0.52,2.1,0.02),V(0.52,2.1,0.02));
  return { man, pose(t){ const pz=lerp(0.08,0.18,t); const pelvis=V(-0.02,0.93,pz), T={up:V(0,1,0),fwd:V(-0.25,0,1)};
    man.set({pelvis, up:T.up, fwd:T.fwd, hand:{L:V(-0.24,0.92,pz+0.05),R:V(0.46,1.72,0.02)}, elbow:{R:V(0.46,1.43,0.02)}, foot:{L:V(-0.15,0.07,pz+0.25),R:V(0.12,0.07,pz-0.20)}, elbowPole:{L:V(-1,0,0),R:V(1,0,0)}, kneePole:kneeFwd, footDir:toesOut}); }}; }};
EX["Étirement épaule bras croisé"]={ cam:{target:V(0,1.15,0),dist:3.0,h:1.4,ang:20}, build(scene){
  floor(scene); const man=Man(scene);
  return { man, pose(t){ const hr=V(lerp(-0.22,-0.30,t),1.37,lerp(0.24,0.20,t));
    man.set({...STAND, hand:{L:V(-0.02,1.33,0.26),R:hr}, foot:feetStand(0.14), elbowPole:{L:V(-0.3,-1,0.4),R:V(0,-1,0.6)}, kneePole:kneeFwd, footDir:toesOut}); }}; }};
EX["Étirement triceps au-dessus de la tête"]={ cam:{target:V(0,1.3,0),dist:3.0,h:1.5,ang:40}, build(scene){
  floor(scene); const man=Man(scene);
  return { man, pose(t){ const E=V(lerp(0.12,0.08,t),1.72,-0.02); const H=V(lerp(0.0,-0.04,t),1.50,-0.12);
    man.set({...STAND, hand:{L:E.clone().add(V(-0.03,0.04,0.03)),R:H}, elbow:{R:E}, foot:feetStand(0.14), elbowPole:{L:V(-1,0.5,0.5),R:V(0,1,0)}, kneePole:kneeFwd, footDir:toesOut}); }}; }};
EX["Livre ouvert (rotation thoracique)"]={ cam:{target:V(-0.15,0.2,0.0),dist:2.5,h:2.2,ang:260}, build(scene){
  floor(scene); const man=Man(scene); const fwd=V(-1,0,0);
  return { man, pose(t){ const e=ease(t), tw=lerp(0,140,e)*D, up=V(0,lerp(0.20,0.06,e),-1).normalize(), pelvis=V(0,0.17,0.25);
    const base={pelvis, up, fwd, twist:TW*tw, elbowPole:{L:V(0,-1,0),R:V(0,1,0)}, kneePole:{L:V(-1,-0.2,0),R:V(-1,0.2,0)}, footDir:{L:V(0,0,1),R:V(0,0,1)},
      foot:{L:V(-0.42,0.07,0.66),R:V(-0.42,0.20,0.66)}};
    const J=man.set({...base, hand:{L:V(-0.6,0.07,-0.2),R:V(-0.6,0.2,-0.2)}});
    const hl=V(-0.57,0.07,-0.27), d0=hl.clone().add(V(0,0.09,0)).sub(J.SR).normalize();
    const hr=J.SR.clone().addScaledVector(slerpDir(d0,J.cn,Math.min(1,e*1.4)),0.57); if(hr.y<0.07) hr.y=0.07;
    man.set({...base, hand:{L:hl,R:hr}}); }};
}};
EX["Suspension passive"]={ cam:{target:V(0,1.4,0),dist:4.0,h:1.6,ang:35}, build(scene){
  floor(scene); const man=Man(scene); const by=2.25; fixed(scene,0.018,V(-0.7,by,0),V(0.7,by,0)); for(const x of [-0.7,0.7]) fixed(scene,0.04,V(x,0,0),V(x,by+0.1,0));
  return { man, pose(t){ const sh=lerp(0.03,0.06,t); const C=V(0,by-0.555-sh+0.02,0), pelvis=C.clone().add(V(0,-0.5,0));
    man.set({pelvis, up:V(0,1,0), fwd:V(0,0,1), shrug:sh, hand:{L:V(-0.32,by,0),R:V(0.32,by,0)}, foot:{L:pelvis.clone().add(V(-0.11,-0.85,0.05)),R:pelvis.clone().add(V(0.11,-0.85,0.05))}, elbowPole:{L:V(-1,0,0),R:V(1,0,0)}, kneePole:kneeFwd, footDir:{L:V(0,-0.6,1),R:V(0,-0.6,1)}}); }}; }};
EX["Posture de l'enfant latérale"]={ cam:{target:V(0,0.3,0.2),dist:3.0,h:1.4,ang:60}, build(scene){
  floor(scene); const man=Man(scene);
  return { man, pose(t){ const pelvis=V(0,lerp(0.34,0.30,t),-0.20); const up=V(lerp(-0.1,-0.35,t),-0.28,1).normalize(), fwd=V(0,-1,-0.28).normalize();
    man.set({pelvis, up, fwd, bend:0.15, hand:{L:V(lerp(-0.30,-0.45,t),0.06,0.78),R:V(lerp(-0.12,-0.30,t),0.06,0.84)}, foot:{L:V(-0.12,0.07,-0.36),R:V(0.12,0.07,-0.36)},
      elbowPole:{L:V(0,1,0),R:V(0,1,0)}, kneePole:{L:V(0,-1,1),R:V(0,-1,1)}, footDir:{L:V(0,-0.2,-1),R:V(0,-0.2,-1)}}); }}; }};
EX["Étirement biceps au mur"]={ cam:{target:V(0.2,1.1,0),dist:3.2,h:1.5,ang:-30}, build(scene){
  floor(scene); const man=Man(scene); wall(scene,0.80,0,1.6,'x');
  return { man, pose(t){ const rot=lerp(0,25,t)*D; const fwd=V(-Math.sin(rot),0,Math.cos(rot));
    man.set({pelvis:V(0,0.93,0), up:V(0,1,0), fwd, hand:{L:V(-0.24,0.92,0.06),R:V(0.76,1.40,-0.18)}, foot:feetStand(0.14), elbowPole:{L:V(-1,0,0),R:V(0,-1,0)}, kneePole:kneeFwd, footDir:toesOut}); }}; }};
EX["Étirement avant-bras"]={ cam:{target:V(0.1,1.25,0.35),dist:2.2,h:1.45,ang:100}, build(scene){
  floor(scene); const man=Man(scene);
  return { man, pose(t){ const e=ease(t); const hr=V(0.13,1.36,0.60); const a=lerp(0,70,e)*D; // angle d'extension du poignet
    const dirR=V(0,-Math.sin(a),Math.cos(a)), nR=V(0,Math.cos(a),Math.sin(a)); // doigts : vers l'avant puis vers le bas ; paume vers le haut puis vers l'avant
    const tip=hr.clone().addScaledVector(dirR,0.09); const hl=tip.clone().addScaledVector(nR,0.035).add(V(-0.02,0,0)); // la main gauche appuie sur les doigts côté paume
    man.set({...STAND, hand:{L:hl,R:hr}, palm:{R:{dir:dirR,normal:nR},L:{dir:V(0.6,0,-0.2).addScaledVector(nR,-0.3),normal:nR.clone().negate()}}, foot:feetStand(0.14), elbowPole:{L:V(-1,-1,0),R:V(0.3,-1,0)}, kneePole:kneeFwd, footDir:toesOut}); }};
}};
// Chat-vache : mains et genoux fixes ; c'est la colonne qui s'arrondit (chat) ou se creuse (vache), la tête suit
EX["Chat-vache"]={ cam:{target:V(0,0.45,0.0),dist:3.0,h:1.05,ang:90}, build(scene){
  floor(scene); const man=Man(scene); const down=V(0,-1,0), eD=V(0,0.12,0.46).normalize(), n=V(0,0.46,-0.12).normalize(), Sc=V(0,0.62,0.24);
  return { man, pose(t){ const e=ease(t); // 0 = vache (dos creusé, tête haute), 1 = chat (dos rond, tête basse)
    const al=lerp(-22,25,e)*D; const P=Sc.clone().addScaledVector(eD,-0.5*Math.cos(al));
    const u=eD.clone().multiplyScalar(Math.cos(al)).addScaledVector(n,Math.sin(al)).normalize();
    man.set({pelvis:P, up:u, fwd:down, bend:2*al, hand:{L:V(-0.2,0.06,0.25),R:V(0.2,0.06,0.25)}, foot:{L:V(-0.12,0.07,P.z-0.46),R:V(0.12,0.07,P.z-0.46)}, elbowPole:{L:V(0,0,-1),R:V(0,0,-1)}, kneePole:{L:V(0,-1,0.3),R:V(0,-1,0.3)}, footDir:{L:V(0,-0.2,-1),R:V(0,-0.2,-1)}}); }};
}};
// Pigeon : jambe avant pliée en travers devant le bassin, jambe arrière tendue, buste qui se penche en avant
EX["Fente basse (fléchisseurs de hanche)"]={ cam:{target:V(0,0.6,0),dist:3.2,h:1.2,ang:80}, build(scene){
  floor(scene); const man=Man(scene);
  return { man, pose(t){ const pelvis=V(0,lerp(0.50,0.46,t),lerp(-0.08,0.04,t)); const C=pelvis.clone().add(V(0,0.5,0));
    man.set({pelvis, up:V(0,1,-0.05), fwd:V(0,0,1), hand:{L:V(-0.20,0.82,0.30),R:V(0.06,0.84,0.33)}, foot:{L:V(-0.12,0.07,0.42),R:V(0.13,0.07,-0.78)}, elbowPole:{L:V(-1,0,0),R:V(1,0,0)}, kneePole:{L:V(0,0,1),R:V(0,-1,0.3)}, footDir:{L:V(0,0,1),R:V(0,-0.1,-1)}}); }}; }};
EX["Étirement quadriceps debout"]={ cam:{target:V(0,1.0,0),dist:3.2,h:1.4,ang:70}, build(scene){
  floor(scene); const man=Man(scene); wall(scene,-0.72,0,1.6,'x');
  return { man, pose(t){ const f=V(0.11,lerp(0.70,0.76,t),lerp(-0.18,-0.22,t));
    man.set({...STAND, hand:{L:V(-0.66,1.30,0.05),R:f.clone().add(V(0.05,0.03,-0.04))}, foot:{L:V(-0.12,0.07,0.02),R:f}, elbowPole:{L:V(0,-1,0),R:V(1,0,0)}, kneePole:{L:V(-0.1,0,1),R:V(0,-1,0.15)}, footDir:{L:V(-0.1,0,1),R:V(0,1,-0.2)}}); }}; }};
EX["Étirement ischios sur banc"]={ cam:{target:V(0,0.8,0.2),dist:3.3,h:1.35,ang:80}, build(scene){
  floor(scene); const man=Man(scene); const b=box(0.32,0.07,0.6,MAT.pad); b.position.set(0.1,0.44,0.75); scene.add(b); fixed(scene,0.035,V(0.1,0.4,0.75),V(0.1,0,0.75));
  return { man, pose(t){ const T=tiltVecs(lerp(10,42,t)), pelvis=V(0,0.92,-0.08); const C=pelvis.clone().addScaledVector(T.up,0.5);
    man.set({pelvis, up:T.up, fwd:T.fwd, hand:{L:V(0.02,lerp(0.80,0.66,t),lerp(0.36,0.48,t)),R:V(0.18,lerp(0.80,0.66,t),lerp(0.36,0.48,t))}, foot:{L:V(-0.12,0.07,-0.05),R:V(0.10,0.52,0.72)}, elbowPole:{L:V(-1,-0.5,0),R:V(1,-0.5,0)}, kneePole:{L:V(0,0,1),R:V(0,1,0.2)}, footDir:{L:V(-0.1,0,1),R:V(0,1,0.3)}}); }}; }};
EX["Pigeon"]={ cam:{target:V(0,0.3,0.0),dist:3.2,h:1.35,ang:110}, build(scene){
  floor(scene); const man=Man(scene);
  return { man, pose(t){ const e=ease(t); const T=tiltVecs(lerp(22,62,e)), pelvis=V(0.04,0.24,0.0);
    const C=pelvis.clone().addScaledVector(T.up,0.5);
    const hand={L:V(-0.30,0.06,lerp(0.30,0.72,e)),R:V(0.30,0.06,lerp(0.30,0.72,e))};
    man.set({pelvis, up:T.up, fwd:T.fwd, hand, foot:{L:V(-0.12,0.08,-0.82),R:V(-0.22,0.08,0.32)}, elbowPole:{L:V(-0.6,0,-1),R:V(0.6,0,-1)}, kneePole:{L:V(0,-1,0),R:V(1,-0.3,0.6)}, footDir:{L:V(0,-0.15,-1),R:V(-1,-0.1,0.1)}}); }};
}};
EX["Papillon"]={ cam:{target:V(0,0.3,0.1),dist:2.8,h:1.2,ang:25}, build(scene){
  floor(scene); const man=Man(scene);
  return { man, pose(t){ const T=tiltVecs(lerp(8,28,t)), pelvis=V(0,0.16,0.0);
    man.set({pelvis, up:T.up, fwd:T.fwd, hand:{L:V(-0.07,0.12,0.34),R:V(0.07,0.12,0.34)}, foot:{L:V(-0.06,0.08,0.36),R:V(0.06,0.08,0.36)}, elbowPole:{L:V(-1,0,0),R:V(1,0,0)}, kneePole:{L:V(-1,lerp(0.4,0.2,t),0.1),R:V(1,lerp(0.4,0.2,t),0.1)}, footDir:{L:V(1,0,0.3),R:V(-1,0,0.3)}}); }}; }};
EX["Genou vers le mur (cheville)"]={ cam:{target:V(0,0.7,0.2),dist:3.2,h:1.25,ang:80}, build(scene){
  floor(scene); const man=Man(scene); wall(scene,0,0.78,1.6,'z');
  return { man, pose(t){ const pelvis=V(0,lerp(0.86,0.80,t),lerp(0.12,0.24,t));
    man.set({pelvis, up:V(0,1,0.04), fwd:V(0,0,1), hand:{L:V(-0.25,1.30,0.72),R:V(0.25,1.30,0.72)}, foot:{L:V(0.12,0.07,0.58).setX(-0.12),R:V(0.12,0.07,-0.15)}, elbowPole:{L:V(-1,-1,0),R:V(1,-1,0)}, kneePole:{L:V(0,0,1),R:V(0,0,1)}, footDir:{L:V(0,0,1),R:V(0,-0.3,1)}}); }}; }};

const ease=x=>x<=0?0:x>=1?1:x*x*(3-2*x);

const TW=1;
// Avant-bras : bras tendu devant, paume vers le haut ; l'autre main tire les doigts vers le bas (poignet en extension)

// ---------------- Contrôle de collisions (outil de vérification) ----------------
function segDist(p1,q1,p2,q2){ // distance entre segments
  const d1=new THREE.Vector3().subVectors(q1,p1), d2=new THREE.Vector3().subVectors(q2,p2), r=new THREE.Vector3().subVectors(p1,p2);
  const a=d1.dot(d1), e=d2.dot(d2), f=d2.dot(r); let s,t;
  if(a<=1e-9&&e<=1e-9) return r.length();
  if(a<=1e-9){ s=0; t=Math.min(1,Math.max(0,f/e)); } else { const c=d1.dot(r); if(e<=1e-9){ t=0; s=Math.min(1,Math.max(0,-c/a)); } else { const b=d1.dot(d2), den=a*e-b*b; s=den!==0?Math.min(1,Math.max(0,(b*f-c*e)/den)):0; t=(b*s+f)/e; if(t<0){t=0;s=Math.min(1,Math.max(0,-c/a));} else if(t>1){t=1;s=Math.min(1,Math.max(0,(b-c)/a));} } }
  return p1.clone().addScaledVector(d1,s).sub(p2.clone().addScaledVector(d2,t)).length();
}
function checkCables(scene,man){ const out=[]; const caps=man.capsules();
  scene.traverse(o=>{ if(!o.userData||!o.userData.cable||!o.userData.a) return; const a=o.userData.a, b=o.userData.b; const L=a.distanceTo(b); if(L<0.15) return;
    const b2=a.clone().lerp(b,(L-0.10)/L); // on ignore les 10 derniers cm (accroche à la main)
    for(const c of caps){ const d=segDist(a,b2,c.a,c.b); if(d<c.r) out.push(c.n+' ('+(d-c.r).toFixed(3)+')'); } });
  return out; }

window.EXO3D={EX, D, V, checkCables, makeScene(){ const s=new THREE.Scene(); s.add(new THREE.HemisphereLight(0xffffff,0x5a5a5a,1.25));
  const d=new THREE.DirectionalLight(0xffffff,1.6); d.position.set(2,4,3); s.add(d); const d2=new THREE.DirectionalLight(0xffffff,0.5); d2.position.set(-3,2,-2); s.add(d2); return s; },
  setCam(cam,c,off){ const a=(c.ang+(off||0))*D; cam.position.set(c.target.x+c.dist*Math.sin(a), c.h, c.target.z+c.dist*Math.cos(a)); cam.lookAt(c.target); }};
})();
