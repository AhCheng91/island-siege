import {Siege} from '../physics/siege.js'
import {inventory,consume,trigger,land,points,bonus,rate,values} from './rules.js'
import {DT,aim,velocity} from './trajectory.js'

export class Round {
  constructor(level,notify=()=>{}) {
    this.level=level
    this.notify=notify
    this.sim=new Siege(level,(type,p)=>this.event(type,p))
    this.ammo=inventory(level.ammo)
    this.crowns=level.crowns
    this.base=this.reward=this.stars=0
    this.phase='aim'
    this.timer=this.combo=this.shotTime=0
    this.aim=aim()
  }
  get score(){return this.base+this.reward}
  get remaining(){return this.level.shots-this.ammo.used}
  fire() {
    if(this.phase!=='aim'||this.aim.power<.08||!consume(this.ammo)) return false
    this.projectile=this.sim.launch(this.level.launcher,velocity(this.aim),this.ammo.active)
    this.phase='flying'
    this.shotTime=this.timer=this.combo=0
    this.notify('launch',this.level.launcher)
    return true
  }
  tap() {
    if(this.phase!=='flying') return false
    const what=trigger(this.ammo)
    if(what==='scatter') this.projectile=this.sim.split(this.projectile)[1]
    if(what==='fire') {
      this.sim.ignite(this.projectile)
      this.settling()
    }
    return !!what
  }
  settling() {
    if(this.phase!=='flying') return
    this.phase='settling'
    this.timer=0
    land(this.ammo)
  }
  event(type,p) {
    if(type==='impact'||type==='miss') this.settling()
    if(values[type]) this.base+=points(type,++this.combo)
    if(type==='crown') this.crowns--
    this.notify(type,p)
  }
  tick() {
    if(['won','lost'].includes(this.phase)) return
    this.timer+=DT
    if(this.phase!=='aim') this.shotTime+=DT
    this.sim.tick()
    if(this.phase==='aim'&&this.crowns===0){this.phase='settling';this.timer=2.5}
    if(this.phase==='flying'&&this.timer>4.5) this.settling()
    if(this.phase==='settling'&&this.timer>3.65) {
      if(this.crowns===0) {
        this.phase='won'
        this.reward=bonus(this.remaining)
        this.stars=rate(this.level,this.score,true)
        this.notify('won')
      } else if(!this.remaining) {
        this.phase='lost'
        this.notify('lost')
      } else {
        this.phase='aim'
        this.timer=0
      }
    }
  }
}
