export const DT=1/60, gravity=14, maxSpeed=20, minSpeed=2
export const clamp=(v,min,max)=>Math.min(max,Math.max(min,v))
export function aim(angle=36,power=.78,yaw=0) {
  return {angle:clamp(angle,20,70),power:clamp(power,0,1),yaw:clamp(yaw,-.32,.32)}
}
export function drag(dx,dy,radius) {
  const pull=Math.max(0,dy)/radius, side=dx/radius
  return aim(36-side*26+Math.max(0,pull-1)*60,Math.hypot(pull,side*.55),-side*.59)
}
export function velocity({angle,power,yaw=0}) {
  const speed=minSpeed+(maxSpeed-minSpeed)*clamp(power,0,1), rad=clamp(angle,20,70)*Math.PI/180
  return {x:speed*Math.cos(rad)*Math.cos(yaw),y:speed*Math.sin(rad),z:speed*Math.cos(rad)*Math.sin(yaw)}
}
export function position(p,v,t) {
  return {x:p.x+v.x*t,y:p.y+v.y*t-gravity*t*t/2,z:p.z+v.z*t}
}
export function range(speed,angle,height=0) {
  const a=angle*Math.PI/180, vy=speed*Math.sin(a)
  return speed*Math.cos(a)*(vy+Math.sqrt(vy*vy+2*gravity*height))/gravity
}
export function samples(p,params) {
  const v=velocity(params),count=Math.round(12+23*params.power)
  const time=(v.y+Math.sqrt(v.y*v.y+2*gravity*(p.y+4)))/gravity
  return Array.from({length:count},(_,i)=>position(p,v,i*time/(count-1)))
}
export function pathToTarget(p,params,blocks) {
  const path=[]
  for(const pt of samples(p,params)) {
    path.push(pt)
    if(blocks.some(b=>{
      const x=pt.x-b.x,z=pt.z-b.z,c=Math.cos(b.yaw),s=Math.sin(b.yaw)
      return Math.abs(c*x-s*z)<=b.w/2+.38 && Math.abs(s*x+c*z)<=b.d/2+.38 && Math.abs(pt.y-b.y)<=b.h/2+.38
    })) break
  }
  return path
}
