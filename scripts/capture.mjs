import {createServer} from 'node:http'
import {spawn} from 'node:child_process'
import {once} from 'node:events'
import {mkdir,mkdtemp,rm,readFile,writeFile} from 'node:fs/promises'
import assert from 'node:assert/strict'
import {setTimeout as delay} from 'node:timers/promises'

import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {pathToFileURL} from 'node:url'

let profile,directory,scenario
const report={renderer:'',shots:[],errors:{exceptions:[],console:[],log:[],failed:[],external:[]},checks:[]}
const start=performance.now()
async function viewport(width,height){
  await send('Emulation.setDeviceMetricsOverride',{width,height,deviceScaleFactor:1,mobile:true})
  await evaluate('new Promise(r=>requestAnimationFrame(()=>r(true)))')
}
async function controls(port) {
  for(const [w,h] of [[360,640],[390,844],[430,932],[1280,720]]){
    await viewport(w,h)
    await check(w+' 宽度控件与中文排版',`
      const fits=()=>[...document.querySelectorAll('button:not([hidden]),h1,h2,.top,.level,.score,.info,.gauge:not([hidden]),.card strong,.meta')].every(o=>{
        const b=o.getBoundingClientRect()
        return b.left>=-1&&b.right<=innerWidth+1&&o.scrollWidth<=o.clientWidth+2&&
          (o.tagName!=='BUTTON'||b.width>=44&&b.height>=44)
      })
      s.showScreen('title')
      if(!fits())return false
      s.startLevel(12);s.setAim(48,.9);s.step(.1)
      if(!fits())return false
      document.querySelector('[data-action="pause"]').click()
      if(!fits())return false
      s.openLevelSelect(1)
      return fits()
    `)
  }
  await viewport(390,844)
  await send('Emulation.setTouchEmulationEnabled',{enabled:true,maxTouchPoints:1})
  const touch=async (type,x=0,y=0)=>send('Input.dispatchTouchEvent',{type,touchPoints:type==='touchEnd'?[]:[{x,y,id:1}]})
  await run('s.startLevel(1)')
  await touch('touchStart',204,380)
  await touch('touchMove',204,508)
  await touch('touchMove',204,381)
  await touch('touchEnd')
  await check('单指回拖取消', 'return s.state().shotsUsed===0')
  await touch('touchStart',204,380)
  await touch('touchMove',204,505)
  await touch('touchEnd')
  await check('单指松手发射','return s.state().phase==="flying"&&s.state().shotsUsed===1')
  await send('Emulation.setTouchEmulationEnabled',{enabled:false})
  await viewport(360,720)
  const loaded=new Promise(resolve=>events.set('Page.loadEventFired',resolve))
  await send('Page.navigate',{url:'http://127.0.0.1:'+port+'/'})
  await loaded
  await run('await s.whenReady()')
  const mouse=(type,x,y)=>send('Input.dispatchMouseEvent',{type,x,y,button:'left',buttons:type==='mouseReleased'?0:1,clickCount:1})
  const click=async action=>{
    const [x,y]=await evaluate(`(()=>{const b=document.querySelector('button[data-action="${action}"]').getBoundingClientRect();return [b.x+b.width/2,b.y+b.height/2]})()`)
    await mouse('mousePressed',x,y)
    await mouse('mouseReleased',x,y)
  }
  await click('low')
  await click('mute')
  await check('用户手势后开启音频并静音','return s.state().muted&&s.state().quality==="low"')
  await click('mute')
  await click('start')
  await mouse('mousePressed',199,310)
  await mouse('mouseMoved',199,421)
  await mouse('mouseReleased',199,421)
  await check('普通模式取消静音与鼠标发射','return !s.state().muted&&s.state().shotsUsed===1')
  await click('pause')
  await click('balanced')
  await check('暂停切换画质并重绘','return s.state().quality==="balanced"&&s.state().drawCalls>0&&document.querySelector("#sea").width===540')
  await click('retry')
  await send('Input.dispatchKeyEvent',{type:'keyDown',key:' ',code:'Space'})
  await send('Input.dispatchKeyEvent',{type:'keyUp',key:' ',code:'Space'})
  await check('暂停重玩与键盘发射','return s.state().shotsUsed===1')
  await run('s.step(6)')
  await check('普通模式通关写入存档','return s.state().phase==="won"&&JSON.parse(localStorage.getItem("island-siege-progress")).records.length===1')
}
const serve=createServer(async(req,res)=>{
  try {
    const url=req.url.split('?')[0]
    if(!/^\/(assets\/[\w.-]+)?$/.test(url))throw Error()
    const body=await readFile('dist'+(url==='/'?'/index.html':url))
    res.writeHead(200,{'Content-Type':url.endsWith('.js')?'text/javascript':url.endsWith('.css')?'text/css':'text/html'})
    res.end(body)
  } catch {
    res.writeHead(404)
    res.end()
  }
})
const listen=async s=>{
  s.listen(0,'127.0.0.1')
  await once(s,'listening')
  return s.address().port
}
let proc,ws,owned=false,serial=0
const pending=new Map()
const events=new Map()
function send(method,params={}){
  return new Promise((resolve,reject)=>{
    const id=++serial
    const timer=setTimeout(()=>{pending.delete(id);reject(Error('CDP timeout '+method))},90000)
    pending.set(id,msg=>{
      clearTimeout(timer)
      if(msg.error)reject(Error(JSON.stringify(msg.error)))
      else resolve(msg.result)
    })
    ws.send(JSON.stringify({id,method,params}))
  })
}
function receive({data}){
  const {id,method,params,...message}=JSON.parse(data)
  if(id&&pending.has(id)){
    pending.get(id)(message)
    pending.delete(id)
  }
  const e=report.errors
  if(method==='Runtime.exceptionThrown')e.exceptions.push(params.exceptionDetails.exception?.description??params.exceptionDetails.text)
  if(method==='Runtime.consoleAPICalled'&&params.type==='error')e.console.push(params.args.map(a=>a.value??a.description))
  if(method==='Log.entryAdded'&&params.entry.level==='error')e.log.push(params.entry.text)
  if(method==='Network.loadingFailed')e.failed.push(params.errorText)
  if(method==='Network.requestWillBeSent'){
    const u=new URL(params.request.url)
    if(/^https?:$/.test(u.protocol)&&u.hostname!=='127.0.0.1')e.external.push(u.href)
  }
  events.get(method)?.(params)
}
async function evaluate(expression){
  const r=await send('Runtime.evaluate',{expression,awaitPromise:true,returnByValue:true})
  if(r.exceptionDetails)throw Error(r.exceptionDetails.exception?.description??r.exceptionDetails.text)
  return r.result.value
}
const run=code=>evaluate('(async s=>{'+code+'})(window.__siege)')
let mobile=true
async function metrics(phone){
  mobile=phone
  await send('Emulation.setDeviceMetricsOverride',phone?
    {width:390,height:844,deviceScaleFactor:2,mobile:true}:
    {width:1280,height:720,deviceScaleFactor:1,mobile:false})
}
async function shot(name,action=''){
  const state=await run(action+';await s.renderOnce();document.getAnimations().forEach(a=>a.finish());return s.state()')
  const {data}=await send('Page.captureScreenshot',{format:'png',fromSurface:true})
  const bytes=Buffer.from(data,'base64'),width=bytes.readUInt32BE(16),height=bytes.readUInt32BE(20)
  assert.deepEqual([width,height],mobile?[780,1688]:[1280,720])
  const file=name+'.png'
  await writeFile(directory+'/'+file,bytes)
  report.shots.push({file,width,height,...state})
  console.log(file,width,height,state.drawCalls,state.triangles,state.bodies,state.phase,state.score)
  return state
}
async function check(name,code){
  assert.equal(await run(code),true,name)
  report.checks.push(name)
}
async function capture(){
  const port=await listen(serve)
  const finder=createServer(),debug=await listen(finder)
  finder.close()
  await once(finder,'close')
  profile=await mkdtemp(join(tmpdir(),"siege-"))
  owned=true
  proc=spawn('/usr/lib/chromium/chromium',[
    '--headless=new','--no-sandbox','--disable-dev-shm-usage','--hide-scrollbars','--use-angle=swiftshader',
    '--enable-unsafe-swiftshader','--ignore-gpu-blocklist','--remote-debugging-port='+debug,'--user-data-dir='+profile,
    '--no-first-run','--disable-extensions','--disable-background-networking','--disable-component-update',
    '--disable-sync','--no-default-browser-check','--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1',
    '--window-size=1280,800','about:blank'],{stdio:'ignore'})
  let target
  const time=performance.now()
  while(!target&&performance.now()-time<20000){
    try{
      const list=await (await fetch('http://127.0.0.1:'+debug+'/json')).json()
      target=list.find(t=>t.type==='page'&&t.url==='about:blank')
    }catch{}
    if(!target)await delay(60)
  }
  assert(target,'Chromium target missing')
  ws=new WebSocket(target.webSocketDebuggerUrl)
  ws.onmessage=receive
  await once(ws,'open')
  for(const api of ['Runtime','Log','Network','Page'])await send(api+'.enable')
  await metrics(true)
  const loaded=new Promise(resolve=>events.set('Page.loadEventFired',resolve))
  await send('Page.navigate',{url:'http://127.0.0.1:'+port+'/?capture=1'})
  await loaded
  report.renderer=await run(`
    await s.whenReady()
    const gl=document.querySelector('canvas').getContext('webgl2')
    return gl.getParameter(gl.getExtension('WEBGL_debug_renderer_info')?.UNMASKED_RENDERER_WEBGL??gl.RENDERER)
  `)
  console.log(report.renderer)
  if(scenario)return scenario({shot,report,metrics,run,send,check})
  await shot('01-mobile-title')
  await shot('02-mobile-aiming','s.startLevel(1);s.setAim(36,.78)')
  await shot('03-mobile-impact','s.fire();s.step(1.79)')
  const result=await shot('08-mobile-result','s.step(5)')
  assert.equal(result.phase,'won')
  await shot('04-mobile-level-select','s.openLevelSelect(0)')
  await check('胜利解锁、星数和锁定按钮',`
    const cards=document.querySelectorAll('.card')
    return cards.length===6&&!cards[1].disabled&&cards[2].disabled&&!!cards[0].querySelector('.lit')
  `)
  await shot('06-mobile-blast','s.startLevel(4);s.setAim(36,.75);s.fire();s.step(1.94)')
  await metrics(false)
  await shot('05-desktop-play','s.startLevel(4);s.setAim(36,.77)')
  await shot('07-desktop-level-select','s.openLevelSelect(0)')
  await check('三档画质及静音开关',`
    s.setMuted(true)
    if(!s.state().muted)return false
    s.setMuted(false)
    return !s.state().muted&&['low','ultra','balanced'].every((q,i)=>{
      s.setQuality(q);return s.state().pixelRatio===[1,2,1.5][i]&&document.querySelector('#sea').width===1280*[1,2,1.5][i]
    })
  `)
  await check('散石飞行窗口',`
    s.startLevel(3);s.fire();s.step(.75)
    return s.state().canSplit&&s.tapMidFlight()&&!s.tapMidFlight()&&!s.state().canSplit
  `)
  await check('弹药耗尽',`
    s.startLevel(1)
    for(let i=0;i<3;i++){s.setAim(30,.2);s.fire();s.step(7)}
    return s.state().phase==='lost'&&s.state().screen==='result'
  `)
  await check('图鉴第二章',`
    s.openLevelSelect(1)
    return document.querySelectorAll('.card:disabled').length===6
  `)
  await run('await s.renderOnce()')
  await controls(port)
  const offline=new Promise(resolve=>events.set("Page.loadEventFired",resolve))
  await send("Page.navigate",{url:new URL("../海岛石堡.html?capture=1",import.meta.url).href})
  await offline
  await check("离线单文件启动与首关试射","await s.whenReady();s.startLevel(1);s.fire();s.step(6);return s.state().phase==='won'")
}
export async function captureSet(output,flow) {
  directory=output
  scenario=flow
  await mkdir(directory,{recursive:true})
  try{
    await capture()
  }catch(e){
    report.failure=e.stack
    console.error(e)
    process.exitCode=1
  }finally{
    if(proc&&proc.exitCode===null&&proc.signalCode===null){
      const stopped=once(proc,'exit')
      const timeout=setTimeout(()=>proc.kill('SIGKILL'),8000)
      if(ws?.readyState===WebSocket.OPEN){
        // 先让浏览器有序关闭渲染子进程，并等配置文件写入完成。
        ws.send(JSON.stringify({id:++serial,method:'Browser.close'}))
      }else proc.kill('SIGTERM')
      await stopped
      clearTimeout(timeout)
    }
    ws?.close()
    if(owned)await rm(profile,{recursive:true,force:true,maxRetries:5})
    serve.close()
    serve.closeAllConnections()
    report.counts=Object.fromEntries(Object.entries(report.errors).map(([k,a])=>[k,a.length]))
    report.durationMs=Math.round(performance.now()-start)
    await writeFile(directory+'/report.json',JSON.stringify(report,null,2))
    console.log(report.counts,report.durationMs+' ms')
    if(Object.values(report.counts).some(Boolean)){
      console.error(report.errors)
      process.exitCode=1
    }
  }
  return report
}
if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url)await captureSet('screenshots')
