import test from 'node:test'
import assert from 'node:assert/strict'
import {levels,launcher} from '../src/levels/levels.js'
import {Round} from '../src/game/round.js'
import {Siege} from '../src/physics/siege.js'
import {DT,aim,velocity,position,drag} from '../src/game/trajectory.js'

function advance(r,t) {for(let n=0;n<Math.round(t/DT);n++) r.tick()}
test('逐步检验全部关卡前两秒位移小于五厘米',()=>{
  let max=0
  for(const l of levels){
    const r=new Round(l)
    for(let n=0;n<120;n++){
      r.tick()
      for(const item of r.sim.things)max=Math.max(max,item.body.position.distanceTo(item.data))
    }
    assert.equal(r.score,0)
    assert.equal(r.crowns,l.crowns)
  }
  assert.ok(max<.05)
})
test('无碰撞时十个炮弹步进与解析解一致',()=>{
  const sim=new Siege(levels[0])
  const v=velocity(aim(48,.7,.1)),item=sim.launch(launcher,v,'boulder')
  for(let i=1;i<=10;i++){
    sim.tick()
    assert.ok(item.body.position.distanceTo(position(launcher,v,i*DT))<1e-6)
  }
})
test('空发取消不耗弹',()=>{
  const r=new Round(levels[0])
  r.aim=aim(40,.02)
  assert.ok(!r.fire())
  assert.equal(r.remaining,3)
})
test('首关一发造成真实坍塌、加分且王冠仅清除一次',()=>{
  const events=[],r=new Round(levels[0],e=>events.push(e))
  r.fire()
  advance(r,2.5)
  assert.ok(events.includes('glass')&&events.includes('stone')&&events.includes('wood'))
  assert.ok([...r.sim.things].some(i=>i.data&&i.body.position.distanceTo(i.data)>.5))
  advance(r,4)
  assert.equal(events.filter(e=>e==='crown').length,1)
  assert.equal(r.phase,'won')
  assert.ok(r.stars>=1&&r.reward===700)
})
test('赤焰港口中央命中引发三桶分时连爆',()=>{
  const times=[],r=new Round(levels[3],type=>{if(type==='blast')times.push(r.shotTime)})
  r.aim=aim(36,.75)
  r.fire()
  advance(r,2.2)
  assert.equal(times.length,3)
  assert.ok(times.at(-1)>times[0])
})
test('跌破清除面后不重复计分',()=>{
  const r=new Round(levels[0])
  const target=[...r.sim.things].find(i=>i.type==='crown')
  target.body.position.y=target.data.clearBelowY-.01
  r.tick()
  assert.equal(r.crowns,0)
  assert.equal(r.score,1000)
  r.sim.break(target)
  assert.equal(r.score,1000)
})
test('散石生成三枚独立球体并以扇形发散',()=>{
  const r=new Round(levels[2])
  r.fire();advance(r,.5)
  assert.ok(r.tap())
  assert.ok(!r.tap())
  const chips=[...r.sim.things].filter(o=>o.type==='chip')
  assert.equal(chips.length,3)
  assert.deepEqual(chips.map(i=>i.body.velocity.z),[-4.8,0,4.8])
})
test('火焰弹可以空爆或命中触发',()=>{
  for(const manual of [true,false]){
    const events=[],r=new Round(levels[4],s=>events.push(s))
    r.fire();advance(r,.55)
    if(manual) assert.ok(r.tap())
    else advance(r,1.6)
    assert.ok(events.includes('blast'))
    assert.equal(r.tap(),false)
    assert.equal(r.phase,'settling')
  }
})
test('三次落海后失败且没有星与弹药奖励',()=>{
  const events=[],r=new Round(levels[0],e=>events.push(e))
  for(let i=0;i<3;i++){
    r.aim=aim(33,.27);r.fire();advance(r,6)
  }
  assert.equal(events.filter(e=>e==='splash').length,3)
  assert.equal(r.phase,'lost')
  assert.equal(r.stars+r.reward+r.remaining,0)
})
test('用真实可拖拽向量验证十二关均能在弹药耗尽前获胜',()=>{
  for(const level of levels){
    const r=new Round(level)
    for(const [x,y] of [[0,75],[-22,83],[21,79],[-18,77],[20,84]]){
      if(r.phase!=='aim') break
      r.aim=drag(x/100,y/100,1)
      assert.ok(r.fire())
      advance(r,400*DT)
    }
    assert.equal(r.phase,'won',level.name)
    assert.equal(r.crowns,0)
  }
})
test('主动唤醒完整堡垒时两秒内的求解误差也小于五厘米',()=>{
  for(const l of levels){
    const sim=new Siege(l)
    sim.wakeFort()
    let max=0
    for(let i=0;i<120;i++){
      sim.tick()
      for(const item of sim.things)max=Math.max(max,item.body.position.distanceTo(item.data))
    }
    assert.ok(max<.05,l.name+' '+max)
    assert.equal(sim.things.size,l.blocks.length)
  }
})
test('琉璃双塔空中分裂命中两座独立塔楼',()=>{
  const r=new Round(levels[2])
  r.aim=aim(36,.75)
  r.fire()
  advance(r,55*DT)
  r.tap()
  advance(r,6)
  assert.equal(r.crowns,0)
  assert.equal(r.phase,'won')
})
