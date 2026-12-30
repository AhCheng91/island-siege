import * as T from 'three'
import {DT,clamp} from '../game/trajectory.js'

const V=T.Vector3
export class CameraRig {
  constructor(){
    this.camera=new T.PerspectiveCamera(52,1,.15,270)
    this.eye=new V()
    this.target=new V()
    this.shake=0
    this.locked=false
  }
  resize(w,h) {
    this.camera.aspect=w/h
    this.vertical=clamp((1.46-w/h)/1,0,1)
    this.camera.fov=T.MathUtils.lerp(47,63,this.vertical)+Math.max(0,.46-w/h)*65
    this.camera.updateProjectionMatrix()
  }
  pose(mode,r,snap=false) {
    if(this.locked&&!snap)return
    const t=this.vertical,x=r.level.center
    const high=r.level.blocks.some(b=>b.y>8)
    const eye=new V(-15,8,18).lerp(new V(-25,9.5,7.8),t)
    const target=new V(-1,3.5,0).lerp(new V(-3,4.15,.25),t)
    if(high&&mode!=='hero') {
      target.y+=.8
      eye.x-=1.55
      eye.z+=1.6
    }
    if(mode==='hero'){
      eye.y+=.3
      target.y+=.12
    }
    if(mode==='overview')eye.add(new V(-3,5,4))
    if(mode==='follow'){
      const p=r.projectile?.body.position??new V(x,3,0)
      const k=r.phase==='flying'?clamp((p.x+12)/19,0,1):1
      const close=new V(x-10.3,6.4,11.8).lerp(new V(x-16.6,6.6,13.2),t)
      const focus=new V(x-1,3.45,0)
      if(r.phase==='flying') {
        focus.x+=(p.x-x)*.31
        focus.y+=clamp((p.y-3)*.31,-.55,2.5)
      }
      const ret=r.phase==='settling'?clamp((r.timer-2.5)/.87,0,1):0
      const s=(.14+.86*k)*(1-ret*ret*(3-2*ret))
      eye.lerp(close,s)
      target.lerp(focus,s)
    }
    const lerp=snap?1:1-Math.exp(-DT*6)
    this.eye.lerp(eye,lerp)
    this.target.lerp(target,lerp)
    this.shake=snap?0:this.shake*.9
  }
  render(time,breathe) {
    const cam=this.camera
    cam.position.copy(this.eye)
    if(breathe) {
      cam.position.y+=.16*Math.sin(time*.54)
      cam.position.z+=.4*Math.sin(time*.32)
    }
    cam.position.x+=this.shake*Math.sin(time*81)
    cam.position.y+=this.shake*Math.cos(time*103)
    cam.lookAt(this.target)
    cam.updateMatrixWorld()
  }
}
