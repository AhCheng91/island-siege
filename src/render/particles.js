import {DT} from '../game/trajectory.js'
import {random,mix,saturate} from './noise.js'

export const limits={smoke:108,fire:48,embers:396,debris:388,rings:16,flash:12,scorch:8}
const chips={
  stone:[18,.6,.53,.46],wood:[22,.48,.19,.054],glass:[22,.59,.97,1.2],keg:[12,.62,.12,.018],
  crown:[34,2.8,1.41,.16],impact:[18,.85,.7,.52],splash:[28,.41,.89,.99],split:[12,1,.74,.42]
}
export function smokeAt(age,life,out={}){
  const t=saturate(age/life),heat=Math.exp(-age*14),cinder=Math.exp(-age*5.4)
  out.size=1+1.87*(1-Math.exp(-t*6))
  out.alpha=saturate(age*21)*(1-t*t)**2
  out.r=.062+.145*cinder+1.78*heat
  out.g=.063+.091*cinder+.37*heat
  out.b=.072+.041*cinder+.04*heat
  return out
}

// 线性光下的白热、金黄、橙红和暗红。亮度、尺寸和拖尾都随冷却衰减。
const heatColors=[[2.8,2.27,1.49],[2.21,1.08,.124],[1.24,.161,.016],[.22,.008,.002]]
function coolEmber(o,t){
  const stage=t<.13?0:t<.54?1:2
  const f=stage===0?t/.13:stage===1?(t-.13)/.41:(t-.54)/.46
  const hot=heatColors[stage],cold=heatColors[stage+1]
  o.r=mix(hot[0],cold[0],f)*o.heat
  o.g=mix(hot[1],cold[1],f)*o.heat
  o.b=mix(hot[2],cold[2],f)*o.heat
  o.size=o.base*(1-.48*t)
  o.alpha=.94*(1-t**1.6)
}
class Pool {
  constructor(limit){
    this.list=Array.from({length:limit},()=>({}))
    this.count=0
  }
  pop(i){
    const o=this.list[i]
    this.list[i]=this.list[--this.count]
    this.list[this.count]=o
  }
  add(p,life,size,a=0){
    if(this.count===this.list.length)this.pop(0)
    const o=this.list[this.count++]
    o.age=0;o.life=life;o.base=o.size=size
    o.x=p.x;o.y=p.y;o.z=p.z
    o.vx=o.vy=o.vz=0;o.roll=o.seed=a
    o.tile=o.spin=0;o.r=o.g=o.b=o.alpha=1
    return o
  }
}

export class ParticleSim {
  constructor(){
    this.pools=Object.fromEntries(Object.entries(limits).map(([name,n])=>[name,new Pool(n)]))
    this.entries=Object.entries(this.pools)
    this.reset()
  }
  reset(){
    for(const [,pool] of this.entries)pool.count=0
    this.columns=[]
    this.rand=random(324)
  }
  counts(){
    const {smoke,fire,embers,debris}=this.pools
    return {smoke:smoke.count,fire:fire.count,embers:embers.count,debris:debris.count}
  }
  puff(p,t=0){
    const rnd=this.rand,a=rnd()*6.283,jet=t>0
    const speed=jet?rnd()*2.3:3.8+rnd()*8.2
    const o=this.pools.smoke.add(p,1.37+rnd()*1.17,.99+rnd()*.67+t*.93,a)
    o.tile=Math.floor(rnd()*4)
    o.roll=(rnd()-.5)*1.24
    o.spin=(rnd()-.5)*1.9
    o.vx=Math.cos(a)*speed
    o.vz=Math.sin(a)*speed
    o.vy=jet?6+t*4:3.6+rnd()*11.8
    o.y+=jet?.26+t*3.3:rnd()*.51
    o.alpha=0
    o.heat=jet?.09+t*.15:rnd()*.105
    o.shade=.49+rnd()*.54
  }
  wave(p,water){
    const rings=this.pools.rings
    if(!water){
      // 两圈正常扩散，第三圈在四帧内消散。水花独立计时。
      let active=0,oldest=null,retiring=-1
      for(let i=0;i<rings.count;i++){
        const ring=rings.list[i]
        if(ring.tile===2)continue
        if(ring.retiring){retiring=i;continue}
        active++
        if(!oldest||ring.age>oldest.age)oldest=ring
      }
      if(active>=2){
        if(retiring>=0)rings.pop(retiring)
        oldest.retiring=true
      }
    }
    const ring=rings.add(p,water?1.4:.63,.35,p.x*2.7+p.z*3.1)
    ring.y=water?-3.84:.12
    ring.tile=water?2:0
    ring.alpha=.47
    ring.fade=1
    ring.retiring=false
  }
  burst(type,p,mul=1){
    const {fire,embers,debris,flash,scorch}=this.pools
    const rnd=this.rand,blast=type==='blast',water=type==='splash'
    if(!blast&&!chips[type])return
    if(blast||water||type==='crown')this.wave(p,water)
    if(blast||type==='crown'||type==='impact'||type==='split'){
      const o=flash.add(p,blast?.267:.174,blast?7.68:3.43)
      o.tile=blast?1:0
    }
    if(blast){
      if(p.y>=-.12&&p.y<2)scorch.add(p,6.2,4.05).y=.049
      if(this.columns.length<8)this.columns.push({x:p.x,y:p.y,z:p.z,age:0,next:.04,mul})
      for(let i=0;i<Math.round(19*mul);i++)this.puff(p)
      for(let i=0;i<Math.round(10*mul);i++){
        const a=rnd()*6.283,o=fire.add(p,.35+rnd()*.154,1.96+rnd()*1.69,a)
        o.tile=i%4
        o.vx=Math.cos(a)*6.7-1.42;o.vz=Math.sin(a)*6.7+1.25
        o.vy=1.54+rnd()*7.6
        o.spin=rnd()*2.9-1.45
        o.roll=(rnd()-.5)*1.82
      }
      // 保留原随机序列的跨度，减少火星不会改变后续烟、火和碎屑的形状。
      const count=Math.max(40,Math.round(47*mul))
      for(let i=0;i<Math.round(78*mul);i++){
        const a=rnd()*6.283,v=3.6+rnd()*16.8
        const life=rnd(),size=rnd(),lift=rnd(),heat=rnd()
        if(i>=count)continue
        const trail=i%6===5
        const o=embers.add(p,.56+life*(trail?.46:.78),.066+size*.064,a)
        o.tile=trail?1:0
        o.vx=Math.cos(a)*v;o.vz=Math.sin(a)*v;o.vy=(lift*1.41-.16)*v+2
        o.heat=.62+heat*.51
        coolEmber(o,0)
      }
    }
    const [amount,r,g,b]=chips[type]??[20,.35,.29,.09]
    for(let i=0;i<Math.round(amount*mul);i++){
      const angle=rnd()*6.283,speed=(1.97+rnd()*6.8)*(blast?1.5:1)
      const dust=i%3===0&&!['glass','crown'].includes(type)
      const o=debris.add(p,.44+.83*rnd(),dust?.38+rnd()*.65:.058+rnd()*.176,angle)
      o.vx=Math.cos(angle)*speed;o.vy=(rnd()+.44)*speed;o.vz=Math.sin(angle)*speed
      o.tile=dust?0:type==='glass'?2:type==='crown'?3:1
      o.spin=(rnd()-.5)*19
      const tint=.56+.62*rnd()
      o.r=r*tint;o.g=g*tint;o.b=b*tint
      o.floor=water?-4.19:Math.min(0,p.y-.16)
    }
  }
  tick(){
    for(let i=this.columns.length-1;i>=0;i--){
      const c=this.columns[i]
      c.age+=DT
      if(c.age> .67){this.columns.splice(i,1);continue}
      if(c.age>=c.next){this.puff(c,c.age);c.next+=.052/c.mul}
    }
    for(const [kind,pool] of this.entries)for(let i=pool.count-1;i>=0;i--){
      const o=pool.list[i]
      o.age+=DT
      if(o.age>=o.life){pool.pop(i);continue}
      const t=o.age/o.life,age=o.age
      o.roll+=o.spin*DT
      switch(kind){
        case 'smoke':{
          smokeAt(age,o.life,o)
          o.size*=o.base
          const shade=o.shade*(1-.31*o.heat)
          // 远离爆心的烟瓣首先失去火光，烟柱内侧仍在受热。
          o.r*=1-.47*saturate((o.vy-3)*.27)
          o.g*=1-.23*saturate((o.vy-3)*.27)
          o.r*=shade;o.g*=shade;o.b*=shade
          o.vx=mix(o.vx,1.93+Math.sin(age*6+o.seed)*2.5,.049)
          o.vz=mix(o.vz,Math.cos(age*6+o.seed)*2,.054)
          o.vy=mix(o.vy,1.56+.85*Math.cos(age*3+o.seed),.042)
          break
        }
        case 'fire':
          o.size=o.base*(.32+.84*saturate(age/.137))*(1-t**4)
          o.alpha=(1-t*t)**2*.92
          o.r=2.49;o.g=.142+1.16*(1-t)**2;o.b=.012+.34*(1-t)**4
          o.vx*=.94;o.vz*=.94;o.vy*=.966
          break
        case 'embers':{
          const drift=.13*Math.sin(9*age+o.seed*4)
          o.vx=o.vx*.974-drift*Math.sin(o.seed)
          o.vz=o.vz*.974+drift*Math.cos(o.seed)
          o.vy=o.vy*.974-15*DT
          coolEmber(o,t)
          if(o.y<-.1){pool.pop(i);continue}
          break
        }
        case 'debris':
          o.vy-=DT*16
          if(o.tile===0){
            o.vx*=.946;o.vy*=.949;o.vz*=.946;o.size=o.base*(1+2*t)
          }
          o.alpha=(o.tile===0?.42:1)*(1-t**2)
          if(o.y<o.floor){pool.pop(i);continue}
          break
        case 'rings':
          if(o.retiring&&(o.fade-=.25)<=0){pool.pop(i);continue}
          o.size=o.base+(o.tile===2?8:16)*(t*(1.7-.7*t))
          o.alpha=.47*(1-t)**1.24*o.fade
          break
        case 'scorch':o.alpha=.185*(1-t**3);break
        case 'flash':
          o.size=o.base*(1+t*.56)
          o.alpha=(1-t)**2
          o.r=o.tile?5.1:1.57;o.g=o.tile?.94:.77;o.b=.086
      }
      o.x+=DT*o.vx;o.y+=DT*o.vy;o.z+=DT*o.vz
    }
  }
}
