export const qualities = [
  {id:'low', name:'流畅', dpr:1, shadow:512, shadows:false, post:false, bloom:0, particles:.55},
  {id:'balanced', name:'均衡', dpr:1.5, shadow:1024, shadows:true, post:true, bloom:.34, particles:1},
  {id:'ultra', name:'极致', dpr:2, shadow:2048, shadows:true, post:true, bloom:.47, particles:1.4}
]
export const quality = id => qualities.find(q=>q.id===id) ?? qualities[1]
export const ammoNames = { boulder:'重型石弹',scatter:'分裂散石',fire:'火焰弹' }
export const values = {wood:80, glass:55, stone:125, keg:240, crown:1000}
export const combo = n => 1 + .1*Math.min(10,Math.max(0,n-1))
export const points = (type,n) => Math.round(values[type]*combo(n))
export const bonus = remaining => Math.max(0,remaining)*350
export const rate = (level,score,won) => won ? level.stars.filter(s=>score>=s).length : 0
export const validId = id => Number.isInteger(id)&&id>=1&&id<=12
export function inventory(ammo) {
  return {list:[...ammo],used:0,active:null,airborne:false,triggered:false}
}
export const current = inv => inv.list[inv.used] ?? null
export function consume(inv) {
  if (!current(inv)||inv.airborne) return null
  inv.active=inv.list[inv.used++]
  inv.airborne=true
  inv.triggered=false
  return inv.active
}
export const canTrigger = inv => inv.airborne&&!inv.triggered&&['scatter','fire'].includes(inv.active)
export function trigger(inv) {
  if (!canTrigger(inv)) return null
  inv.triggered=true
  return inv.active
}
export function land(inv) { inv.airborne=false }

export const initial = ()=>({version:2, records:[], quality:'balanced', muted:false})
export const unlocked = save => Math.min(12,save.records.length+1)
export const accessible = (save,id)=>validId(id)&&id<=unlocked(save)
export function record(save,id,score,stars) {
  if(!accessible(save,id)||stars<1||stars>3||!Number.isInteger(stars)||!Number.isSafeInteger(score)||score<1) return false
  const prev=save.records[id-1]
  save.records[id-1]={score:Math.max(prev?.score||0,score),stars:Math.max(prev?.stars||0,stars)}
  return !prev||score>prev.score||(score===prev.score&&stars>prev.stars)
}
export function parseSave(raw) {
  try {
    const data=JSON.parse(raw)
    if(data.version===1) {
      data.records=data.results
      data.version=2
      data.quality='balanced'
      data.muted=false
    }
    if(data.version!==2||!Array.isArray(data.records)||data.records.length>12||
      typeof data.muted!=='boolean'||typeof data.quality!=='string') return initial()
    const save=initial()
    for(const r of data.records) if(!record(save,save.records.length+1,r.score,r.stars)) return initial()
    return {...save,quality:quality(data.quality).id,muted:data.muted}
  } catch { return initial() }
}
const key='island-siege-progress'
export function storage(readStorage) {
  return {
    load(){try{return parseSave(readStorage().getItem(key))}catch{return initial()}},
    write(save){try{readStorage().setItem(key,JSON.stringify(save))}catch{/* 隐私模式仍可在当前会话游玩 */}}
  }
}
