import test from 'node:test'
import assert from 'node:assert/strict'
import {levels,chapters,materials,ammoTypes,validateLevel,bounds} from '../src/levels/levels.js'
import {minSpeed,maxSpeed,range} from '../src/game/trajectory.js'

test('十二关编号连续且唯一',()=>{
  assert.equal(levels.length,12)
  assert.deepEqual(levels.map(l=>l.id),Array.from({length:12},(_,i)=>i+1))
})
test('海湾和断崖各六关',()=>{
  assert.deepEqual(chapters,['海湾','断崖'])
  levels.forEach((l,i)=>assert.equal(l.chapter,i<6?'海湾':'断崖'))
})
test('中文关名与副标题各不相同',()=>{
  for(const key of ['name','subtitle']){
    assert.equal(new Set(levels.map(l=>l[key])).size,12)
    levels.forEach(l=>assert.match(l[key],/^[\p{Script=Han}，。]+$/u))
  }
})
test('关卡校验拒绝缺少王冠、非法库存及重复阈值',()=>{
  const l=levels[0]
  for(const delta of [{crowns:0},{ammo:['fire','wood','fire']},{stars:[1,2,2]},{blocks:[]}])
    assert.equal(validateLevel({...l,...delta}),false)
})
test('三类弹药和每种组件均实际出现',()=>{
  assert.deepEqual(new Set(levels.flatMap(l=>l.ammo)),new Set(ammoTypes))
  assert.deepEqual(new Set(levels.flatMap(l=>l.blocks.map(b=>b.type))),new Set(materials))
})
test('水平地面四十五度具有最大射程',()=>{
  for(let angle=20;angle<=70;angle++)assert.ok(range(maxSpeed,angle)<=range(maxSpeed,45)+1e-9)
})
for(const l of levels) {
  test(l.name+' 的材料、坐标、朝向与清除面',()=>{
    assert.ok(validateLevel(l))
    assert.ok(l.blocks.length>0)
    for(const b of l.blocks){
      assert.ok(materials.includes(b.type))
      assert.ok([b.w,b.h,b.d].every(n=>n>0&&Number.isFinite(n)))
      assert.ok([b.x,b.y,b.z,b.yaw].every(Number.isFinite))
      const dx=(Math.abs(Math.cos(b.yaw))*b.w+Math.abs(Math.sin(b.yaw))*b.d)/2
      const dz=(Math.abs(Math.sin(b.yaw))*b.w+Math.abs(Math.cos(b.yaw))*b.d)/2
      for(const [key,d] of [['x',dx],['y',b.h/2],['z',dz]]){
        const [min,max]=bounds[key]
        assert.ok(b[key]-d>=min&&b[key]+d<=max,key+' '+b.id)
      }
      if(b.type==='crown') assert.ok(b.y-b.clearBelowY>1&&b.clearBelowY>0)
    }
  })
  test(l.name+' 的支撑接触与无穿插',()=>{
    for(const b of l.blocks){
      let supported=Math.abs(b.y-b.h/2)<1e-7
      for(const a of l.blocks){
        if(a===b) continue
        assert.equal(a.yaw,b.yaw)
        const lo=(a.w+b.w)/2-Math.abs(a.u-b.u)
        const depth=(a.d+b.d)/2-Math.abs(a.v-b.v)
        const gap=Math.abs(a.y-b.y)-(a.h+b.h)/2
        if(lo<=1e-6||depth<=1e-6) continue
        assert.ok(gap>=-1e-6,'重叠 '+a.id+' '+b.id)
        if(a.y<b.y&&gap<1e-6){
          supported=true
          if(a.type==='crown')assert.notEqual(b.type,'keg')
        }
      }
      assert.ok(supported,'悬空 '+b.id)
    }
  })
  test(l.name+' 王冠在射程内，库存与阈值合理',()=>{
    const crowns=l.blocks.filter(b=>b.type==='crown')
    assert.ok(crowns.length>=1)
    assert.equal(crowns.length,l.crowns)
    assert.equal(l.shots,l.ammo.length)
    assert.ok(l.shots>=l.crowns&&l.shots<=l.blocks.length/3)
    assert.ok(l.ammo.every(a=>['scatter','fire','boulder'].includes(a)))
    const [a,b,c]=l.stars
    assert.ok(a>0&&a<b&&b<c)
    for(const target of crowns){
      const dx=Math.hypot(target.x-l.launcher.x,target.z-l.launcher.z)
      assert.ok(dx<=range(maxSpeed,45)*.9)
      assert.ok(dx>range(minSpeed,20,l.launcher.y))
      const y=l.launcher.y-target.y
      assert.ok(dx<=range(maxSpeed,50,y))
    }
  })
}
