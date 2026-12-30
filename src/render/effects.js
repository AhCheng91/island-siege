import * as T from 'three'
import {fbm,saturate,smooth} from './noise.js'
import {raster} from './textures.js'
import {ParticleSim,limits} from './particles.js'

// 每格都有独立密度场。沿光线方向再取样一次，估计烟团内部的自遮蔽。
function clouds(flame){
  const n=512,bytes=new Uint8ClampedArray(n*n*4)
  for(let y=0;y<n;y++)for(let x=0;x<n;x++){
    const u=(x%256-127.5)/128,v=(y%256-127.5)/128,i=(y*n+x)*4
    const r=Math.sqrt(u*u+v*v)
    if(r>=1)continue
    const a=x*.022,b=y*.022
    const swirl=fbm(a+9,b+29,4)-.5
    const px=a+swirl*1.31,py=b+swirl*.88
    const density=fbm(px,py,6)
    const edge=smooth(saturate((1-r)*4))
    if(flame){
      const jet=fbm(px*2.38,py*1.25+7,5)
      const k=saturate(1.03-r*1.39+2.12*(density-.5)+1.76*(jet-.5)-.19*v)
      bytes[i]=255;bytes[i+1]=255*k**3;bytes[i+2]=255*k**4
      bytes[i+3]=255*edge*smooth(k)
    }else{
      const depth=saturate(.96-r*.96+1.43*(density-.46))
      const lit=saturate(.48+.28*(v-u)+2.09*(density-fbm(px-.19,py+.29,4)))
      const light=28+lit*221
      bytes[i]=light*(1.14-.21*v)
      bytes[i+1]=light*(1.01-.064*v)
      bytes[i+2]=light*(.94+.14*v)
      bytes[i+3]=255*edge*smooth(depth)
    }
  }
  const map=raster(bytes,n)
  map.wrapS=map.wrapT=T.ClampToEdgeWrapping
  map.anisotropy=1
  return map
}
// 环的有符号径向距离、扬尘密度、局部宽度和水花遮罩共用一张贴图。
// 沿单位圆取噪声，绕过角度接缝。保留距离供片元随时间展宽。
function waveMap(){
  const n=256,bytes=new Uint8ClampedArray(n*n*4)
  for(let y=0;y<n;y++)for(let x=0;x<n;x++){
    const u=(x-127.5)/128,v=(y-127.5)/128,i=(y*n+x)*4
    const d=Math.hypot(u,v),k=1/Math.max(.1,d)
    const gust=fbm(4*u*k+17,4*v*k,4)-.5
    const wisp=fbm(13*u+4*gust,13*v,5)-.5
    const gap=fbm(6*u*k,6*v*k+7,4)-.5
    const delta=d-.754-.19*gust-.106*wisp
    bytes[i]=255*(.5+delta)
    bytes[i+1]=255*smooth(saturate(.58+2.48*gap+1.63*wisp))
    bytes[i+2]=255*saturate(.57+gust+1.25*wisp)
    bytes[i+3]=255*(1-smooth(saturate(Math.abs(d-.8-.073*gust-.04*wisp)/.104)))*saturate(.68+gap+wisp)
  }
  const map=raster(bytes,n)
  map.wrapS=map.wrapT=T.ClampToEdgeWrapping
  return map
}
const vertexShader=`
  attribute vec3 props;
  varying vec2 coord;
  varying vec3 tint;
  varying vec3 data;
  void main(){
    data=props;
    tint=instanceColor;
    coord=uv*2.-1.;
    gl_Position=projectionMatrix*viewMatrix*instanceMatrix*vec4(position,1.);
  }`
const plume=`
  vec2 tile=vec2(mod(data.y,2.),floor(data.y*.5));
  vec4 tex=texture2D(atlas,(coord*.495+.5+tile)*.5);
  col*=tex.rgb;
  alpha*=tex.a;`
const fragments={
  smoke:plume+'col*=1.59;',
  fire:plume,
  embers:`
    float head=.5+.5*coord.x;
    float spark=1.-smoothstep(.12,1.,d);
    float trail=exp(-7.*coord.y*coord.y/(.28+head))*smoothstep(0.,.82,head)*(1.-smoothstep(.76,1.,head));
    alpha*=mix(spark,trail,data.y);`,
  flash:`alpha*=pow(max(0.,1.-d),3.5);`,
  scorch:`
    col=vec3(.047,.008,.002);
    alpha*=1.-smoothstep(.04,.96,d);`,
  rings:`
    vec4 wave=texture2D(atlas,coord*.5+.5);
    if(data.y>1.5){
      alpha*=wave.a;
      col=vec3(.54,.86,.93);
    }else{
      float width=mix(.095,.24,data.z)*mix(.55,1.34,wave.b);
      float offset=wave.r-.5;
      float dust=1.-smoothstep(0.,width,abs(offset)*(.83+.4*step(0.,offset)));
      alpha*=dust*wave.g*(1.-smoothstep(.88,1.,d));
      col=mix(vec3(.56,.33,.14),vec3(.97,.73,.41),wave.b);
    }`,
  debris:`
    if(data.y<.5){
      alpha*=1.-smoothstep(.04,1.,d);
    }else if(data.y<1.5){
      alpha*=1.-smoothstep(.57,.92,abs(coord.x)+abs(coord.y)*3.);
    }else if(data.y<2.5){
      alpha*=1.-smoothstep(.29,.43,abs(coord.x)+coord.y*.34);
      col*=.7+1.24*pow(abs(coord.y),2.);
    }else{
      alpha*=1.-smoothstep(.16,.98,d);
    }`
}
function layer(scene,kind,atlas,order){
  const geometry=new T.PlaneGeometry(1,1)
  const props=new T.InstancedBufferAttribute(new Float32Array(limits[kind]*3),3)
  geometry.setAttribute('props',props.setUsage(T.DynamicDrawUsage))
  const additive=['fire','flash','embers'].includes(kind)
  const material=new T.ShaderMaterial({
    transparent:true,depthWrite:false,depthTest:kind!=='flash',
    blending:additive?T.AdditiveBlending:T.NormalBlending,
    uniforms:atlas?{atlas:{value:atlas}}:{},vertexShader,fragmentShader:`
      uniform sampler2D atlas;
      varying vec2 coord;
      varying vec3 tint;
      varying vec3 data;
      void main(){
        float d=length(coord);
        float alpha=data.x;
        vec3 col=tint;
        ${fragments[kind]}
        gl_FragColor=vec4(col,alpha);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`
  })
  const draw=new T.InstancedMesh(geometry,material,limits[kind])
  draw.frustumCulled=false
  draw.count=0
  draw.instanceMatrix.setUsage(T.DynamicDrawUsage)
  draw.renderOrder=order
  scene.add(draw)
  return {kind,draw,props}
}

const obj=new T.Object3D(),color=new T.Color(),vel=new T.Vector3()
const ground=new T.Quaternion().setFromAxisAngle(new T.Vector3(1,0,0),-Math.PI/2)
export class Effects extends ParticleSim {
  constructor(scene){
    super()
    const maps={smoke:clouds(false),fire:clouds(true),rings:waveMap()}
    this.layers=['scorch','rings','smoke','fire','flash','debris','embers'].map((kind,i)=>
      layer(scene,kind,maps[kind],i+2))
  }
  sync(camera){
    const view=camera.matrixWorldInverse.elements
    for(const {kind,draw,props} of this.layers){
      const {list,count}=this.pools[kind]
      draw.visible=count>0
      draw.count=count
      if(!count)continue
      // 点状火星可能先落地，按当前存活数限制实际绘制的拖尾。
      let trails=Math.floor(count/5)
      for(let i=0;i<count;i++){
        const o=list[i]
        let tile=o.tile
        const lay=kind==='scorch'||kind==='rings'
        obj.position.set(o.x,o.y,o.z)
        obj.quaternion.copy(lay?ground:camera.quaternion)
        if(kind==='embers'&&tile===1&&trails===0)tile=0
        if(kind==='embers'&&tile===1){
          trails--
          vel.set(o.vx,o.vy,o.vz)
          const x=view[0]*vel.x+view[4]*vel.y+view[8]*vel.z
          const y=view[1]*vel.x+view[5]*vel.y+view[9]*vel.z
          obj.rotateZ(Math.atan2(y,x))
          const length=(.05+.024*Math.hypot(x,y))*(1-.62*o.age/o.life)
          obj.scale.set(Math.max(o.size,length),o.size,1)
        }else{
          obj.rotateZ(o.roll)
          obj.scale.set(o.size,kind==='fire'?o.size*1.22:o.size,1)
        }
        obj.updateMatrix()
        draw.setMatrixAt(i,obj.matrix)
        draw.setColorAt(i,color.setRGB(o.r,o.g,o.b))
        props.setXYZ(i,o.alpha,tile,o.age/o.life)
      }
      props.needsUpdate=draw.instanceMatrix.needsUpdate=draw.instanceColor.needsUpdate=true
    }
  }
}
