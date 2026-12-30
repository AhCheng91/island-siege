import test from 'node:test'
import assert from 'node:assert/strict'
import {Matrix4,MeshStandardMaterial,NormalBlending,PerspectiveCamera,Scene} from 'three'
import {ParticleSim} from '../src/render/particles.js'
import {Effects} from '../src/render/effects.js'
import {island} from '../src/render/coast.js'

const origin={x:2,y:1,z:3}
const active=pool=>pool.list.slice(0,pool.count)

test('单次爆炸只有贴地扬尘，持续展宽扩散，峰值不超过半透明',()=>{
  const sim=new ParticleSim(),{rings}=sim.pools
  sim.burst('blast',origin)
  assert.equal(rings.count,1)
  const ring=rings.list[0]
  assert.ok(ring.y>0&&ring.y<.2)
  assert.ok(ring.alpha>0&&ring.alpha<=.5)
  assert.ok(ring.life>=.45&&ring.life<=.7)
  for(let frame=0;frame<42&&rings.count;frame++){
    const {size,alpha}=ring
    sim.tick()
    if(rings.count)assert.ok(ring.alpha<alpha&&ring.alpha>=0&&ring.size>size)
  }
  assert.equal(rings.count,0)
})

test('连爆最多三圈扬尘，旧圈四帧淡出且不占用水花寿命',()=>{
  const sim=new ParticleSim(),{rings}=sim.pools
  sim.burst('splash',origin)
  const water=rings.list[0]
  for(let i=0;i<12;i++){
    sim.burst(i%2?'crown':'blast',origin)
    assert.ok(active(rings).filter(o=>o!==water).length<=3)
    sim.tick()
  }
  const old=active(rings).find(o=>o.retiring)
  assert.ok(old)
  const peak=old.alpha
  sim.tick()
  assert.ok(old.alpha<peak)
  sim.tick()
  sim.tick()
  assert.equal(rings.count,3)
  assert.ok(!active(rings).includes(old))
  for(let i=0;i<40;i++)sim.tick()
  assert.deepEqual(active(rings),[water])
  assert.ok(water.y<0&&water.size>water.base&&water.alpha>0&&water.alpha<.5)
  sim.reset()
  sim.burst('blast',origin)
  assert.equal(rings.list[0].retiring,false)
})

test('三档余烬保留数量下限，均衡档约六成，全部在 1.34 秒内冷却',()=>{
  for(const [mul,count] of [[.55,40],[1,47],[1.4,66]]){
    const sim=new ParticleSim()
    sim.burst('blast',origin,mul)
    const sparks=active(sim.pools.embers)
    assert.equal(sparks.length,count)
    assert.ok(sparks.every(o=>o.life>0&&o.life<=1.34))
    const trails=sparks.filter(o=>o.tile===1)
    assert.ok(trails.length>0&&trails.length<=count*.2)
    for(let i=0;i<81;i++)sim.tick()
    assert.equal(sim.counts().embers,0)
  }
})

test('火星由白热转金黄、橙红、暗红，亮度、尺寸和透明度持续下降',()=>{
  const sim=new ParticleSim()
  sim.burst('blast',{...origin,y:20})
  const spark=active(sim.pools.embers).find(o=>o.life>1.1)
  assert.ok(spark.b/spark.r>.45&&spark.g/spark.r>.75)
  for(const [stage,minG,maxG] of [[.13,.43,.51],[.54,.1,.15],[.97,.02,.08]]){
    while(spark.age/spark.life<stage){
      const {r,g,b,size,alpha}=spark
      sim.tick()
      assert.ok(spark.r<r&&spark.g<g&&spark.b<b&&spark.size<size&&spark.alpha<alpha)
    }
    const ratio=spark.g/spark.r
    assert.ok(ratio>minG&&ratio<maxG&&spark.b<spark.g*.2)
  }
  assert.ok(spark.r<.4)
})

test('七批次保留普通混合的软环，扬尘密度不连续且水花边缘渐隐',()=>{
  const fx=new Effects(new Scene())
  assert.equal(fx.layers.length,7)
  const {material}=fx.layers.find(l=>l.kind==='rings').draw
  assert.equal(material.blending,NormalBlending)
  const {width,height,data}=material.uniforms.atlas.value.image
  const densities=[]
  let softWater=0
  for(let i=0;i<360;i++){
    const angle=i*Math.PI/180
    const x=Math.floor(width*(.5+.375*Math.cos(angle)))
    const y=Math.floor(height*(.5+.375*Math.sin(angle)))
    densities.push(data[4*(y*width+x)+1])
  }
  assert.ok(Math.min(...densities)<10&&Math.max(...densities)>230)
  for(let i=3;i<data.length;i+=4)if(data[i]>10&&data[i]<190)softWater++
  assert.ok(softWater>width*height*.05)
})

test('实例矩阵中至少八成火星接近圆点，拖尾受投影速度和冷却限制',()=>{
  const fx=new Effects(new Scene()),cam=new PerspectiveCamera(),matrix=new Matrix4()
  const {draw,props}=fx.layers.find(l=>l.kind==='embers')
  fx.burst('blast',origin)
  for(let frame=0;frame<81;frame++){
    fx.sync(cam)
    let trails=0
    for(let i=0;i<draw.count;i++){
      draw.getMatrixAt(i,matrix)
      const e=matrix.elements,x=Math.hypot(e[0],e[1]),y=Math.hypot(e[4],e[5])
      if(!props.getY(i))assert.ok(Math.abs(x-y)<1e-6)
      else{
        trails++
        const o=fx.pools.embers.list[i]
        const original=.081+.041*Math.hypot(o.vx,o.vy)
        assert.ok(x<=Math.max(y,original*2/3)+1e-6)
      }
    }
    assert.ok(trails<=draw.count*.2)
    if(frame===0)assert.ok(trails>0)
    fx.tick()
  }
})

// 复用岛屿生成器的材质入口，省略与本组断言无关的画布草叶绘制。
function makeLand(fort){
  const blank=new MeshStandardMaterial()
  const m={leaves:{mat:blank,clock:{value:0}},grass:blank,rock:blank,post:blank,boulderRock:blank}
  return {land:island(new Scene(),m,fort),m}
}
test('双岛冠层按三种叶团实例化，带顶点色和法线，增量在预算内',()=>{
  let triangles=0
  for(const fort of [false,true]){
    const {land,m}=makeLand(fort)
    const groups=land.children.filter(o=>o.material===m.crowns.mat)
    assert.equal(groups.length,3)
    assert.ok(groups.every(o=>o.isInstancedMesh&&o.material.normalMap&&o.material.map))
    for(const o of groups){
      const {color,position}=o.geometry.attributes
      assert.equal(position.count,color.count)
      assert.ok(color.getY(0)>color.getY(color.count-1))
    }
    assert.ok(land.children.length<=18)
    for(const o of land.children){
      const geo=o.geometry
      triangles+=o.count*Math.min(geo.drawRange.count,geo.index?.count??geo.attributes.position.count)/3
    }
  }
  assert.ok(triangles<=47392+39940+8000)
})

test('海崖保留原分段，两次环向平铺闭合，湿潮线比上层暗',()=>{
  for(const fort of [false,true]){
    const {land}=makeLand(fort)
    const wall=land.children.find(o=>o.geometry.drawRange.start>0).geometry
    const {uv,color}=wall.attributes
    assert.equal(wall.index.count,128*52*6)
    for(let j=14;j<=52;j++){
      const i=j*129
      assert.ok(Math.abs(uv.getX(i+128)-uv.getX(i)-2)<1e-5)
      assert.ok(Math.abs(uv.getY(i+128)-uv.getY(i))<1e-5)
    }
    const mean=row=>Array.from({length:128},(_,i)=>color.getX(row*129+i)).reduce((a,b)=>a+b)/128
    assert.ok(mean(44)<mean(26)*.7)
  }
})
