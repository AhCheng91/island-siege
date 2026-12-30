import test from 'node:test'
import assert from 'node:assert/strict'
import {velocity,aim,samples,position,drag,DT,gravity,maxSpeed,minSpeed} from '../src/game/trajectory.js'
import {inventory,current,consume,land,canTrigger,trigger} from '../src/game/rules.js'
import {launcher} from '../src/levels/levels.js'

test('仰角力度夹紧',()=>{
  assert.deepEqual(aim(-1,3),{angle:20,power:1,yaw:0})
  assert.deepEqual(aim(130,-1),{angle:70,power:0,yaw:0})
})
test('下拉蓄力、回拖归零、横向修正',()=>{
  assert.equal(drag(0,90,180).power,.5)
  assert.equal(drag(0,0,180).power,0)
  assert.ok(drag(-30,120,180).yaw>0)
  assert.ok(drag(30,120,180).yaw<0)
})
test('速度模长与水平方向正确',()=>{
  for(const a of [20,45,70])for(const p of [0,.5,1]){
    const v=velocity(aim(a,p))
    assert.ok(v.x>0&&v.y>0&&v.z===0)
    assert.ok(Math.abs(Math.hypot(v.x,v.y)-(p*maxSpeed+(1-p)*minSpeed))<1e-9)
    assert.ok(Math.abs(Math.atan2(v.y,v.x)-a*Math.PI/180)<1e-9)
  }
})
test('采样数量随力度单调变化',()=>{
  let n=0
  for(let i=0;i<=100;i++){
    const next=samples(launcher,aim(37,i/100)).length
    assert.ok(next>=n)
    n=next
  }
})
test('轨迹从兜袋延伸到海面且符合解析抛物线',()=>{
  const params=aim(52,.84,.18),v=velocity(params)
  const path=samples(launcher,params)
  assert.deepEqual(path[0],launcher)
  assert.ok(Math.abs(path.at(-1).y+4)<1e-6)
  for(const pt of path){
    const t=(pt.x-launcher.x)/v.x
    assert.ok(Math.abs(pt.y-(launcher.y+v.y*t-.5*gravity*t*t))<1e-6)
    assert.ok(Math.abs(pt.z-v.z*t)<1e-6)
  }
})
test('飞行时间为零时位置不变',()=>assert.deepEqual(position(launcher,velocity(aim()),0*DT),launcher))
test('库存严格依序消耗且不会越界',()=>{
  const ammo=inventory(['boulder','scatter','fire'])
  for(const type of ammo.list){
    assert.equal(current(ammo),type)
    assert.equal(consume(ammo),type)
    assert.equal(consume(ammo),null)
    land(ammo)
  }
  assert.equal(current(ammo),null)
  assert.equal(consume(ammo),null)
  assert.equal(ammo.used,3)
})
test('重石不能触发空中特技',()=>{
  const a=inventory(['boulder'])
  consume(a)
  assert.ok(!canTrigger(a))
  assert.equal(trigger(a),null)
})
for(const type of ['scatter','fire']){
  test(type+' 只允许飞行中触发一次',()=>{
    const a=inventory([type,type])
    assert.equal(trigger(a),null)
    consume(a)
    assert.ok(canTrigger(a))
    assert.equal(trigger(a),type)
    assert.ok(a.triggered)
    assert.equal(trigger(a),null)
    land(a)
    consume(a)
    assert.ok(canTrigger(a))
    land(a)
    assert.equal(trigger(a),null)
  })
}
