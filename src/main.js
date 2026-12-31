import * as THREE from 'three';

const game=document.querySelector('#game'), menu=document.querySelector('#menu'), hud=document.querySelector('#hud');
const objective=document.querySelector('#objective'), echoesEl=document.querySelector('#echoes'), integrityEl=document.querySelector('#integrity');
const promptEl=document.querySelector('#prompt'), toastEl=document.querySelector('#toast'), pulseEl=document.querySelector('#pulse'), pulseDistance=document.querySelector('#pulseDistance');
const pause=document.querySelector('#pause'), end=document.querySelector('#end');

const scene=new THREE.Scene(); scene.background=new THREE.Color(0x09171b); scene.fog=new THREE.FogExp2(0x09171b,.018);
const camera=new THREE.PerspectiveCamera(58,innerWidth/innerHeight,.1,260);
const renderer=new THREE.WebGLRenderer({antialias:true,powerPreference:'high-performance'});renderer.setSize(innerWidth,innerHeight);renderer.setPixelRatio(Math.min(devicePixelRatio,1.7));renderer.shadowMap.enabled=true;renderer.shadowMap.type=THREE.PCFSoftShadowMap;renderer.toneMapping=THREE.ACESFilmicToneMapping;renderer.toneMappingExposure=.9;game.appendChild(renderer.domElement);

scene.add(new THREE.HemisphereLight(0x91c0ba,0x17201d,1.15));
const sun=new THREE.DirectionalLight(0xbad9cf,2.4);sun.position.set(-35,55,20);sun.castShadow=true;sun.shadow.mapSize.set(2048,2048);sun.shadow.camera.left=-55;sun.shadow.camera.right=55;sun.shadow.camera.top=55;sun.shadow.camera.bottom=-55;scene.add(sun);

const mat=(c,r=.7,m=0)=>new THREE.MeshStandardMaterial({color:c,roughness:r,metalness:m});
const box=(x,y,z,sx,sy,sz,m,rx=0,rz=0)=>{const o=new THREE.Mesh(new THREE.BoxGeometry(sx,sy,sz),m);o.position.set(x,y,z);o.rotation.x=rx;o.rotation.z=rz;o.castShadow=o.receiveShadow=true;scene.add(o);return o};

// World: an interconnected drowned observatory in a sculpted limestone basin.
const floor=new THREE.Mesh(new THREE.PlaneGeometry(180,180,30,30),mat(0x1a2928,.95));floor.rotation.x=-Math.PI/2;floor.receiveShadow=true;
const pos=floor.geometry.attributes.position;for(let i=0;i<pos.count;i++){const x=pos.getX(i),y=pos.getY(i);pos.setZ(i,(Math.sin(x*.12)*1.1+Math.cos(y*.1)*.8)*.55)}floor.geometry.computeVertexNormals();scene.add(floor);

// Shore shelf and pools
const water=new THREE.Mesh(new THREE.PlaneGeometry(180,180),new THREE.MeshPhysicalMaterial({color:0x17494a,transparent:true,opacity:.48,roughness:.18,metalness:.12}));water.position.y=1.08;water.rotation.x=-Math.PI/2;scene.add(water);
for(let i=0;i<70;i++){const z=-75+Math.random()*150,x=-75+Math.random()*150;if(Math.abs(x)<12&&z>-45&&z<30)continue;const h=.5+Math.random()*7;const rock=new THREE.Mesh(new THREE.DodecahedronGeometry(.8+Math.random()*2.8,0),mat(Math.random()>.4?0x263a36:0x4b5550,.9));rock.position.set(x,h*.28,z);rock.scale.y=.25+h*.08;rock.rotation.set(Math.random(),Math.random(),Math.random());rock.castShadow=true;scene.add(rock)}

// Ruined structures
const concrete=mat(0x4a5550,.88), dark=mat(0x15201f,.75), brass=mat(0x8f9c78,.42,.28), glow=mat(0x83e0d3,.25,.2);
glow.emissive=new THREE.Color(0x3bbaae);glow.emissiveIntensity=1.8;
function tower(x,z,h=18){box(x,h*.5,z,7,h,7,concrete);box(x,h*.85,z,9,.7,9,concrete);for(let i=0;i<4;i++)box(x+(i%2?3:-3),h*.35+i*3,z+(i<2?3:-3),1.1,4,1.1,dark)}
tower(-28,-22,16);tower(34,-42,23);tower(28,27,13);tower(-42,38,20);
// central observatory
tower(0,-10,12);box(0,7,-10,24,1,24,dark);box(-11,11,-10,1,8,16,concrete);box(11,11,-10,1,8,16,concrete);
for(let i=-5;i<=5;i+=5){box(i,8.5,-18,2.5,.25,1,glow)}
// bridges and walkways
box(-14,5,-10,22,1,3,concrete);box(14,5,-10,22,1,3,concrete);box(0,5,-30,3,1,38,concrete);box(-34,5,10,3,1,42,concrete);box(34,5,-4,3,1,48,concrete);
// rail fragments
for(const [x,z,r] of [[-24,-10,0],[24,-10,0],[0,-29,Math.PI/2],[0,9,Math.PI/2]])for(let i=-8;i<9;i+=4){const a=r?box(x+i*Math.cos(r),6,z+i*Math.sin(r),.12,1.2,.12,dark):box(x+i,6,z,.12,1.2,.12,dark)}

// Relays
const relaySpots=[[-39,-38],[38,-48],[-48,38],[46,38],[0,-65]];
const relays=[];
relaySpots.forEach((p,i)=>{const g=new THREE.Group();const base=new THREE.Mesh(new THREE.CylinderGeometry(2.2,2.8,1.2,8),dark);base.position.y=.6;g.add(base);const rod=new THREE.Mesh(new THREE.CylinderGeometry(.12,.18,5,6),brass);rod.position.y=3.3;g.add(rod);const ring=new THREE.Mesh(new THREE.TorusGeometry(1.5,.08,6,24),glow);ring.position.y=4.4;ring.rotation.x=Math.PI/2;g.add(ring);const sphere=new THREE.Mesh(new THREE.IcosahedronGeometry(.45,1),glow);sphere.position.y=4.5;sphere.userData.core=true;g.add(sphere);g.position.set(p[0],0,p[1]);g.userData={active:false,index:i};scene.add(g);relays.push(g)});

// Player craft
const player=new THREE.Group();const hull=new THREE.Mesh(new THREE.CapsuleGeometry(.7,1.15,4,8),mat(0x9ab0a8,.38,.35));hull.rotation.z=Math.PI/2;hull.position.y=1.25;player.add(hull);const shell=new THREE.Mesh(new THREE.SphereGeometry(.48,12,8),mat(0x182a2a,.25,.5));shell.scale.set(1,1.15,.7);shell.position.set(.1,1.9,0);player.add(shell);const lamp=new THREE.SpotLight(0x9ff4df,18,18,Math.PI*.18,.45,1);lamp.position.set(0,2.2,0);lamp.target.position.set(0,0,5);player.add(lamp, lamp.target);player.position.set(0,0,20);scene.add(player);

// Glassfish enemies
const enemies=[];for(let i=0;i<7;i++){const g=new THREE.Group();const body=new THREE.Mesh(new THREE.CapsuleGeometry(.38,.9,4,8),new THREE.MeshPhysicalMaterial({color:0x94b2aa,transparent:true,opacity:.58,roughness:.15,metalness:.25}));body.rotation.z=Math.PI/2;g.add(body);const eye=new THREE.Mesh(new THREE.SphereGeometry(.11,8,8),mat(0xf0aa70,.2));eye.position.set(.55,.15,0);g.add(eye);g.position.set((i%2?-1:1)*(18+Math.random()*32),1.5,-52+Math.random()*70);g.userData={phase:Math.random()*6.28,base:g.position.clone(),speed:.7+Math.random()*.5};scene.add(g);enemies.push(g)}

const keys={};let started=false,paused=false,ended=false,echoCount=0,integrity=100,pulse=100,pulseCooldown=0,velocity=new THREE.Vector3(),yaw=0,time=0,activeRelay=null;
addEventListener('keydown',e=>{keys[e.code]=true;if(e.code==='Escape'&&started&&!ended){paused=!paused;pause.classList.toggle('show',paused)}if(e.code==='KeyE')interact();if(e.code==='Space'){keys.Space=true;emitPulse()}});addEventListener('keyup',e=>keys[e.code]=false);

function emitPulse(){if(!started||paused||ended||pulseCooldown>0)return;pulseCooldown=1.3;pulse=0;createRing(player.position.clone());let hit=false;relays.forEach(r=>{if(!r.userData.active&&r.position.distanceTo(player.position)<12){r.userData.active=true;echoCount++;hit=true;r.children[2].material=mat(0xcceee6,.2,.1);r.children[2].material.emissive=new THREE.Color(0xffe7a0);r.children[2].material.emissiveIntensity=3;showToast('Relay awakened');updateMission()}});if(hit)return}
function createRing(pos){const ring=new THREE.Mesh(new THREE.RingGeometry(.5,.7,32),new THREE.MeshBasicMaterial({color:0x89f3df,transparent:true,opacity:.8,side:THREE.DoubleSide}));ring.rotation.x=-Math.PI/2;ring.position.copy(pos);ring.position.y=1.3;ring.userData.life=.8;scene.add(ring);return ring}
const rings=[];
const oldEmit=emitPulse; // keep rings tracked
function emitAndTrack(){const ring=createRing(player.position.clone());rings.push(ring)}
// Override pulse to track ring
const emitOriginal=emitPulse;
emitPulse=function(){if(pulseCooldown>0||!started||paused||ended)return;emitOriginal();rings.push(createRing(player.position.clone()))}

function interact(){if(activeRelay&&!activeRelay.userData.active)emitPulse()}
function updateMission(){echoesEl.textContent=`${echoCount}/5`;if(echoCount===5){objective.textContent='Return to the observatory';activeRelay=null}else objective.textContent=`Awaken relays · ${5-echoCount} remain`}
function showToast(text){toastEl.textContent=text;toastEl.classList.add('show');clearTimeout(showToast.t);showToast.t=setTimeout(()=>toastEl.classList.remove('show'),1800)}

function reset(){scene.children.filter(o=>o===player).length;player.position.set(0,0,20);velocity.set(0,0,0);integrity=100;echoCount=0;pulse=100;pulseCooldown=0;echoesEl.textContent='0/5';integrityEl.textContent='100';relays.forEach(r=>{r.userData.active=false});updateMission()}

document.querySelector('#start').onclick=()=>{menu.classList.add('hidden');hud.classList.add('visible');started=true;showToast('The drowned observatory');};document.querySelector('#resume').onclick=()=>{paused=false;pause.classList.remove('show')};document.querySelector('#restart').onclick=()=>{reset();paused=false;pause.classList.remove('show')};document.querySelector('#again').onclick=()=>{reset();end.classList.remove('show');ended=false;started=true};

// Touch support
let touchX=0,touchY=0,stickActive=false;const stick=document.querySelector('#stick');stick.addEventListener('touchstart',e=>{stickActive=true;const t=e.touches[0];touchX=t.clientX;touchY=t.clientY});stick.addEventListener('touchmove',e=>{if(!stickActive)return;const t=e.touches[0];touchX=(t.clientX-touchX)/45;touchY=(t.clientY-touchY)/45},{passive:true});stick.addEventListener('touchend',()=>{stickActive=false;touchX=touchY=0});document.querySelector('#act').addEventListener('touchstart',e=>{e.prevent.preventDefault?.();emitPulse()});

function animate(){requestAnimationFrame(animate);const dt=Math.min(clock.getDelta(),.033);time+=dt;if(started&&!paused&&!ended){updatePlayer(dt);updateEnemies(dt);updateWorld(dt)}cameraUpdate(dt);renderer.render(scene,camera)}
const clock=new THREE.Clock();

function updatePlayer(dt){let dx=0,dz=0;if(keys.KeyW||keys.ArrowUp)dz-=1;if(keys.KeyS||keys.ArrowDown)dz+=1;if(keys.KeyA||keys.ArrowLeft)dx-=1;if(keys.KeyD||keys.ArrowRight)dx+=1;if(touchX||touchY){dx+=touchX;dz+=touchY}const moving=dx||dz;const speed=(keys.ShiftLeft||keys.ShiftRight)?11:7;if(moving){const len=Math.hypot(dx,dz);dx/=len;dz/=len;velocity.x+=(dx*speed-velocity.x)*Math.min(1,dt*8);velocity.z+=(dz*speed-velocity.z)*Math.min(1,dt*8);yaw=Math.atan2(dx,dz)}else{velocity.x*=Math.pow(.04,dt);velocity.z*=Math.pow(.04,dt)}player.position.addScaledVector(velocity,dt);player.position.x=THREE.MathUtils.clamp(player.position.x,-72,72);player.position.z=THREE.MathUtils.clamp(player.position.z,-72,72);player.position.y=1.08+Math.sin(time*3)*.04;player.rotation.y=THREE.MathUtils.lerp(player.rotation.y,yaw,dt*8);
 pulse=Math.min(100,pulse+dt*22);pulseCooldown=Math.max(0,pulseCooldown-dt);pulseEl.style.setProperty('--charge',`${pulse}%`);
 let nearest=null,dist=999;relays.forEach(r=>{const d=r.position.distanceTo(player.position);if(!r.userData.active&&d<dist){nearest=r;dist=d}if(!r.userData.active&&d<6&&d<dist){nearest=r;dist=d}});activeRelay=nearest;if(nearest){pulseDistance.textContent=`RELAY: ${Math.ceil(dist)} m`;pulseDistance.classList.add('show')}else{pulseDistance.classList.remove('show')}if(nearest&&dist<6){promptEl.textContent=nearest.userData.active?'RELAY AWAKENED':'[ E ] RESONATE';promptEl.classList.add('show')}else promptEl.classList.remove('show');
 if(echoCount===5){const d=Math.hypot(player.position.x,player.position.z-20);if(d<7){ended=true;end.classList.add('show');document.querySelector('#endText').textContent=`You restored ${echoCount} relays and crossed the lower sea with ${integrity}% integrity.`}}}

function updateEnemies(dt){for(const e of enemies){e.userData.phase+=dt*e.userData.speed;const target=e.position.clone().sub(player.position);const d=e.position.distanceTo(player.position);let danger=d<13;if(danger){const dir=player.position.clone().sub(e.position).normalize();e.position.addScaledVector(dir,dt*(3.1+integrity<40?2:0));e.position.y=1.5+Math.sin(time*5+e.userData.phase)*.35}else{e.position.x=e.userData.base.x+Math.sin(e.userData.phase*.7)*6;e.position.z=e.userData.base.z+Math.cos(e.userData.phase*.5)*5;e.position.y=1.5+Math.sin(time*2+e.userData.phase)*.25}e.lookAt(player.position.x,e.position.y,player.position.z);if(d<1.35){integrity-=dt*26;integrityEl.textContent=Math.max(0,Math.ceil(integrity));if(integrity<=0){ended=true;end.classList.add('show');document.querySelector('#endTitle').textContent='Lost beneath the tide';document.querySelector('#endText').textContent='The glassfish took your signal. The observatory waited one descent longer.'}}}}

function updateWorld(dt){water.position.y=1.08+Math.sin(time*.45)*.08;relays.forEach((r,i)=>{r.children[2].rotation.z+=dt*(.4+i*.08);r.children[3].rotation.y+=dt;r.children[3].position.y=4.5+Math.sin(time*2+i)*.12;if(r.userData.active)r.children[2].material.emissiveIntensity=2.5+Math.sin(time*3)*.7});for(let i=rings.length-1;i>=0;i--){const r=rings[i];r.userData.life-=dt;r.scale.addScalar(dt*16);r.material.opacity=Math.max(0,r.userData.life*.9);if(r.userData.life<=0){scene.remove(r);rings.splice(i,1)}}}

function cameraUpdate(dt){const wanted=player.position.clone().add(new THREE.Vector3(0,10,15).applyAxisAngle(new THREE.Vector3(0,1,0),yaw));camera.position.lerp(wanted,1-Math.pow(.001,dt));camera.lookAt(player.position.x,2.2,player.position.z)}

animate();
