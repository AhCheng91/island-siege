import {captureSet} from './capture.mjs'
import {readFile} from 'node:fs/promises'
import assert from 'node:assert/strict'
import {spawnSync} from 'node:child_process'

const directory='screenshots-v2'
const frames={impact:121,blast:120}
const compare=!process.argv.includes('--quick')
const stats=`
from PIL import Image, ImageStat
from io import BytesIO
import sys,json
im=Image.open(BytesIO(sys.stdin.buffer.read())).convert('RGB')
w,h=im.size
crop=im.crop((int(.06*w),int(.36*h),int(.94*w),int(.675*h)))
values=ImageStat.Stat(im.convert('L'))
data=list(crop.get_flattened_data() if hasattr(crop,"get_flattened_data") else crop.getdata())
bright=sum(r>242 and g>203 and b>125 for r,g,b in data)
white=sum(r>242 and g>203 and b>185 for r,g,b in data)
ground=im.crop((int(.06*w),int(.6045*h),int(.94*w),int(.708*h)))
band=ground.get_flattened_data() if hasattr(ground,"get_flattened_data") else ground.getdata()
print(json.dumps(dict(luma=round(values.mean[0],2),std=round(values.stddev[0],2),variance=round(values.var[0],2),
  area=len(data),bright=bright,brightRatio=round(bright/len(data),8),
  white=white,whiteRatio=round(white/len(data),8),
  groundWhite=sum(r>242 and g>203 and b>185 for r,g,b in band),
  orange=sum(r>180 and 52<g<176 and b<87 and r-g>64 for r,g,b in data),
  smoke=sum(46<r<157 and abs(r-b)<35 and abs(g-b)<23 for r,g,b in data))))
`
function analyze(buffer){
  const result=spawnSync('python3',['-c',stats],{input:buffer,encoding:'utf8'})
  assert.equal(result.status,0,result.stderr)
  const data=JSON.parse(result.stdout)
  assert.ok(data.luma>25&&data.luma<238&&data.std>17)
  return data
}
const report=await captureSet(directory,async({shot,report,metrics,run,send,check})=>{
  report.captureFrames=frames
  report.timing={hz:60,impact:frames.impact/60,blast:frames.blast/60}
  await shot('01-mobile-title-v2')
  await shot('02-mobile-aiming-v2','s.startLevel(1);s.setAim(36,.78)')
  const fire=(id,n)=>`s.startLevel(${id});s.setAim(36,${id===1?.78:.75});s.fire();s.step(${n}/60)`
  if(compare){
    report.trials=[]
    for(const [levelId,options] of [[1,[108,116,121]],[4,[115,120,124]]]){
      for(const frame of options){
        const state=await run(fire(levelId,frame)+';await s.renderOnce();return s.state()')
        const {data}=await send('Page.captureScreenshot',{format:'png',fromSurface:true})
        const trial={levelId,frame,particles:state.particles,...analyze(Buffer.from(data,'base64'))}
        report.trials.push(trial)
        console.log(trial)
      }
    }
  }
  await shot('03-mobile-impact-v2',fire(1,frames.impact))
  await shot('04-mobile-blast-v2',fire(4,frames.blast))
  await shot('05-mobile-level-select-v2','s.step(5);s.openLevelSelect(0)')
  await metrics(false)
  // 切换视口时等待 resize 完成，避免画布尺寸变更清掉刚绘制的帧。
  await run('await new Promise(requestAnimationFrame)')
  await shot('06-desktop-play-v2','s.startLevel(4);s.setAim(36,.77)')
  await check('桌面均衡档完整帧','return s.state().quality==="balanced"&&s.state().pixelRatio===1.5&&s.state().phase==="aim"')
  assert.equal(report.shots.length,6)
  for(const [i,shot] of report.shots.entries()){
    const bytes=await readFile(directory+'/'+shot.file)
    assert.equal(bytes.subarray(0,8).toString('hex'),'89504e470d0a1a0a')
    assert.equal(bytes.toString('ascii',12,16),'IHDR')
    const size=i===5?[1280,720]:[780,1688]
    assert.deepEqual([bytes.readUInt32BE(16),bytes.readUInt32BE(20)],size)
    assert.deepEqual([shot.width,shot.height],size)
    shot.pixels=analyze(bytes)
    console.log(shot.file,shot.pixels)
    assert.equal(shot.quality,'balanced')
    assert.equal(shot.version,'2.0.0')
    assert.ok(shot.triangles<=350000)
    assert.ok(shot.drawCalls>0&&shot.drawCalls<=260&&shot.triangles>0)
    if(i===2||i===3){
      const {smoke,fire,embers}=shot.particles
      assert.ok(smoke>=8&&fire>=1&&embers>=8)
      assert.ok(i===2?embers>=70&&embers<=95:embers>=110&&embers<=150)
      assert.equal(shot.phase,'settling')
    }
    report.checks.push(shot.file+' 文件头、尺寸、亮度、粒子及整帧统计')
  }
})
assert.ok(!report.failure)
for(const name of ['console','log','failed','exceptions','external'])assert.equal(report.counts[name],0)
