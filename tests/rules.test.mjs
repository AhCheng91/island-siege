import test from 'node:test'
import assert from 'node:assert/strict'
import {initial,accessible,unlocked,record,validId,bonus,combo,rate,points,values,quality,qualities} from '../src/game/rules.js'
import {levels} from '../src/levels/levels.js'

test('新游戏只能玩第一关',()=>{
  const s=initial()
  assert.deepEqual(levels.filter(l=>accessible(s,l.id)),[levels[0]])
})
test('非法编号拒绝访问及写入',()=>{
  const s=initial()
  for(const id of [0,-1,.1,'1',13,NaN,null]){
    assert.ok(!validId(id)&&!accessible(s,id))
    assert.equal(record(s,id,22,2),false)
  }
})
test('跳关写成绩无效',()=>{
  const s=initial()
  assert.equal(record(s,2,999,3),false)
  assert.deepEqual(s,initial())
})
test('每次通关只解锁下一关且允许重玩',()=>{
  const s=initial()
  for(let n=1;n<=11;n++){
    record(s,n,2500,1)
    assert.equal(unlocked(s),n+1)
    for(let id=1;id<=12;id++)assert.equal(accessible(s,id),id<=n+1)
  }
})
test('第六关是进入第二章的条件',()=>{
  const s=initial()
  for(let n=1;n<=5;n++)record(s,n,3000,1)
  assert.equal(accessible(s,7),false)
  record(s,6,4000,2)
  assert.ok(accessible(s,7))
})
test('全部通关仍然最多十二关',()=>{
  const s=initial()
  levels.forEach(l=>record(s,l.id,9999,3))
  assert.equal(unlocked(s),12)
  assert.ok(!accessible(s,13))
})
test('失败无星及所有阈值的左右边界',()=>{
  for(const l of levels){
    assert.equal(rate(l,1e6,false),0)
    l.stars.forEach((n,i)=>{
      assert.equal(rate(l,n-1,true),i)
      assert.equal(rate(l,n,true),i+1)
    })
  }
})
test('各材料有不同基础分，王冠分最高',()=>{
  assert.equal(new Set(Object.values(values)).size,5)
  assert.equal(Math.max(...Object.values(values)),points('crown',1))
  assert.ok(Object.keys(values).every(t=>points(t,1)>0))
})
test('连击单调递增并封顶',()=>{
  assert.equal(combo(1),1)
  assert.equal(combo(100),2)
  for(let n=2;n<=30;n++)assert.ok(combo(n)>=combo(n-1))
  assert.equal(points('stone',11),250)
})
test('余弹奖励不能为负',()=>{
  assert.equal(bonus(-1),0)
  assert.equal(bonus(0),0)
  assert.equal(bonus(2),700)
})
test('三档画质参数有效且默认均衡',()=>{
  assert.deepEqual(qualities.map(q=>q.id),['low','balanced','ultra'])
  assert.deepEqual(qualities.map(q=>q.dpr),[1,1.5,2])
  assert.equal(quality().id,'balanced')
  assert.equal(quality('invalid').id,'balanced')
  qualities.forEach(q=>assert.ok(q.particles>0&&q.shadow>=512&&Number.isInteger(Math.log2(q.shadow))))
})
