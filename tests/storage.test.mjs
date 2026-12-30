import test from 'node:test'
import assert from 'node:assert/strict'
import {storage,parseSave,record,initial} from '../src/game/rules.js'

test('默认存档为空，版本为二',()=>assert.deepEqual(initial(),{version:2,records:[],quality:'balanced',muted:false}))
test('高分及最佳星数独立保留，新纪录仅在改进时出现',()=>{
  const s=initial()
  assert.ok(record(s,1,2000,2))
  assert.ok(!record(s,1,1200,1))
  assert.ok(record(s,1,2000,3))
  assert.ok(record(s,1,2200,2))
  assert.ok(!record(s,1,2200,3))
  assert.deepEqual(s.records,[{score:2200,stars:3}])
})
test('分数、画质和静音序列化往返',()=>{
  const s={...initial(),quality:'ultra',muted:true}
  record(s,1,5200,2)
  const mem=new Map()
  const store=storage(()=>({setItem:(k,v)=>mem.set(k,v),getItem:k=>mem.get(k)}))
  store.write(s)
  assert.deepEqual(store.load(),s)
})
test('隐私模式读写被拒绝也不抛异常',()=>{
  const store=storage(()=>{throw Error()})
  assert.deepEqual(store.load(),initial())
  assert.doesNotThrow(()=>store.write(initial()))
})
test('损坏、缺字段及未来版本回退',()=>{
  for(const raw of ['{','null','',undefined,'{}','{"version":2,"muted":true}',JSON.stringify({...initial(),version:7,muted:true})])
    assert.deepEqual(parseSave(raw),initial())
})
test('非法分数、星数、记录数无法解锁关卡',()=>{
  const r={score:1000,stars:1}
  for(const records of [[null],[{score:-5,stars:2}],[r,{score:1,stars:4}],[{score:3,stars:0}],Array(13).fill(r)])
    assert.deepEqual(parseSave(JSON.stringify({...initial(),records})),initial())
})
test('旧版成绩迁移到新版',()=>{
  const results=[{score:3100,stars:2}]
  assert.deepEqual(parseSave(JSON.stringify({version:1,results})),{...initial(),records:results})
})
