/* HYPE © 2026, tous droits réservés. Copie, adaptation et redistribution interdites sans accord écrit : voir LICENCE.txt */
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
function slerpDir(a,b,t){ const qa=new THREE.Quaternion().setFromUnitVectors(a.clone().normalize(), b.clone().normalize()); const q=new THREE.Quaternion().slerp(qa,t); return a.clone().normalize().applyQuaternion(q); }
const BODY={ua:0.29, fa:0.30, th:0.43, sh:0.42};
function Man(scene){
const torso=new THREE.Group(); scene.add(torso);
const hipM=sph(0.15,MAT.body); hipM.scale.set(1.15,0.75,0.8); torso.add(hipM);
const abd=cyl(0.13,0.14,0.26,MAT.body); abd.position.y=0.15; abd.scale.z=0.75; torso.add(abd);
const upper=new THREE.Group(); upper.position.y=0.25; torso.add(upper);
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
torso.position.copy(P.pelvis); torso.quaternion.copy(basisQuat(right,up,f2)); upper.rotation.set(P.bend||0,P.twist||0,P.incl||0); torso.updateMatrixWorld(true);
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
function capsules(){ const c=[{a:J.pelvis,b:J.chest,r:0.15,n:'buste'},{a:J.head,b:J.head,r:0.115,n:'tête'},{a:J.chest,b:J.neck,r:0.13,n:'poitrine'}];
for(const k of ['L','R']){ c.push({a:J['S'+k],b:J['E'+k],r:0.05,n:'bras'+k},{a:J['E'+k],b:J['H'+k],r:0.04,n:'avant-bras'+k},{a:J['Hp'+k],b:J['K'+k],r:0.075,n:'cuisse'+k},{a:J['K'+k],b:J['A'+k],r:0.05,n:'tibia'+k}); }
return c; }
return {set, capsules, J};
}
function floor(scene){ const f=new THREE.Mesh(new THREE.CircleGeometry(2.0,48),MAT.floor); f.rotation.x=-Math.PI/2; scene.add(f); }
function dumbbell(scene){ const g=new THREE.Group(); g.add(cyl(0.014,0.014,0.16,MAT.chrome)); for(const y of [-0.095,0.095]){ const p=cyl(0.058,0.058,0.055,MAT.fonte,6), b=cyl(0.04,0.04,0.065,MAT.fonte,12); p.position.y=b.position.y=y; g.add(p,b); } scene.add(g); return g; }
function placeDB(db,pos,axis){ db.position.copy(pos); db.quaternion.setFromUnitVectors(V(0,1,0),axis.clone().normalize()); }
const surPointe=(b,fd)=>V(b.x,b.y-fd.y*0.12+fd.z*0.053,b.z-fd.z*0.12-fd.y*0.053);
function poignees(scene,x,y,z,bas){ for(const s of [-1,1]){ fixed(scene,0.016,V(s*x,y,z-0.09),V(s*x,y,z+0.09)); fixed(scene,0.016,V(s*x,y,z-0.09),V(s*Math.min(x,0.19),y-(bas||0.08),z-0.09)); } }
function coussin(scene,nom,w,h,e){ const a=w/2-0.01, b=h/2-0.01, q=Math.min(0.035,a*0.9,b*0.9), f=new THREE.Shape();
f.moveTo(-a+q,-b); f.lineTo(a-q,-b); f.quadraticCurveTo(a,-b,a,-b+q); f.lineTo(a,b-q); f.quadraticCurveTo(a,b,a-q,b); f.lineTo(-a+q,b); f.quadraticCurveTo(-a,b,-a,b-q); f.lineTo(-a,-b+q); f.quadraticCurveTo(-a,-b,-a+q,-b);
const g=new THREE.ExtrudeGeometry(f,{depth:e-0.02,bevelSize:0.01,bevelThickness:0.01,bevelSegments:2,curveSegments:4}); g.translate(0,0,0.01-e/2); const m=new THREE.Mesh(g,MAT.cuir); m.name=nom; scene.add(m); return m; }
function appui(m,c,n,d,e,haut){ const z=n.clone().normalize(), x=V(1,0,0), y=new THREE.Vector3().crossVectors(z,x); if(haut&&y.dot(haut)<0){ x.negate(); y.negate(); } m.quaternion.copy(basisQuat(x,y,z)); m.position.copy(c).addScaledVector(z,-d-e/2); return m; }
function chassis(scene,l,...pts){ const out=[]; for(let i=1;i<pts.length;i++){ const a=V(...pts[i-1]), b=V(...pts[i]), u=b.clone().sub(a).normalize().multiplyScalar(l*0.45); const m=box(l,1,l,MAT.cadre); between(m,a.sub(u),b.add(u)); scene.add(m); out.push(m); } return out; }
const tube=(scene,l)=>{ const m=box(l,1,l,MAT.cadre); scene.add(m); return m; };
function disque(scene,r,e){ const g=new THREE.Group(), p=[[0.02,-0.3],[0.42,-0.3],[0.5,-0.22],[0.8,-0.22],[0.86,-0.5],[0.97,-0.5],[1,-0.35],[1,0.35],[0.97,0.5],[0.86,0.5],[0.8,0.22],[0.5,0.22],[0.42,0.3],[0.02,0.3]].map(a=>new THREE.Vector2(Math.max(0.02,a[0]*r),a[1]*e));
g.add(new THREE.Mesh(new THREE.LatheGeometry(p,36),MAT.fonte),cyl(0.032,0.032,e*0.8,MAT.chrome)); g.rotation.z=Math.PI/2; scene.add(g); return g; }
function boudin(scene,nom,r,w){ const g=new THREE.Group(), m=cyl(r,r,w,MAT.cuir,26); m.name=nom; g.add(m,cyl(0.021,0.021,w+0.05,MAT.chrome)); g.rotation.z=Math.PI/2; scene.add(g); return g; }
function pile(scene,x,z,tourne,haut0){ const g=new THREE.Group(), H=haut0||1.42, n=16, k=6, pl=new THREE.BoxGeometry(0.25,0.029,0.11), M=new THREE.Matrix4(); g.position.set(x,0,z); g.rotation.y=tourne||0; scene.add(g);
chassis(g,0.05,[-0.17,0.03,0],[-0.17,H,0],[0.17,H,0],[0.17,0.03,0]); chassis(g,0.06,[-0.17,0.03,-0.14],[-0.17,0.03,0.14]); chassis(g,0.06,[0.17,0.03,-0.14],[0.17,0.03,0.14]); chassis(g,0.05,[-0.17,0.05,0],[0.17,0.05,0]);
for(const a of [-0.085,0.085]) fixed(g,0.009,V(a,0.06,0),V(a,H,0),MAT.chrome);
const bas=new THREE.InstancedMesh(pl,MAT.fonte,n-k), haut=new THREE.InstancedMesh(pl,MAT.fonte,k); for(let i=0;i<n;i++) (i<n-k?bas:haut).setMatrixAt(i<n-k?i:i-n+k,M.makeTranslation(0,0.10+i*0.033,0)); g.add(bas,haut); const c=cable(g);
return h=>{ haut.position.y=h; between(c,V(0,0.10+n*0.033+h,0),V(0,H,0)); }; }
function poulie(scene,x,y,z){ const c=cyl(0.05,0.05,0.026,MAT.fonte,24); c.rotation.z=Math.PI/2; c.position.set(x,y,z); scene.add(c); return V(x,y,z); }
function poste(scene,z,y,av){ const k=av||-1, leve=pile(scene,0,z,0,2.15), b=box(0.09,0.14,0.07,MAT.fonte); b.position.set(0,y,z+0.06*k); scene.add(b); chassis(scene,0.05,[-0.17,y,z],[0.17,y,z]); return {P:poulie(scene,0,y,z+0.13*k),leve}; }
const epaule=(pelvis,up,fwd,k)=>pelvis.clone().addScaledVector(up,0.489).addScaledVector(new THREE.Vector3().crossVectors(up,fwd).normalize(),0.169*k);
const COTES=[["L",-1],["R",1]], BRAS=0.284, AVB=0.333;
function curl(S,s,ua,a,dx,paumeHaut){ const E=S.clone().addScaledVector(ua,BRAS), H=E.clone().add(V(dx*s,-AVB*Math.cos(a),AVB*Math.sin(a))), q=paumeHaut*Math.PI/2; return {E,H,pouce:V(0,Math.sin(a),Math.cos(a)).multiplyScalar(Math.cos(q)).add(V(s*Math.sin(q),0,0))}; }
function barreEZ(scene){ const g=new THREE.Group(), P=[[-0.58,0],[-0.27,0],[-0.10,0.045],[-0.04,0],[0.04,0],[0.10,0.045],[0.27,0],[0.58,0]]; for(let i=1;i<P.length;i++) fixed(g,0.014,V(P[i-1][0],P[i-1][1]-0.0225,0),V(P[i][0],P[i][1]-0.0225,0),MAT.chrome);
for(const x of [-0.47,-0.435,0.435,0.47]){ const d=disque(g,0.12,0.032); d.position.set(x,-0.0225,0); } scene.add(g); return (c,a)=>{ g.position.copy(c); g.rotation.x=a; }; }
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
const EX={};
const APP={hackDos:0.116,hackEp:0.555,presseDos:0.118,presseAss:0.14,assis:0.149,assisDos:0.117,ext:0.072,curl:0.087,curlCou:0.095,maintien:0.142,couBuste:0.162,couCuisse:0.095,coupied:0.03,cuisseInt:0.092,cuisseExt:0.097,molEp:0.553,tirCuisse:0.651,pupitre:0.066,cheville:0.09,coude:0.045,genou:0.077};
function poseEp(m,c,fwd,up){ const z=up.clone().negate(); m.quaternion.copy(basisQuat(new THREE.Vector3().crossVectors(fwd,z),fwd,z)); m.position.copy(c).addScaledVector(up,0.03); }
function rowingT(G){ return { cam:{target:V(0,0.80,-0.12),dist:3.6,h:2.15,ang:146}, build(scene){
floor(scene); const man=Man(scene), T=tiltVecs(50), pelvis=V(0,0.97,-0.36); const pad=appui(coussin(scene,"buste",0.26,0.42,0.07),pelvis.clone().addScaledVector(T.up,0.30),T.fwd.clone().negate(),APP.couBuste,0.07), b=pad.position.clone().addScaledVector(T.fwd,0.06);
for(const k of [-1,1]){ chassis(scene,0.05,[k*0.20,0.04,b.z+0.10],[k*0.20,b.y-0.12,b.z+0.10],[k*0.09,b.y,b.z]); chassis(scene,0.06,[k*0.20,0.04,-1.22],[k*0.20,0.04,0.42]); } for(const z of [-1.22,0.42]) chassis(scene,0.06,[-0.20,0.04,z],[0.20,0.04,z]);
const fd=V(0,0.26,0.966), fn=V(0,0.966,-0.26), ank=V(0,0.24,-0.62); for(const k of [-1,1]){ const f=box(0.14,0.03,0.30,MAT.fonte); f.position.copy(ank).addScaledVector(fd,0.05).addScaledVector(fn,-0.085).setX(k*0.14); f.quaternion.copy(basisQuat(V(1,0,0),fn,fd)); scene.add(f); chassis(scene,0.05,[k*0.20,0.04,-0.60],[k*0.16,0.12,-0.60]); }
const P0=V(0,0.12,-1.10); chassis(scene,0.06,[0,0.04,-1.22],[0,0.12,-1.10]); const pv=cyl(0.05,0.05,0.12,MAT.fonte); pv.rotation.z=Math.PI/2; pv.position.copy(P0); scene.add(pv);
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
const DEBOUT={pelvis:V(0,0.95,0), up:V(0,1,0), fwd:V(0,0,1), foot:feetStand(0.13), kneePole:kneeFwd, footDir:toesOut};
function repere(pelvis,up,fwd){ const r=new THREE.Vector3().crossVectors(up,fwd).normalize(); return {pelvis,up,fwd,d:(x,u,f)=>r.clone().multiplyScalar(x).addScaledVector(up,u).addScaledVector(fwd,f)}; }
function epauleLevee(F,s,l){ const n=l.clone().normalize(), q=x=>Math.max(0,Math.min(55,(x-30)*0.36)), a=q(Math.acos(Math.max(-1,Math.min(1,-n.dot(F.up))))/D)-2*q(Math.asin(Math.max(-1,Math.min(1,-n.dot(F.fwd))))/D);
const b=V(0.1219,0.0601,-0.0218), v=b.clone().applyAxisAngle(V(-0.5617,-0.1935,0.8044).normalize(),a*D).sub(b).multiplyScalar(1.05); return epaule(F.pelvis,F.up,F.fwd,s).add(F.d(v.x*s,v.y,v.z)); }
const uni=(...a)=>V(...a).normalize(), ortho=(v,d)=>{ const u=d.clone().normalize(); return v.clone().addScaledVector(u,-v.dot(u)).normalize(); };
function bras(F,s,ua,fa){ ua=ua.clone().normalize(); fa=fa.clone().normalize(); const S=epauleLevee(F,s,ua), E=S.clone().addScaledVector(ua,BRAS), H=E.clone().addScaledVector(fa,AVB); return {S,E,H,fa,pole:E.clone().addScaledVector(S.clone().add(H),-0.5)}; }
function plie(F,s,ua,arr,a,dx){ const u=ua.clone().normalize(), w=ortho(arr,u), fa=u.clone().multiplyScalar(Math.cos(a*D)).addScaledVector(w,Math.sin(a*D)).add(F.d(dx*s,0,0)), b=bras(F,s,u,fa); b.pouce=ortho(u.multiplyScalar(-Math.sin(a*D)).addScaledVector(w,Math.cos(a*D)),b.fa); return b; }
function corde(scene,P,n){ const R=m=>[...Array(n)].map(()=>rod(scene,0.015,m)), B=(r,m)=>[...Array(n)].map(()=>{ const b=sph(r,m); scene.add(b); return b; }), c=cable(scene), co=R(MAT.rope), bt=R(MAT.rope), pli=B(0.015,MAT.rope), bo=B(0.026,MAT.fonte), no=sph(0.02,MAT.chrome); scene.add(no);
return l=>{ const a=l.map(b=>b.H.clone().addScaledVector(b.pouce,0.055)), m=a.reduce((x,y)=>x.add(y),V(0,0,0)).multiplyScalar(1/n), e=m.distanceTo(a[0]), k0=m.clone().addScaledVector(P.clone().sub(m).normalize(),Math.sqrt(0.30*0.30-e*e)); between(c,P,k0); no.position.copy(k0);
l.forEach((b,i)=>{ const f=b.H.clone().addScaledVector(b.pouce,-0.08); between(co[i],a[i],k0); between(bt[i],a[i],f); pli[i].position.copy(a[i]); bo[i].position.copy(f); }); }; }
function etrier(scene,P){ const g=rod(scene,0.0165,MAT.cuir), v=[0,1].map(()=>rod(scene,0.007,MAT.chrome)), c=cable(scene);
return (H,ax)=>{ const a=H.clone().addScaledVector(ax,0.065), b=H.clone().addScaledVector(ax,-0.065), k=H.clone().addScaledVector(P.clone().sub(H).normalize(),0.15); between(g,b,a); between(v[0],a,k); between(v[1],b,k); between(c,P,k); }; }
function attache(scene,P){ const m=rod(scene,0.011,MAT.chrome), b=sph(0.026,MAT.fonte), a=sph(0.015,MAT.chrome), c=cable(scene); scene.add(b,a);
return q=>{ const h=q.H.clone().addScaledVector(q.pouce,0.085), l=q.H.clone().addScaledVector(q.pouce,-0.05); between(m,l,h); a.position.copy(l); b.position.copy(h); between(c,P,h); }; }
function surBanc(scene,inc){ const yb=0.44, z=inc?0.20:0.28, B=bancR(scene,inc,yb,z,true), p=V(0,yb,z).addScaledVector(B.u,inc?(APP.assis-APP.assisDos*Math.cos(inc*D))/Math.sin(inc*D):-0.06).addScaledVector(B.n,APP.assisDos), F=repere(p,B.u,B.n), x=inc?0.19:0.24;
F.bas={foot:{L:V(-x,0.07,p.z+0.50),R:V(x,0.07,p.z+0.50)}, kneePole:{L:V(-0.2,1,0.5),R:V(0.2,1,0.5)}, footDir:toesOut, tete:inc?0.3:0.15}; return F; }
const pose2=(man,F,l,plus)=>man.set({pelvis:F.pelvis, up:F.up, fwd:F.fwd, hand:{L:l[0].H,R:l[1].H}, elbowPole:{L:l[0].pole,R:l[1].pole}, pouce:{L:l[0].pouce,R:l[1].pouce}, ...F.bas, ...plus});
function devSmith(inc,dx,du,df){ return scene=>{ floor(scene); const man=Man(scene), F=surBanc(scene,inc), S=epauleLevee(F,1,F.d(0.6,-0.4,0.4)), b=S.clone().add(F.d(dx,du,df)), setBar=smithFrame(scene,b.z), yt=S.y+Math.sqrt(0.568*0.568-dx*dx-(b.z-S.z)**2);
return { man, pose(t){ const y=lerp(yt,b.y,t); setBar(y); pose2(man,F,COTES.map(([k,s])=>({H:V(b.x*s,y,b.z),pole:V(0.5*s,-1,0.3),pouce:V(-s,0,0)}))); }}; }; }
EX["Développé couché Smith"]={ cam:{target:V(0,0.75,0),dist:3.9,h:1.6,ang:52}, build:devSmith(0,0.215,-0.13,0.205) };
EX["Développé incliné Smith"]={ cam:{target:V(0,0.85,0),dist:4.0,h:1.6,ang:52}, build:devSmith(32,0.215,-0.05,0.185) };
function devHalteres(inc,b,h){ return scene=>{ floor(scene); const man=Man(scene), F=surBanc(scene,inc), dbs=[dumbbell(scene),dumbbell(scene)];
return { man, pose(t){ pose2(man,F,COTES.map(([k,s],i)=>{ const q=bras(F,s,slerpDir(F.d(b[0]*s,b[1],b[2]),V(h[0]*s,h[1],h[2]),t),V(lerp(0.05,-0.20,t)*s,1,0)); q.pouce=ortho(V(-s,0,0),q.fa); placeDB(dbs[i],q.H,q.pouce); return q; })); }}; }; }
EX["Développé couché haltères"]={ cam:{target:V(0,0.75,0.05),dist:3.4,h:1.55,ang:50}, build:devHalteres(0,[0.80,-0.55,-0.22],[0.34,1,0.05]) };
EX["Développé incliné haltères"]={ cam:{target:V(0,0.9,0.05),dist:3.5,h:1.5,ang:56}, build:devHalteres(34,[0.78,-0.60,-0.16],[0.34,1,0.10]) };
EX["Développé épaules haltères assis"]={ cam:{target:V(0,1.05,0.1),dist:3.7,h:1.45,ang:38}, build:devHalteres(78,[0.86,-0.42,0.22],[0.34,1,0.06]) };
EX["Écartés haltères banc incliné"]={ cam:{target:V(0,0.85,0.05),dist:3.5,h:1.6,ang:42}, build(scene){
floor(scene); const man=Man(scene), F=surBanc(scene,30), dbs=[dumbbell(scene),dumbbell(scene)];
return { man, pose(t){ pose2(man,F,COTES.map(([k,s],i)=>{ const d=slerpDir(F.d(0.97*s,-0.16,0.06),F.d(-0.06*s,0.10,1),t), H=epauleLevee(F,s,d).addScaledVector(d,0.575), pouce=ortho(F.up,d); placeDB(dbs[i],H,pouce); return {H,pouce,pole:F.d(lerp(0.1,1,t)*s,-0.35,lerp(-1,-0.2,t))}; })); }};
}};
function visAVis(scene,y,z){ chassis(scene,0.06,[-1.02,2.15,z],[1.02,2.15,z]); return COTES.map(([k,s])=>{ const leve=pile(scene,1.02*s,z,Math.PI/2,2.15), b=box(0.07,0.14,0.09,MAT.fonte), c=poulie(scene,0.90*s,y,z); b.position.set(0.95*s,y,z); scene.add(b); return {leve,tire:etrier(scene,c)}; }); }
function ecartes(y,ti,d0,d1,p0,p1,paumeHaut){ return scene=>{ floor(scene); const man=Man(scene), T=tiltVecs(ti), F=repere(V(0,0.93,0.02),T.up,T.fwd), vv=visAVis(scene,y,-0.22); F.bas={foot:{L:V(-0.14,0.07,0.20),R:V(0.14,0.07,-0.16)}, kneePole:kneeFwd, footDir:toesOut, tete:0.5};
return { man, pose(t){ pose2(man,F,COTES.map(([k,s],i)=>{ const m=a=>V(a[0]*s,a[1],a[2]), d=slerpDir(m(d0),m(d1),t), H=epauleLevee(F,s,d).addScaledVector(d,0.58), pouce=ortho(paumeHaut?V(s,0,0):V(0,1,0.35),d); vv[i].tire(H,pouce); vv[i].leve(0.05+0.5*t); return {H,pouce,pole:m(p0).lerp(m(p1),t)}; })); }}; }; }
EX["Écartés poulie haute vers basse"]={ cam:{target:V(0,1.08,0),dist:4.5,h:1.55,ang:24}, build:ecartes(1.95,12,[0.97,0.06,0.12],[-0.17,-0.72,0.68],[0.1,0.1,-1],[1,0.4,-0.3]) };
EX["Écartés poulie basse vers haute"]={ cam:{target:V(0,1.08,0),dist:4.5,h:1.4,ang:24}, build:ecartes(0.20,3,[0.55,-0.82,0.12],[-0.10,0.0,0.99],[0.2,0,-1],[0.35,-1,-0.1],true) };
const HANCHE=F=>({H:F.pelvis.clone().add(F.d(-0.175,0.075,0.045)), plat:{dir:F.d(0.25,-0.55,0.8),dos:F.d(-1,0.1,0.25)}, pole:F.d(-1,0,-0.55)});
const unBras=(man,F,b,plus)=>{ const l=HANCHE(F); return man.set({pelvis:F.pelvis, up:F.up, fwd:F.fwd, hand:{L:l.H,R:b.H}, plat:{L:l.plat}, elbowPole:{L:l.pole,R:b.pole}, pouce:{R:b.pouce}, ...F.bas, ...plus}); };
const lateral=(F,s,d)=>({H:epauleLevee(F,s,d).addScaledVector(d,0.59), pouce:ortho(V(0,0,1),d), pole:V(0.1*s,0.25,-1)});
EX["Élévations latérales poulie"]={ cam:{target:V(-0.15,1.02,0),dist:4.1,h:1.35,ang:20}, build(scene){
floor(scene); const man=Man(scene), F=repere(DEBOUT.pelvis,DEBOUT.up,DEBOUT.fwd), z=0.24, leve=pile(scene,-0.95,z,Math.PI/2,1.9), b=box(0.07,0.14,0.09,MAT.fonte), tire=etrier(scene,poulie(scene,-0.83,0.20,z)); b.position.set(-0.88,0.20,z); scene.add(b); F.bas={foot:DEBOUT.foot,kneePole:kneeFwd,footDir:toesOut};
return { man, pose(t){ const q=lateral(F,1,slerpDir(uni(-0.20,-0.93,0.30),uni(0.93,-0.06,0.32),t)); tire(q.H,q.pouce); leve(0.04+0.5*t); unBras(man,F,q); }};
}};
EX["Élévations latérales haltères"]={ cam:{target:V(0,1.02,0),dist:3.8,h:1.35,ang:16}, build(scene){
floor(scene); const man=Man(scene), F=repere(DEBOUT.pelvis,DEBOUT.up,DEBOUT.fwd), dbs=[dumbbell(scene),dumbbell(scene)]; F.bas={foot:DEBOUT.foot,kneePole:kneeFwd,footDir:toesOut};
return { man, pose(t){ pose2(man,F,COTES.map(([k,s],i)=>{ const q=lateral(F,s,slerpDir(uni(0.15*s,-1,0.05),uni(0.93*s,-0.06,0.32),t)); placeDB(dbs[i],q.H,q.pouce); return q; })); }};
}};
function overhead(un){ return scene=>{ floor(scene); const man=Man(scene), T=tiltVecs(45), px=un?-0.10:0, F=repere(V(px,0.86,-0.06),T.up,T.fwd), {P,leve}=poste(scene,-1.02,1.40,1), fd=uni(0.08,-0.62,0.8), tire=corde(scene,P,un?1:2);
F.bas={foot:{L:V(px-0.13,0.07,0.29),R:surPointe(V(px+0.13,0.018,-0.35),fd).setX(px+0.13)}, kneePole:{L:V(-0.1,0,1),R:V(0.1,-0.3,1)}, footDir:{L:V(-0.1,0,1),R:fd}, tete:0.35};
return { man, pose(t){ const l=COTES.map(([k,s])=>plie(F,s,F.d((un?0.02:0.04)*s,1,0.14),F.d(0,0,-1),lerp(112,24,t),un?0:-0.15)); leve(0.04+0.45*t); if(un){ tire([l[1]]); unBras(man,F,l[1]); } else { tire(l); pose2(man,F,l); } }}; }; }
EX["Extension triceps overhead poulie"]={ cam:{target:V(0,1.08,-0.1),dist:4.2,h:1.5,ang:68}, build:overhead(false) };
EX["Extension triceps overhead unilatérale poulie"]={ cam:{target:V(0,1.08,-0.1),dist:4.2,h:1.5,ang:68}, build:overhead(true) };
EX["Pushdown corde"]={ cam:{target:V(0,1.08,0.15),dist:4.0,h:1.45,ang:62}, build(scene){
floor(scene); const man=Man(scene), T=tiltVecs(14), F=repere(V(0,0.93,-0.10),T.up,T.fwd), {P,leve}=poste(scene,0.66,2.0), tire=corde(scene,P,2); F.bas={foot:{L:V(-0.14,0.07,-0.02),R:V(0.14,0.07,-0.02)},kneePole:kneeFwd,footDir:toesOut,tete:0.4};
return { man, pose(t){ const l=COTES.map(([k,s])=>plie(F,s,V(0.10*s,-1,0.10),V(0,0,1),lerp(92,7,t),lerp(-0.44,-0.10,t))); tire(l); leve(0.04+0.45*t); pose2(man,F,l,{elbow:{L:l[0].E,R:l[1].E}}); }};
}};
function pushdownUn(neutre){ return scene=>{ floor(scene); const man=Man(scene), T=tiltVecs(4), F=repere(V(-0.19,0.945,-0.06),T.up,T.fwd), {P,leve}=poste(scene,0.60,2.0), tire=(neutre?attache:etrier)(scene,P); F.bas={foot:{L:V(-0.32,0.07,-0.03),R:V(-0.06,0.07,-0.03)},kneePole:kneeFwd,footDir:toesOut,tete:0.4};
return { man, pose(t){ const q=plie(F,1,V(0.08,-1,0.06),V(0,0,1),lerp(90,7,t),0); if(neutre) tire(q); else { q.pouce=ortho(V(1,0,0),q.fa); tire(q.H,q.pouce); } leve(0.04+0.45*t); unBras(man,F,q,{elbow:{R:q.E}}); }}; }; }
EX["Pushdown unilatéral prise supination"]={ cam:{target:V(0,1.08,0.1),dist:4.0,h:1.45,ang:58}, build:pushdownUn(false) };
EX["Pushdown unilatéral prise neutre"]={ cam:{target:V(0,1.08,0.1),dist:4.0,h:1.45,ang:58}, build:pushdownUn(true) };
function presse(G){ return scene=>{ floor(scene); const man=Man(scene), T=tiltVecs(-G.ti), F=repere(V(0,0.61,-0.04),T.up,T.fwd), ys=F.pelvis.y-APP.assis-0.09, S=epaule(F.pelvis,F.up,F.fwd,1), A=S.clone().add(V(...G.a)), B=S.clone().add(V(...G.b)), P=A.clone().add(B).multiplyScalar(0.5).add(V(0,B.z-A.z,A.y-B.y).setLength(G.k)), ang=v=>Math.atan2(v.z-P.z,v.y-P.y), R=Math.hypot(A.y-P.y,A.z-P.z), a0=ang(A), da=ang(B)-a0, a1=a0+Math.atan2(Math.sin(da),Math.cos(da)), xp=G.xp||0.50, zm=Math.min(G.zm,P.z);
F.bas={foot:{L:V(-0.20,0.07,0.44),R:V(0.20,0.07,0.44)}, kneePole:{L:V(-0.25,0.4,1),R:V(0.25,0.4,1)}, footDir:toesOut, tete:0.2};
appui(coussin(scene,"assise",0.36,0.30,0.07),V(0,F.pelvis.y,-0.05),V(0,1,0),APP.assis,0.07); const dos=appui(coussin(scene,"dossier",0.28,0.70,0.07),F.pelvis.clone().addScaledVector(F.up,0.37),F.fwd,APP.assisDos,0.07,F.up), q=dos.position.clone().addScaledVector(F.fwd,-0.06), zp=zm-0.22, leve=pile(scene,0,zp,0,1.5);
chassis(scene,0.07,[0,0.04,zp],[0,0.04,0.29]); chassis(scene,0.07,[0,0.04,-0.05],[0,ys,-0.05]); chassis(scene,0.06,[0,q.y,zm],q.toArray()); for(const [x,z] of [[xp,zm],[0.26,0.29]]) chassis(scene,0.06,[-x,0.04,z],[x,0.04,z]);
for(const s of [-1,1]){ chassis(scene,0.07,[s*xp,0.04,zm],[s*xp,P.y,zm],...(P.z-zm>0.05?[[s*xp,P.y,P.z]]:[])); const h=cyl(0.055,0.055,0.09,MAT.fonte,24); h.rotation.z=Math.PI/2; h.position.set(s*xp,P.y,P.z); scene.add(h); } chassis(scene,0.06,[-xp,q.y,zm],[xp,q.y,zm]);
const lev=COTES.map(()=>tube(scene,0.05)), tr=COTES.map(()=>tube(scene,0.04)), gr=COTES.map(()=>rod(scene,0.0175,MAT.cuir));
return { man, pose(t){ const a=lerp(a0,a1,t), y=P.y+R*Math.cos(a), z=P.z+R*Math.sin(a), x=lerp(A.x,B.x,t); leve(0.04+0.45*t);
pose2(man,F,COTES.map(([k,s],i)=>{ const H=V(x*s,y,z), pouce=G.neutre?V(0,0,1):V(-s,0,0), e=H.clone().add(G.neutre?V(0,0,0.10):V(0.10*s,0,0)), Q=e.clone().setX((x+0.15)*s); between(gr[i],H.clone().addScaledVector(pouce,G.neutre?-0.08:0.08),e); between(tr[i],e,Q); between(lev[i],V(s*xp,P.y,P.z),Q); return {H,pouce,pole:V(G.po[0]*s,G.po[1],G.po[2])}; })); }}; }; }
EX["Chest press"]={ cam:{target:V(0,1.0,0.1),dist:4.1,h:1.5,ang:58}, build:presse({ti:6,a:[0.20,-0.09,0.12],b:[0.05,0.02,0.57],k:0.85,zm:-0.46,po:[1,-0.6,-0.5]}) };
EX["Développé incliné machine"]={ cam:{target:V(0,1.05,0.05),dist:4.2,h:1.5,ang:56}, build:presse({ti:28,a:[0.20,0.05,0.17],b:[0.04,0.44,0.38],k:0.60,zm:-0.70,po:[0.8,-1,-0.2]}) };
EX["Développé épaules machine"]={ cam:{target:V(0,1.12,0.05),dist:4.2,h:1.5,ang:48}, build:presse({ti:8,a:[0.25,0.13,0.08],b:[0.07,0.60,0.05],k:0.60,xp:0.60,zm:-0.50,po:[0.8,-1,0.3]}) };
EX["Dips machine assis"]={ cam:{target:V(0,0.95,0.05),dist:4.0,h:1.45,ang:54}, build:presse({ti:8,neutre:true,a:[0.11,-0.27,0.10],b:[0.09,-0.585,0.04],k:-0.60,zm:-0.50,po:[0.25,0,-1]}) };
EX["Pec deck"]={ cycle:4.2, cam:{target:V(0,1.0,0.05),dist:4.1,h:1.6,ang:32}, build(scene){
floor(scene); const man=Man(scene), T=tiltVecs(-4), F=repere(V(0,0.60,-0.02),T.up,T.fwd), ys=F.pelvis.y-APP.assis-0.09, zp=-0.48, leve=pile(scene,0,zp,0,1.80), z0=epaule(F.pelvis,F.up,F.fwd,1).z, ya=1.70; F.bas={foot:{L:V(-0.19,0.07,0.42),R:V(0.19,0.07,0.42)},kneePole:{L:V(-0.25,0.4,1),R:V(0.25,0.4,1)},footDir:toesOut,tete:0.2};
appui(coussin(scene,"assise",0.36,0.30,0.07),V(0,F.pelvis.y,-0.02),V(0,1,0),APP.assis,0.07); const dos=appui(coussin(scene,"dossier",0.28,0.70,0.07),F.pelvis.clone().addScaledVector(F.up,0.37),F.fwd,APP.assisDos,0.07,F.up), q=dos.position.clone().addScaledVector(F.fwd,-0.06);
chassis(scene,0.07,[0,0.04,zp],[0,0.04,0.28]); chassis(scene,0.06,[-0.26,0.04,0.28],[0.26,0.04,0.28]); chassis(scene,0.07,[0,0.04,-0.02],[0,ys,-0.02]); chassis(scene,0.05,[0,q.y,zp+0.05],q.toArray()); chassis(scene,0.06,[0,1.80,zp],[0,1.80,z0]); chassis(scene,0.06,[-0.17,1.80,z0],[0.17,1.80,z0]);
const G=COTES.map(([k,s])=>{ const c=cyl(0.04,0.04,0.14,MAT.fonte,24); c.position.set(0.169*s,1.76,z0); scene.add(c); return {br:tube(scene,0.04),de:tube(scene,0.035),g:rod(scene,0.0175,MAT.cuir)}; });
return { man, pose(t){ leve(0.04+0.45*t); pose2(man,F,COTES.map(([k,s],i)=>{ const g=G[i], a=lerp(93,-13,t)*D, d=V(s*Math.sin(a),0,Math.cos(a)), H=epauleLevee(F,s,d).addScaledVector(d,0.575).add(V(0,-0.05,0)), e=V(H.x,ya,H.z); between(g.br,V(0.169*s,ya,z0),e); between(g.de,e,H.clone().add(V(0,0.08,0))); between(g.g,H.clone().add(V(0,-0.07,0)),H.clone().add(V(0,0.10,0))); return {H,pouce:V(0,1,0),pole:V(lerp(0.1,1,t)*s,-0.45,lerp(-1,-0.1,t))}; })); }};
}};
EX["Élévations latérales machine"]={ cam:{target:V(0,1.0,0),dist:4.0,h:1.5,ang:28}, build(scene){
floor(scene); const man=Man(scene), F=repere(V(0,0.61,0),V(0,1,0),V(0,0,1)), ys=F.pelvis.y-APP.assis-0.09, zp=-0.52, leve=pile(scene,0,zp,0,1.5), S0=epaule(F.pelvis,F.up,F.fwd,1), zl=-0.26; F.bas={foot:{L:V(-0.19,0.07,0.44),R:V(0.19,0.07,0.44)},kneePole:{L:V(-0.25,0.4,1),R:V(0.25,0.4,1)},footDir:toesOut};
appui(coussin(scene,"assise",0.36,0.30,0.07),V(0,F.pelvis.y,-0.02),V(0,1,0),APP.assis,0.07); const dos=appui(coussin(scene,"dossier",0.24,0.62,0.07),F.pelvis.clone().addScaledVector(F.up,0.33),F.fwd,APP.assisDos,0.07,F.up);
chassis(scene,0.07,[0,0.04,zp],[0,0.04,0.29]); chassis(scene,0.06,[-0.26,0.04,0.29],[0.26,0.04,0.29]); chassis(scene,0.07,[0,0.04,-0.02],[0,ys,-0.02]); chassis(scene,0.07,[0,0.04,zl-0.10],[0,S0.y,zl-0.10]); chassis(scene,0.06,[-S0.x,S0.y,zl-0.10],[S0.x,S0.y,zl-0.10]); chassis(scene,0.05,[0,dos.position.y,zl-0.10],[0,dos.position.y,dos.position.z-0.04]);
const G=COTES.map(([k,s])=>{ const c=cyl(0.045,0.045,0.14,MAT.fonte,24); c.rotation.x=Math.PI/2; c.position.set(S0.x*s,S0.y,zl-0.05); scene.add(c); return {l:tube(scene,0.045),b:tube(scene,0.04),p:coussin(scene,"",0.13,0.10,0.05),m:tube(scene,0.03),g:rod(scene,0.0165,MAT.cuir)}; });
return { man, pose(t){ leve(0.04+0.45*t); pose2(man,F,COTES.map(([k,s],i)=>{ const g=G[i], a=lerp(16,86,t)*D, ua=V(s*Math.sin(a),-Math.cos(a),0.10).normalize(), q=bras(F,s,ua,V(0,0.05,1)), n=V(s*Math.cos(a),Math.sin(a),0), piv=V(S0.x*s,S0.y,zl), fo=q.E.clone().addScaledVector(ua,-0.05).addScaledVector(n,0.098), dsu=fo.clone().addScaledVector(n,0.045), av=dsu.clone().add(V(0,0,0.03)), ar=dsu.clone().setZ(zl), z=n.clone().negate();
g.p.quaternion.copy(basisQuat(new THREE.Vector3().crossVectors(ortho(ua,z),z),ortho(ua,z),z)); g.p.position.copy(fo); between(g.l,piv,ar); between(g.b,ar,av);
q.pouce=z; const e=q.H.clone().addScaledVector(n,0.085); between(g.g,q.H.clone().addScaledVector(n,-0.06),e); between(g.m,av,e); return q; })); }};
}};
function nuque(un){ return scene=>{ floor(scene); const man=Man(scene), F=repere(V(0,0.59,0),V(0,1,0),V(0,0,1)), yb=0.44, db=dumbbell(scene); F.bas={foot:{L:V(-0.19,0.07,0.46),R:V(0.19,0.07,0.46)},kneePole:{L:V(-0.25,0.4,1),R:V(0.25,0.4,1)},footDir:toesOut,tete:0};
appui(coussin(scene,"assise",0.34,0.30,0.07),V(0,F.pelvis.y,0),V(0,1,0),APP.assis,0.07); const dos=appui(coussin(scene,"dossier",0.28,0.36,0.07),F.pelvis.clone().add(V(0,0.16,0)),F.fwd,APP.assisDos,0.07,F.up), q=dos.position.clone().add(V(0,0,-0.06));
chassis(scene,0.06,[0,0.04,-0.40],[0,0.04,0.30]); for(const z of [-0.40,0.30]) chassis(scene,0.06,[-0.24,0.04,z],[0.24,0.04,z]); chassis(scene,0.07,[0,0.04,0],[0,yb-0.09,0]); chassis(scene,0.06,[0,yb-0.10,0.12],[0,yb-0.10,q.z],q.toArray());
return { man, pose(t){ if(un){ const b=plie(F,1,F.d(0.05,1,0.10),F.d(-0.45,0,-1),lerp(112,22,t),0); placeDB(db,b.H,b.pouce); unBras(man,F,b); return; }
const l=COTES.map(([k,s])=>plie(F,s,F.d(0.26*s,1,0.16),F.d(0,0,-1),lerp(112,30,t),0)), G=l[0].H.clone().add(l[1].H).multiplyScalar(0.5), ax=V(0,1,0), h={}, pl={}, po={};
placeDB(db,G.clone().addScaledVector(ax,-0.03),ax); COTES.forEach(([k,s],i)=>{ h[k]=G.clone().add(V(0.058*s,0,0)); pl[k]={dir:V(-s*0.55,lerp(0.1,0.45,t),-0.8),dos:V(0,-1,-0.5*t)}; po[k]=l[i].pole; }); man.set({pelvis:F.pelvis, up:F.up, fwd:F.fwd, ...F.bas, hand:h, plat:pl, elbowPole:po}); }}; }; }
EX["Extension nuque haltère deux mains"]={ cam:{target:V(0,1.05,0),dist:3.9,h:1.6,ang:118}, build:nuque(false) };
EX["Extension nuque unilatérale haltère"]={ cam:{target:V(0,1.05,0),dist:3.9,h:1.6,ang:128}, build:nuque(true) };
function dips(lest){ return scene=>{ floor(scene); const man=Man(scene), by=1.28, xh=0.27; for(const s of [-1,1]){ const x=s*xh; fixed(scene,0.018,V(x,by,-0.36),V(x,by,0.40),MAT.chrome); const g=cyl(0.0195,0.0195,0.16,MAT.cuir); g.rotation.x=Math.PI/2; g.position.set(x,by,0); scene.add(g); chassis(scene,0.06,[x,0.04,-0.52],[x,0.04,0.52]); chassis(scene,0.06,[x,0.04,-0.38],[x,by,-0.38]); chassis(scene,0.06,[x,0.04,0.42],[x,by,0.42]); } chassis(scene,0.06,[-xh,0.04,-0.52],[xh,0.04,-0.52]); chassis(scene,0.06,[-xh,0.28,-0.38],[xh,0.28,-0.38]);
let ch, di, ce; if(lest){ ch=COTES.map(()=>rod(scene,0.007,MAT.chrome)); di=disque(scene,0.17,0.045); ce=cyl(1,1,0.07,MAT.cuir,40); ce.name="ceinture"; scene.add(ce); }
return { man, pose(t){ const T=tiltVecs(lerp(8,28,t)), S=V(0,by+lerp(0.588,0.345,t),lerp(0.02,0.20,t)), p=S.clone().addScaledVector(T.up,-0.489), F=repere(p,T.up,T.fwd), q=(...a)=>p.clone().add(V(...a));
if(lest){ ce.position.copy(p).addScaledVector(T.up,0.10); ce.quaternion.copy(basisQuat(F.d(1,0,0),T.up,T.fwd)); ce.scale.set(0.178,1,0.150); const c=V(0,p.y-0.46,p.z+0.20); di.position.copy(c); COTES.forEach(([k,s],i)=>between(ch[i],ce.position.clone().add(F.d(0.07*s,0,0.138)),c.clone().add(V(0.028*s,0.16,0)))); }
man.set({pelvis:p, up:T.up, fwd:T.fwd, tete:0.6, hand:{L:V(-xh,by,0),R:V(xh,by,0)}, pouce:{L:V(0,0,1),R:V(0,0,1)}, foot:{L:q(-0.07,-0.64,-0.33),R:q(0.07,-0.62,-0.37)}, elbowPole:{L:V(-0.35,0.15,-1),R:V(0.35,0.15,-1)}, kneePole:{L:V(0,-0.3,1),R:V(0,-0.3,1)}, footDir:{L:V(0,-0.75,-0.65),R:V(0,-0.75,-0.65)}}); }}; }; }
EX["Dips lestés"]={ cam:{target:V(0,1.12,0),dist:4.3,h:1.5,ang:64}, build:dips(true) };
EX["Dips (poids du corps)"]={ cam:{target:V(0,1.12,0),dist:4.3,h:1.5,ang:64}, build:dips(false) };
function appuiBanc(scene){ floor(scene); const yb=0.44, xb=-0.15, T=tiltVecs(80); appui(coussin(scene,"banc",0.28,1.15,0.07),V(xb,yb,0.06),V(0,1,0),0,0.07);
for(const z of [-0.38,0.50]){ chassis(scene,0.05,[xb,0.04,z],[xb,yb-0.10,z]); chassis(scene,0.05,[xb-0.18,0.04,z],[xb+0.18,0.04,z]); } chassis(scene,0.05,[xb,yb-0.10,-0.42],[xb,yb-0.10,0.54]);
return {pelvis:V(0,0.91,-0.25), up:T.up, fwd:T.fwd, main:V(-0.17,yb+0.028,0.30), bas:{plat:{L:{dir:V(0.15,0,1),dos:V(0,1,0)}}, foot:{L:V(-0.12,yb+0.062,-0.43),R:V(0.17,0.07,-0.30)}, kneePole:{L:V(0,-0.4,1),R:V(0.1,0,1)}, footDir:{L:V(0,-0.1,-1),R:V(0.12,0,1)}}}; }
EX["Kickback haltère"]={ cam:{target:V(0,0.78,-0.1),dist:3.7,h:1.5,ang:74}, build(scene){
const man=Man(scene), A=appuiBanc(scene), F=repere(A.pelvis,A.up,A.fwd), db=dumbbell(scene);
return { man, pose(t){ const q=plie(F,1,V(0.20,0.02,-1),V(0,-1,0),lerp(88,8,t),0.13); placeDB(db,q.H,q.pouce); man.set({pelvis:F.pelvis, up:F.up, fwd:F.fwd, ...A.bas, hand:{L:A.main,R:q.H}, elbow:{R:q.E}, pouce:{R:q.pouce}, elbowPole:{L:V(-0.6,0,-1),R:q.pole}}); }};
}};
EX["Rowing haltère unilatéral"]={ cam:{target:V(0,0.72,0),dist:3.2,h:1.7,ang:112}, build(scene){
const man=Man(scene), A=appuiBanc(scene), db=dumbbell(scene), bas=V(0.20,0.43,0.23), haut=V(0.215,0.83,-0.05);
return { man, pose(t){ const H=bas.clone().lerp(haut,t); H.z-=0.05*Math.sin(Math.PI*t); placeDB(db,H,V(0.1,0,1));
man.set({pelvis:A.pelvis, up:A.up, fwd:A.fwd, ...A.bas, twist:0.10*t, hand:{L:A.main,R:H}, pouce:{R:V(0.1,0,1)}, elbowPole:{L:V(-0.6,0,-1),R:V(0.2,0.6,-1)}}); }};
}};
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
chassis(scene,0.07,[0,yb,-0.46],[0,yb,0.12]); for(const z of [-0.40]){ chassis(scene,0.07,[0,yb,z],[0,0.04,z]); chassis(scene,0.07,[-0.28,0.04,z],[0.28,0.04,z]); } chassis(scene,0.08,[0,0.04,-0.40],[0,0.04,1.20]); chassis(scene,0.07,[0,yb,0.08],[0,0.04,0.22]);
const fd=V(0,0.94,0.34), fn=V(0,0.34,-0.94), ank=V(0,0.36,0.64); for(const k of [-1,1]){ const f=box(0.19,0.025,0.36,MAT.fonte); f.position.copy(ank).addScaledVector(fd,0.045).addScaledVector(fn,-0.0825).setX(k*0.17); f.quaternion.copy(basisQuat(V(1,0,0),fn,fd)); scene.add(f); const q=f.position.clone().addScaledVector(fn,-0.035), h=q.clone().addScaledVector(fd,0.13); chassis(scene,0.05,[k*0.17,0.04,0.94],h.toArray()); chassis(scene,0.05,[k*0.17,0.04,0.94],q.clone().addScaledVector(fd,-0.12).toArray()); }
chassis(scene,0.07,[-0.30,0.04,0.94],[0.30,0.04,0.94]);
const zt=1.24, leve=pile(scene,0,zt,0,1.95), car=box(0.40,1.95,0.02,MAT.dark); car.position.set(0,1.0,zt+0.10); scene.add(car); const P=poulie(scene,0,0.50,0.92); chassis(scene,0.05,[0.035,0.04,1.0],[0.035,0.50,0.94]); chassis(scene,0.05,[-0.035,0.04,1.0],[-0.035,0.50,0.94]);
const c=cable(scene), g=[0,1].map(()=>rod(scene,0.0175,MAT.cuir)), v=[0,1].map(()=>rod(scene,0.010,MAT.chrome)), w=[0,1].map(()=>rod(scene,0.010,MAT.chrome)), an=fixed(scene,0.016,V(0,0,0),V(0,1,0),MAT.chrome); between(cable(scene),V(0,0.45,0.92),V(0,0.45,zt));
return { man, pose(t){ const T=tiltVecs(lerp(13,-5,t)), hc=V(0,lerp(0.93,0.815,t),lerp(0.515,0.045,t)), l=P.clone().sub(hc).normalize(), top=hc.clone().addScaledVector(l,0.16), n=V(0,l.z,-l.y), h={}, pc={}; between(c,P,top); leve(0.03+0.47*t); between(an,top.clone().addScaledVector(l,-0.03),top.clone().addScaledVector(l,0.02));
COTES.forEach(([k,s],i)=>{ h[k]=hc.clone().setX(s*0.075); pc[k]=n.clone().add(V(-s*0.12,0,0)).normalize(); const a=h[k].clone().addScaledVector(pc[k],0.07), b=h[k].clone().addScaledVector(pc[k],-0.07); between(g[i],b,a); between(v[i],a,top); between(w[i],b,top); });
man.set({pelvis, up:T.up, fwd:T.fwd, tete:0.4, hand:h, pouce:pc, foot:{L:ank.clone().setX(-0.16),R:ank.clone().setX(0.16)}, elbowPole:{L:V(-0.22,-0.55,-1),R:V(0.22,-0.55,-1)}, kneePole:{L:V(-0.2,1,0.2),R:V(0.2,1,0.2)}, footDir:{L:fd.clone().setX(-0.12),R:fd.clone().setX(0.12)}}); }};
}};
EX["Pull-over poulie"]={ cam:{target:V(0,1.05,0.15),dist:4.0,h:1.5,ang:112}, build(scene){
floor(scene); const man=Man(scene), {P,leve}=poste(scene,1.12,2.0), c=cable(scene), bar=rod(scene,0.016,MAT.chrome), et=[0,1].map(()=>rod(scene,0.006,MAT.cable));
return { man, pose(t){ const T=tiltVecs(lerp(42,28,t)), pelvis=V(0,0.90,lerp(-0.26,-0.17,t)), S=pelvis.clone().addScaledVector(T.up,0.489), an=lerp(38,-72,t)*D, H=S.clone().add(V(0,Math.sin(an),Math.cos(an)).multiplyScalar(0.585)); between(bar,H.clone().setX(-0.30),H.clone().setX(0.30));
const k0=H.clone().addScaledVector(P.clone().sub(H).normalize(),0.14); between(c,P,k0); between(et[0],k0,H.clone().setX(-0.12)); between(et[1],k0,H.clone().setX(0.12)); leve(0.04+0.6*t);
man.set({pelvis, up:T.up, fwd:T.fwd, hand:{L:H.clone().setX(-0.19),R:H.clone().setX(0.19)}, foot:{L:V(-0.14,0.07,-0.02),R:V(0.14,0.07,-0.02)}, elbowPole:{L:V(-1,0.1,-0.4),R:V(1,0.1,-0.4)}, kneePole:kneeFwd, footDir:toesOut}); }};
}};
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
EX["Reverse pec deck"]={ cycle:4.2, cam:{target:V(0,1.05,0.1),dist:3.8,h:1.75,ang:150}, build(scene){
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
EX["Squat Smith"]={ cam:{target:V(0,0.95,0),dist:3.6,h:1.35,ang:60}, build(scene){
floor(scene); const man=Man(scene); const zb=-0.05; const setBar=smithFrame(scene,zb);
return { man, pose(t){ const tilt=lerp(4,26,t), T=tiltVecs(tilt), a=tilt*D; const py=lerp(0.94,0.50,t);
const pelvis=V(0,py,zb-0.53*Math.sin(a)+0.09*Math.cos(a)); const barC=pelvis.clone().addScaledVector(T.up,0.53).addScaledVector(T.fwd,-0.09); setBar(barC.y);
man.set({pelvis, up:T.up, fwd:T.fwd, hand:{L:V(-0.43,barC.y,zb),R:V(0.43,barC.y,zb)}, foot:{L:V(-0.18,0.07,zb+0.16),R:V(0.18,0.07,zb+0.16)},
elbowPole:{L:V(-1.2,-1,-0.35),R:V(1.2,-1,-0.35)}, kneePole:{L:V(-0.35,0,1),R:V(0.35,0,1)}, footDir:{L:V(-0.25,0,1),R:V(0.25,0,1)}}); }};
}};
EX["Hack squat"]={ cam:{target:V(0,0.85,0),dist:3.6,h:1.3,ang:66}, build(scene){
floor(scene); const man=Man(scene), up=V(0,Math.cos(36*D),-Math.sin(36*D)), fwd=V(0,Math.sin(36*D),Math.cos(36*D)), P0=V(0,0.87,-0.16), right=V(1,0,0);
const R=(x,u,f)=>P0.clone().add(V(x,0,0)).addScaledVector(up,u).addScaledVector(fwd,f).toArray();
for(const x of [-0.27,0.27]){ chassis(scene,0.06,R(x,-0.72,-0.33),R(x,0.92,-0.33)); fixed(scene,0.021,V(...R(x,-0.68,-0.285)),V(...R(x,0.90,-0.285)),MAT.chrome); const h=R(x,0.90,-0.33), b=R(x,-0.70,-0.33); chassis(scene,0.06,h,[x,0.04,h[2]-0.12]); chassis(scene,0.06,[x,0.04,h[2]-0.15],[x,0.04,0.78]); chassis(scene,0.06,b,[x,0.04,b[2]]); }
const h=R(0,0.90,-0.33); chassis(scene,0.06,[-0.27,h[1],h[2]],[0.27,h[1],h[2]]); chassis(scene,0.06,[-0.27,0.04,h[2]-0.15],[0.27,0.04,h[2]-0.15]); chassis(scene,0.06,[-0.27,0.04,0.78],[0.27,0.04,0.78]);
const plat=box(0.66,0.04,0.50,MAT.fonte); const pa=26*D, fp=V(0,Math.sin(pa),Math.cos(pa)), ank=P0.clone().addScaledVector(up,-0.864).addScaledVector(fwd,0.20); plat.position.copy(ank).addScaledVector(fp,0.06).add(V(0,-Math.cos(pa),Math.sin(pa)).multiplyScalar(0.0885)); plat.rotation.x=-pa; scene.add(plat); for(const x of [-0.27,0.27]) chassis(scene,0.05,[x,0.04,0.74],[x,plat.position.y+Math.tan(pa)*(0.74-plat.position.z)-0.04,0.74]);
const back=coussin(scene,"dossier",0.36,0.80,0.07), ep=[-1,1].map(()=>coussin(scene,"épaulière",0.11,0.24,0.06)), pg=[rod(scene,0.016,MAT.chrome),rod(scene,0.016,MAT.chrome)], br=[tube(scene,0.045),tube(scene,0.045)], tr=[tube(scene,0.05),tube(scene,0.05)], eq=[tube(scene,0.035),tube(scene,0.035)], axe=rod(scene,0.024,MAT.chrome), dq=[-0.37,-0.415,0.37,0.415].map(x=>{ const p=disque(scene,0.19,0.04); p.userData.x=x; return p; });
return { man, pose(t){ const pelvis=P0.clone().addScaledVector(up,-lerp(0.0,0.385,t)), A=(x,u,f)=>pelvis.clone().add(V(x,0,0)).addScaledVector(up,u).addScaledVector(fwd,f);
appui(back,A(0,0.30,0),fwd,APP.hackDos,0.07,up); const hd={L:A(-0.27,0.50,0.27),R:A(0.27,0.50,0.27)};
[-1,1].forEach((s,i)=>{ poseEp(ep[i],A(s*0.15,APP.hackEp,-0.02),fwd,up); between(br[i],A(s*0.15,APP.hackEp+0.085,-0.24),A(s*0.15,APP.hackEp+0.085,0.02)); between(eq[i],A(s*0.15,APP.hackEp+0.03,0.09),A(s*0.27,0.50,0.17)); between(pg[i],A(s*0.27,0.50,0.16),A(s*0.27,0.50,0.35)); });
between(tr[0],A(-0.27,0.64,-0.24),A(0.27,0.64,-0.24)); between(tr[1],A(-0.27,0.02,-0.24),A(0.27,0.02,-0.24)); const g=A(0,0.02,-0.24); between(axe,g.clone().add(V(-0.45,0,0)),g.clone().add(V(0.45,0,0))); dq.forEach(p=>p.position.copy(g).setX(p.userData.x));
man.set({pelvis, up, fwd, hand:hd, foot:{L:ank.clone().setX(-0.16),R:ank.clone().setX(0.16)}, elbowPole:{L:V(-0.35,-1,0.4),R:V(0.35,-1,0.4)}, kneePole:{L:V(-0.22,0.3,1),R:V(0.22,0.3,1)}, footDir:{L:fp.clone().setX(-0.2),R:fp.clone().setX(0.2)}}); }};
}};
function presseIncl(mol){ return scene=>{
floor(scene); const man=Man(scene); const s=V(0,Math.sin(45*D),Math.cos(45*D)), pn=V(0,Math.cos(45*D),-Math.sin(45*D)), right=V(1,0,0);
const T={up:V(0,Math.sin(48*D),-Math.cos(48*D)),fwd:V(0,Math.cos(48*D),Math.sin(48*D))}, pelvis=V(0,0.60,-0.05);
const back=appui(coussin(scene,"dossier",0.44,0.80,0.08),pelvis.clone().addScaledVector(T.up,0.36),T.fwd,APP.presseDos,0.08,T.up);
const sn=V(0,Math.cos(14*D),Math.sin(14*D)), seat=appui(coussin(scene,"assise",0.44,0.34,0.08),pelvis.clone().add(V(0,0,0.06)),sn,APP.presseAss,0.08);
const r0=V(0,0.22,0.20), rl=(x,l,d)=>r0.clone().add(V(x,0,0)).addScaledVector(s,l).addScaledVector(pn,d||0).toArray(), bd=back.position.clone().addScaledVector(T.fwd,-0.06);
for(const x of [-0.40,0.40]){ chassis(scene,0.06,[x,0.04,-0.75],[x,0.04,1.50]); chassis(scene,0.07,rl(x,-0.2),rl(x,1.72)); fixed(scene,0.022,V(...rl(x,-0.05,0.05)),V(...rl(x,1.70,0.05)),MAT.chrome); const h=rl(x,1.68); chassis(scene,0.06,h,[x,0.04,h[2]]); }
const hh=rl(0,1.70); chassis(scene,0.06,[-0.40,hh[1],hh[2]],[0.40,hh[1],hh[2]]); for(const z of [-0.75,1.50]) chassis(scene,0.06,[-0.40,0.04,z],[0.40,0.04,z]);
chassis(scene,0.06,[0,0.04,-0.75],[0,bd.y-0.05,-0.62],bd.toArray()); chassis(scene,0.06,[-0.40,0.04,0.05],[0.40,0.04,0.05]); chassis(scene,0.06,[0,0.04,0.05],seat.position.clone().addScaledVector(sn,-0.07).toArray());
const sled=box(0.72,0.035,0.56,MAT.fonte), dos=[tube(scene,0.05),tube(scene,0.05)], lat=[tube(scene,0.05),tube(scene,0.05)], pat=[0,1].map(()=>{ const b=box(0.09,0.26,0.07,MAT.fonte); scene.add(b); return b; }), axe=rod(scene,0.024,MAT.chrome), pls=[-0.48,-0.525,0.48,0.525].map(x=>{ const p=disque(scene,0.22,0.042); p.userData.x=x; return p; }); scene.add(sled);
poignees(scene,0.29,pelvis.y-0.02,pelvis.z+0.12,0.12);
return { man, pose(t){ const hip=pelvis.clone().add(V(0,-0.04,0.02)), ft=hip.clone().addScaledVector(s,mol?0.80:lerp(0.80,0.42,t)).add(V(0,0.02,0.02)), b=lerp(-20,34,t)*D, fd=mol?pn.clone().multiplyScalar(Math.cos(b)).addScaledVector(s,Math.sin(b)):pn;
const c=mol?ft.clone().addScaledVector(fd,0.12).addScaledVector(s,0.053*Math.cos(b)+0.034).addScaledVector(pn,0.215-0.053*Math.sin(b)):ft.clone().addScaledVector(s,0.0875); sled.position.copy(c); sled.quaternion.copy(basisQuat(right,s,pn.clone().negate())); const g=c.clone().addScaledVector(s,0.20), a=c.clone().sub(r0), bas=a.dot(pn)-0.05;
[-1,1].forEach((k,i)=>{ between(dos[i],c.clone().addScaledVector(s,0.045).addScaledVector(pn,0.26).setX(k*0.22),c.clone().addScaledVector(s,0.045).addScaledVector(pn,-0.26).setX(k*0.22)); between(lat[i],g.clone().setX(k*0.33),c.clone().addScaledVector(s,0.045).addScaledVector(pn,-bas).setX(k*0.36)); pat[i].position.copy(c).addScaledVector(s,0.045).addScaledVector(pn,-bas).setX(k*0.40); pat[i].quaternion.copy(basisQuat(right,s,pn.clone().negate())); });
between(axe,g.clone().setX(-0.56),g.clone().setX(0.56)); pls.forEach(p=>p.position.copy(g).setX(p.userData.x));
man.set({pelvis, up:T.up, fwd:T.fwd, hand:{L:pelvis.clone().add(V(-0.29,-0.02,0.12)),R:pelvis.clone().add(V(0.29,-0.02,0.12))}, foot:{L:ft.clone().add(V(-0.15,0,0)),R:ft.clone().add(V(0.15,0,0))},
elbowPole:{L:V(-1,0,0),R:V(1,0,0)}, kneePole:{L:V(-0.2,0.7,-0.7),R:V(0.2,0.7,-0.7)}, footDir:{L:fd.clone().add(V(-0.15,0,0)),R:fd.clone().add(V(0.15,0,0))}, ...(mol?{orteils:{L:-t,R:-t}}:{})}); }};
}; }
EX["Presse à cuisses"]={ cam:{target:V(0,0.8,0.35),dist:3.8,h:1.4,ang:72}, build:presseIncl(false) };
EX["Mollets à la presse"]={ cam:{target:V(0,0.8,0.35),dist:3.8,h:1.4,ang:72}, build:presseIncl(true) };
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
EX["Leg curl allongé"]={ cam:{target:V(0,0.72,0),dist:3.5,h:1.45,ang:68}, build(scene){
floor(scene); const man=Man(scene), a=14*D, c=8*D, up=V(0,-Math.sin(a),-Math.cos(a)), fwd=V(0,-Math.cos(a),Math.sin(a)), pelvis=V(0,0.90,0.08), P=(x,u,f)=>pelvis.clone().add(V(x,0,0)).addScaledVector(up,u).addScaledVector(fwd,f);
const hip=P(0,-0.04,0), cu=V(0,-Math.sin(c),Math.cos(c)), K=hip.clone().addScaledVector(cu,0.443), cn=V(0,Math.cos(c),Math.sin(c));
const bu=appui(coussin(scene,"buste",0.27,0.56,0.07),P(0,0.24,0),fwd.clone().negate(),APP.couBuste,0.07), cs=appui(coussin(scene,"cuisses",0.40,0.30,0.07),hip.clone().addScaledVector(cu,0.17),cn,APP.couCuisse,0.07);
const b1=bu.position.clone().addScaledVector(fwd,0.06), b2=cs.position.clone().addScaledVector(cn,-0.06);
chassis(scene,0.06,[0,0.04,-0.62],[0,0.04,0.62]); for(const z of [-0.62,0.62]) chassis(scene,0.06,[-0.30,0.04,z],[0.30,0.04,z]); chassis(scene,0.06,[0,0.04,b1.z],b1.toArray(),b2.toArray(),[0,0.04,b2.z]);
chassis(scene,0.05,[0,0.04,K.z],[-0.28,0.04,K.z],[-0.28,K.y,K.z]); const came=cyl(0.075,0.075,0.03,MAT.fonte,28); came.rotation.z=Math.PI/2; came.position.set(-0.315,K.y,K.z); scene.add(came); chassis(scene,0.05,[0,0.04,0.02],[-0.60,0.04,0.02]); const leve=pile(scene,-0.64,0.02,Math.PI/2);
const m={L:P(0.25,0.60,0.34),R:P(-0.25,0.60,0.34)};
for(const g of [m.L,m.R]){ fixed(scene,0.016,g.clone().addScaledVector(up,-0.09),g.clone().addScaledVector(up,0.08),MAT.chrome); const q=g.clone().addScaledVector(up,-0.09); fixed(scene,0.016,q,V(0,q.y,q.z),MAT.chrome); } { const q=m.L.clone().addScaledVector(up,-0.09); chassis(scene,0.05,[0,q.y,q.z],b1.toArray()); }
const pad=boudin(scene,"boudin",0.05,0.34), lev=tube(scene,0.045), axe=rod(scene,0.021,MAT.chrome);
return { man, pose(t){ const th=lerp(6,112,t)*D-c, d=V(0,Math.sin(th),Math.cos(th)), n=V(0,-Math.cos(th),Math.sin(th)), ank=K.clone().addScaledVector(d,0.42);
pad.position.copy(K).addScaledVector(d,0.345).addScaledVector(n,-APP.curlCou); between(lev,V(-0.28,K.y,K.z),pad.position.clone().setX(-0.28)); between(axe,pad.position.clone().setX(-0.30),pad.position.clone().setX(0.19)); leve(0.32*t);
const fd=n.clone().addScaledVector(d,0.35); man.set({pelvis, up, fwd, tete:0.35, hand:m, foot:{L:ank.clone().setX(0.10),R:ank.clone().setX(-0.10)}, elbowPole:{L:V(1,0.1,0.5),R:V(-1,0.1,0.5)}, kneePole:{L:V(0,-1,0),R:V(0,-1,0)}, footDir:{L:fd,R:fd.clone()}}); }};
}};
function hinge(scene,smith){ floor(scene); const man=Man(scene); const zf=0.0, zb=0.13; let setBar=null, dbs=null;
if(smith==="barre"){ const p=barreLibre(scene); setBar=y=>p(V(0,y,zb)); } else if(smith) setBar=smithFrame(scene,zb); else dbs=[dumbbell(scene),dumbbell(scene)];
return { man, pose(t){ const tilt=lerp(3,74,t), T=tiltVecs(tilt); const pelvis=V(0,lerp(0.95,0.86,t),lerp(zf-0.02,zf-0.30,t));
const C=pelvis.clone().addScaledVector(T.up,0.5); const L=0.575; const hz=zb; const h={};
for(const [k,s] of [['L',-1],['R',1]]){ const S=C.clone().add(V(0.2*s,0,0)); const dz=hz-S.z, dx=0.03*s; const hy=S.y-Math.sqrt(Math.max(0.01,L*L-dz*dz-dx*dx)); h[k]=V(S.x-dx,hy,hz); }
if(smith){ setBar(h.L.y); h.L.x=-0.22; h.R.x=0.22; } else { h.L.x=-0.17; h.R.x=0.17; placeDB(dbs[0],h.L,V(1,0,0)); placeDB(dbs[1],h.R,V(1,0,0)); }
man.set({pelvis, up:T.up, fwd:T.fwd, hand:h, foot:{L:V(-0.13,0.07,zf-0.03),R:V(0.13,0.07,zf-0.03)}, elbowPole:{L:V(-0.3,0,-1),R:V(0.3,0,-1)}, kneePole:{L:V(-0.1,0,1),R:V(0.1,0,1)}, footDir:{L:V(-0.08,0,1),R:V(0.08,0,1)}}); }}; }
EX["Soulevé de terre Smith"]={ cam:{target:V(0,0.85,0),dist:3.7,h:1.3,ang:50}, build(scene){ return hinge(scene,true); }};
EX["Soulevé de terre roumain haltères"]={ cam:{target:V(0,0.85,0),dist:3.4,h:1.3,ang:72}, build(scene){ return hinge(scene,false); }};
EX["Fentes bulgares"]={ cam:{target:V(0,0.8,-0.05),dist:3.4,h:1.25,ang:75}, build(scene){
floor(scene); const man=Man(scene), yb=0.44; appui(coussin(scene,"banc",1.05,0.27,0.08),V(0,yb,-0.64),V(0,1,0),0,0.08);
for(const x of [-0.36,0.36]){ chassis(scene,0.05,[x,0.03,-0.64],[x,yb-0.10,-0.64]); chassis(scene,0.05,[x,0.03,-0.82],[x,0.03,-0.46]); } chassis(scene,0.05,[-0.45,yb-0.10,-0.64],[0.45,yb-0.10,-0.64]); const dbs=[dumbbell(scene),dumbbell(scene)];
return { man, pose(t){ const T=tiltVecs(lerp(6,16,t)), pelvis=V(0,lerp(0.885,0.56,t),lerp(0.02,-0.07,t)), C=pelvis.clone().addScaledVector(T.up,0.5);
const h={L:C.clone().add(V(-0.28,-0.57,0.03)),R:C.clone().add(V(0.28,-0.57,0.03))}; placeDB(dbs[0],h.L,V(0,0,1)); placeDB(dbs[1],h.R,V(0,0,1));
man.set({pelvis, up:T.up, fwd:T.fwd, hand:h, foot:{L:V(-0.12,0.07,0.27),R:V(0.12,yb+APP.coupied,-0.50)}, elbowPole:{L:V(-1,0,-0.3),R:V(1,0,-0.3)}, kneePole:{L:V(-0.1,0,1),R:V(0,-1,0.3)}, footDir:{L:V(-0.1,0,1),R:V(0,-0.12,-1)}}); }};
}};
EX["Fentes marchées haltères"]={ loop:5.6, cam:{target:V(0,0.75,0),dist:3.9,h:1.3,ang:72}, build(scene){
floor(scene); const man=Man(scene), dbs=[dumbbell(scene),dumbbell(scene)], SL=0.88, doux=x=>{ x=Math.max(0,Math.min(1,x)); return x*x*(3-2*x); };
const raies=Array.from({length:9},()=>{ const b=box(1,0.004,0.025,MAT.fonte); scene.add(b); return b; });
const avance=s=>SL*(s-0.5*Math.sin(2*Math.PI*s)/(2*Math.PI));
const appuiPied=(z,age)=>{ const a=66*D*doux((age-0.5)/0.72), d=V(0,-Math.sin(a),Math.cos(a)); return {p:surPointe(V(0,0.016,z+0.12),d),d}; };
return { man, pose(t){ const pas=(t%1)*2, gauche=pas<1, s=pas%1, av=avance(s), LEVE=0.22, POSE=0.80;
const avant=appuiPied(SL,s); let arr, pli=1;
if(s<LEVE) arr=appuiPied(0,1+s);
else if(s<POSE){ const u=(s-LEVE)/(POSE-LEVE); pli=1-doux(u/0.4); const o=appuiPied(0,1+LEVE), f=appuiPied(2*SL,0), k=doux(u), a=66*D*(1-doux(u/0.75))-14*D*Math.sin(Math.PI*doux((u-0.45)/0.55)); arr={p:o.p.lerp(f.p,k).add(V(0,0.13*Math.sin(Math.PI*u),0)),d:V(0,-Math.sin(a),Math.cos(a))}; }
else arr=appuiPied(2*SL,0);
const z0=0.47+av, T=tiltVecs(5), pelvis=V(0,0.565+0.385*Math.sin(Math.PI*s)**2,0), C=pelvis.clone().addScaledVector(T.up,0.5), A=gauche?"L":"R", B=gauche?"R":"L", x={L:-0.11,R:0.11}, foot={}, fd={};
for(const [k,q] of [[A,avant],[B,arr]]){ foot[k]=q.p.clone().add(V(x[k],0,-z0)); fd[k]=q.d; }
raies.forEach((b,i)=>{ const z=((i*SL/2-z0)%(4.5*SL)+4.5*SL)%(4.5*SL)-2.25*SL, w=Math.min(1.1,2*Math.sqrt(Math.max(0,3.4-z*z))); b.position.set(0,0.002,z); b.scale.x=Math.max(0.001,w); });
const h={L:C.clone().add(V(-0.28,-0.57,0.03)),R:C.clone().add(V(0.28,-0.57,0.03))}; placeDB(dbs[0],h.L,V(0,0,1)); placeDB(dbs[1],h.R,V(0,0,1));
man.set({pelvis, up:T.up, fwd:T.fwd, hand:h, foot, elbowPole:{L:V(-1,0,-0.3),R:V(1,0,-0.3)}, kneePole:{L:V(0,0,1),R:V(0,0,1)}, footDir:fd, orteils:{[A]:1,[B]:pli}}); }};
}};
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
EX["Crunch poulie"]={ cam:{target:V(0,0.8,0.2),dist:3.8,h:1.4,ang:62}, build(scene){
floor(scene); const man=Man(scene), {P,leve}=poste(scene,0.88,2.0), c=cable(scene), co=[0,1].map(()=>rod(scene,0.016,MAT.rope)), bt=[0,1].map(()=>rod(scene,0.016,MAT.rope)), pli=[0,1].map(()=>{ const b=sph(0.016,MAT.rope); scene.add(b); return b; }), bo=[0,1].map(()=>{ const b=sph(0.026,MAT.fonte); scene.add(b); return b; }), no=sph(0.022,MAT.chrome), tapis=box(0.62,0.02,0.95,MAT.cuir); tapis.position.set(0,0.01,-0.22); scene.add(tapis,no);
const bas={pelvis:V(0,0.545,-0.06), foot:{L:V(-0.12,0.085,-0.47),R:V(0.12,0.085,-0.47)}, kneePole:{L:V(-0.05,-1,1),R:V(0.05,-1,1)}, footDir:{L:V(0,-0.35,-1),R:V(0,-0.35,-1)}, tete:0};
return { man, pose(t){ const T=tiltVecs(lerp(10,24,t)), q={...bas, up:T.up, fwd:T.fwd, bend:lerp(10,46,t)*D}, J=man.set({...q,hand:{L:V(-0.1,1,0.3),R:V(0.1,1,0.3)},elbowPole:{L:V(-1,-1,0.5),R:V(1,-1,0.5)}});
const B=J.pelvis.clone().addScaledVector(T.up,0.25), dir=(x,u,f)=>J.right.clone().multiplyScalar(x).addScaledVector(J.cu,u).addScaledVector(J.cn,f), m=B.clone().add(dir(0,0.49,0.21)), k0=m.clone().addScaledVector(P.clone().sub(m).normalize(),0.50), h={}, pc={}, po={};
COTES.forEach(([k,s],i)=>{ h[k]=B.clone().add(dir(0.165*s,0.49,0.21)); pc[k]=dir(-0.08*s,0.87,-0.5).normalize(); po[k]=dir(0.5*s,-0.8,0.4); const bas=h[k].clone().addScaledVector(pc[k],-0.08), haut=h[k].clone().addScaledVector(pc[k],0.055); between(bt[i],bas,haut); bo[i].position.copy(bas); between(co[i],haut,k0); pli[i].position.copy(haut); });
no.position.copy(k0); between(c,P,k0); leve(0.04+0.3*t); man.set({...q,hand:h,pouce:pc,elbowPole:po}); }};
}};
EX["Crunch machine"]={ cam:{target:V(0,0.86,0.0),dist:3.7,h:1.4,ang:62}, build(scene){
floor(scene); const man=Man(scene), pelvis=V(0,0.65,-0.06), ti=-4, T=tiltVecs(ti), ys=pelvis.y-APP.assis-0.09, pv=pelvis.clone().addScaledVector(T.up,0.199).addScaledVector(T.fwd,-0.024); appui(coussin(scene,"assise",0.38,0.38,0.07),V(0,pelvis.y,0.02),V(0,1,0),APP.assis,0.07);
const zt=-0.72, leve=pile(scene,0,zt,0,1.55); for(const x of [-0.31,0.31]){ chassis(scene,0.06,[x,0.04,zt],[x,0.04,0.56]); chassis(scene,0.06,[x,0.04,pv.z],[x,pv.y,pv.z]); chassis(scene,0.05,[x,0.04,zt+0.12],[x,pv.y-0.12,pv.z]); } for(const z of [zt,0.56]) chassis(scene,0.06,[-0.31,0.04,z],[0.31,0.04,z]); chassis(scene,0.07,[0,0.04,zt],[0,0.04,0.56]); chassis(scene,0.08,[0,0.04,0.02],[0,ys,0.02]);
const lo=appui(coussin(scene,"lombaires",0.28,0.15,0.06),pelvis.clone().addScaledVector(T.up,0.085),T.fwd,APP.assisDos,0.06,T.up); chassis(scene,0.05,[0,ys,-0.06],[0,ys,lo.position.z-0.05],[0,lo.position.y,lo.position.z-0.05]);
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
function wall(scene,x,z,w,dir){ const b=box(dir==='x'?0.06:(w||1.4),2.2,dir==='x'?(w||1.4):0.06,MAT.floor); b.position.set(x,1.1,z); scene.add(b); }
const atteint=(S,A,B,r)=>{ const u=B.clone().sub(A), w=A.clone().sub(S), a=u.dot(u), b=2*u.dot(w), c=w.dot(w)-r*r, D=b*b-4*a*c;
const k=D<0?-b/(2*a):(-b+Math.sqrt(D))/(2*a); return A.clone().addScaledVector(u,Math.max(0,Math.min(1,k))); };
const LB=0.553;
EX["Étirement pectoral à la porte"]={ tenir:1, cam:{target:V(0.06,1.12,0),dist:3.3,h:1.5,ang:-38}, build(scene){
floor(scene); const man=Man(scene); for(const x of [-0.6,0.52]) fixed(scene,0.05,V(x,0,-0.02),V(x,2.12,-0.02)); fixed(scene,0.05,V(-0.6,2.12,-0.02),V(0.52,2.12,-0.02));
return { man, pose(t){ const E=V(0.50,1.42,-0.125), pz=lerp(-0.02,0.12,t), dz=pz-E.z, px=E.x-0.2-Math.sqrt(0.09-dz*dz), up=V(0,1,0.05);
man.set({pelvis:V(px,0.90,pz), up, fwd:V(-0.12,0,1), plat:{L:{dir:V(0.2,-1,0.3),dos:V(-1,0,0)},R:{dir:V(0,1,0),dos:V(0,0,-1)}}, hand:{L:V(px-0.23,0.91,pz+0.05),R:V(E.x+0.01,E.y+0.27,E.z)}, elbow:{R:E}, foot:{L:V(px-0.10,0.07,pz+0.27),R:V(px+0.13,0.09,pz-0.31)}, elbowPole:{L:V(-1,0,0),R:V(1,0,0)}, kneePole:kneeFwd, footDir:{L:V(-0.1,0,1),R:V(0.12,-0.25,1)}}); }}; }};
EX["Étirement épaule bras croisé"]={ tenir:1, cam:{target:V(-0.06,1.17,0),dist:2.8,h:1.4,ang:24}, build(scene){
floor(scene); const man=Man(scene);
return { man, pose(t){ const S=V(0.2,1.43,0), u=V(lerp(-0.78,-0.93,t),-0.10,lerp(0.62,0.38,t)).normalize();
man.set({...STAND, plat:{L:{dir:V(1,0.35,0),dos:V(0,0,1)},R:{dir:u,dos:V(0,1,0.3)}}, hand:{L:S.clone().addScaledVector(u,0.31).add(V(-0.03,-0.03,0.075)),R:S.clone().addScaledVector(u,LB)}, foot:feetStand(0.14), elbowPole:{L:V(-0.5,-1,0.3),R:V(0,-1,0.6)}, kneePole:kneeFwd, footDir:toesOut}); }}; }};
EX["Étirement triceps au-dessus de la tête"]={ tenir:1, cam:{target:V(0,1.3,0),dist:3.0,h:1.5,ang:40}, build(scene){
floor(scene); const man=Man(scene);
return { man, pose(t){ const E=V(lerp(0.12,0.08,t),1.72,-0.02); const H=V(lerp(0.0,-0.04,t),1.50,-0.12);
man.set({...STAND, hand:{L:E.clone().add(V(-0.03,0.04,0.03)),R:H}, elbow:{R:E}, foot:feetStand(0.14), elbowPole:{L:V(-1,0.5,0.5),R:V(0,1,0)}, kneePole:kneeFwd, footDir:toesOut}); }}; }};
EX["Livre ouvert (rotation thoracique)"]={ cycle:5, cam:{target:V(0.0,0.2,-0.02),dist:2.7,h:1.9,ang:227}, build(scene){
floor(scene); const man=Man(scene);
return { man, pose(t){ const e=ease(t), up=V(0,lerp(0.14,-0.06,e),-1).normalize(), f=lerp(4,176,e)*D, base={pelvis:V(0,0.17,0.25), up, fwd:V(-1,0,0), tete:0, twist:lerp(0,88,e)*D, elbowPole:{L:V(0,0.4,-1),R:V(0,0,1)}, kneePole:{L:V(-1,-0.2,0),R:V(-1,0.2,0)}, footDir:{L:V(0,0,1),R:V(0,0,1)}, foot:{L:V(-0.40,0.07,0.66),R:V(-0.40,0.20,0.66)}};
const hl=V(-0.52,0.07,-0.26), J=man.set({...base, hand:{L:hl,R:V(-0.5,0.2,-0.2)}}), u=V(-Math.cos(f),Math.sin(f),-0.12).normalize(), hr=J.SR.clone().addScaledVector(u,LB); if(hr.y<0.05) hr.y=0.05;
man.set({...base, plat:{L:{dir:V(-1,0,0),dos:V(0,-1,0)},R:{dir:u,dos:V(Math.sin(f),Math.cos(f),0)}}, hand:{L:hl,R:hr}}); }};
}};
EX["Suspension passive"]={ tenir:1, cam:{target:V(0,1.4,0),dist:4.0,h:1.6,ang:35}, build(scene){
floor(scene); const man=Man(scene); const by=2.25; fixed(scene,0.018,V(-0.7,by,0),V(0.7,by,0)); for(const x of [-0.7,0.7]) fixed(scene,0.04,V(x,0,0),V(x,by+0.1,0));
return { man, pose(t){ const sh=lerp(0.03,0.06,t); const C=V(0,by-0.555-sh+0.02,0), pelvis=C.clone().add(V(0,-0.5,0));
man.set({pelvis, up:V(0,1,0), fwd:V(0,0,1), shrug:sh, hand:{L:V(-0.32,by,0),R:V(0.32,by,0)}, foot:{L:pelvis.clone().add(V(-0.11,-0.85,0.05)),R:pelvis.clone().add(V(0.11,-0.85,0.05))}, elbowPole:{L:V(-1,0,0),R:V(1,0,0)}, kneePole:kneeFwd, footDir:{L:V(0,-0.6,1),R:V(0,-0.6,1)}}); }}; }};
EX["Posture de l'enfant latérale"]={ tenir:1, cam:{target:V(-0.05,0.22,0.16),dist:2.9,h:1.55,ang:52}, build(scene){
floor(scene); const man=Man(scene);
return { man, pose(t){ const pelvis=V(0,0.275,-0.24), x=lerp(0,-0.42,t), up=V(x*0.62,-0.12,1).normalize(), fwd=V(0,-1,-0.12).normalize(), d=V(x,0,1).normalize();
man.set({pelvis, up, fwd, bend:0.12, tete:0, plat:{L:{dir:d,dos:V(0,1,0)},R:{dir:d,dos:V(0,1,0)}}, hand:{L:V(-0.20+x*0.95,0.05,lerp(0.80,0.72,t)),R:V(0.18+x*0.95,0.05,lerp(0.80,0.78,t))}, foot:{L:V(-0.10,0.07,-0.275),R:V(0.10,0.07,-0.275)},
elbowPole:{L:V(-1,0.5,0),R:V(1,0.5,0)}, kneePole:{L:V(-0.45,0,1),R:V(0.45,0,1)}, footDir:{L:V(0,-0.45,-1),R:V(0,-0.45,-1)}}); }}; }};
EX["Étirement biceps au mur"]={ tenir:1, cam:{target:V(0.2,1.12,0),dist:3.2,h:1.5,ang:-13}, build(scene){
floor(scene); const man=Man(scene); wall(scene,0.80,-0.35,0.9,'x');
return { man, pose(t){ const r=lerp(4,38,t)*D, right=V(Math.cos(r),0,Math.sin(r)), H=V(0.742,1.40,-0.20), dz=0.2*right.z-H.z, px=H.x-Math.sqrt(0.29-dz*dz)-0.2*right.x, p=V(px,0.93,0), F={dir:V(0,0.25,-1),dos:V(-1,0,0)};
man.set({pelvis:p, up:V(0,1,0), fwd:V(-Math.sin(r),0,Math.cos(r)), plat:{L:{dir:V(0.2,-1,0.3),dos:V(-1,0,0)},R:F}, hand:{L:p.clone().addScaledVector(right,-0.25).add(V(0,0.03,0.05)),R:H}, foot:{L:V(px-0.14,0.07,-0.04),R:V(px+0.14,0.07,0.04)}, elbowPole:{L:V(-1,0,0),R:V(0,-1,-0.2)}, kneePole:{L:V(-0.35,0,1),R:V(-0.1,0,1)}, footDir:{L:V(-0.45,0,1),R:V(-0.15,0,1)}}); }}; }};
EX["Étirement avant-bras"]={ tenir:1, cam:{target:V(0,1.2,0.26),dist:2.5,h:1.5,ang:66}, build(scene){
floor(scene); const man=Man(scene);
return { man, pose(t){ const e=ease(t); const hr=V(0.02,1.30,0.39); const a=lerp(0,70,e)*D;
const dirR=V(0,-Math.sin(a),Math.cos(a)), nR=V(0,Math.cos(a),Math.sin(a));
const tip=hr.clone().addScaledVector(dirR,0.07); const hl=tip.clone().addScaledVector(nR,0.035).add(V(-0.02,0,0));
man.set({...STAND, hand:{L:hl,R:hr}, palm:{R:{dir:dirR,normal:nR},L:{dir:V(1,0,0.1),normal:nR.clone().negate()}}, foot:feetStand(0.14), elbowPole:{L:V(-1,-1,0),R:V(0.3,-1,0)}, kneePole:kneeFwd, footDir:toesOut}); }};
}};
EX["Chat-vache"]={ cam:{target:V(0,0.45,0.0),dist:3.0,h:1.05,ang:90}, build(scene){
floor(scene); const man=Man(scene); const down=V(0,-1,0), eD=V(0,0.12,0.46).normalize(), n=V(0,0.46,-0.12).normalize(), Sc=V(0,0.53,0.24);
return { man, pose(t){ const e=ease(t);
const al=lerp(-22,25,e)*D; const P=Sc.clone().addScaledVector(eD,-0.5*Math.cos(al));
const u=eD.clone().multiplyScalar(Math.cos(al)).addScaledVector(n,Math.sin(al)).normalize();
man.set({pelvis:P, up:u, fwd:down, bend:2*al, plat:{L:{dir:V(0,0,1),dos:V(0,1,0)},R:{dir:V(0,0,1),dos:V(0,1,0)}}, hand:{L:V(-0.2,0.06,0.23),R:V(0.2,0.06,0.23)}, foot:{L:V(-0.12,0.07,P.z-0.46),R:V(0.12,0.07,P.z-0.46)}, elbowPole:{L:V(0,0,-1),R:V(0,0,-1)}, kneePole:{L:V(0,-1,0.3),R:V(0,-1,0.3)}, footDir:{L:V(0,-0.2,-1),R:V(0,-0.2,-1)}}); }};
}};
EX["Fente basse (fléchisseurs de hanche)"]={ tenir:1, cam:{target:V(0,0.6,0),dist:3.2,h:1.2,ang:80}, build(scene){
floor(scene); const man=Man(scene);
return { man, pose(t){ const e=ease(t), pelvis=V(0,lerp(0.50,0.46,e),lerp(-0.08,0.04,e)), cuisse={dir:V(0,-0.2,1),dos:V(0,1,0.2)};
const base={pelvis, up:V(0,1,-0.05), fwd:V(0,0,1), plat:{L:cuisse,R:cuisse}, foot:{L:V(-0.12,0.07,0.42),R:V(0.13,0.07,-0.74)}, elbowPole:{L:V(-1,-0.3,0),R:V(1,-0.3,0)}, kneePole:{L:V(0,0,1),R:V(0,-1,0.3)}, footDir:{L:V(0,0,1),R:V(0,-0.6,-1)}};
const J=man.set({...base, hand:{L:V(-0.2,0.6,0.2),R:V(0,0.6,0.2)}}), K=J.KL.clone().add(V(0,0.07,0)), H=pelvis.clone().add(V(-0.1,0.02,0.05));
man.set({...base, hand:{L:atteint(J.SL,K.clone().add(V(-0.07,0,0)),H,0.50),R:atteint(J.SR,K.clone().add(V(0.06,0,0)),H,0.50)}}); }}; }};
EX["Étirement quadriceps debout"]={ tenir:1, cam:{target:V(0,1.0,0),dist:3.2,h:1.4,ang:70}, build(scene){
floor(scene); const man=Man(scene); wall(scene,-0.72,0,1.6,'x');
return { man, pose(t){ const f=V(0.11,lerp(0.84,0.88,t),lerp(-0.14,-0.18,t));
man.set({...STAND, plat:{L:{dir:V(0,1,0),dos:V(1,0,0)}}, hand:{L:V(-0.67,1.30,0.05),R:f.clone().add(V(0.05,0.03,-0.04))}, foot:{L:V(-0.12,0.07,0.02),R:f}, elbowPole:{L:V(0,-1,0),R:V(1,0,0)}, kneePole:{L:V(-0.1,0,1),R:V(0,-1,0.15)}, footDir:{L:V(-0.1,0,1),R:V(0,0.5,-1)}}); }}; }};
EX["Étirement ischios sur banc"]={ tenir:1, cam:{target:V(0,0.8,0.2),dist:3.3,h:1.35,ang:80}, build(scene){
floor(scene); const man=Man(scene); const b=box(0.32,0.07,0.6,MAT.pad); b.position.set(0.1,0.44,0.75); scene.add(b); fixed(scene,0.035,V(0.1,0.4,0.75),V(0.1,0,0.75));
return { man, pose(t){ const e=ease(t), T=tiltVecs(lerp(25,55,e)), pelvis=V(0,0.95,lerp(-0.10,-0.04,e)), A=V(0.10,0.84,-0.02), B=V(0.10,0.55,0.66);
const base={pelvis, up:T.up, fwd:T.fwd, foot:{L:V(-0.12,0.07,-0.05),R:B}, elbowPole:{L:V(-1,-0.5,0),R:V(1,-0.5,0)}, kneePole:{L:V(0,0,1),R:V(0,1,0)}, footDir:{L:V(-0.1,0,1),R:V(0,1,0.25)}, plat:{L:{dir:V(0.3,-1,0.4),dos:V(-1,0,0)},R:{dir:V(-0.3,-1,0.4),dos:V(1,0,0)}}};
const M=A.clone().lerp(B,lerp(0.10,0.40,e)), hl=M.clone().add(V(-0.05,0.06,0)), hr=M.clone().add(V(0.05,0.06,0));
man.set({...base, hand:{L:hl,R:hr}}); }}; }};
EX["Pigeon"]={ tenir:1, cam:{target:V(0,0.3,0.0),dist:3.2,h:1.35,ang:110}, build(scene){
floor(scene); const man=Man(scene);
return { man, pose(t){ const e=ease(t); const T=tiltVecs(lerp(46,62,e)), pelvis=V(0.04,0.24,0.0);
const C=pelvis.clone().addScaledVector(T.up,0.5);
const hand={L:V(-0.26,0.06,lerp(0.38,0.62,e)),R:V(0.26,0.06,lerp(0.38,0.62,e))};
man.set({pelvis, up:T.up, fwd:T.fwd, hand, plat:{L:{dir:V(0,0,1),dos:V(0,1,0)},R:{dir:V(0,0,1),dos:V(0,1,0)}}, foot:{L:V(-0.12,0.08,-0.82),R:V(-0.22,0.08,0.32)}, elbowPole:{L:V(-0.6,0,-1),R:V(0.6,0,-1)}, kneePole:{L:V(0,-1,0),R:V(1,-0.3,0.6)}, footDir:{L:V(0,-0.15,-1),R:V(-1,-0.1,0.1)}}); }};
}};
EX["Papillon"]={ tenir:1, cam:{target:V(0,0.3,0.1),dist:2.8,h:1.2,ang:25}, build(scene){
floor(scene); const man=Man(scene);
return { man, pose(t){ const T=tiltVecs(lerp(8,28,t)), pelvis=V(0,0.16,0.0);
man.set({pelvis, up:T.up, fwd:T.fwd, hand:{L:V(-0.07,0.12,0.34),R:V(0.07,0.12,0.34)}, foot:{L:V(-0.06,0.08,0.36),R:V(0.06,0.08,0.36)}, elbowPole:{L:V(-1,0,0),R:V(1,0,0)}, kneePole:{L:V(-1,lerp(0.4,0.2,t),0.1),R:V(1,lerp(0.4,0.2,t),0.1)}, footDir:{L:V(1,0,0.3),R:V(-1,0,0.3)}}); }}; }};
EX["Genou vers le mur (cheville)"]={ cam:{target:V(0,0.7,0.2),dist:3.2,h:1.25,ang:80}, build(scene){
floor(scene); const man=Man(scene); wall(scene,0,0.68,1.6,'z');
return { man, pose(t){ const e=ease(t), pelvis=V(0,lerp(0.82,0.74,e),lerp(0.20,0.24,e)), mur={dir:V(0,1,0),dos:V(0,0,-1)};
man.set({pelvis, up:V(0,1,0.06), fwd:V(0,0,1), plat:{L:mur,R:mur}, hand:{L:V(-0.22,1.28,0.62),R:V(0.22,1.28,0.62)}, foot:{L:V(-0.12,0.07,0.44),R:V(0.12,0.07,-0.26)}, elbowPole:{L:V(-1,-1,0),R:V(1,-1,0)}, kneePole:{L:V(0,0,1),R:V(0,0,1)}, footDir:{L:V(0,0,1),R:V(0,-0.3,1)}}); }}; }};
const ease=x=>x<=0?0:x>=1?1:x*x*(3-2*x);
const TW=1;
function barreLibre(scene,r){ const bar=rod(scene,0.016,MAT.chrome), d=[-0.80,-0.845,0.80,0.845].map(x=>{ const p=disque(scene,r||0.225,0.045); p.userData.x=x; return p; }); return c=>{ between(bar,V(-1.02,c.y,c.z),V(1.02,c.y,c.z)); d.forEach(p=>p.position.set(p.userData.x,c.y,c.z)); }; }
const brasSurBuste=(F,b)=>{ const T={u:F.up.clone().multiplyScalar(Math.cos(b)).addScaledVector(F.fwd,Math.sin(b)), f:F.fwd.clone().multiplyScalar(Math.cos(b)).addScaledVector(F.up,-Math.sin(b))}, O=F.pelvis.clone().addScaledVector(F.up,0.25), v=(x,u,f)=>F.d(x,0,0).addScaledVector(T.u,u).addScaledVector(T.f,f), p=(x,u,f)=>O.clone().add(v(x,u,f));
return {hand:{L:p(0.075,0.18,0.135),R:p(-0.075,0.095,0.15)}, plat:{L:{dir:v(0.9,0.35,0.05),dos:v(0,0.1,1)},R:{dir:v(-0.9,0.35,0.05),dos:v(0,0.1,1)}}, elbowPole:{L:v(-0.7,-1,0.5),R:v(0.7,-1,0.5)}}; };
const brasCroises=F=>brasSurBuste(F,0);
function ceinture(scene){ const c=cyl(1,1,0.07,MAT.cuir,40); c.name="ceinture"; scene.add(c); return F=>{ c.position.copy(F.pelvis).add(F.d(0,0.03,0)); c.quaternion.copy(basisQuat(F.d(1,0,0),F.up,F.fwd)); c.scale.set(0.186,1,0.156); }; }
function terre(G){ return scene=>{ floor(scene); const man=Man(scene), pos=barreLibre(scene), L=0.578, dx=G.x-0.169, haut=(T,p)=>{ const S=p.clone().addScaledVector(T.up,0.489); return S.y-Math.sqrt(L*L-dx*dx-(G.zb-S.z)**2); };
const T0=tiltVecs(G.a), y0=0.225-haut(T0,V(0,0,G.z)), foot={L:V(-G.p,0.07,-0.03),R:V(G.p,0.07,-0.03)}, kp={L:V(-G.k[0],0,G.k[1]),R:V(G.k[0],0,G.k[1])};
return { man, pose(t){ const m=Math.sin(t*Math.PI/2), T=tiltVecs(lerp(G.a,2,Math.pow(t,1.35))), p=V(0,lerp(y0,G.h||0.945,m),lerp(G.z,-0.015,Math.pow(t,1.25))), y=haut(T,p); pos(V(0,y,G.zb));
man.set({pelvis:p, up:T.up, fwd:T.fwd, hand:{L:V(-G.x,y,G.zb),R:V(G.x,y,G.zb)}, foot, elbowPole:{L:V(-0.4,0,-1),R:V(0.4,0,-1)}, kneePole:kp, footDir:kp}); }}; }; }
EX["Soulevé de terre barre"]={ cam:{target:V(0,0.8,0),dist:3.9,h:1.3,ang:62}, build:terre({a:62,z:-0.25,zb:0.13,x:0.25,p:0.12,k:[0.18,1]}) };
EX["Soulevé de terre sumo barre"]={ cam:{target:V(0,0.8,0),dist:3.9,h:1.3,ang:34}, build:terre({a:46,z:-0.21,zb:0.10,x:0.15,p:0.36,h:0.905,k:[0.85,1]}) };
EX["Soulevé de terre roumain barre"]={ cam:{target:V(0,0.85,0),dist:3.8,h:1.3,ang:62}, build(scene){ return hinge(scene,"barre"); }};
EX["Good morning barre"]={ cam:{target:V(0,0.9,0),dist:3.9,h:1.35,ang:66}, build(scene){
floor(scene); const man=Man(scene), pos=barreLibre(scene);
return { man, pose(t){ const T=tiltVecs(lerp(4,70,t)), F=repere(V(0,lerp(0.95,0.875,t),lerp(0.01,-0.29,t)),T.up,T.fwd), c=F.pelvis.clone().add(F.d(0,0.53,-0.09)); pos(c);
man.set({pelvis:F.pelvis, up:T.up, fwd:T.fwd, tete:0.6, hand:{L:c.clone().setX(-0.43),R:c.clone().setX(0.43)}, foot:feetStand(0.14,-0.02), elbowPole:{L:F.d(-1.2,-1,-0.35),R:F.d(1.2,-1,-0.35)}, kneePole:kneeFwd, footDir:toesOut}); }};
}};
EX["Front squat barre"]={ cam:{target:V(0,0.9,0),dist:3.9,h:1.3,ang:50}, build(scene){
floor(scene); const man=Man(scene), pos=barreLibre(scene);
return { man, pose(t){ const a=lerp(3,19,t)*D, T=tiltVecs(lerp(3,19,t)), F=repere(V(0,lerp(0.95,0.47,t),0.07-0.52*Math.sin(a)-0.11*Math.cos(a)),T.up,T.fwd), c=F.pelvis.clone().add(F.d(0,0.525,0.105)); pos(c);
man.set({pelvis:F.pelvis, up:T.up, fwd:T.fwd, tete:0.3, hand:{L:c.clone().setX(-0.235),R:c.clone().setX(0.235)}, pouce:{L:V(-1,0,0),R:V(1,0,0)}, foot:{L:V(-0.17,0.07,-0.02),R:V(0.17,0.07,-0.02)}, elbowPole:{L:F.d(-0.12,-0.25,1),R:F.d(0.12,-0.25,1)}, kneePole:{L:V(-0.42,0,1),R:V(0.42,0,1)}, footDir:{L:V(-0.3,0,1),R:V(0.3,0,1)}}); }};
}};
EX["Goblet squat haltère"]={ cam:{target:V(0,0.85,0.05),dist:3.4,h:1.25,ang:46}, build(scene){
floor(scene); const man=Man(scene), db=dumbbell(scene);
return { man, pose(t){ const a=lerp(3,22,t)*D, T=tiltVecs(lerp(3,22,t)), F=repere(V(0,lerp(0.93,0.46,t),0.0-0.46*Math.sin(a)),T.up,T.fwd), G=F.pelvis.clone().add(F.d(0,0.385,0.235)), h={}, pl={}; placeDB(db,G.clone().addScaledVector(F.up,-0.03),F.up);
for(const [k,s] of COTES){ h[k]=G.clone().add(F.d(0.06*s,0,-0.01)); pl[k]={dir:F.d(-0.35*s,0.55,0.75),dos:F.d(0.75*s,-0.75,0)}; }
man.set({pelvis:F.pelvis, up:T.up, fwd:T.fwd, tete:0.3, hand:h, plat:pl, foot:{L:V(-0.19,0.07,-0.02),R:V(0.19,0.07,-0.02)}, elbowPole:{L:F.d(-0.35,-1,0.1),R:F.d(0.35,-1,0.1)}, kneePole:{L:V(-0.5,0,1),R:V(0.5,0,1)}, footDir:{L:V(-0.4,0,1),R:V(0.4,0,1)}}); }};
}};
EX["Belt squat machine"]={ cam:{target:V(0,1.0,0.05),dist:4.2,h:1.55,ang:54}, build(scene){
floor(scene); const man=Man(scene), hp=0.28, ce=ceinture(scene), ch=COTES.map(()=>rod(scene,0.007,MAT.chrome)), c=cable(scene), an=sph(0.022,MAT.chrome), P=poulie(scene,0,0.20,-0.03), leve=pile(scene,0,-0.86,0,1.5); scene.add(an);
for(const s of [-1,1]){ const m=box(0.32,0.03,0.52,MAT.fonte); m.position.set(0.25*s,hp-0.015,0.05); scene.add(m); for(const z of [-0.18,0.28]) chassis(scene,0.05,[0.25*s,0.03,z],[0.25*s,hp-0.05,z]); chassis(scene,0.06,[0.38*s,0.04,-0.86],[0.38*s,0.04,0.62]); chassis(scene,0.06,[0.38*s,0.04,0.56],[0.38*s,1.30,0.46]); }
for(const z of [-0.86,0.60]) chassis(scene,0.06,[-0.38,0.04,z],[0.38,0.04,z]); chassis(scene,0.05,[-0.38,0.20,-0.10],[0.38,0.20,-0.10]); fixed(scene,0.018,V(-0.40,1.30,0.455),V(0.40,1.30,0.455),MAT.chrome); between(cable(scene),V(0,0.15,-0.03),V(0,0.15,-0.80));
return { man, pose(t){ const a=lerp(4,27,t)*D, T=tiltVecs(lerp(4,27,t)), F=repere(V(0,hp+lerp(0.93,0.50,t),0.02-0.40*Math.sin(a)),T.up,T.fwd), r=V(0,F.pelvis.y-0.27,F.pelvis.z+0.03); ce(F); an.position.copy(r); COTES.forEach(([k,s],i)=>between(ch[i],F.pelvis.clone().add(F.d(0.06*s,0.01,0.145)),r)); between(c,r,P); leve(0.45*(1-t)+0.03);
man.set({pelvis:F.pelvis, up:T.up, fwd:T.fwd, tete:0.4, hand:{L:V(-0.24,1.30,0.455),R:V(0.24,1.30,0.455)}, foot:{L:V(-0.21,hp+0.07,-0.02),R:V(0.21,hp+0.07,-0.02)}, elbowPole:{L:V(-0.6,-1,0),R:V(0.6,-1,0)}, kneePole:{L:V(-0.35,0,1),R:V(0.35,0,1)}, footDir:{L:V(-0.28,0,1),R:V(0.28,0,1)}}); }};
}};
EX["Pendulum squat"]={ cam:{target:V(0,0.95,-0.28),dist:4.7,h:1.45,ang:66}, build(scene){
floor(scene); const man=Man(scene), Pv=V(0,1.42,-0.95), u0=-0.60, f0=0.85, pa=24*D, fp=V(0,Math.sin(pa),Math.cos(pa)), fn=V(0,Math.cos(pa),-Math.sin(pa)), ank=V(0,0.285,0.235);
const plat=box(0.62,0.04,0.48,MAT.fonte); plat.position.copy(ank).addScaledVector(fp,0.06).addScaledVector(fn,-0.0885); plat.rotation.x=-pa; scene.add(plat);
for(const x of [-0.44,0.44]){ chassis(scene,0.07,[x,0.04,-1.40],[x,0.04,0.60]); chassis(scene,0.07,[x,0.04,-0.70],[x,1.42,-0.95],[x,0.04,-1.30]); const h=cyl(0.06,0.06,0.10,MAT.fonte,24); h.rotation.z=Math.PI/2; h.position.set(x,Pv.y,Pv.z); scene.add(h); } for(const z of [-1.40,0.60]) chassis(scene,0.06,[-0.44,0.04,z],[0.44,0.04,z]); chassis(scene,0.05,[-0.44,0.04,0.30],[0.44,0.04,0.30]); for(const x of [-0.22,0.22]) chassis(scene,0.05,[x,0.04,0.32],[x,plat.position.y-0.03,0.32]);
const back=coussin(scene,"dossier",0.36,0.80,0.07), ep=[-1,1].map(()=>coussin(scene,"épaulière",0.11,0.24,0.06)), T2=n=>[0,1].map(()=>tube(scene,n)), br=T2(0.045), eq=T2(0.035), bras1=T2(0.055), bras2=T2(0.055), tr=T2(0.05), cp=T2(0.055), pg=[0,1].map(()=>rod(scene,0.016,MAT.chrome)), axe=rod(scene,0.024,MAT.chrome), dq=[-0.56,-0.605,0.56,0.605].map(x=>{ const p=disque(scene,0.19,0.04); p.userData.x=x; return p; });
return { man, pose(t){ const T=tiltVecs(lerp(-20,6,t)), up=T.up, fwd=T.fwd, pelvis=Pv.clone().addScaledVector(up,u0).addScaledVector(fwd,f0), A=(x,u,f)=>pelvis.clone().add(V(x,0,0)).addScaledVector(up,u).addScaledVector(fwd,f), W=(x,u,f)=>Pv.clone().add(V(x,0,0)).addScaledVector(up,u).addScaledVector(fwd,f); appui(back,A(0,0.30,0),fwd,APP.hackDos,0.07,up);
[-1,1].forEach((s,i)=>{ poseEp(ep[i],A(s*0.15,APP.hackEp,-0.02),fwd,up); between(br[i],A(s*0.15,APP.hackEp+0.085,-0.24),A(s*0.15,APP.hackEp+0.085,0.02)); between(eq[i],A(s*0.15,APP.hackEp+0.03,0.09),A(s*0.27,0.50,0.17)); between(pg[i],A(s*0.27,0.50,0.16),A(s*0.27,0.50,0.35));
between(bras1[i],W(s*0.34,0,0),A(s*0.34,0.60,-0.26)); between(bras2[i],W(s*0.34,-0.05,0),A(s*0.34,0.06,-0.26)); between(cp[i],W(s*0.34,0,0),W(s*0.34,-0.12,-0.42)); });
between(tr[0],A(-0.34,0.60,-0.24),A(0.34,0.60,-0.24)); between(tr[1],A(-0.34,0.06,-0.24),A(0.34,0.06,-0.24)); const g=W(0,-0.12,-0.42); between(axe,g.clone().setX(-0.66),g.clone().setX(0.66)); dq.forEach(p=>p.position.copy(g).setX(p.userData.x));
man.set({pelvis, up, fwd, hand:{L:A(-0.27,0.50,0.27),R:A(0.27,0.50,0.27)}, foot:{L:ank.clone().setX(-0.15),R:ank.clone().setX(0.15)}, elbowPole:{L:V(-0.35,-1,0.4),R:V(0.35,-1,0.4)}, kneePole:{L:V(-0.22,0.3,1),R:V(0.22,0.3,1)}, footDir:{L:fp.clone().setX(-0.2),R:fp.clone().setX(0.2)}}); }};
}};
function hipThrust(mach){ return scene=>{ floor(scene); const man=Man(scene), yb=0.42, C=V(0,yb,-0.32), foot={L:V(-0.16,0.07,0.50),R:V(0.16,0.07,0.50)}, bou=boudin(scene,"protection",0.05,0.36);
appui(coussin(scene,"banc",mach?0.70:1.10,0.30,0.08),V(0,yb,C.z-0.15),V(0,1,0),0,0.08); const xb=mach?0.26:0.40; for(const x of [-xb,xb]){ chassis(scene,0.05,[x,0.03,C.z-0.15],[x,yb-0.11,C.z-0.15]); chassis(scene,0.05,[x,0.03,C.z-0.32],[x,0.03,C.z+(mach?0.95:0.05)]); } chassis(scene,0.05,[-xb,yb-0.11,C.z-0.15],[xb,yb-0.11,C.z-0.15]);
let pos, lev, axe, pl, pv=V(0,0.30,-0.62); if(!mach) pos=barreLibre(scene); else { lev=[0,1].map(()=>tube(scene,0.05)); axe=rod(scene,0.021,MAT.chrome); pl=[-0.50,-0.545,0.50,0.545].map(x=>{ const p=disque(scene,0.19,0.04); p.userData.x=x; return p; }); const f=box(0.60,0.03,0.34,MAT.fonte); f.position.set(0,0.015,0.55); scene.add(f); foot.L.y=foot.R.y=0.10; for(const s of [-1,1]){ chassis(scene,0.06,[s*0.40,0.03,-0.80],[s*0.40,0.03,0.40]); chassis(scene,0.06,[s*0.40,0.03,pv.z],[s*0.40,pv.y,pv.z]); const h=cyl(0.05,0.05,0.09,MAT.fonte,24); h.rotation.z=Math.PI/2; h.position.set(s*0.40,pv.y,pv.z); scene.add(h); } for(const z of [-0.80,0.40]) chassis(scene,0.06,[-0.40,0.03,z],[0.40,0.03,z]); }
return { man, pose(t){ const a=lerp(36,-2,t)*D, up=V(0,Math.sin(a),-Math.cos(a)), fwd=V(0,Math.cos(a),Math.sin(a)), F=repere(C.clone().addScaledVector(up,-0.35).addScaledVector(fwd,APP.assisDos-0.014),up,fwd), b=F.pelvis.clone().add(F.d(0,lerp(0.03,-0.01,t),lerp(0.186,0.148,t))); bou.position.copy(b);
if(pos) pos(b); else { COTES.forEach(([k,s],i)=>between(lev[i],V(s*0.40,pv.y,pv.z),b.clone().setX(s*0.40))); between(axe,b.clone().setX(-0.60),b.clone().setX(0.60)); pl.forEach(p=>p.position.copy(b).setX(p.userData.x)); }
man.set({pelvis:F.pelvis, up, fwd, tete:0, bend:lerp(0.10,0.05,t), hand:{L:b.clone().setX(-0.27),R:b.clone().setX(0.27)}, pouce:{L:V(1,0,0),R:V(-1,0,0)}, foot, elbowPole:{L:V(-1,-0.4,0),R:V(1,-0.4,0)}, kneePole:{L:V(-0.12,1,0.5),R:V(0.12,1,0.5)}, footDir:toesOut}); }}; }; }
EX["Hip thrust barre"]={ cam:{target:V(0,0.48,0.02),dist:3.4,h:0.85,ang:74}, build:hipThrust(false) };
EX["Hip thrust machine"]={ cam:{target:V(0,0.46,-0.02),dist:3.4,h:0.95,ang:70}, build:hipThrust(true) };
function sangle(scene,P){ const m=cyl(0.056,0.050,0.07,MAT.cuir,24), c=cable(scene); m.name="ceinture"; scene.add(m); return (A,K)=>{ const q=A.clone().lerp(K,0.17); m.position.copy(q); m.quaternion.setFromUnitVectors(V(0,1,0),K.clone().sub(A).normalize()); between(c,P,q.clone().addScaledVector(P.clone().sub(q).normalize(),0.055)); }; }
EX["Kickback fessier poulie"]={ cam:{target:V(0,0.85,0.05),dist:3.9,h:1.35,ang:76}, build(scene){
floor(scene); const man=Man(scene), {P,leve}=poste(scene,0.92,0.20), tire=sangle(scene,P), T=tiltVecs(28), F=repere(V(-0.02,0.925,-0.05),T.up,T.fwd); fixed(scene,0.017,V(-0.26,1.16,0.70),V(0.26,1.16,0.70),MAT.chrome); for(const x of [-0.17,0.17]) chassis(scene,0.04,[x,1.16,0.90],[x,1.16,0.72]);
return { man, pose(t){ const a=lerp(24,-34,t)*D, d=V(0,-Math.cos(a),Math.sin(a)), hip=F.pelvis.clone().add(F.d(0.10,-0.04,0)), A=hip.clone().addScaledVector(d,0.835), fd=V(0,Math.sin(a)*0.7-0.25,1); leve(0.04+0.45*t);
const J=man.set({pelvis:F.pelvis, up:F.up, fwd:F.fwd, tete:0.5, hand:{L:V(-0.20,1.16,0.70),R:V(0.20,1.16,0.70)}, foot:{L:V(-0.12,0.07,-0.06),R:A}, elbowPole:{L:V(-0.7,-1,0),R:V(0.7,-1,0)}, kneePole:{L:V(-0.1,0,1),R:V(0.05,0.1,1)}, footDir:{L:V(-0.12,0,1),R:fd}}); tire(J.AR,J.KR); }};
}};
EX["Abduction hanche poulie"]={ cam:{target:V(0,0.9,0),dist:4.1,h:1.35,ang:14}, build(scene){
floor(scene); const man=Man(scene), z=0.14, leve=pile(scene,-0.98,z,Math.PI/2,1.9), b=box(0.07,0.14,0.09,MAT.fonte), P=poulie(scene,-0.86,0.20,z), tire=sangle(scene,P), F=repere(V(-0.02,0.945,0),V(0,1,0),V(0,0,1)), l=HANCHE(F); b.position.set(-0.91,0.20,z); scene.add(b); fixed(scene,0.017,V(-0.66,1.16,0.0),V(-0.66,1.16,0.22),MAT.chrome); chassis(scene,0.04,[-0.96,1.16,z],[-0.68,1.16,z]);
return { man, pose(t){ const a=lerp(-9,33,t)*D, up=V(-0.10*t,1,0).normalize(), G=repere(F.pelvis,up,F.fwd), A=F.pelvis.clone().add(G.d(0.10,-0.04,0)).add(V(Math.sin(a),-Math.cos(a),lerp(0.17,0.10,t)).normalize().multiplyScalar(0.80)), R=F.pelvis.clone().add(G.d(0.185,0.075,0.03)); leve(0.04+0.45*t);
const J=man.set({pelvis:F.pelvis, up, fwd:F.fwd, hand:{L:V(-0.66,1.16,0.10),R}, pouce:{L:V(0,0,1)}, plat:{R:{dir:V(-0.25,-0.55,0.8),dos:V(1,0.1,0.25)}}, foot:{L:V(-0.12,0.07,0),R:A}, elbowPole:{L:V(0,-1,-0.5),R:V(1,0,-0.55)}, kneePole:{L:V(-0.1,0,1),R:V(0.05,0,1)}, footDir:{L:V(-0.12,0,1),R:V(0.06,-0.12,1)}}); tire(J.AR,J.KR); }};
}};
EX["Montées sur banc haltères"]={ cam:{target:V(0,1.08,0),dist:4.5,h:1.5,ang:72}, build(scene){
floor(scene); const man=Man(scene), hb=0.40, dbs=[dumbbell(scene),dumbbell(scene)], c=box(0.60,0.05,0.42,MAT.cuir); c.position.set(0,hb-0.025,0.20); scene.add(c); for(const x of [-0.26,0.26]) for(const z of [0.03,0.37]) chassis(scene,0.05,[x,0.02,z],[x,hb-0.06,z]); for(const x of [-0.26,0.26]) chassis(scene,0.04,[x,0.10,0.03],[x,0.10,0.37]);
return { man, pose(t){ const e=t, T=tiltVecs(lerp(20,3,e)), pelvis=V(0,lerp(0.935,hb+0.94,e),lerp(-0.13,0.14,e)), C=pelvis.clone().addScaledVector(T.up,0.489), h={}; COTES.forEach(([k,s],i)=>{ h[k]=C.clone().add(V(0.27*s,-0.575,0.02)); placeDB(dbs[i],h[k],V(0,0,1)); });
const a=lerp(34,0,Math.min(1,e*2))*D, fd=V(0,-Math.sin(a),Math.cos(a)), sol=surPointe(V(0.12,0.018,-0.24),fd), haut=V(0.12,hb+0.075,0.12), u=Math.max(0,(e-0.12)/0.88), R=sol.clone().lerp(haut,u).add(V(0,0.17*Math.sin(Math.PI*u),-0.16*Math.sin(Math.PI*u)));
man.set({pelvis, up:T.up, fwd:T.fwd, tete:0.3, hand:h, foot:{L:V(-0.12,hb+0.07,0.14),R}, elbowPole:{L:V(-1,0,-0.3),R:V(1,0,-0.3)}, kneePole:{L:V(-0.1,0,1),R:V(0.05,-0.1,1)}, footDir:{L:V(-0.1,0,1),R:fd}, orteils:{L:0,R:e<0.12?1:0}}); }};
}};
EX["Fentes Smith"]={ cam:{target:V(0,0.95,0),dist:3.9,h:1.3,ang:70}, build(scene){
floor(scene); const man=Man(scene), zb=0, setBar=smithFrame(scene,zb), T=tiltVecs(4), a=4*D;
return { man, pose(t){ const pelvis=V(0,lerp(0.86,0.53,t),zb-0.53*Math.sin(a)+0.09*Math.cos(a)), y=pelvis.clone().addScaledVector(T.up,0.53).addScaledVector(T.fwd,-0.09).y, b=lerp(38,64,t)*D, fd=V(0,-Math.sin(b),Math.cos(b)); setBar(y);
man.set({pelvis, up:T.up, fwd:T.fwd, hand:{L:V(-0.43,y,zb),R:V(0.43,y,zb)}, foot:{L:V(-0.11,0.07,0.42),R:surPointe(V(0.11,0.018,-0.27),fd)}, elbowPole:{L:V(-1.2,-1,-0.35),R:V(1.2,-1,-0.35)}, kneePole:{L:V(-0.08,0,1),R:V(0.02,-1,0.6)}, footDir:{L:V(-0.1,0,1),R:fd}}); }};
}};
EX["Mollets debout haltères"]={ cam:{target:V(0,0.85,0),dist:3.5,h:1.2,ang:62}, build(scene){
floor(scene); const man=Man(scene), step=box(0.56,0.12,0.24,MAT.fonte), dbs=[dumbbell(scene),dumbbell(scene)]; step.position.set(0,0.06,0.207); scene.add(step);
return { man, pose(t){ const b=lerp(22,-38,t)*D, A={}, fd={}, h={}; for(const [k,s] of COTES){ fd[k]=V(0,Math.sin(b),Math.cos(b)); A[k]=surPointe(V(0.12*s,0.136,0.13),fd[k]); } const pelvis=V(0,A.L.y+0.88,A.L.z+0.02); COTES.forEach(([k,s],i)=>{ h[k]=pelvis.clone().add(V(0.25*s,-0.112,0.01)); placeDB(dbs[i],h[k],V(0,0,1)); });
man.set({pelvis, up:V(0,1,0), fwd:V(0,0,1), hand:h, foot:A, elbowPole:{L:V(-0.4,0,-1),R:V(0.4,0,-1)}, kneePole:kneeFwd, footDir:fd, orteils:true}); }};
}};
EX["Extension lombaires banc 45°"]={ cam:{target:V(0,0.72,-0.05),dist:3.7,h:1.35,ang:74}, build(scene){
floor(scene); const man=Man(scene), c45=Math.SQRT1_2, d=V(0,c45,c45), av=V(0,-c45,c45), A=V(0,0.29,-0.52), hip=A.clone().addScaledVector(d,0.85), n=av.clone().negate();
const cu=appui(coussin(scene,"cuisses",0.42,0.24,0.07),hip.clone().addScaledVector(d,-0.19),n,APP.couCuisse+0.03,0.07), bo=boudin(scene,"chevilles",0.05,0.36), rl=A.clone().addScaledVector(d,0.10).addScaledVector(n,0.082), pl=box(0.44,0.025,0.26,MAT.fonte), pc=A.clone().addScaledVector(d,-0.0835).addScaledVector(av,0.05); bo.position.copy(rl); pl.position.copy(pc); pl.quaternion.copy(basisQuat(V(1,0,0),d,av)); scene.add(pl);
const q=cu.position.clone().addScaledVector(av,0.06); chassis(scene,0.06,[0,0.04,-0.80],[0,0.04,0.52]); for(const z of [-0.80,0.52]) chassis(scene,0.06,[-0.28,0.04,z],[0.28,0.04,z]); chassis(scene,0.06,[0,0.04,0.30],q.toArray()); chassis(scene,0.05,pc.clone().addScaledVector(d,-0.03).toArray(),[0,0.04,-0.30]); for(const x of [-0.21,0.21]) chassis(scene,0.04,pc.clone().addScaledVector(d,-0.03).setX(x).toArray(),rl.clone().addScaledVector(d,-0.12).setX(x).toArray(),rl.clone().setX(x).toArray()); chassis(scene,0.04,[-0.21,pc.y-0.03*c45,pc.z-0.03*c45],[0.21,pc.y-0.03*c45,pc.z-0.03*c45]);
return { man, pose(t){ const T=tiltVecs(lerp(118,46,t)), F=repere(hip.clone().addScaledVector(T.up,0.04),T.up,T.fwd);
man.set({pelvis:F.pelvis, up:T.up, fwd:T.fwd, bend:lerp(22,-2,t)*D, tete:0.2, ...brasSurBuste(F,lerp(22,-2,t)*D), foot:{L:A.clone().setX(-0.11),R:A.clone().setX(0.11)}, kneePole:{L:av,R:av}, footDir:{L:av,R:av}}); }};
}};
EX["Extension lombaires machine"]={ cam:{target:V(0,0.8,0),dist:3.8,h:1.4,ang:72}, build(scene){
floor(scene); const man=Man(scene), hip=V(0,0.62,-0.06), ys=hip.y-APP.assis-0.09, zt=-0.92, leve=pile(scene,0,zt,0,1.55), ro=boudin(scene,"dossier",0.065,0.34), lev=[0,1].map(()=>tube(scene,0.05)), axe=rod(scene,0.021,MAT.chrome);
appui(coussin(scene,"assise",0.40,0.40,0.07),V(0,hip.y+0.035,0.08),V(0,1,0),APP.assis,0.07); chassis(scene,0.07,[0,0.04,zt],[0,0.04,0.80]); chassis(scene,0.07,[0,0.04,0.08],[0,ys,0.08]); for(const z of [zt,0.80]) chassis(scene,0.06,[-0.34,0.04,z],[0.34,0.04,z]); for(const s of [-1,1]){ chassis(scene,0.06,[0.30*s,0.04,hip.z],[0.30*s,hip.y,hip.z]); const h=cyl(0.055,0.055,0.06,MAT.fonte,24); h.rotation.z=Math.PI/2; h.position.set(0.30*s,hip.y,hip.z); scene.add(h); } chassis(scene,0.05,[-0.30,0.04,hip.z],[0.30,0.04,hip.z]);
const fd=V(0,0.5,0.866), fn=V(0,0.866,-0.5), ank=V(0,0.24,0.56), pf=box(0.50,0.025,0.30,MAT.fonte); pf.position.copy(ank).addScaledVector(fd,0.05).addScaledVector(fn,-0.0825); pf.quaternion.copy(basisQuat(V(1,0,0),fn,fd)); scene.add(pf); chassis(scene,0.05,[0,0.04,0.72],pf.position.clone().addScaledVector(fn,-0.03).toArray());
return { man, pose(t){ const T=tiltVecs(lerp(42,-14,t)), F=repere(hip.clone().addScaledVector(T.up,0.04),T.up,T.fwd), r=F.pelvis.clone().add(F.d(0,0.40,-APP.assisDos-0.065)); ro.position.copy(r); between(axe,r.clone().setX(-0.32),r.clone().setX(0.32)); COTES.forEach(([k,s],i)=>between(lev[i],V(0.30*s,hip.y,hip.z),r.clone().setX(0.30*s))); leve(0.04+0.42*t);
man.set({pelvis:F.pelvis, up:T.up, fwd:T.fwd, tete:0.3, ...brasCroises(F), foot:{L:ank.clone().setX(-0.14),R:ank.clone().setX(0.14)}, kneePole:{L:V(-0.15,1,0.4),R:V(0.15,1,0.4)}, footDir:{L:fd.clone().setX(-0.1),R:fd.clone().setX(0.1)}}); }};
}};
EX["Superman au sol"]={ cam:{target:V(0,0.25,0.03),dist:4.1,h:1.35,ang:80}, build(scene){
floor(scene); const man=Man(scene), tapis=box(0.70,0.02,2.0,MAT.cuir); tapis.position.set(0,0.01,-0.05); scene.add(tapis);
return { man, pose(t){ const T=tiltVecs(lerp(90,84,t)), b=-lerp(2,30,t)*D, F=repere(V(0,0.155,-0.10),T.up,T.fwd), l=lerp(-2.5,13,t)*D, d=V(0,Math.sin(l),-Math.cos(l)), hip=F.pelvis.clone().addScaledVector(T.up,-0.04), f={}; for(const [k,s] of COTES) f[k]=hip.clone().addScaledVector(d,0.85).setX(0.11*s);
const base={pelvis:F.pelvis, up:T.up, fwd:T.fwd, bend:b, tete:0.35, foot:f, kneePole:{L:V(0,-1,0),R:V(0,-1,0)}, footDir:{L:V(0,-0.25,-1),R:V(0,-0.25,-1)}}, J=man.set({...base,hand:{L:V(-0.2,0.2,0.9),R:V(0.2,0.2,0.9)},elbowPole:{L:V(-1,0.3,0),R:V(1,0.3,0)}}), v=J.cu.clone().multiplyScalar(0.56).addScaledVector(J.cn,-0.02), h={};
for(const [k,s] of COTES){ h[k]=J["S"+k].clone().add(v).add(V(0.02*s,0,0)); h[k].y=Math.max(0.075,h[k].y); } man.set({...base, hand:h, plat:{L:{dir:J.cu,dos:V(0,1,0)},R:{dir:J.cu,dos:V(0,1,0)}}, elbowPole:{L:V(-1,0.3,0),R:V(1,0.3,0)}}); }};
}};
function supports(scene,y,z){ for(const x of [-0.56,0.56]){ chassis(scene,0.06,[x,0.04,z-0.28],[x,0.04,z+0.28]); chassis(scene,0.06,[x,0.04,z],[x,y+0.10,z]); chassis(scene,0.04,[x,y-0.05,z],[x,y-0.05,z+0.09],[x,y+0.01,z+0.09]); } chassis(scene,0.05,[-0.56,0.04,z-0.26],[0.56,0.04,z-0.26]); }
function devBarre(inc,dx,du,df,pole,haut){ return scene=>{ floor(scene); const man=Man(scene), F=surBanc(scene,inc), S=epauleLevee(F,1,F.d(0.6,-0.4,0.4)), b=S.clone().add(F.d(dx,du,df)), pos=barreLibre(scene), zt=S.z+(haut||0), yt=S.y+Math.sqrt(0.572*0.572-dx*dx-(zt-S.z)**2); supports(scene,yt-0.03,zt-0.27);
return { man, pose(t){ const c=V(0,lerp(yt,b.y,t),lerp(zt,b.z,t)); pos(c); pose2(man,F,COTES.map(([k,s])=>({H:c.clone().setX(b.x*s),pole:V(pole[0]*s,pole[1],pole[2]),pouce:V(-s,0,0)}))); }}; }; }
EX["Développé couché barre"]={ cam:{target:V(0,0.75,0),dist:4.0,h:1.6,ang:52}, build:devBarre(0,0.215,-0.13,0.205,[0.5,-1,0.3]) };
EX["Développé incliné barre"]={ cam:{target:V(0,0.85,0),dist:4.1,h:1.6,ang:52}, build:devBarre(32,0.215,-0.05,0.185,[0.5,-1,0.3],0.04) };
EX["Développé couché prise serrée barre"]={ cam:{target:V(0,0.75,0),dist:4.0,h:1.6,ang:52}, build:devBarre(0,0.02,-0.17,0.205,[0.22,-1,0.75]) };
EX["Écartés haltères banc plat"]={ cam:{target:V(0,0.72,0.05),dist:3.5,h:1.6,ang:42}, build(scene){
floor(scene); const man=Man(scene), F=surBanc(scene,0), dbs=[dumbbell(scene),dumbbell(scene)];
return { man, pose(t){ pose2(man,F,COTES.map(([k,s],i)=>{ const d=slerpDir(F.d(0.97*s,-0.14,0.05),F.d(-0.06*s,0.04,1),t), H=epauleLevee(F,s,d).addScaledVector(d,0.575), pouce=ortho(F.up,d); placeDB(dbs[i],H,pouce); return {H,pouce,pole:F.d(lerp(0.1,1,t)*s,-0.35,lerp(-1,-0.2,t))}; })); }};
}};
EX["Écartés poulie à mi-hauteur"]={ cam:{target:V(0,1.08,0),dist:4.5,h:1.5,ang:24}, build:ecartes(1.32,8,[0.98,-0.08,0.10],[-0.13,-0.12,0.98],[0.15,-0.25,-1],[1,-0.2,-0.3]) };
EX["Pompes"]={ cam:{target:V(0,0.38,0),dist:3.7,h:1.2,ang:70}, build(scene){
floor(scene); const man=Man(scene), LG=0.853+0.04+0.489, zb=-0.92, mains=V(0.27,0.055,0);
const corps=a=>{ const u=V(0,Math.sin(a),Math.cos(a)), fd=V(0,-Math.cos(a),Math.sin(a)), A=surPointe(V(0,0.018,zb),fd); return {u,fd,A,S:A.clone().addScaledVector(u,LG)}; }; mains.z=corps(6*D).S.z-0.03;
return { man, pose(t){ const {u,fd,A}=corps(lerp(17,5.5,t)*D), pelvis=A.clone().addScaledVector(u,0.853+0.04), pl={dir:V(0,0,1),dos:V(0,1,0)};
man.set({pelvis, up:u, fwd:fd, tete:0.35, hand:{L:mains.clone().setX(-mains.x),R:mains.clone()}, plat:{L:{...pl,dir:V(0.12,0,1)},R:{...pl,dir:V(-0.12,0,1)}}, foot:{L:A.clone().setX(-0.09),R:A.clone().setX(0.09)}, elbowPole:{L:V(-0.75,0.45,-0.8),R:V(0.75,0.45,-0.8)}, kneePole:{L:V(0,-1,0.1),R:V(0,-1,0.1)}, footDir:{L:fd,R:fd}, orteils:{L:1,R:1}}); }};
}};
EX["Développé militaire barre"]={ cam:{target:V(0,1.2,0),dist:4.5,h:1.5,ang:36}, build(scene){
floor(scene); const man=Man(scene), pos=barreLibre(scene);
return { man, pose(t){ const T=tiltVecs(-7*Math.sin(Math.PI*t)-1), F=repere(DEBOUT.pelvis,T.up,T.fwd), S=epaule(F.pelvis,F.up,F.fwd,1), c=V(0,lerp(1.455,2.02,t),lerp(0.155,0.0,t*t*t)); pos(c);
man.set({...DEBOUT, up:T.up, fwd:T.fwd, tete:0, hand:{L:c.clone().setX(-0.265),R:c.clone().setX(0.265)}, pouce:{L:V(1,0,0),R:V(-1,0,0)}, foot:feetStand(0.15), elbowPole:{L:V(-0.55,-1,lerp(0.55,0.1,t)),R:V(0.55,-1,lerp(0.55,0.1,t))}}); }};
}};
EX["Développé épaules Smith"]={ cam:{target:V(0,1.05,0),dist:4.2,h:1.55,ang:46}, build:devSmith(78,0.17,-0.02,0.165) };
EX["Développé Arnold haltères"]={ cam:{target:V(0,1.05,0.1),dist:3.7,h:1.45,ang:34}, build(scene){
floor(scene); const man=Man(scene), F=surBanc(scene,78), dbs=[dumbbell(scene),dumbbell(scene)], a=[F.d(0.10,-0.55,1),F.d(0.92,-0.10,0.42),V(0.30,1,0.05)].map(v=>v.normalize());
return { man, pose(t){ pose2(man,F,COTES.map(([k,s],i)=>{ const m=v=>V(v.x*s,v.y,v.z), ua=t<0.5?slerpDir(m(a[0]),m(a[1]),ease(t*2)):slerpDir(m(a[1]),m(a[2]),ease(t*2-1)), q=bras(F,s,ua,V(lerp(0.0,-0.18,t)*s,1,lerp(-0.12,0,t))), r=ease(Math.min(1,t/0.62))*Math.PI; q.pouce=ortho(V(s*Math.cos(r),0,-Math.sin(r)),q.fa); placeDB(dbs[i],q.H,q.pouce); return q; })); }};
}};
EX["Élévations frontales haltères"]={ cam:{target:V(0,1.05,0.1),dist:3.7,h:1.35,ang:52}, build(scene){
floor(scene); const man=Man(scene), F=repere(DEBOUT.pelvis,DEBOUT.up,DEBOUT.fwd), dbs=[dumbbell(scene),dumbbell(scene)]; F.bas={foot:DEBOUT.foot,kneePole:kneeFwd,footDir:toesOut};
return { man, pose(t){ pose2(man,F,COTES.map(([k,s],i)=>{ const d=slerpDir(uni(0.06*s,-1,0.22),uni(0.05*s,0.03,1),t), H=epauleLevee(F,s,d).addScaledVector(d,0.585), pouce=ortho(V(-s,0,0),d); placeDB(dbs[i],H,pouce); return {H,pouce,pole:V(1*s,-0.25,-0.3)}; })); }};
}};
EX["Oiseau poulie croisée"]={ cam:{target:V(0,1.15,0.1),dist:4.8,h:1.75,ang:152}, build(scene){
floor(scene); const man=Man(scene), F=repere(V(0,0.945,-0.06),V(0,1,0),V(0,0,1)), vv=visAVis(scene,1.62,0.42); F.bas={foot:feetStand(0.14,-0.06),kneePole:kneeFwd,footDir:toesOut};
return { man, pose(t){ pose2(man,F,COTES.map(([k,s],i)=>{ const d=slerpDir(uni(-0.42*s,0.02+0.10*(i?1:-1),1),uni(0.985*s,-0.06,-0.12),t), H=epauleLevee(F,s,d).addScaledVector(d,0.575), pouce=ortho(V(0,1,0),d), o=vv[1-i]; o.tire(H,pouce); o.leve(0.05+0.45*t); return {H,pouce,pole:V(lerp(1,0.2,t)*s,-0.5,-lerp(0.2,1,t))}; })); }};
}};
EX["Rowing menton barre EZ"]={ cam:{target:V(0,1.1,0),dist:3.5,h:1.4,ang:38}, build(scene){
floor(scene); const man=Man(scene), bar=barreEZ(scene);
return { man, pose(t){ const c=V(0,lerp(0.885,1.27,t),lerp(0.155,0.17,t)); bar(c,0); man.set({...DEBOUT, hand:{L:c.clone().setX(-0.20),R:c.clone().setX(0.20)}, pouce:{L:V(0.967,0.256,0),R:V(-0.967,0.256,0)}, elbowPole:{L:V(-1,0.55,-0.1),R:V(1,0.55,-0.1)}}); }};
}};
EX["Shrugs barre"]={ cam:{target:V(0,1.05,0),dist:3.8,h:1.5,ang:148}, build(scene){
floor(scene); const man=Man(scene), pos=barreLibre(scene), pelvis=V(0,0.95,-0.01);
return { man, pose(t){ const sh=0.06*t, y=0.868+sh; pos(V(0,y,0.135)); man.set({pelvis, up:V(0,1,0), fwd:V(0,0,1), shrug:sh, hand:{L:V(-0.24,y,0.135),R:V(0.24,y,0.135)}, foot:feetStand(0.13), elbowPole:{L:V(-0.4,0,-1),R:V(0.4,0,-1)}, kneePole:kneeFwd, footDir:toesOut}); }};
}};
EX["Rowing barre buste penché"]={ cam:{target:V(0,0.8,0),dist:3.9,h:1.4,ang:66}, build(scene){
floor(scene); const man=Man(scene), pos=barreLibre(scene), T=tiltVecs(56), F=repere(V(0,0.88,-0.24),T.up,T.fwd), S=epaule(F.pelvis,T.up,T.fwd,1), a=V(0,S.y-0.575,S.z-0.01), b=F.pelvis.clone().add(F.d(0,0.16,0.17));
return { man, pose(t){ const c=a.clone().lerp(b,t); pos(c); man.set({pelvis:F.pelvis, up:T.up, fwd:T.fwd, tete:0.6, hand:{L:c.clone().setX(-0.27),R:c.clone().setX(0.27)}, foot:feetStand(0.14,-0.03), elbowPole:{L:V(-0.55,0.8,-1),R:V(0.55,0.8,-1)}, kneePole:kneeFwd, footDir:toesOut}); }};
}};
EX["Tirage vertical prise supination"]={ cam:{target:V(0,1.15,0.15),dist:3.9,h:1.6,ang:140}, build(scene){
const M=tirageVertical(scene), b=rod(scene,0.016,MAT.chrome);
return { man:M.man, pose(t){ const T=tiltVecs(lerp(-4,-16,t)), y=lerp(1.61,1.05,t), z=lerp(0.04,0.06,t); between(M.c,M.P,V(0,y,z)); M.leve(0.05+0.56*t); between(b,V(-0.34,y,z),V(0.34,y,z));
M.man.set({pelvis:M.pelvis, up:T.up, fwd:T.fwd, tete:0.3, hand:{L:V(-0.17,y,z),R:V(0.17,y,z)}, pouce:{L:V(-1,0,0),R:V(1,0,0)}, ...M.bas, elbowPole:{L:V(-0.25,-1,0.35),R:V(0.25,-1,0.35)}}); }};
}};
EX["Tractions supination (poids du corps)"]={ cam:{target:V(0,1.45,0),dist:4.4,h:1.7,ang:146}, build(scene){
floor(scene); const man=Man(scene), by=2.28; portique(scene,by,0.18);
return { man, pose(t){ const T=tiltVecs(lerp(-2,-13,t)), S=V(0,lerp(by-0.585,by-0.20,t),lerp(-0.02,-0.18,t)), pelvis=S.clone().addScaledVector(T.up,-0.489);
man.set({pelvis, up:T.up, fwd:T.fwd, tete:0.2, hand:{L:V(-0.18,by,0),R:V(0.18,by,0)}, pouce:{L:V(-1,0,0),R:V(1,0,0)}, foot:{L:pelvis.clone().add(V(-0.06,-0.64,-0.36)),R:pelvis.clone().add(V(0.10,-0.60,-0.40))}, elbowPole:{L:V(-0.3,-1,0.5),R:V(0.3,-1,0.5)}, kneePole:{L:V(0,0,1),R:V(0,0,1)}, footDir:{L:V(0,-0.7,-0.7),R:V(0,-0.7,-0.7)}}); }};
}};
EX["Tractions assistées machine"]={ cam:{target:V(0,1.35,0),dist:4.7,h:1.7,ang:142}, build(scene){
floor(scene); const man=Man(scene), by=2.30, zt=0.80, leve=pile(scene,0,zt,0,1.9), pad=coussin(scene,"genoux",0.42,0.34,0.07), mt=tube(scene,0.05), ch=tube(scene,0.06), pi=[-0.13,0.13].map(x=>fixed(scene,0.017,V(x,0.10,0.44),V(x,1.52,0.44),MAT.chrome)); portique(scene,by,0.38);
chassis(scene,0.06,[0,0.04,0.44],[0,0.04,zt]); chassis(scene,0.05,[-0.17,0.08,0.44],[0.17,0.08,0.44]); chassis(scene,0.05,[-0.17,1.53,0.44],[0.17,1.53,0.44],[0.17,1.53,zt]);
return { man, pose(t){ const T=tiltVecs(lerp(-1,-9,t)), S=V(0,lerp(by-0.552,by-0.21,t),lerp(0,-0.13,t)), pelvis=S.clone().addScaledVector(T.up,-0.489), K=pelvis.clone().addScaledVector(T.up,-0.04).add(V(0,-0.440,0.05)); appui(pad,V(0,K.y,K.z-0.10),V(0,1,0),0.062,0.07); const q=pad.position; between(ch,V(0,q.y-0.06,q.z+0.10),V(0,q.y-0.06,0.44)); between(mt,V(-0.17,q.y-0.06,0.44),V(0.17,q.y-0.06,0.44)); leve(0.52-0.40*t);
man.set({pelvis, up:T.up, fwd:T.fwd, tete:0.2, hand:{L:V(-0.38,by,0),R:V(0.38,by,0)}, foot:{L:K.clone().add(V(-0.10,0.012,-0.415)),R:K.clone().add(V(0.10,0.012,-0.415))}, elbowPole:{L:V(-1,-1,0.1),R:V(1,-1,0.1)}, kneePole:{L:V(0,-1,1),R:V(0,-1,1)}, footDir:{L:V(0,-0.35,-1),R:V(0,-0.35,-1)}}); }};
}};
function curlBarre(x,a0,a1){ return a=>{ const h={}, el={}; for(const [k,s] of COTES){ const E=epaule(DEBOUT.pelvis,DEBOUT.up,DEBOUT.fwd,s).addScaledVector(V((x<0.19?0.16:0.26)*s,-1,0.05).normalize(),BRAS), dx=x-Math.abs(E.x), L=Math.sqrt(AVB*AVB-dx*dx); el[k]=E; h[k]=V(x*s,E.y-L*Math.cos(a),E.z+L*Math.sin(a)); } return {h,el}; }; }
EX["Curl barre EZ"]={ cam:{target:V(0,1.0,0),dist:3.3,h:1.35,ang:42}, build(scene){
floor(scene); const man=Man(scene), bar=barreEZ(scene), C=curlBarre(0.185);
return { man, pose(t){ const a=lerp(14,130,t)*D, {h,el}=C(a), pc={}; for(const [k,s] of COTES) pc[k]=V(0.967*s,0.256*Math.sin(a),0.256*Math.cos(a)); bar(h.R.clone().setX(0),-Math.PI/2-a); man.set({...DEBOUT, hand:h, elbow:el, pouce:pc}); }};
}};
EX["Curl poulie basse"]={ cam:{target:V(0,1.0,0.15),dist:3.9,h:1.35,ang:58}, build(scene){
floor(scene); const man=Man(scene), {P,leve}=poste(scene,0.98,0.22), b=rod(scene,0.0155,MAT.chrome), c=cable(scene), C=curlBarre(0.20);
return { man, pose(t){ const a=lerp(16,128,t)*D, {h,el}=C(a), m=h.R.clone().setX(0); between(b,m.clone().setX(-0.30),m.clone().setX(0.30)); between(c,P,m); leve(0.04+0.42*t); man.set({...DEBOUT, hand:h, elbow:el, pouce:{L:V(-1,0,0),R:V(1,0,0)}}); }};
}};
EX["Curl marteau corde poulie"]={ cam:{target:V(0,1.0,0.15),dist:3.9,h:1.35,ang:58}, build(scene){
floor(scene); const man=Man(scene), {P,leve}=poste(scene,0.98,0.22), tire=corde(scene,P,2);
return { man, pose(t){ const h={}, el={}, pc={}, l=COTES.map(([k,s])=>{ const c=curl(epaule(DEBOUT.pelvis,DEBOUT.up,DEBOUT.fwd,s),s,V(0.06*s,-1,0.05).normalize(),lerp(18,126,t)*D,-0.07,0); h[k]=c.H; el[k]=c.E; pc[k]=c.pouce; return {H:c.H,pouce:c.pouce.clone().negate()}; }); tire(l); leve(0.04+0.42*t); man.set({...DEBOUT, hand:h, elbow:el, pouce:pc}); }};
}};
EX["Curl dos à la poulie"]={ cam:{target:V(0,1.0,-0.1),dist:3.9,h:1.35,ang:58}, build(scene){
floor(scene); const man=Man(scene), {P,leve}=poste(scene,-1.05,0.32,1), tire=etrier(scene,P), T=tiltVecs(5), F=repere(V(-0.17,0.93,0.06),T.up,T.fwd), l=HANCHE(F), ua=uni(0.08,-0.88,-0.46), E=epaule(F.pelvis,F.up,F.fwd,1).addScaledVector(ua,BRAS); F.bas={foot:{L:V(-0.29,0.07,0.24),R:surPointe(V(-0.05,0.018,-0.06),uni(0,-0.42,0.9)).setX(-0.05)},kneePole:kneeFwd,footDir:{L:V(-0.12,0,1),R:uni(0.05,-0.42,0.9)}};
return { man, pose(t){ const a=lerp(-22,102,t)*D, H=E.clone().add(V(0.03,-AVB*Math.cos(a),AVB*Math.sin(a))), pouce=ortho(V(1,0,0),H.clone().sub(E)); tire(H,pouce); leve(0.04+0.42*t); man.set({pelvis:F.pelvis, up:F.up, fwd:F.fwd, ...F.bas, hand:{L:l.H,R:H}, plat:{L:l.plat}, elbowPole:{L:l.pole,R:V(0,0,-1)}, elbow:{R:E}, pouce:{R:pouce}}); }};
}};
EX["Curl concentré haltère"]={ cam:{target:V(0,0.72,0.1),dist:3.2,h:1.3,ang:22}, build(scene){
floor(scene); const man=Man(scene), yb=0.45, T=tiltVecs(43), F=repere(V(0,yb+APP.assis+0.005,-0.20),T.up,T.fwd), db=dumbbell(scene), foot={L:V(-0.34,0.07,0.24),R:V(0.36,0.07,0.24)}, S=epaule(F.pelvis,F.up,F.fwd,1), E=S.clone().addScaledVector(uni(0.16,-1,-0.05),BRAS);
appui(coussin(scene,"banc",0.30,0.90,0.07),V(0,yb,-0.42),V(0,1,0),0,0.07); for(const z of [-0.12,-0.75]){ chassis(scene,0.05,[0,0.04,z],[0,yb-0.10,z]); chassis(scene,0.05,[-0.20,0.04,z],[0.20,0.04,z]); } chassis(scene,0.05,[0,yb-0.10,-0.82],[0,yb-0.10,-0.05]);
return { man, pose(t){ const a=lerp(6,122,t)*D, H=E.clone().add(V(-0.10-0.10*Math.sin(a),-AVB*Math.cos(a)*0.94,AVB*Math.sin(a)*0.86)), pouce=ortho(V(1,0,0.35),H.clone().sub(E)); placeDB(db,H,pouce);
man.set({pelvis:F.pelvis, up:F.up, fwd:F.fwd, bend:0.16, tete:0.2, hand:{L:V(-0.27,0.555,0.17),R:H}, plat:{L:{dir:V(0.35,-0.25,1),dos:V(-0.25,1,0.2)}}, elbow:{R:E}, elbowPole:{L:V(-1,0.2,-0.2),R:V(0,0,-1)}, pouce:{R:pouce}, foot, kneePole:{L:V(-0.55,1,0.5),R:V(0.55,1,0.5)}, footDir:{L:V(-0.45,0,1),R:V(0.45,0,1)}}); }};
}};
EX["Barre au front EZ"]={ cam:{target:V(0,0.78,-0.02),dist:3.9,h:1.45,ang:66}, build(scene){
floor(scene); const man=Man(scene), F=surBanc(scene,0), bar=barreEZ(scene), ua=F.d(0,0.24,1).normalize();
return { man, pose(t){ const b=lerp(104,8,t)*D, d=ua.clone().multiplyScalar(Math.cos(b)).addScaledVector(ortho(F.up,ua),Math.sin(b)), h={}, el={}, pc={}, w=ortho(F.up,ua).multiplyScalar(Math.cos(b)).addScaledVector(ua,-Math.sin(b)); for(const [k,s] of COTES){ const E=epauleLevee(F,s,ua).addScaledVector(ua,BRAS); el[k]=E; h[k]=E.clone().addScaledVector(d,AVB).setX(0.185*s); pc[k]=V(-0.967*s,0,0).addScaledVector(w,-0.256); }
const n=w.clone().negate(); bar(h.R.clone().setX(0),Math.atan2(n.z,n.y)); man.set({pelvis:F.pelvis, up:F.up, fwd:F.fwd, ...F.bas, hand:h, elbow:el, pouce:pc}); }};
}};
EX["Pushdown barre"]={ cam:{target:V(0,1.08,0.15),dist:4.0,h:1.45,ang:58}, build(scene){
floor(scene); const man=Man(scene), T=tiltVecs(12), F=repere(V(0,0.93,-0.09),T.up,T.fwd), {P,leve}=poste(scene,0.66,2.0), b=rod(scene,0.0155,MAT.chrome), c=cable(scene), et=[0,1].map(()=>rod(scene,0.006,MAT.chrome)); F.bas={foot:{L:V(-0.14,0.07,-0.02),R:V(0.14,0.07,-0.02)},kneePole:kneeFwd,footDir:toesOut,tete:0.4};
return { man, pose(t){ const l=COTES.map(([k,s])=>{ const q=plie(F,s,V(0.08*s,-1,0.10),V(0,0,1),lerp(98,8,t),0); q.H.setX(0.19*s); q.pouce.multiplyScalar(0.26).add(V(-0.966*s,0,0)); return q; }), m=l[0].H.clone().setX(0), k0=m.clone().addScaledVector(P.clone().sub(m).normalize(),0.12); between(b,m.clone().setX(-0.27),m.clone().setX(0.27)); between(c,P,k0); et.forEach((e,i)=>between(e,k0,m.clone().setX(i?0.09:-0.09))); leve(0.04+0.45*t); pose2(man,F,l,{elbow:{L:l[0].E,R:l[1].E}}); }};
}};
const TAPIS=(scene,l,z)=>{ const m=box(0.70,0.02,l,MAT.cuir); m.position.set(0,0.01,z); scene.add(m); };
EX["Crunch au sol"]={ cam:{target:V(0,0.3,-0.05),dist:3.3,h:1.15,ang:74}, build(scene){
floor(scene); TAPIS(scene,1.7,-0.15); const man=Man(scene), up=V(0,0,-1), fwd=V(0,1,0), pelvis=V(0,0.02+APP.assisDos,0.05), foot={L:V(-0.13,0.09,0.50),R:V(0.13,0.09,0.50)};
return { man, pose(t){ const q={pelvis, up, fwd, bend:lerp(2,42,t)*D, tete:0, foot, kneePole:{L:V(-0.12,1,0.2),R:V(0.12,1,0.2)}, footDir:toesOut}, J=man.set({...q,hand:{L:V(-0.2,0.3,-0.6),R:V(0.2,0.3,-0.6)},elbowPole:{L:V(-1,0,0),R:V(1,0,0)}}), B=pelvis.clone().addScaledVector(up,0.25), dir=(x,u,f)=>V(x,0,0).addScaledVector(J.cu,u).addScaledVector(J.cn,f), h={}, pl={}, po={};
for(const [k,s] of COTES){ h[k]=B.clone().add(dir(0.135*s,0.47,0.045)); pl[k]={dir:dir(-0.25*s,0.75,-0.2),dos:dir(1*s,0.1,0.15)}; po[k]=dir(1*s,0.05,0.55); } man.set({...q,hand:h,plat:pl,elbowPole:po}); }};
}};
EX["Relevés de jambes au sol"]={ cam:{target:V(0,0.42,0.05),dist:3.9,h:1.25,ang:76}, build(scene){
floor(scene); TAPIS(scene,1.9,-0.10); const man=Man(scene), up=V(0,0,-1), fwd=V(0,1,0), pelvis=V(0,0.02+APP.assisDos,0.02), pl={dir:V(0,0,1),dos:V(0,1,0)};
return { man, pose(t){ const a=lerp(9,86,t)*D, d=V(0,Math.sin(a),Math.cos(a)), n=V(0,Math.cos(a),-Math.sin(a)), f={}, fd=n.clone().addScaledVector(d,0.55); for(const [k,s] of COTES) f[k]=pelvis.clone().addScaledVector(up,-0.04).setX(0.075*s).addScaledVector(d,0.845);
man.set({pelvis, up, fwd, tete:0, hand:{L:V(-0.27,0.065,0.07),R:V(0.27,0.065,0.07)}, plat:{L:pl,R:pl}, foot:f, elbowPole:{L:V(-1,0.3,0),R:V(1,0.3,0)}, kneePole:{L:n,R:n}, footDir:{L:fd,R:fd}}); }};
}};
EX["Roue abdominale"]={ cam:{target:V(0,0.42,0.05),dist:3.9,h:1.2,ang:76}, build(scene){
floor(scene); TAPIS(scene,0.60,-0.62); const man=Man(scene), K=V(0,0.085,-0.52), g=new THREE.Group(), w=[-0.022,0.022].map(x=>{ const m=cyl(0.085,0.085,0.028,MAT.fonte,30); m.rotation.z=Math.PI/2; m.position.x=x; g.add(m); return m; }), ax=cyl(0.015,0.015,0.36,MAT.cuir); ax.rotation.z=Math.PI/2; g.add(ax); scene.add(g);
return { man, pose(t){ const c=lerp(21,58,t)*D, hip=K.clone().add(V(0,0.443*Math.cos(c),0.443*Math.sin(c))), T=tiltVecs(lerp(67,87,t)), b=lerp(22,8,t)*D, pelvis=hip.clone().addScaledVector(T.up,0.04), q={pelvis, up:T.up, fwd:T.fwd, bend:b, tete:0.2, foot:{L:K.clone().add(V(-0.11,0.01,-0.415)),R:K.clone().add(V(0.11,0.01,-0.415))}, kneePole:{L:V(0,-1,1),R:V(0,-1,1)}, footDir:{L:V(0,-0.35,-1),R:V(0,-0.35,-1)}}, J=man.set({...q,hand:{L:V(-0.12,0.1,0.6),R:V(0.12,0.1,0.6)},elbowPole:{L:V(-1,0,0),R:V(1,0,0)}});
const S=J.SR, y=0.085, dx=Math.abs(S.x)-0.12, z=S.z+Math.sqrt(Math.max(0.0004,0.565*0.565-dx*dx-(S.y-y)**2)); g.position.set(0,y,z); g.rotation.x=z/0.085; man.set({...q,hand:{L:V(-0.12,y,z),R:V(0.12,y,z)},pouce:{L:V(1,0,0),R:V(-1,0,0)},elbowPole:{L:V(-1,0.3,-0.3),R:V(1,0.3,-0.3)}}); }};
}};
EX["Rotation du buste à la poulie"]={ cam:{target:V(0,1.05,0.1),dist:4.3,h:1.5,ang:26}, build(scene){
floor(scene); const man=Man(scene), z=0.12, yp=1.30, leve=pile(scene,-1.12,z,Math.PI/2,2.15), b=box(0.07,0.14,0.09,MAT.fonte), P=poulie(scene,-1.0,yp,z), tire=etrier(scene,P), F=repere(V(0.05,0.905,0),V(0,1,0),V(0,0,1)); b.position.set(-1.05,yp,z); scene.add(b);
return { man, pose(t){ const q={pelvis:F.pelvis, up:F.up, fwd:F.fwd, twist:lerp(-46,46,t)*D, tete:0, foot:{L:V(-0.18,0.07,0),R:V(0.28,0.07,0)}, kneePole:{L:V(-0.25,0,1),R:V(0.25,0,1)}, footDir:{L:V(-0.2,0,1),R:V(0.2,0,1)}}, J=man.set({...q,hand:{L:V(0,1.2,0.5),R:V(0,1.2,0.5)},elbowPole:{L:V(-1,-1,0),R:V(1,-1,0)}}), r=V(0,0,0).crossVectors(J.cu,J.cn), O=F.pelvis.clone().add(V(0,0.25,0)), c=O.clone().addScaledVector(J.cu,0.165).addScaledVector(J.cn,0.515), h={L:c.clone().add(V(0,0.045,0)),R:c.clone().add(V(0,-0.045,0))}; tire(c,V(0,1,0)); leve(0.05+0.38*t);
man.set({...q, hand:h, pouce:{L:V(0,1,0),R:V(0,1,0)}, elbowPole:{L:r.clone().multiplyScalar(-1).add(V(0,-0.7,0)),R:r.clone().add(V(0,-0.7,0))}}); }};
}};
EX["Russian twist haltère"]={ cycle:3.4, cam:{target:V(0,0.42,0.1),dist:3.4,h:1.35,ang:38}, build(scene){
floor(scene); TAPIS(scene,1.5,0.05); const man=Man(scene), T=tiltVecs(-36), F=repere(V(0,0.165,-0.18),T.up,T.fwd), db=dumbbell(scene);
return { man, pose(t){ const q={pelvis:F.pelvis, up:T.up, fwd:T.fwd, bend:0.20, twist:lerp(-42,42,t)*D, tete:0.2, foot:{L:V(-0.12,0.09,0.42),R:V(0.12,0.09,0.42)}, kneePole:{L:V(-0.15,1,0.3),R:V(0.15,1,0.3)}, footDir:toesOut}, J=man.set({...q,hand:{L:V(0,0.6,0.2),R:V(0,0.6,0.2)},elbowPole:{L:V(-1,-1,0),R:V(1,-1,0)}}), r=V(0,0,0).crossVectors(J.cu,J.cn), O=F.pelvis.clone().addScaledVector(T.up,0.25), v=(x,u,f)=>r.clone().multiplyScalar(x).addScaledVector(J.cu,u).addScaledVector(J.cn,f), c=O.clone().add(v(0.05*(2*t-1),0.03,0.36)), ax=r.clone(), pl={}, h={}; placeDB(db,c,ax);
for(const [k,s] of COTES){ h[k]=c.clone().addScaledVector(ax,0.03*s); } man.set({...q, hand:{L:c.clone().addScaledVector(ax,-0.032),R:c.clone().addScaledVector(ax,0.032)}, pouce:{L:ax.clone(),R:ax.clone().negate()}, elbowPole:{L:v(-1,-0.7,-0.2),R:v(1,-0.7,-0.2)}}); }};
}};
EX["Flexions latérales haltère"]={ cam:{target:V(0,1.0,0),dist:3.6,h:1.35,ang:10}, build(scene){
floor(scene); const man=Man(scene), db=dumbbell(scene), F=repere(DEBOUT.pelvis,DEBOUT.up,DEBOUT.fwd), l=HANCHE(F);
return { man, pose(t){ const a=lerp(-24,13,t)*D, up=V(-Math.sin(a)*0.25,1,0).normalize(), q={...DEBOUT, up, incl:a*0.85, tete:0}, J=man.set({...q,hand:{L:l.H,R:V(0.3,0.85,0)},elbowPole:{L:l.pole,R:V(1,0,-0.4)}}), H=J.SR.clone().add(V(0.035,-0.578,0.01)); H.x=Math.max(H.x,0.235); placeDB(db,H,V(0,0,1));
man.set({...q, hand:{L:l.H,R:H}, plat:{L:l.plat}, pouce:{R:V(0,0,1)}, elbowPole:{L:l.pole,R:V(1,0,-0.6)}}); }};
}};
function segDist(p1,q1,p2,q2){
const d1=new THREE.Vector3().subVectors(q1,p1), d2=new THREE.Vector3().subVectors(q2,p2), r=new THREE.Vector3().subVectors(p1,p2);
const a=d1.dot(d1), e=d2.dot(d2), f=d2.dot(r); let s,t;
if(a<=1e-9&&e<=1e-9) return r.length();
if(a<=1e-9){ s=0; t=Math.min(1,Math.max(0,f/e)); } else { const c=d1.dot(r); if(e<=1e-9){ t=0; s=Math.min(1,Math.max(0,-c/a)); } else { const b=d1.dot(d2), den=a*e-b*b; s=den!==0?Math.min(1,Math.max(0,(b*f-c*e)/den)):0; t=(b*s+f)/e; if(t<0){t=0;s=Math.min(1,Math.max(0,-c/a));} else if(t>1){t=1;s=Math.min(1,Math.max(0,(b-c)/a));} } }
return p1.clone().addScaledVector(d1,s).sub(p2.clone().addScaledVector(d2,t)).length();
}
function checkCables(scene,man){ const out=[]; const caps=man.capsules();
scene.traverse(o=>{ if(!o.userData||!o.userData.cable||!o.userData.a) return; const a=o.userData.a, b=o.userData.b; const L=a.distanceTo(b); if(L<0.15) return;
const b2=a.clone().lerp(b,(L-0.10)/L);
for(const c of caps){ const d=segDist(a,b2,c.a,c.b); if(d<c.r) out.push(c.n+' ('+(d-c.r).toFixed(3)+')'); } });
return out; }
const tenu=(ts,t0)=>{ const s=t0!=null?Math.max(0,(ts-t0)/1000):(ts/1000)%9.5, e=x=>x*x*(3-2*x); return s<2?e(s/2):s<7.5||t0!=null?1-0.06*(1-Math.cos((s-2)*2.284))/2:e(1-(s-7.5)/2); };
const phase=(def,ts,t0)=>def.tenir?tenu(ts,t0):def.loop?(ts/(def.loop*1000))%1:(1-Math.cos(ts/(def.cycle||2.8)/1000*2*Math.PI))/2;
window.EXO3D={EX, D, V, phase, checkCables, makeScene(){ const s=new THREE.Scene(); s.add(new THREE.HemisphereLight(0xffffff,0x5a5a5a,1.25));
const d=new THREE.DirectionalLight(0xffffff,1.6); d.position.set(2,4,3); s.add(d); const d2=new THREE.DirectionalLight(0xffffff,0.5); d2.position.set(-3,2,-2); s.add(d2); return s; },
setCam(cam,c,off){ const a=(c.ang+(off||0))*D; cam.position.set(c.target.x+c.dist*Math.sin(a), c.h, c.target.z+c.dist*Math.cos(a)); cam.lookAt(c.target); }};
})();
