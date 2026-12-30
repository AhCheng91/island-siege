import * as T from 'three'
import {basic,batch,cached,cylinder,group,halo,mesh,paint,pole,rounded,pebble,sphere} from './shapes.js'
import {clamp} from '../game/trajectory.js'

function disc(parent,mat,x,y,z,width,height,axis='y') {
  const geo=width<.15?cached('bolt',()=>new T.CylinderGeometry(.5,.5,1,12)):cylinder
  const obj=mesh(parent,geo,mat,x,y,z,width,height,width)
  if(axis==='z')obj.rotation.x=Math.PI/2
  if(axis==='x')obj.rotation.z=Math.PI/2
  return obj
}
function band(parent,mat,r,y,tube) {
  return mesh(parent,cached('ring'+r+','+tube,()=>new T.TorusGeometry(r,tube,r<.3?6:8,r<.3?24:32)),mat,0,y,0)
}
function flag(parent,m,x,y,z,h,w,color) {
  pole(parent,m.post,[x,y,z],[x,y+h,z],.085,.085,cylinder)
  mesh(parent,sphere,m.brass,x,y+h+.045,z,.104,.104,.104)
  const geo=new T.PlaneGeometry(w,w*.54,24,10)
  const cloth=mesh(parent,geo,color,x,y+h-w*.32,z)
  geo.boundingSphere=new T.Sphere(new T.Vector3(),w*1.5)
  const attr=geo.attributes.position, start=attr.array.slice()
  return time=>{
    for(let i=0;i<attr.count;i++) {
      const u=start[i*3]/w+.5,v=start[i*3+1]/w
      const l=u*w*(1-.38*Math.pow(u,5)*(.27-Math.abs(v))*2)
      const curl=Math.sin(u*6.8-time*4+x)*w*u*.105
      attr.setXYZ(i,-l*.72+curl,start[i*3+1]+Math.cos(u*5-time*4)*u*.12,-l*.76-curl)
    }
    attr.needsUpdate=true
    geo.computeVertexNormals()
  }
}
function cable(parent,mat) {
  const rod=mesh(parent,cylinder,mat,0,0,0,.052,1,.052)
  const dir=new T.Vector3(),up=new T.Vector3(0,1,0)
  return (a,b)=>{
    rod.position.copy(a).lerp(b,.5)
    dir.subVectors(b,a)
    rod.scale.y=dir.length()
    rod.quaternion.setFromUnitVectors(up,dir.normalize())
  }
}
function turned(key,points,segments=32){
  return cached(key,()=>new T.LatheGeometry(points.map(([x,y])=>new T.Vector2(x,y)),segments))
}
function wheel(frame,m,x,z) {
  const hub=group(frame,x,.595,z*1.34)
  const rim=turned('wagon',[[.392,-.088],[.415,-.116],[.524,-.116],[.547,-.089],
    [.547,.089],[.524,.116],[.415,.116],[.392,.088],[.392,-.088]],32)
  mesh(hub,rim,m.cedar).rotation.x=Math.PI/2
  band(hub,m.iron,.545,0,.046)
  const trim=band(hub,m.iron,.493,0,.021)
  trim.position.z=z*.112;trim.castShadow=false
  for(let i=0;i<4;i++){
    const a=i*Math.PI/4
    rounded(hub,m.post,0,0,0,.089,.86,.088,.024).rotation.z=a
    for(const k of [-1,1]){
      disc(hub,m.brass,.46*Math.cos(a)*k,.46*Math.sin(a)*k,z*.121,.042,.024,'z').castShadow=false
    }
  }
  disc(hub,m.iron,0,0,0,.327,.34,'z')
  disc(hub,m.brass,0,0,z*.183,.242,.084,'z')
  disc(hub,m.iron,0,0,z*.229,.109,.084,'z')
  rounded(hub,m.iron,0,0,z*.25,.043,.186,.035,.013).rotation.z=.35
}
function counterweight(arm,m) {
  const weight=group(arm,1.4,0,0)
  for(const side of [-1,1]){
    pole(weight,m.iron,[0,0,side*.366],[0,-.88,side*.366],.108)
    rounded(weight,m.cedar,0,-1.04,side*.538,1.06,.79,.122)
    rounded(weight,m.post,side*.477,-1.04,0,.114,.79,1.02)
    for(const z of [-.546,.546]){
      rounded(weight,m.iron,side*.438,-1.04,z,.145,.83,.142,.027)
      for(const y of [-.77,-1.32])disc(weight,m.brass,side*.438,y,z*1.14,.062,.038,'z')
    }
  }
  rounded(weight,m.cedar,0,-1.44,0,1.08,.15,1.2)
  for(let i=0;i<5;i++)mesh(weight,pebble(i%2,.41),m.boulderRock,Math.sin(i*2)*.237,
    -.722+i*.026,Math.cos(i*2)*.302,.236,.199,.236)
  batch(weight,true)
  return weight
}

export function buildEngine(scene,m){
  const root=group(scene,-9.65,1,0),frame=group(root)
  for(const z of [-1,1]){
    rounded(frame,m.cedar,0,.57,z,4.9,.37,.36,.076)
    for(const s of [-1,1]){
      const x=s*1.84
      pole(frame,m.post,[x,.59,z],[0,3.31,z],.32,.36)
      pole(frame,m.post,[x,.78,z],[0,1.65,z],.15,.22)
      pole(frame,m.iron,[x*.93,.78,z],[x*.84,1.05,z],.37,.4)
      rounded(frame,m.iron,x,.58,z,.35,.41,.4)
      wheel(frame,m,x,z)
      for(let j=0;j<4;j++){
        const bond=band(frame,m.rope,.229,0,.031)
        bond.position.set(x*(.58-j*.018),1.725+j*.055,z)
        bond.rotation.set(Math.PI/2,0,s*.59,'ZXY')
        bond.castShadow=false
      }
    }
    rounded(frame,m.cedar,0,1.52,z,2.76,.26,.22)
    disc(frame,m.iron,0,3.23,z,.7,.52,'z')
    disc(frame,m.brass,0,3.23,z*1.29,.42,.13,'z')
    disc(frame,m.iron,0,3.23,z*1.4,.23,.17,'z')
    pole(frame,m.rope,[-2.16,.8,z],[0,3.52,z],.042,.042,cylinder)
    disc(frame,m.iron,z*1.84,.59,0,.17,2.65,'z')
  }
  for(let i=-2;i<=2;i++)rounded(frame,m.cedar,i*.85,.66,0,1.8,.16,.81,.036).rotation.y=Math.PI/2
  disc(frame,m.iron,0,3.23,0,.29,2.75,'z')
  disc(frame,m.cedar,-1.88,1.1,0,.44,2.41,'z')
  for(const z of [-1,1]){
    disc(frame,m.iron,-1.88,1.1,z*.64,.685,.12,'z')
    disc(frame,m.brass,-1.88,1.1,z*1.28,.214,.14,'z')
  }
  for(let i=-7;i<=7;i++){
    const loop=band(frame,m.rope,.252,1.1,.039)
    loop.position.set(-1.88,1.1,i*.076)
    loop.rotation.y=.039
    loop.castShadow=false
  }
  batch(frame,true)
  const arm=group(root,0,3.23,0)
  rounded(arm,m.cedar,-.91,0,0,4.98,.31,.31,.068)
  for(const x of [-3.26,-2.8,-.46,.44,1.42]){
    rounded(arm,m.iron,x,0,0,.17,.346,.348,.028)
    for(const z of [-.185,.185])disc(arm,m.brass,x,0,z,.082,.04,'z')
  }
  batch(arm,true)
  const weight=counterweight(arm,m)
  const bag=group(root),ropes=[cable(root,m.rope),cable(root,m.rope)]
  const sling=turned('sling',[[.01,-.46],[.25,-.435],[.416,-.328],[.5,-.16],[.477,-.138],[.384,-.28],[.01,-.41]])
  mesh(bag,sling,paint(0x60301b))
  band(bag,m.rope,.492,-.16,.028).rotation.x=Math.PI/2
  const ammo={}
  for(const key of ['boulder','scatter','fire']){
    ammo[key]=group(bag)
    projectile(ammo[key],m,key,.457)
  }
  const pennant=flag(root,m,.98,.63,-.74,5.23,1.4,m.flag)
  const resting=new T.Vector3(-2,3.45,0),end=new T.Vector3(),point=new T.Vector3()
  return (t,r)=>{
    pennant(t)
    const u=r.phase==='aim'?0:r.shotTime
    const swing=Math.sin(clamp(u/.23,0,1)*Math.PI*.5)*(1-clamp((u-1.6)/1.2,0,1))
    arm.rotation.z=-.34-swing*1.67
    weight.rotation.z=-arm.rotation.z+Math.sin(u*12)*swing*.32
    end.set(-3.25,0,0).applyQuaternion(arm.quaternion).add(arm.position)
    bag.position.copy(resting).lerp(point.set(.9*swing,-1.25,.32*Math.sin(u*9)).add(end),swing)
    for(const [i,rope] of ropes.entries())rope(end,point.set(0,-.15,(i-.5)*.86).add(bag.position))
    for(const key in ammo)ammo[key].visible=(u===0||u>3)&&r.level.ammo[r.ammo.used]===key
  }
}

// 冠齿沿圆周连续起伏，顶缘折回内壁，保留实体厚度。
function coronet(){
  const points=[[.663,-.18],[.7,.12],[.747,.83],[.747,.96],[.733,1],[.703,1],[.681,.96],[.679,.82],[.593,-.18]]
  const geo=new T.LatheGeometry(points.map(([x,y])=>new T.Vector2(x,y)),128)
  const p=geo.attributes.position
  for(let i=0;i<p.count;i++){
    const angle=Math.floor(i/points.length)*Math.PI/64
    const v=p.getY(i),peak=((1+Math.cos(angle*8))*.5)**2
    const h=.341+peak*(.464+.108*Math.cos(angle*4))
    const k=1+.086*peak*Math.max(v,0)
    p.setXYZ(i,p.getX(i)*k,-.23+v*h,p.getZ(i)*k)
  }
  geo.computeVertexNormals()
  return geo
}
function crown(parent,m){
  const ring=turned('crown',[[0,-.658],[.639,-.658],[.735,-.586],[.734,-.523],
    [.677,-.449],[.686,-.216],[.719,-.191],[.712,-.133],[.624,-.13],[.573,-.419],[0,-.45]],48)
  mesh(parent,ring,m.brass)
  mesh(parent,cached('coronet',coronet),m.brass)
  for(const y of [-.51,-.165]){
    const trim=band(parent,m.brass,.69,y,.039)
    trim.castShadow=false;trim.rotation.x=Math.PI/2
  }
  for(let i=0;i<8;i++){
    const pivot=group(parent)
    pivot.rotation.y=i*Math.PI/4
    mesh(pivot,sphere,m.brass,0,i%2?.46:.67,.775,.079,.089,.079).castShadow=false
    mesh(pivot,cached('mount',()=>new T.SphereGeometry(1,10,6)),m.brass,0,-.33,.689,.136,.161,.056).castShadow=false
    mesh(pivot,sphere,i%2?m.sapphire:m.gem,0,-.33,.722,.105,.128,.079).castShadow=false
  }
  const aura=halo(parent,m.glow,0xffac23,3.38,.38)
  return t=>{aura.material.opacity=.24+.089*Math.sin(t*3)}
}

function barrel(parent,m){
  const geo=turned('barrel',[[.48,-.76],[.511,-.68],[.559,-.48],[.599,-.26],[.613,0],
    [.599,.26],[.559,.48],[.511,.68],[.48,.76]],36)
  mesh(parent,geo,m.keg)
  for(const s of [-1,1]){
    disc(parent,m.end,0,s*.739,0,.978,.064)
    for(const [h,r] of [[.683,.514],[.421,.576]]){
      const hoop=band(parent,m.iron,r,h*s,.047)
      hoop.castShadow=false;hoop.rotation.x=Math.PI/2
      for(let i=0;i<6;i++){
        const a=i*Math.PI/3
        mesh(parent,cached('rivet',()=>new T.SphereGeometry(1,8,5)),m.brass,
          Math.sin(a)*(r+.042),s*h,Math.cos(a)*(r+.042),.028,.029,.028).castShadow=false
      }
    }
  }
  pole(parent,m.rope,[0,.75,0],[.17,.91,0],.069,.069,cylinder)
  mesh(parent,sphere,basic(0xffbc2b),.17,.91,0,.054,.054,.054).castShadow=false
}
function projectile(parent,m,type,r) {
  if(type==='fire'){
    const mini=group(parent)
    barrel(mini,m)
    mini.scale.setScalar(r*1.39)
    mini.rotation.z=.4
    batch(mini)
  }else{
    const split=type!=='boulder'
    const rock=pebble(split?41:64,split?.29:.077,32,20)
    mesh(parent,rock,split?m.boulderRock:m.ball,0,0,0,r,r,r)
    if(type==='scatter')for(const a of [-.29,.29]){
      band(parent,m.iron,r*.989,0,.026).rotation.y=a
    }
  }
}

export function makeBlock(parent,m,item) {
  const root=group(parent),b=item.data
  if(!b){
    const r=item.body.shapes[0].radius
    projectile(root,m,item.type,r)
    halo(root,m.glow,item.type==='fire'?0xff5400:0xffdfa0,r*3.7,.34)
  }else if(b.type==='keg')barrel(root,m)
  else if(b.type==='crown')root.userData.update=crown(root,m)
  else {
    const {w,h,d}=b,wood=b.type==='wood'
    const mat=wood?(h>w?m.post:m.cedar):b.type==='glass'?m.glass:m.limestone
    const radius=b.type==='stone'?.071:wood?.06:.079
    const main=rounded(root,mat,0,0,0,w-.012,h-.012,d-.012,radius)
    if(b.type==='glass')main.castShadow=false
    if(wood)for(const i of [-1,1]){
      if(w>h*1.4){
        rounded(root,m.end,i*(w/2-.007),0,0,.024,h-.085,d-.085,.01).castShadow=false
        rounded(root,m.iron,i*(w/2-.27),0,0,.119,h+.026,d+.022,.036).castShadow=false
        disc(root,m.brass,i*(w/2-.27),0,d/2,.081,.053,'z').castShadow=false
      }else if(h>w*1.35){
        rounded(root,m.iron,0,i*(h/2-.21),0,w+.021,.145,d+.022,.036).castShadow=false
        disc(root,m.brass,0,i*(h/2-.21),d/2,.094,.074,'z').castShadow=false
      }else pole(root,m.post,[-w*.41,h*.41*i,d/2],[w*.41,-h*.41*i,d/2],.14,.1)
    }
  }
  return root
}
export function pennants(scene,m) {
  const poleGroup=group(scene)
  const update=flag(poleGroup,m,-5.23,0,.51,4.65,1.42,m.flag)
  const update2=flag(poleGroup,m,5.32,0,-.66,5.14,1.54,m.flag)
  batch(poleGroup)
  return {poleGroup,animate:t=>{update(t);update2(t)}}
}
