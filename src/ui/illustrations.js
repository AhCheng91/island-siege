const shapes={
  play:'<path d="M7 4L20 12L7 20Z" fill="currentColor"/>',
  map:'<path d="M2 6L9 3L15 6L22 3V18L15 21L9 18L2 21ZM9 3V18M15 6V21"/>',
  sound:'<path d="M3 9H7L12 5V19L7 15H3Z" fill="currentColor"/><path d="M16 8Q20 12 16 16M19 5Q26 12 19 19"/>',
  muted:'<path d="M3 9H7L12 5V19L7 15H3Z" fill="currentColor"/><path d="M16 9L22 15M22 9L16 15"/>',
  pause:'<path d="M8 5V19M16 5V19" stroke-width="4"/>',
  back:'<path d="M20 12H4L11 5M4 12L11 19"/>',
  retry:'<path d="M5 8A8 8 0 1 1 4 14M5 3V9H11"/>',
  lock:'<rect x="5" y="10" width="14" height="11" rx="2" fill="currentColor"/><path d="M8 10V7A4 4 0 0 1 16 7V10" stroke-width="2.5"/><path d="M12 14V17" stroke="#313942"/>',
  crown:'<path d="M2 6L7.5 10L12 3L16.5 10L22 6L19.5 17H4.5Z" fill="currentColor"/><path d="M5 20H19"/><path d="M12 10L13.5 13L12 15L10.5 13Z" stroke="none" fill="#d35f1d"/>',
  star:'<path d="M12 1.8L15.25 8.5L22.6 9.5L17.2 14.7L18.6 22L12 18.5L5.4 22L6.8 14.7L1.4 9.5L8.75 8.5Z" fill="currentColor"/>',
  bay:'<path d="M2 16Q5 13 8 16T14 16T21 16M2 20Q5 17 8 20T14 20T21 20M4 11A8 8 0 0 1 20 11ZM12 1V2"/>',
  cliff:'<path d="M2 20L11 3L15 11L17 8L23 20ZM7 11L11 13L13 10M12 17L15 11"/>',
  jewel:'<path d="M12 1L19 12L12 23L5 12Z" fill="currentColor"/>',
  boulder:'<path d="M3 10L7 4L14 2L21 8L22 15L17 21L8 21L2 16Z" fill="#8594a1" stroke="#e5decb"/><path d="M5 11L9 6L14 5" stroke="#fff"/><path d="M6 16L14 16L19 11L18 16L15 19L9 19Z" fill="#38455a" stroke="none"/>',
  scatter:'<g fill="#d2e3ee"><circle cx="12" cy="6" r="4"/><circle cx="6" cy="17" r="4"/><circle cx="18" cy="17" r="4"/></g>',
  fire:'<path d="M12 2C14 10 5 9 5 15A7 7 0 0 0 19 15L18 10L16 12Q17 6 12 2Z" fill="#fa6114" stroke="#ffb230"/><path d="M13 13Q6 20 13 20Q17 19 13 13Z" fill="#fff57c"/>'
}
export const icon=k=>'<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linejoin="round" stroke-linecap="round" stroke-width="1.85">'+shapes[k]+'</svg>'
const previews=new Map()
export function preview(l) {
  if(previews.has(l.id))return previews.get(l.id)
  const el=document.createElement('canvas')
  el.width=520;el.height=260
  const g=el.getContext('2d')
  const sky=g.createLinearGradient(0,0,0,260)
  const chapter=l.id<=6
  sky.addColorStop(0,chapter?'#2b6887':'#3c527a')
  sky.addColorStop(.7,chapter?'#ffc783':'#ffa978')
  sky.addColorStop(1,'#238d99')
  g.fillStyle=sky;g.fillRect(0,0,520,260)
  function poly(color,...pts){
    g.fillStyle=color;g.beginPath()
    for(const [x,y] of pts)g.lineTo(x,y)
    g.closePath();g.fill()
  }
  const sun=l.id%2?389:132
  g.fillStyle='#fff7c3';g.beginPath();g.arc(sun,104,39,0,7);g.fill()
  for(let i=0;i<15;i++){
    const x=i*40-10,h=85+Math.sin(i*37+l.id)*59
    poly('#4b616e66',[x-45,210],[x-14,h+42],[x+7,h+26],[x+18,h+41],[x+47,210])
  }
  g.fillStyle='#288790';g.fillRect(0,205,520,55)
  for(let i=0;i<28;i++){
    g.fillStyle='#fcffe65c';g.fillRect(i*123%520,211+i*19%45,30,3)
  }
  poly('#604337',[70,222],[142,193],[403,201],[458,240],[411,260],[102,260])
  poly('#879145',[70,222],[142,188],[403,201],[458,240],[320,249],[130,241])
  const scale=Math.min(32,201/Math.max(...l.blocks.map(b=>b.y+b.h/2)))
  g.translate(260,224)
  g.scale(scale,scale)
  for(const b of [...l.blocks].sort((a,b)=>a.y-b.y)){
    const {w,h,d,type}=b
    g.save()
    g.translate(b.u-d*.085,-b.y+b.u*.025)
    if(type==='crown'){
      g.shadowBlur=13;g.shadowColor='#ff9c00'
      g.strokeStyle='#b24f13';g.lineWidth=.06
      poly('#ffca42',[-.7,.52],[-.95,-.52],[-.39,-.2],[0,-.93],[.43,-.19],[.96,-.52],[.71,.52])
      g.stroke()
      g.fillStyle='#ed361e';g.fillRect(-.1,.02,.2,.26)
      g.fillStyle='#fffdac';g.fillRect(-.75,.4,1.5,.1)
    }else if(type==='keg'){
      g.fillStyle='#cf3019';g.beginPath();g.roundRect(-.56,-.75,1.12,1.5,.18);g.fill()
      for(const y of [-.6,.39]){g.fillStyle='#452d25';g.fillRect(-.59,y,1.18,.19)}
      poly('#ffdc82',[0,-.36],[.32,0],[0,.36],[-.32,0])
    }else{
      const [front,side,top]=({stone:['#c8b99f','#756863','#fae5c2'],wood:['#a85f32','#62311a','#fcbf68'],glass:['#84cace','#307d8e','#ccffff']})[type]
      const x=w/2,y=h/2
      g.fillStyle=front;g.fillRect(-x,-y,w,h)
      g.strokeStyle='#45322d';g.lineWidth=.045
      g.strokeRect(-x,-y,w,h)
      poly(side,[x,-y],[x+d*.19,-y-d*.12],[x+d*.19,y-d*.12],[x,y])
      poly(top,[-x,-y],[x,-y],[x+d*.19,-y-d*.12],[-x+d*.19,-y-d*.12])
      if(type==='stone'){
        g.fillStyle='#59433970'
        for(let j=1;j<Math.round(h/.5);j++)g.fillRect(-x,-y+j*h/Math.round(h/.5),w,.034)
        for(let j=1;j<w;j++)g.fillRect(j-x,-y,.029,Math.min(h,.5))
      }
      if(type==='glass')poly('#e1ffffbd',[-x,0],[x,-y],[x,-y+.49],[-x,.49])
      if(type==='wood')for(const n of [-1,1]) {
        g.fillStyle='#4b322b'
        if(w>h)g.fillRect(x*n-.1*n-.05,-y,.12,h)
        else g.fillRect(-x,y*n-.21*n-.06,w,.14)
      }
    }
    g.restore()
  }
  previews.set(l.id,el)
  return el
}
