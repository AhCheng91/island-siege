import * as T from 'three'
import {RoundedBoxGeometry} from 'three/addons/geometries/RoundedBoxGeometry.js'
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js'
import {fbm,random} from './noise.js'

const cache=new Map()
export function cached(key,fn) {
  if(!cache.has(key))cache.set(key,fn())
  return cache.get(key)
}
export const cylinder=new T.CylinderGeometry(.5,.5,1,32)
export const sphere=new T.SphereGeometry(1,16,10)
export const paint=color=>cached(color,()=>new T.MeshStandardMaterial({color}))
export const basic=color=>cached('plain'+color,()=>new T.MeshBasicMaterial({color}))
export function group(parent,x=0,y=0,z=0){
  const obj=new T.Group()
  parent.add(obj)
  obj.position.set(x,y,z)
  return obj
}
export function mesh(parent,geo,mat,x=0,y=0,z=0,w=1,h=1,d=1) {
  const m=new T.Mesh(geo,mat)
  parent.add(m)
  m.position.set(x,y,z)
  m.scale.set(w,h,d)
  m.castShadow=m.receiveShadow=true
  return m
}
export function rounded(parent,mat,x,y,z,w,h,d,r=.055) {
  const geo=cached([mat.name,w,h,d,r].join('/'),()=>{
    const g=new RoundedBoxGeometry(w,h,d,2,r)
    const uv=g.attributes.uv
    for(let i=0;i<uv.count;i++){
      const face=Math.floor(i*3/uv.count)
      const width=face===0?d:w,height=face===1?d:h
      let u=uv.getX(i),v=uv.getY(i)
      if(mat.name==='ashlar'){
        u=u*width/2.2+.09
        v=v*Math.max(1,Math.round(height/.49))*.25
      }else if(mat.name==='grain'||mat.name==='upright'){
        if(mat.name==='upright')[u,v]=[v*height/2.3,1-u*width/1.18]
        else {u*=width/2.3;v*=height/1.18}
      }
      uv.setXY(i,u,v)
    }
    return g
  })
  return mesh(parent,geo,mat,x,y,z)
}
export function pole(parent,mat,a,b,w,d=w,geo) {
  const p=new T.Vector3(...a),q=new T.Vector3(...b)
  const mid=p.clone().lerp(q,.5),len=p.distanceTo(q)
  const obj=geo?mesh(parent,geo,mat,...mid.toArray(),w,len,d):
    rounded(parent,mat,...mid.toArray(),w,len,d,Math.min(.059,w*.2))
  obj.quaternion.setFromUnitVectors(new T.Vector3(0,1,0),q.sub(p).normalize())
  return obj
}
export function halo(parent,map,color,size,opacity=1){
  const sprite=new T.Sprite(new T.SpriteMaterial({map,color,blending:T.AdditiveBlending,transparent:true,
    opacity,depthWrite:false}))
  sprite.scale.setScalar(size)
  parent.add(sprite)
  return sprite
}

export function pebble(seed,amplitude=.29,segments=24,rows=16) {
  return cached('pebble'+[seed,amplitude,segments,rows],()=>{
    const g=new T.SphereGeometry(1,segments,rows),p=g.attributes.position
    for(let i=0;i<p.count;i++){
      const x=p.getX(i),y=p.getY(i),z=p.getZ(i)
      const k=1+amplitude*(fbm(x*2+z+seed,y*2-z*.7+seed,4)-.5)
      p.setXYZ(i,x*k,y*k,z*k)
    }
    g.computeVertexNormals()
    // 球面贴图经线处共享平滑法线。
    const n=g.attributes.normal,v=new T.Vector3(),other=new T.Vector3()
    for(let i=0;i<p.count;i+=segments+1){
      v.fromBufferAttribute(n,i).add(other.fromBufferAttribute(n,i+segments)).normalize()
      n.setXYZ(i,v.x,v.y,v.z);n.setXYZ(i+segments,v.x,v.y,v.z)
    }
    return g
  })
}

// 同外形实例化。复杂的静止组合件按材质合并，保留运动关节的父坐标系。
export function batch(parent,merge=false) {
  parent.updateWorldMatrix(true,true)
  const inv=parent.matrixWorld.clone().invert(),buckets=new Map()
  parent.traverse(o=>{
    if(!o.isMesh||o.isInstancedMesh||Array.isArray(o.material))return
    const k=(merge?'':o.geometry.uuid)+o.material.uuid+o.castShadow+o.receiveShadow
    if(!buckets.has(k))buckets.set(k,[])
    buckets.get(k).push(o)
  })
  for(const list of buckets.values()) {
    if(list.length<2)continue
    const first=list[0],mat=first.material
    const local=m=>new T.Matrix4().multiplyMatrices(inv,m.matrixWorld)
    let draw
    if(merge){
      const geos=list.map(m=>{
        const g=m.geometry.clone().applyMatrix4(local(m))
        if(!g.index)g.setIndex(Array.from({length:g.attributes.position.count},(_,i)=>i))
        return g
      })
      draw=new T.Mesh(mergeGeometries(geos),mat)
      for(const g of geos)g.dispose()
    }else{
      draw=new T.InstancedMesh(first.geometry,mat,list.length)
      list.forEach((m,i)=>draw.setMatrixAt(i,local(m)))
    }
    draw.castShadow=first.castShadow;draw.receiveShadow=first.receiveShadow
    for(const obj of list)obj.removeFromParent()
    parent.add(draw)
  }
}

export class BlockBatches {
  constructor(scene) {
    this.scene=scene
    this.buckets=new Map()
  }
  reset(){
    for(const {draw} of this.buckets.values()){
      draw.removeFromParent()
      draw.dispose()
    }
    this.buckets.clear()
  }
  collect(root,item){
    const rand=random(937*item.data.id+899),value=.94+.12*rand(),tint=(rand()-.5)*.045
    const tone=new T.Color(value+tint,value,value-tint)
    root.traverse(node=>{
      if(!node.isMesh||node.material.transparent)return
      const key=node.geometry.uuid+node.material.uuid+node.castShadow
      if(!this.buckets.has(key))this.buckets.set(key,{nodes:[]})
      const color=node.material.name?tone:null
      this.buckets.get(key).nodes.push({node,item,color})
      node.visible=false
    })
  }
  build(){
    for(const b of this.buckets.values()){
      const {geometry,material,castShadow}=b.nodes[0].node
      const draw=b.draw=new T.InstancedMesh(geometry,material,b.nodes.length)
      draw.castShadow=castShadow
      draw.receiveShadow=true
      draw.instanceMatrix.setUsage(T.DynamicDrawUsage)
      draw.frustumCulled=false
      this.scene.add(draw)
    }
  }
  sync(){
    for(const {draw,nodes} of this.buckets.values()){
      draw.count=0
      for(const {node,item,color} of nodes)if(!item.dead){
        if(color)draw.setColorAt(draw.count,color)
        draw.setMatrixAt(draw.count++,node.matrixWorld)
      }
      draw.visible=draw.count>0
      if(draw.visible){
        draw.instanceMatrix.needsUpdate=true
        if(draw.instanceColor)draw.instanceColor.needsUpdate=true
      }
    }
  }
}
