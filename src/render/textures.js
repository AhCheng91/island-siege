import * as T from 'three'
import {random,noise,fbm,saturate,smooth,sobel} from './noise.js'
export {random}

export function raster(bytes,n,srgb=false) {
  const map=new T.DataTexture(new Uint8Array(bytes.buffer,bytes.byteOffset,bytes.byteLength),n,n)
  if(srgb)map.colorSpace=T.SRGBColorSpace
  map.generateMipmaps=true
  map.minFilter=T.LinearMipmapLinearFilter
  map.magFilter=T.LinearFilter
  map.wrapS=map.wrapT=T.RepeatWrapping
  map.anisotropy=2
  map.needsUpdate=true
  return map
}
export function canvasMap(n,paint) {
  const canvas=document.createElement('canvas')
  canvas.width=canvas.height=n
  paint(canvas.getContext('2d'),n)
  const map=new T.CanvasTexture(canvas)
  map.colorSpace=T.SRGBColorSpace
  return map
}

// 浅色叶尖与小片阴影共享高度场，法线分出迎光和背光的叶丛。
export function canopyMaterial(){
  const n=256,rgb=new Uint8ClampedArray(n*n*4),height=new Float32Array(n*n)
  for(let y=0,i=0;y<n;y++)for(let x=0;x<n;x++,i++){
    const u=x/n,v=y/n,clump=fbm(u*8,v*8,4,8)
    const leaflet=fbm(32*u+clump*3,32*v,3,32)
    const tip=saturate(.52+1.23*(clump-.5)+2.48*(leaflet-.5))
    height[i]=.37*clump+.13*tip
    rgb[i*4]=134+121*tip
    rgb[i*4+1]=163+92*tip
    rgb[i*4+2]=118+79*tip
    rgb[i*4+3]=255
  }
  return new T.MeshStandardMaterial({vertexColors:true,roughness:.91,
    map:raster(rgb,n,true),normalMap:raster(sobel(height,n,1.56),n)})
}

const tau=Math.PI*2,fract=x=>x-Math.floor(x),ridge=x=>Math.abs(fract(x+.5)-.5)
const steel=new T.Color(0x433e39)
export function surfaceMaps() {
  const rand=random()
  // 一次计算可平铺的多尺度底噪，重复采样不同频率构造各层。
  const field=new Float32Array(1024**2)
  for(let y=0,i=0;y<1024;y++)for(let x=0;x<1024;x++,i++)field[i]=fbm(x/128,y/128,6,8)-.5
  const f=(x,y)=>field[((y&1023)<<10)+(x&1023)]
  // R 为环境遮蔽，G 为粗糙度。所有颜色写入 sRGB，数据通道保持线性。
  function surface(n,normalPower,draw,options={},physical=false){
    const heights=new Float32Array(n*n),rgb=new Uint8ClampedArray(n*n*4),orm=new Uint8ClampedArray(n*n*4)
    let i=0
    function pixel(r,g,b,z,rough,ao=1){
      heights[i]=z
      const p=i*4
      rgb[p]=r;rgb[p+1]=g;rgb[p+2]=b;rgb[p+3]=255
      orm[p]=ao*255;orm[p+1]=rough*255;orm[p+3]=255
    }
    const scale=1024/n
    for(let y=0;y<n;y++)for(let x=0;x<n;x++,i++){
      draw(pixel,x/n,y/n,f(x*scale,y*scale),f(x*scale*4+11,y*scale*4+53),rand()-.5)
    }
    const packed=raster(orm,n)
    const Material=physical?T.MeshPhysicalMaterial:T.MeshStandardMaterial
    return new Material({map:raster(rgb,n,true),normalMap:raster(sobel(heights,n,normalPower),n),
      roughnessMap:packed,aoMap:packed,roughness:1,...options})
  }
  const courses=[.045,.47,-.093,.58]
  const limestone=surface(1024,1.18,(put,u,v,a,b,g)=>{
    const y=v*4+a*.029+b*.044
    const x=u*2+courses[Math.floor(y)&3]+b*.039+a*.076
    const id=noise(Math.floor(x)*15,Math.floor(y)*13)
    const edge=Math.min(ridge(y),ridge(x)*2)
    const pit=saturate((Math.abs(b)-.16)*6+g*.25)
    const grout=saturate((.037+pit*.076-edge)*80)
    const bevel=saturate(1-edge*12)
    const streak=noise(u*128,v*4,128)
    const chisel=f(u*8192+v*4096,v*16384)
    const wet=(1-fract(y))**5*(.4+streak)
    const t=a*53+b*34+g*24+chisel*17+(id-.5)*29-58*grout-18*bevel-24*pit-26*wet-10*streak
    put(202+t,188+t,165+t, .16*a+.09*b+.04*chisel-.255*grout-.22*bevel-.15*pit+.026*g,
      .79+.19*grout+.14*b-.14*wet,1-.30*grout-.1*bevel-.11*pit)
  })
  limestone.name='ashlar'
  const cliff=surface(1024,1.45,(put,u,v,a,b,g)=>{
    // 缓慢起伏的沉积面受断层切割，岩肩处层理逐渐消失。
    const fold=noise(4*u,4*v,4)-.5
    const shoulder=smooth(saturate(.49+3.6*(noise(16*u+.5*a,8*v,8)-.5)))
    const y=v+.071*fold+.038*a+.012*b+.023*shoulder
    const seam=ridge(y*7+f(u*2048,v*4096)*.24)
    const exposure=smooth(saturate(.51+2.45*a-.45*fold))
    const lip=saturate(1-13*seam)*exposure
    const strata=f(u*2048,y*7168)*(.36+.64*exposure)
    // 雨水顺节理下切，在沟的一侧留下亮脊。槽宽与深度沿崖面变化。
    const joint=u*15+.91*(noise(8*u,2*v,2)-.5)+.38*a+.11*b
    const runoff=smooth(saturate(.59+2.1*(noise(16*u,4*v,4)-.5)+b))
    const groove=smooth(saturate(1-ridge(joint)*4.8))*runoff
    const crack=saturate(1-ridge(joint+.08*b)*32)*runoff
    const rim=smooth(saturate(1-ridge(joint-.155)*8.6))*runoff
    const rain=f(u*7168+128*a,v*1024),porous=f(u*16384,v*16384)
    const relief=.38*(shoulder-.5)+.24*rim-.34*groove-.34*crack
    const t=a*63+b*33+strata*57+rain*45+g*23+porous*27-32*lip+82*relief
    put(178+t,158+t*.96,135+t*.9,a*.51+b*.24+.15*strata+.138*rain-.112*lip+relief+.054*porous+.018*g,
      .84+strata*.21+.17*b-.14*groove,1-.19*lip-.28*crack-.15*groove+.09*a)
  },{vertexColors:true})
  const grass=surface(1024,1.2,(put,u,v,a,b,g)=>{
    const sand=saturate(.19+a*2.4+.55*b)
    const t=g*31+b*69+a*39+f(u*16384,v*8192)*49
    put(122+t+sand*85,133+t+sand*40,57+t+sand*47,.38*a+.21*b+.061*g,.88+b*.19,.94+g*.12)
  },{vertexColors:true})
  const cedar=surface(512,.95,(put,u,v,a,b,g)=>{
    const dx=ridge(u-.27),dy=ridge(v-.66),dist=Math.sqrt(dx*dx*13+dy*dy*87)
    const knot=Math.exp(-dist*6)
    const y=v+.039*a+.012*b+.064*knot
    const bands=f(u*1024,y*15360)
    const fibre=Math.sin(y*tau*47+bands*5)
    const split=saturate(1-270*ridge(y*8))*saturate(.42+3*b)
    const grain=fibre*9+bands*102+g*15+56*a-64*split-97*knot+Math.sin(dist*59)*knot*86
    put(172+grain,95+grain*.8,46+grain*.52,.115*bands+.024*fibre-.26*split+.021*g+.14*a,.68+.18*bands+.16*b,1-.38*split)
  })
  cedar.name='grain'
  const post=cedar.clone()
  post.name='upright'
  const end=surface(512,.86,(put,u,v,a,b,g)=>{
    const rings=Math.sin(Math.hypot(u-.43,v-.55)*173+a*6+b*2)
    const t=rings*17+a*45+g*25
    put(180+t,111+t,61+t,.023*rings+.022*g,.78+a*.18)
  })
  const glass=surface(512,.08,(put,u,v,a,b)=>{
    const t=saturate(1-13*ridge(u-v*.54+.14))*48+a*14+6*b
    put(104+t,223+t*.7,236+t*.4,b*.02,.73+b*.2)
  },{transparent:true,opacity:.49,depthWrite:false,roughness:.068,metalness:0,
    envMapIntensity:2.1,clearcoat:1,clearcoatRoughness:.055,ior:1.5},true)
  const keg=surface(512,1.28,(put,u,v,a,b,g)=>{
    const edge=ridge(u*16+b*.043),gap=saturate(1-edge*26)
    const chip=saturate((Math.abs(v-.5)+a*.19+.084*b-.437)*43)+saturate((b-.23-edge*.85)*18)
    const wood=f(u*13312,v*1024)
    // 四面均有金边菱形压印和象牙白火焰符号。
    const x=(fract(u*4+.5)-.5)*1.48,y=(v-.5)*2.32
    const border=saturate((.042-Math.abs(Math.abs(x)+Math.abs(y)-.44))*160)
    const flame=saturate((.164-Math.abs(x-.045*Math.sin(y*19))-.38*Math.abs(y+.05)-Math.max(0,-y-.145)*2)*150)
    const stamp=Math.max(border,flame)*saturate(1-5*(b-.21)-g*.14)
    const t=wood*50+b*42+g*24-101*gap
    put(217+t-43*chip+stamp*42,40+t*.66+62*chip+stamp*(138+55*flame),17+t*.4+34*chip+stamp*(53+128*flame),
      .1*wood-.22*gap+.142*stamp-.06*chip+g*.021,.48+.21*chip+.22*b+.15*gap,1-.4*gap)
  })
  const brass=surface(512,.45,(put,u,v,a,b,g)=>{
    const line=f(u*1024,v*49152),t=23*line+g*13
    put(255+t,184+t,56+t,.027*line+.019*g,.85+.14*g+.15*b)
  },{metalness:1,roughness:.31,envMapIntensity:1.65,emissive:0xff7705,emissiveIntensity:.1})
  const iron=brass.clone()
  iron.color.copy(steel);iron.map=null;iron.metalness=.89;iron.roughness=.42;iron.emissiveIntensity=0
  const rope=surface(512,.82,(put,u,v,a,b,g)=>{
    const strand=Math.sin(tau*(u*6+v*13)+.45*b)
    const t=strand*23+g*44+a*44
    put(201+t,156+t,92+t,.11*strand+.061*g,.89)
  })
  const gem=(color,light)=>new T.MeshPhysicalMaterial({color,emissive:light,emissiveIntensity:light===0xff1b05?5.3:2.8,
    envMapIntensity:2.4,clearcoat:1,roughness:.1,ior:1.8})
  const boulderRock=cliff.clone()
  boulderRock.vertexColors=false;boulderRock.color.set(0xa5a6ae)
  const ball=boulderRock.clone()
  ball.color.set(0x898c97);ball.normalScale.setScalar(1.42)
  const glow=canvasMap(128,(g,n)=>{
    const grad=g.createRadialGradient(64,64,0,64,64,64)
    for(const [v,a] of [[0,1],[.16,.62],[.46,.18],[1,0]])grad.addColorStop(v,'rgba(255,255,255,'+a+')')
    g.fillStyle=grad;g.fillRect(0,0,n,n)
  })
  const cloth=canvasMap(512,(g,n)=>{
    g.scale(2,2)
    g.fillStyle='#cb2416';g.fillRect(0,0,n,n)
    g.fillStyle='#ffcd64'
    for(const y of [13,236])g.fillRect(0,y,n,6)
    for(const x of [9,29])g.fillRect(x,0,6,n)
    g.translate(113,128);g.scale(.63,1);g.rotate(Math.PI/4)
    g.fillRect(-47,-47,94,94);g.fillStyle='#9b1d0c';g.fillRect(-25,-25,50,50)
  })
  const rippleHeights=new Float32Array(256**2)
  for(let i=0;i<rippleHeights.length;i++)rippleHeights[i]=f((i%256)*16,(i>>8)*24)
  const ripple=raster(sobel(rippleHeights,256,3),256)
  return {limestone,cedar,post,end,glass,keg,brass,iron,gem:gem(0x910617,0xff1b05),
    sapphire:gem(0x007998,0x00dafa),rope,grass,rock:cliff,boulderRock,ball,
    flag:new T.MeshStandardMaterial({map:cloth,side:T.DoubleSide,roughness:.88,emissive:0x5b1207,
      emissiveMap:cloth,emissiveIntensity:.63}),glow,ripple}
}
