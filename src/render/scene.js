import * as T from 'three'
import {surfaceMaps} from './textures.js'
import {island,ocean,stacks} from './coast.js'
import {buildEngine,makeBlock,pennants} from './models.js'
import {BlockBatches} from './shapes.js'
import {CameraRig} from './camera.js'
import {Effects} from './effects.js'
import {fortYaw} from '../levels/levels.js'
import {makeArc} from './arc.js'
import {Post,environment} from './post.js'
import {DT} from '../game/trajectory.js'

export class View {
  constructor(canvas) {
    this.renderer=new T.WebGLRenderer({canvas,antialias:true,alpha:false,powerPreference:'high-performance'})
    const renderer=this.renderer
    renderer.info.autoReset=false
    // r188 的 PCFSoftShadowMap 已移除，PCFShadowMap 使用硬件比较采样和可调半径。
    renderer.shadowMap.type=T.PCFShadowMap
    renderer.toneMapping=T.ACESFilmicToneMapping
    renderer.toneMappingExposure=1.08
    renderer.outputColorSpace=T.SRGBColorSpace
    const scene=this.scene=new T.Scene()
    this.rig=new CameraRig()
    scene.background=new T.Color(0xffdfa3)
    scene.fog=new T.Fog(0xd8b899,44,146)
    const sun=this.sun=new T.DirectionalLight(0xffbe75,4.11)
    sun.position.set(-19,13,-17)
    sun.castShadow=true
    sun.shadow.bias=-.00024
    sun.shadow.normalBias=.027
    sun.shadow.radius=2.4
    Object.assign(sun.shadow.camera,{left:-16,right:16,top:13,bottom:-12,near:4,far:53})
    sun.shadow.camera.updateProjectionMatrix()
    scene.add(sun,new T.HemisphereLight(0xffebd4,0x89b5d9,1.19))
    const fill=new T.DirectionalLight(0xb7ddff,1.06)
    fill.position.set(-3,5,9)
    scene.add(fill)
    const m=this.m=surfaceMaps()
    this.ocean=ocean(scene,m.ripple)
    this.ocean(0,9.2,1.109)
    this.environment=environment(renderer,this.ocean.sky)
    scene.environment=this.environment.texture
    scene.environmentIntensity=.57
    this.ocean.reflection.value=scene.environment
    for(const mat of [m.iron,m.brass,m.glass,m.gem,m.sapphire]){
      mat.envMap=scene.environment
      mat.envMapRotation=scene.environmentRotation
    }
    this.post=new Post(renderer,scene,this.rig.camera)
    stacks(scene)
    island(scene,m).position.x=-11.85
    this.fort=island(scene,m,true)
    this.flags=pennants(scene,m)
    this.engine=buildEngine(scene,m)
    this.effects=new Effects(scene)
    this.blocks=new Map()
    this.batch=new BlockBatches(scene)
    this.arc=makeArc(scene)
    this.flock=gulls(scene)
  }
  quality(q) {
    this.q=q
    this.renderer.setPixelRatio(q.dpr)
    this.renderer.shadowMap.enabled=this.sun.castShadow=q.shadows
    const shadow=this.sun.shadow
    if(shadow.mapSize.x!==q.shadow){
      shadow.mapSize.setScalar(q.shadow)
      shadow.map?.dispose()
      shadow.map=null
    }
    this.resize()
  }
  resize(){
    this.renderer.setSize(innerWidth,innerHeight,false)
    this.rig.resize(innerWidth,innerHeight)
    this.post.resize(this.q)
  }
  reset(r,hero){
    this.time=0
    this.effects.reset()
    this.removeOldBlocks(r)
    this.batch.reset()
    for(const item of r.sim.things){
      const obj=makeBlock(this.scene,this.m,item)
      this.blocks.set(item,obj)
      this.batch.collect(obj,item)
    }
    this.batch.build()
    for(const land of [this.fort,this.flags.poleGroup]){
      land.position.x=r.level.center
      land.rotation.y=fortYaw
    }
    this.rig.locked=false
    this.rig.pose(hero?'hero':'aim',r,true)
    this.mode=hero?'hero':null
  }
  event(type,p) {
    if(type==='blast')this.rig.shake=.26
    if(type==='impact')this.rig.shake=.14
    this.effects.burst(type,p,this.q.particles)
  }
  tick(r) {
    this.time+=DT
    this.effects.tick()
    this.rig.pose(this.mode??(['flying','settling'].includes(r.phase)?'follow':'aim'),r)
  }
  removeOldBlocks(r) {
    for(const [item,obj] of this.blocks) if(!r.sim.things.has(item)){
      obj.removeFromParent()
      obj.traverse(o=>{
        if(o.isInstancedMesh)o.dispose()
        if(o.isSprite)o.material.dispose()
      })
      this.blocks.delete(item)
    }
  }
  sync(r) {
    this.removeOldBlocks(r)
    for(const item of r.sim.things) {
      if(!this.blocks.has(item))this.blocks.set(item,makeBlock(this.scene,this.m,item))
      const obj=this.blocks.get(item)
      obj.position.copy(item.body.position)
      obj.quaternion.copy(item.body.quaternion)
      obj.userData.update?.(this.time)
      obj.updateMatrixWorld()
    }
  }
  render(r,showPath,breathe) {
    const t=this.time
    this.sync(r)
    this.batch.sync()
    this.rig.render(t,breathe)
    const angle=T.MathUtils.lerp(.31,1.109,this.rig.vertical)
    this.ocean(t,r.level.center,angle)
    this.scene.environmentRotation.y=1.109-angle
    this.fort.userData.wind.value=t
    this.flock(t,angle-.08)
    this.engine(t,r)
    this.flags.animate(t)
    this.effects.sync(this.rig.camera)
    this.m.brass.emissiveIntensity=.13+Math.sin(t*3)*.06
    this.arc(r,showPath&&r.phase==='aim')
    this.post.render()
  }
}


// 翼根和翼尖错相，整群飞鸟共用一个绘制批次。
function gulls(scene){
  const geo=new T.BufferGeometry()
  const attr=new T.BufferAttribute(new Float32Array(9*2*6*3),3)
  geo.setAttribute('position',attr.setUsage(T.DynamicDrawUsage))
  const birds=new T.Mesh(geo,new T.MeshBasicMaterial({color:0x29343f,side:T.DoubleSide}))
  birds.frustumCulled=false
  scene.add(birds)
  return (time,a)=>{
    let k=0
    for(let i=0;i<9;i++){
      const u=a+(i-4)*.043+Math.sin(time*.149+i)*.052
      const x=-18+61*Math.sin(u),y=16+i%3*1.67+Math.cos(i+time*.52)*1.38,z=9-61*Math.cos(u)
      const scale=.42+i%3*.093
      for(const sign of [-1,1]){
        const phase=time*(3.68+.13*i)+i
        const elbow=.24+.24*Math.sin(phase),tip=.21+.47*Math.sin(phase-.63)
        const vertex=(span,h)=>attr.setXYZ(k++,x+Math.cos(u)*sign*scale*span,y+scale*h,z+Math.sin(u)*sign*scale*span)
        vertex(0,0);vertex(.4,elbow);vertex(.45,elbow-.13)
        vertex(.4,elbow);vertex(1,tip);vertex(.45,elbow-.13)
      }
    }
    attr.needsUpdate=true
  }
}
