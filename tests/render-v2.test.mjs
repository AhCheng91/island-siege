import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync,readdirSync} from 'node:fs'
import {fbm,noise,random,sobel} from '../src/render/noise.js'

test('同种子的随机序列可重放',()=>{
  assert.deepEqual(Array.from({length:48},random(7)),Array.from({length:48},random(7)))
})
test('多八度噪声跨越负坐标可平铺',()=>{
  for(const fn of [noise,fbm])for(const x of [-.35,.21,2.45,10.125]){
    const sample=(x,y)=>fn===noise?noise(x,y,8):fbm(x,y,6,8)
    assert.ok(Math.abs(sample(x,4.42)-sample(x+8,-3.58))<1e-6)
    assert.ok(sample(x,4.42)>=0&&sample(x,4.42)<=1)
  }
})
test('Sobel 平面法线与倾斜方向正确',()=>{
  assert.deepEqual([...sobel(new Float32Array(4),2).slice(0,4)],[128,128,255,255])
  const data=sobel(Float32Array.from({length:16},(_,i)=>i%4),4)
  assert.ok(data[4]<128&&data[0]>128&&data[5]===128)
})
test('新增渲染层无外部资源和动态执行',()=>{
  for(const path of readdirSync('src/render')){
    const js=readFileSync('src/render/'+path,'utf8')
    assert.doesNotMatch(js,/\.(?:png|jpg|jpeg|webp|mp3|wav|ogg|glb|gltf|woff2?|ttf)\b|\beval\s*\(/i)
  }
})
test('版本、运行及开发依赖与锁文件一致',()=>{
  const read=file=>JSON.parse(readFileSync(file,'utf8'))
  const pkg=read('package.json'),lock=read('package-lock.json')
  assert.equal(pkg.version,'2.0.0')
  assert.equal(lock.packages[''].version,pkg.version)
  assert.deepEqual(Object.keys(pkg.dependencies).sort(),['cannon-es','three'])
  assert.deepEqual(Object.keys(pkg.devDependencies),['vite'])
  for(const [name,v] of Object.entries({'cannon-es':'0.20.0',three:'0.188.0',vite:'8.4.6'}))
    assert.equal(lock.packages['node_modules/'+name].version,v)
})

import {ParticleSim,limits,smokeAt} from '../src/render/particles.js'
const origin={x:4,y:1,z:3}
function simulate(frames,mul=1){
  const sim=new ParticleSim()
  sim.burst('blast',origin,mul)
  for(let i=0;i<frames;i++)sim.tick()
  return sim
}
test('重放爆炸与重置后同帧粒子状态一致',()=>{
  const sim=simulate(25),again=simulate(17)
  again.reset()
  again.burst('blast',origin)
  for(let i=0;i<25;i++)again.tick()
  assert.deepEqual(sim.counts(),again.counts())
  for(const [k,pool] of sim.entries)assert.deepEqual(pool.list.slice(0,pool.count),again.pools[k].list.slice(0,pool.count))
})
test('烟团膨胀、冷却且结束时完全透明',()=>{
  let previous=smokeAt(0,2)
  assert.equal(previous.alpha,0)
  for(let i=1;i<=120;i++){
    const puff=smokeAt(i/60,2)
    assert.ok(puff.size>previous.size&&puff.r<previous.r)
    if(i>4)assert.ok(puff.alpha<=previous.alpha)
    previous=puff
  }
  assert.ok(previous.size>=2&&previous.size<=3)
  assert.equal(previous.alpha,0)
})
test('烟柱在火焰消散后继续补烟',()=>{
  assert.ok(simulate(34).counts().smoke>simulate(10).counts().smoke)
  assert.equal(simulate(34).counts().fire,0)
})
test('连锁爆炸受对象池限制',()=>{
  const sim=simulate(1)
  for(let i=0;i<24;i++)sim.burst('blast',origin,1.4)
  for(const [key,pool] of sim.entries)assert.ok(pool.count<=limits[key]&&pool.list.length===limits[key])
})
test('余烬在重力与阻力下减速下降',()=>{
  const sim=simulate(0)
  const spark=sim.pools.embers.list.find(o=>o.vy>1&&o.vy<4)
  const speed=spark.vy
  sim.tick()
  assert.ok(spark.vy<speed)
  for(let i=0;i<17;i++)sim.tick()
  assert.ok(spark.vy<0)
})
test('粒子按画质倍率缩放',()=>{
  const count=m=>simulate(1,m).counts().embers
  assert.ok(count(.55)<count(1)&&count(1)<count(1.4))
  assert.ok(count(.55)>=40&&count(1.4)<=120)
})
test('烟雾、爆心、余烬与焦痕均按时回收',()=>{
  const sim=simulate(420)
  for(const [,pool] of sim.entries)assert.equal(pool.count,0)
  assert.equal(sim.columns.length,0)
})

import {quality,qualities} from '../src/game/rules.js'
test('三档阴影和后处理只在均衡与极致启用',()=>{
  assert.deepEqual(qualities.map(q=>q.shadows?q.shadow:0),[0,1024,2048])
  assert.deepEqual(qualities.map(q=>q.post),[false,true,true])
  assert.ok(quality('ultra').bloom>quality('balanced').bloom)
  assert.deepEqual(qualities.map(q=>q.particles),[.55,1,1.4])
})
test('未知画质或空值均返回完整的均衡参数',()=>{
  for(const id of [undefined,null,'','constructor',false,1,'extreme'])
    assert.equal(quality(id),qualities[1])
})

import {Group,MeshStandardMaterial} from 'three'
import {rounded,pebble} from '../src/render/shapes.js'
test('圆角石梁每半米约一层砌块，长度控制水平纹理密度',()=>{
  const mat=new MeshStandardMaterial()
  mat.name='ashlar'
  const {geometry}=rounded(new Group(),mat,0,0,0,4.4,.5,2.2,.07)
  assert.equal(geometry.type,'RoundedBoxGeometry')
  assert.equal(geometry.parameters.segments,2)
  const uv=geometry.attributes.uv
  const front=Array.from({length:uv.count/6},(_,i)=>i+uv.count*4/6)
  const span=a=>Math.max(...a)-Math.min(...a)
  assert.ok(Math.abs(span(front.map(i=>uv.getX(i)))-2)<.001)
  assert.ok(Math.abs(span(front.map(i=>uv.getY(i)))-.25)<.001)
})
test('海蚀圆石细分与经线法线连续',()=>{
  const rock=pebble(32),n=rock.attributes.normal
  assert.equal(rock.parameters.widthSegments,24)
  assert.equal(rock.parameters.heightSegments,16)
  for(let i=0;i<n.count;i+=25)for(const key of ['getX','getY','getZ'])assert.equal(n[key](i),n[key](i+24))
})
