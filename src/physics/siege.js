import * as C from 'cannon-es'
import { DT, gravity } from '../game/trajectory.js'
import { fortYaw, seaY } from '../levels/levels.js'

const V=C.Vec3
const massPerUnit={stone:3.4,wood:1.15,glass:.9,keg:1.5,crown:1.2}
const toughness={stone:15,wood:6,glass:1.45,keg:3,crown:5}
const copy=p=>({x:p.x,y:p.y,z:p.z})
const box=(x,y,z)=>new C.Box(new V(x/2,y/2,z/2))

export class Siege {
  constructor(level,emit=()=>{}) {
    this.level=level
    this.reinforced=level.id>6
    this.emit=emit
    this.time=0
    this.world=new C.World({gravity:new V(0,-gravity,0),allowSleep:true})
    const world=this.world
    world.broadphase=new C.SAPBroadphase(world)
    world.solver.iterations=16
    const heavy=new C.Material('stone'),light=new C.Material('wood')
    this.heavy=heavy
    for (const [a,b,friction,restitution] of [[heavy,heavy,.66,.07],[heavy,light,.65,.04],[light,light,.58,.08]]) {
      world.addContactMaterial(new C.ContactMaterial(a,b,{friction,restitution,contactEquationStiffness:2e7}))
    }
    this.hits=[]
    this.started=false
    this.things=new Set()
    this.fuses=new Map()
    this.ground=new C.Body({shape:box(11.8,5,5.4),position:new V(level.center,-2.5,0),material:heavy})
    this.ground.quaternion.setFromEuler(0,fortYaw,0)
    world.addBody(this.ground)
    for(const b of level.blocks) {
      // 垂直方向留 0.1 毫米的接触余量，避免精确相切时受浮点误差影响而漏掉首帧支撑。
      const body=new C.Body({shape:box(b.w,b.h+.0001,b.d),position:new V(b.x,b.y,b.z),
        mass:b.w*b.h*b.d*massPerUnit[b.type],material:b.type==='stone'?heavy:light,
        sleepSpeedLimit:.25,sleepTimeLimit:.45,angularDamping:.23,linearDamping:.075})
      body.quaternion.setFromEuler(0,b.yaw,0)
      body.sleep()
      this.add(body,b.type,b)
    }
  }
  add(body,type,data) {
    const item={body,type,data,projectile:!data,hp:toughness[type]*(this.reinforced&&type==="stone"?1.32:1),dead:false}
    body.item=item
    body.addEventListener('collide',e=>{
      if(item.dead) return
      const speed=Math.abs(e.contact.getImpactVelocityAlongNormal())
      if(item.projectile||speed>.9||e.body===this.ground) this.hits.push([item,e.body,speed])
    })
    this.world.addBody(body)
    this.things.add(item)
    return item
  }
  launch(p,v,type,r=.46) {
    const body=new C.Body({mass:r<.4?4:13,shape:new C.Sphere(r),position:new V(p.x,p.y,p.z),
      material:this.heavy,linearDamping:0,angularVelocity:new V(0,1,-4)})
    // 半步速度补偿使半隐式欧拉的离散位置与解析解对齐
    body.velocity.set(v.x,v.y+gravity*DT/2,v.z)
    return this.add(body,type)
  }
  split(item) {
    if(!item||item.dead||item.hit) return []
    const {position:p,velocity:v}=item.body
    this.remove(item)
    this.emit('split',copy(p))
    return [-1,0,1].map(i=>this.launch({x:p.x,y:p.y,z:p.z+i*.7},
      {x:v.x,y:v.y+Math.abs(i)*.85,z:v.z+i*4.8},'chip',.29))
  }
  ignite(item) {
    if(!item||item.dead) return
    const p=item.body.position
    this.remove(item)
    this.blast(p,4.65)
  }
  remove(item) {
    item.dead=true
    this.world.removeBody(item.body)
    this.things.delete(item)
    this.fuses.delete(item)
  }
  wakeFort() {
    for(const item of this.things) if(!item.projectile) item.body.wakeUp()
    this.started=true
  }
  break(item) {
    if(item.dead) return
    const p=item.body.position
    this.remove(item)
    this.emit(item.type,copy(p))
    if(item.type==='keg') this.blast(p,this.reinforced?3.95:5.65)
    else if(!item.projectile) this.wakeFort()
  }
  blast(p,radius) {
    this.emit('blast',copy(p))
    this.wakeFort()
    for(const item of [...this.things]) {
      const body=item.body, dir=body.position.vsub(p)
      const d=dir.length()
      if(d>=radius) continue
      const f=1-d/radius
      if(item.type==='keg') {
        if(!this.fuses.has(item)) this.fuses.set(item,this.time+.075+d*.022)
        continue
      }
      if(!item.projectile) {
        item.hp-=f*({glass:22,wood:15,stone:9,crown:10}[item.type])
        if(item.hp<=0) {this.break(item);continue}
      }
      dir.y+=1.6
      dir.normalize()
      body.applyImpulse(dir.scale(body.mass*(2+f*(this.reinforced?8.2:12))),new V(.16,.18,-.16))
    }
  }
  contact(item,other,speed) {
    if(item.dead) return
    const p=item.body.position
    if(item.projectile) {
      if(!item.hit) {
        item.hit=true
        this.emit('impact',copy(p))
        if(item.type==='fire') this.ignite(item)
        else {
          this.wakeFort()
          for(const t of [...this.things]) {
            if(t.projectile||t.body===other) continue
            const dir=t.body.position.vsub(p), d=dir.length()
            if(d>2.45) continue
            if(t.type==='glass'&&speed>3) this.break(t)
            else if(t.type==='keg'&&speed>4&&d<2.05) this.fuses.set(t,this.time+.06)
            else {
              dir.y+=.65
              dir.normalize()
              t.body.applyImpulse(dir.scale(t.body.mass*(2.45-d)*.95))
            }
          }
        }
      }
    } else {
      if(this.fuses.has(item)) return
      const direct=other.item?.projectile
      if(other===this.ground&&item.type==='crown') this.break(item)
      else if(speed>(direct?1:1.4)) {
        item.hp-=speed*(direct?1.16:.61)
        if(item.hp<=0) this.break(item)
      }
    }
  }
  tick() {
    this.time+=DT
    this.world.step(DT)
    for(const hit of this.hits) this.contact(...hit)
    this.hits.length=0
    for(const [item,due] of this.fuses) if(this.time>=due) this.break(item)
    for(const item of this.things) {
      const p=item.body.position
      if(p.y<=seaY) {
        this.emit('splash',copy(p))
        if(item.projectile) {
          if(!item.hit) this.emit('miss',copy(p))
          if(item.type==='fire'&&!item.hit) this.ignite(item)
          else this.remove(item)
        } else this.break(item)
      } else if(item.type==='crown'&&p.y<item.data.clearBelowY) this.break(item)
      else if(item.type==='keg'&&p.y<item.data.y-1.65) this.break(item)
    }
  }
}
