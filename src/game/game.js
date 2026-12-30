import {levels} from '../levels/levels.js'
import {Round} from './round.js'
import {DT,aim,drag} from './trajectory.js'
import {accessible,canTrigger,current,initial,qualities,quality,record,storage,unlocked,validId} from './rules.js'
import {View} from '../render/scene.js'
import {UI} from '../ui/ui.js'
import {Sound} from '../audio/sound.js'

export class Game {
  constructor(canvas,root,capture) {
    this.capture=capture
    this.storage=storage(()=>localStorage)
    this.save=capture?initial():this.storage.load()
    this.sound=new Sound(this.save.muted,capture)
    this.view=new View(canvas)
    this.view.quality(quality(this.save.quality))
    this.ui=new UI(root,this)
    this.fps=0
    this.start(1,true)
    this.listen(canvas)
    this.render()
    this.ready=Promise.resolve()
    if(!capture)this.loop()
  }
  persist(){if(!this.capture)this.storage.write(this.save)}
  start(id,hero=false) {
    if(!validId(id))return
    this.round=new Round(levels[id-1],(type,p)=>this.event(type,p))
    this.screen=hero?'title':'play'
    this.aiming=this.paused=this.isRecord=false
    this.pointer=null
    this.displayScore=0
    this.view.reset(this.round,hero)
    this.ui.draw()
  }
  event(type,p) {
    this.sound.play(type)
    this.view.event(type,p)
    if(type==='won'||type==='lost'){
      const r=this.round
      this.screen='result'
      if(type==='won'){
        this.isRecord=record(this.save,r.level.id,r.score,r.stars)
        this.persist()
      }
      this.ui.draw()
    }
  }
  open(chapter) {
    if(this.screen!=='select')this.previous=this.screen
    this.screen='select'
    this.chapter=chapter===0||chapter===1?chapter:+(this.round.level.id>6)
    this.ui.draw()
  }
  setQuality(id) {
    const q=quality(id)
    this.save.quality=q.id
    this.view.quality(q)
    if(!this.capture&&!this.playing)this.render()
    this.persist()
    this.ui.draw()
  }
  mute(state){
    this.save.muted=!!state
    this.sound.mute(!!state)
    this.persist()
    this.ui.draw()
  }
  action(a) {
    switch(a){
      case 'pause':case 'resume':this.cancel();this.paused=a==='pause';break
      case 'retry':return this.start(this.round.level.id)
      case 'title':return this.start(1,true)
      case 'next':if(accessible(this.save,this.round.level.id+1))this.start(this.round.level.id+1);return
      case 'start':return this.start(unlocked(this.save))
      case 'select':return this.open(this.screen==='title'?+(unlocked(this.save)>6):undefined)
      case 'back':this.screen=this.previous;break
      case 'cancel':this.cancel();break
      case 'mute':return this.mute(!this.save.muted)
      default:
        if(a.startsWith('chapter'))return this.open(+a.at(-1))
        if(a.startsWith('go')&&accessible(this.save,+a.slice(2)))return this.start(+a.slice(2))
        if(qualities.some(q=>q.id===a))return this.setQuality(a)
    }
    this.ui.draw()
  }
  cancel(){this.pointer=null;this.aiming=false}
  get playing(){return this.screen==='play'&&!this.paused}
  setAim(angle,power,yaw=0){
    if(!this.playing||this.round.phase!=='aim')return
    this.round.aim=aim(angle,power,yaw)
    this.aiming=true
  }
  fire(){
    if(!this.playing)return false
    this.cancel()
    this.view.mode=null
    return this.round.fire()
  }
  listen(canvas){
    window.addEventListener('resize',()=>{
      this.view.resize()
      const following=['settling','flying'].includes(this.round.phase)
      this.view.rig.pose(this.view.mode??(following?'follow':'aim'),this.round,true)
      if(!this.capture&&!this.playing)this.render()
    })
    window.addEventListener('blur',()=>this.cancel())
    window.addEventListener('contextmenu',e=>e.preventDefault())
    window.addEventListener('pointerdown',()=>this.sound.unlock(),{capture:true})
    document.addEventListener('visibilitychange',()=>{
      if(document.hidden&&this.playing&&!this.capture)this.action('pause')
    })
    canvas.addEventListener('pointerdown',e=>{
      if(!this.playing||!e.isPrimary||e.button!==0||this.pointer)return
      if(this.round.phase==='flying')return this.round.tap()
      if(this.round.phase!=='aim')return
      this.aiming=false
      this.pointer={x:e.clientX,y:e.clientY,id:e.pointerId}
      canvas.setPointerCapture(e.pointerId)
    })
    canvas.addEventListener('pointermove',e=>{
      const p=this.pointer
      if(!p||p.id!==e.pointerId)return
      const a=drag(e.clientX-p.x,e.clientY-p.y,Math.min(200,innerWidth*.41,innerHeight*.28))
      this.setAim(a.angle,a.power,a.yaw)
      if(a.power>.07)this.sound.play('wind',a.power)
    })
    canvas.addEventListener('pointerup',e=>{
      if(this.pointer?.id!==e.pointerId)return
      if(this.aiming)this.fire()
      else this.cancel()
    })
    canvas.addEventListener('pointercancel',()=>this.cancel())
    window.addEventListener('keydown',e=>{
      this.sound.unlock()
      if(this.screen!=='play')return
      if(e.code==='Escape'){
        if(this.aiming)this.cancel()
        else this.action(this.paused?'resume':'pause')
        return
      }
      if(this.paused)return
      if(e.code==='Space') {
        e.preventDefault()
        if(!e.repeat) this.round.phase==='flying'?this.round.tap():this.fire()
      }
      const {angle,power,yaw}=this.round.aim
      if(e.code.startsWith('Arrow')||['KeyA','KeyD'].includes(e.code)){
        e.preventDefault()
        this.setAim(angle+(e.code==='ArrowUp')-(e.code==='ArrowDown'),
          power+((e.code==='ArrowRight')-(e.code==='ArrowLeft'))*.01,yaw+((e.code==='KeyD')-(e.code==='KeyA'))*.01)
      }
    })
  }
  tick(){
    if(this.playing)this.round.tick()
    if(this.playing||this.screen==='title') this.view.tick(this.round)
    this.displayScore+=(this.round.score-this.displayScore)*.18
  }
  step(seconds) {
    for(let i=0;i<Math.round(seconds/DT);i++)this.tick()
    this.ui.update()
  }
  render(){
    this.view.render(this.round,this.aiming,this.screen==='title'&&!this.capture)
    this.ui.update()
  }
  loop(){
    let last=performance.now(),elapsed=0,frames=0,acc=0
    const frame=now=>{
      const delta=Math.max(0,(now-last)*.001)
      last=now
      elapsed+=delta
      frames++
      if(elapsed>=1) {
        const rate=frames/elapsed
        this.fps=this.fps ? .44*this.fps+.56*rate : rate
        elapsed=frames=0
      }
      acc+=Math.min(delta,.15)
      while(acc>=DT){this.tick();acc-=DT}
      if(this.playing||this.screen==='title')this.render()
      requestAnimationFrame(frame)
    }
    requestAnimationFrame(frame)
  }
  state(){
    const r=this.round,view=this.view,info=view.renderer.info.render
    return {version:__SIEGE_VERSION__,screen:this.screen,levelId:r.level.id,quality:this.save.quality,muted:this.save.muted,
      ammo:{current:r.ammo.airborne?r.ammo.active:current(r.ammo),remaining:r.remaining,total:r.level.shots},
      crownsRemaining:r.crowns,crownsTotal:r.level.crowns,score:r.score,shotsUsed:r.ammo.used,stars:r.stars,
      phase:['title','select'].includes(this.screen)?'idle':r.phase,
      particles:view.effects.counts(),fps:this.fps,drawCalls:info.calls,triangles:info.triangles,bodies:r.sim.world.bodies.length,
      canSplit:canTrigger(r.ammo)&&r.ammo.active==='scatter',pixelRatio:view.renderer.getPixelRatio()}
  }
  api(){
    const renderOnce=async()=>{
      const start=performance.now()
      this.render()
      if(this.capture){
        const gl=this.view.renderer.getContext()
        gl.readPixels(0,0,1,1,gl.RGBA,gl.UNSIGNED_BYTE,new Uint8Array(4))
        this.fps=1000/Math.max(performance.now()-start,1)
        this.ui.update()
      }
      await new Promise(resolve=>requestAnimationFrame(()=>resolve()))
    }
    return {
      whenReady:()=>this.ready,state:()=>this.state(),
      showScreen:name=>name==='select'?this.open():this.start(name==='title'?1:this.round.level.id,name==='title'),
      startLevel:id=>{if(this.capture||accessible(this.save,id))this.start(id)},
      restartLevel:()=>this.start(this.round.level.id),
      setQuality:id=>this.setQuality(id),setMuted:b=>this.mute(b),
      setAim:(a,p)=>this.setAim(a,p),fire:()=>this.fire(),tapMidFlight:()=>this.playing&&this.round.tap(),
      step:seconds=>this.step(seconds),
      settleAndRender:async()=>{
        for(let i=0;i<600&&this.playing&&['flying','settling'].includes(this.round.phase);i++)this.tick()
        await renderOnce()
      },
      renderOnce,openLevelSelect:i=>this.open(i),selectChapter:i=>this.open(i),
      setCameraPose:mode=>{this.view.mode=mode;this.view.rig.pose(mode,this.round,true)},
      lockCamera:b=>{this.view.rig.locked=b}
    }
  }
}
