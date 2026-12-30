export class Sound {
  constructor(muted,capture) {
    this.muted=muted
    this.capture=capture
    this.last=new Map()
    this.voices=0
  }
  unlock() {
    if(this.capture||!window.AudioContext)return
    if(!this.ctx) {
      const c=this.ctx=new AudioContext()
      this.master=c.createGain()
      this.master.gain.value=this.muted?0:.54
      this.master.connect(c.createDynamicsCompressor()).connect(c.destination)
      this.noise=c.createBuffer(1,c.sampleRate*2,c.sampleRate)
      const a=this.noise.getChannelData(0)
      for(let i=0;i<a.length;i++)a[i]=Math.random()*2-1
    }
    if(this.ctx.state==='suspended')this.ctx.resume().catch(()=>{})
  }
  mute(state) {
    this.muted=state
    if(this.ctx)this.master.gain.setTargetAtTime(state?0:.54,this.ctx.currentTime,.008)
  }
  voice(shape,freq,end,duration,gain,delay=0) {
    if(this.voices>=26)return
    const c=this.ctx,t=c.currentTime+delay
    const amp=c.createGain()
    amp.gain.setValueAtTime(.0001,t)
    amp.gain.exponentialRampToValueAtTime(gain,t+.009)
    amp.gain.exponentialRampToValueAtTime(.0001,t+duration)
    amp.connect(this.master)
    let src,param
    if(shape==='noise'){
      src=c.createBufferSource()
      src.buffer=this.noise
      const filter=c.createBiquadFilter()
      filter.type='lowpass'
      param=filter.frequency
      src.connect(filter).connect(amp)
    } else {
      src=c.createOscillator()
      src.type=shape
      param=src.frequency
      src.connect(amp)
    }
    param.setValueAtTime(freq,t)
    param.exponentialRampToValueAtTime(end,t+duration)
    this.voices++
    src.onended=()=>{this.voices--}
    src.start(t)
    src.stop(t+duration+.01)
  }
  play(type,power=0) {
    if(!this.ctx||this.muted)return
    const now=this.ctx.currentTime
    if(now-(this.last.get(type)??-1)<(type==='wind'?.082:.055))return
    this.last.set(type,now)
    const v=(...args)=>this.voice(...args),r=.91+Math.random()*.19
    switch(type){
      case 'wind':v('triangle',100+power*215,76+power*215,.14,.22);v('noise',1650,650,.06,.14);break
      case 'split':
      case 'launch':v('noise',3200,220,.68,.77);v('triangle',215,55,.35,.36);break
      case 'stone':
      case 'impact':v('sine',116*r,26,.4,.78);v('noise',1260*r,88,.27,.69);break
      case 'wood':for(let i=0;i<3;i++)v('noise',2900*r,340,.13,.51,.038*i);break
      case 'glass':for(const f of [1680,2320,3450,5200])v('sine',f*r,f*.85,.33,.105,Math.random()*.092);break
      case 'blast':v('sine',129*r,22,.98,.93);v('noise',5400*r,65,1.35,1);break
      case 'splash':v('noise',4900,880,.52,.35);v('sine',230*r,660,.2,.16);break
      case 'crown':
      case 'won':[523.25,659.25,784,1046.5].forEach((f,i)=>v('sine',f,f,.88,.22,i*(type==='won'?.12:.043)));break
    }
  }
}
