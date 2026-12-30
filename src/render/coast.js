import * as T from 'three'
import {seaY} from '../levels/levels.js'
import {mesh,pebble,group,batch,paint,pole} from './shapes.js'
import {canvasMap,canopyMaterial} from './textures.js'
import {random,noise,fbm,saturate,smooth} from './noise.js'
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js'

const noiseGLSL=`
uniform float time;
uniform vec3 sun;
varying vec3 pos;
float hash(vec2 p){
 vec3 p3=fract(vec3(p.xyx)*.1031);
 p3+=dot(p3,p3.yzx+33.33);
 return fract((p3.x+p3.y)*p3.z);
}
float noise(vec2 p){
 vec2 i=floor(p),f=fract(p);
 f=f*f*(3.-2.*f);
 return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+1.),f.x),f.y);
}
float fbm(vec2 p){
 mat2 m=mat2(1.65,1.24,-1.24,1.65);
 return .56*noise(p)+.27*noise(m*p)+.12*noise(m*m*p)+.05*noise(m*m*m*p);
}`
const skyFragment=noiseGLSL+`
void main(){
 vec3 d=normalize(pos-cameraPosition);
 float h=max(0.,d.y);
 float r=distance(d,sun);
 vec3 col=mix(vec3(.88,.433,.193),vec3(.093,.354,.537),smoothstep(.0,.127,h));
 col=mix(col,vec3(.02,.118,.245),smoothstep(.09,.247,h));
 col=mix(col,vec3(.013,.066,.171),smoothstep(.27,.61,h));
 vec2 q=d.xz/(h+.08)*1.41+vec2(time*.011,0.);
 vec2 sheet=q*vec2(1.32,1.93);
 float n=fbm(sheet)+.22*fbm(sheet*4.6);
 float a=smoothstep(.579,.746,n)*smoothstep(.009,.085,h)*(1.-smoothstep(.09,.37,h)*.87);
 vec3 cloud=mix(vec3(1.18,.577,.214),vec3(.379,.266,.28),smoothstep(.54,.78,n));
 col=mix(col,cloud,a*.91);
 col+=vec3(.101,.069,.044)*smoothstep(.51,.74,fbm(q*vec2(.62,2.6)));
 col=mix(col,vec3(1.23,.447,.093),.78*exp(-6.9*r));
 col+=vec3(1.88,.54,.089)*exp(-17.*r)+vec3(2.4,.91,.166)*exp(-49.*r);
 col+=vec3(6.8,4.6,2.76)*(1.-smoothstep(.026,.029,r))*(1.-r*8.);
 // 环境反射的下半球以暗海面为主，地平线附近保留落日余辉。
 col=mix(col,vec3(.028,.098,.12),smoothstep(.003,.15,-d.y));
 col+=.011*(hash(gl_FragCoord.xy)-.5);
 gl_FragColor=vec4(col,1.);
 #include <tonemapping_fragment>
 #include <colorspace_fragment>
}`
const seaFragment=noiseGLSL+`
uniform float center;
uniform sampler2D ripple;
uniform samplerCube reflection;
void main(){
 vec3 v=normalize(cameraPosition-pos);
 float dist=distance(cameraPosition,pos);
 vec2 q=pos.xz;
 vec2 a=normalize(sun.xz);
 vec2 uv=vec2(dot(q,vec2(a.y,-a.x)),dot(q,a));
 vec2 p=uv*vec2(.78,3.9);
 float rip=noise(p+vec2(time*.24,-time*.72))*.64+.36*noise(p*2.7+time*.71);
 float wave=noise(p*.35+rip*.23-time*.28);
 vec2 normal=texture2D(ripple,uv*vec2(.041,.092)+vec2(.016,-.029)*time).rg*2.-1.;
 float f=wave*.55+rip*.36+.09*(.5+normal.y);
 vec2 b=q-vec2(center,0.);
 float reef=length(vec2(dot(b,vec2(.606,.796))*.70,dot(b,vec2(-.796,.606))));
 float ridge=length((q+vec2(12.,0.))*vec2(.75,1.));
 float shore=min(reef-4.66,ridge-5.16)+.92*(f-.5);
 vec3 col=mix(vec3(.004,.057,.121),vec3(.003,.279,.358),clamp(f*.76+.44-dist*.008,0.,1.));
 col=mix(col,vec3(.015,.484,.416),.85*exp(-.29*max(shore,0.)));
 col+=vec3(.032,.093,.099)*smoothstep(.57,.80,rip+normal.y*.087);
 col*=1.-.4*exp(-.48*max(shore,0.))*smoothstep(-.2,.5,b.y/6.);
 vec3 N=normalize(vec3(normal.x*.135,1.,normal.y*.116));
 vec3 mirror=textureCube(reflection,reflect(-v,N),2.).rgb;
 col=mix(col,mirror,.045+.24*pow(1.-max(dot(N,v),0.),4.));
 float glint=abs(dot(v.xz,vec2(a.y,-a.x)))+(rip-.5)*.19+normal.x*.078;
 float strip=exp(-abs(glint)*15.);
 col=mix(col,vec3(1.04,.544,.189),strip*.62);
 col+=vec3(3.42,1.99,.61)*strip*smoothstep(.51,.77,rip+normal.y*.13);
 col+=vec3(1.,.82,.5)*smoothstep(.50,.76,rip+strip*.24-abs(glint)*.31)*(.095+.84*strip);
 float edge=abs(shore-.17+sin(time*1.23+wave*4.)*.33);
 col=mix(col,vec3(.9,1.,.924),smoothstep(.0,.37,.19-edge+rip*.47+normal.x*.11));
 col+=.29*smoothstep(.58,.81,rip+.12*wave)*exp(-abs(shore)*.45);
 col=mix(col,vec3(.95,.507,.271),smoothstep(51.,153.,dist));
 gl_FragColor=vec4(col,1.);
 #include <tonemapping_fragment>
 #include <colorspace_fragment>
}`
export function ocean(scene,ripple) {
  const uniforms={reflection:{value:null},ripple:{value:ripple},time:{value:0},sun:{value:new T.Vector3(1,.096,-.65).normalize()},center:{value:9.2}}
  function surface(geo,fragmentShader,offset) {
    const material=new T.ShaderMaterial({uniforms,side:T.DoubleSide,fragmentShader,vertexShader:`
      varying vec3 pos;
      uniform float time;
      void main(){
        pos=(modelMatrix*vec4(position,1.)).xyz;
        ${offset}
        gl_Position=projectionMatrix*viewMatrix*vec4(pos,1.);
      }`})
    const obj=new T.Mesh(geo,material)
    scene.add(obj)
    return obj
  }
  const sky=surface(new T.SphereGeometry(220,42,24),skyFragment,'')
  sky.material.depthWrite=false
  sky.renderOrder=-10
  const plane=new T.PlaneGeometry(400,400,82,82)
  plane.rotateX(-Math.PI/2)
  const water=surface(plane,seaFragment,'pos.y+=.09*sin(pos.x*.94+time)*cos(pos.z*.63-time*.69);')
  water.position.y=seaY
  const update=(t,center,angle)=>{
    uniforms.time.value=t
    uniforms.center.value=center
    uniforms.sun.value.set(Math.sin(angle),.062,-Math.cos(angle)).normalize()
  }
  update.reflection=uniforms.reflection
  update.sky=sky
  return update
}

const tau=2*Math.PI
const white=new T.Color(1,1,1)

// 共享顶点的闭合环面。每圈接缝仅为 UV 分裂，法线取两侧平均。
function rings(count,steps,point) {
  const geo=new T.BufferGeometry(),positions=[],uv=[],colors=[],indices=[]
  for(let j=0;j<=steps;j++)for(let i=0;i<=count;i++){
    const [x,y,z,u,v,c=white]=point(tau*i/count,j,i)
    positions.push(x,y,z);uv.push(u,v);colors.push(c.r,c.g,c.b)
    if(i&&j){
      const b=j*(count+1)+i,a=b-count-1
      indices.push(a-1,a,b-1,b-1,a,b)
    }
  }
  for(const [name,arr,k] of [['position',positions,3],['uv',uv,2],['color',colors,3]])
    geo.setAttribute(name,new T.Float32BufferAttribute(arr,k))
  geo.setIndex(indices)
  geo.computeVertexNormals()
  const attr=geo.attributes.normal,normal=new T.Vector3(),right=new T.Vector3()
  for(let a=0;a<attr.count;a+=count+1){
    normal.fromBufferAttribute(attr,a).add(right.fromBufferAttribute(attr,a+count)).normalize()
    attr.setXYZ(a,normal.x,normal.y,normal.z)
    attr.setXYZ(a+count,normal.x,normal.y,normal.z)
  }
  return geo
}

function landform(parent,m,rx,rz,top,seed) {
  const count=128,topRows=14,rows=52
  const outline=a=>1+.24*(fbm(2.8*Math.cos(a)+seed,3.4*Math.sin(a))-.5)+.035*Math.sin(5*a+seed)
  const terrace=(x,z)=>.19*(fbm(x*.84+seed,z*.86,4)-.5)
  const loops=[]
  let perimeter=0
  for(let i=0;i<=count;i++){
    const a=tau*i/count,r=outline(a)
    const x=rx*Math.cos(a)*r,z=rz*Math.sin(a)*r
    if(i)perimeter+=Math.hypot(x-loops[i-1].x,z-loops[i-1].z)
    const fault=noise(x*.67+seed,z*.71)-.5
    const bedding=noise(x*.27,z*.29+seed)-.5
    loops.push({x,z,arc:perimeter,fault,bedding})
  }
  // 每岛环向两次，沿走向改变层厚和高度。顶圈也用相同映射。
  function wallUV({arc,fault,bedding},y){
    return [arc/perimeter*2+seed*.13+.021*fault,y*(.163+.049*bedding)+.077*bedding+.029*fault]
  }
  const field=rings(count,rows,(a,j,i)=>{
    const {x,z,fault,bedding}=loops[i]
    let r,y,u,v,color
    const wetColor=new T.Color(.24,.29,.32)
    if(j<=topRows){
      const f=j/topRows
      r=f*.94
      const skirt=smooth(saturate((f-.84)/.16))
      const drift=terrace(x*r,z*r)
      y=top+drift*(.26+skirt)-skirt*.18
      const sand=saturate(skirt*.81+drift*1.86)
      color=new T.Color(.83,1,.809).lerp(new T.Color(1.31,.97,1.16),sand).multiplyScalar(.98+drift)
      u=x*r/3.5;v=z*r/3.5
    }else{
      const t=(j-topRows)/(rows-topRows)
      const depth=t*(top-seaY+.83)
      y=top-.18-depth+terrace(.94*x,.94*z)*1.26+
        .18*(fbm(x*.49+seed+depth*.68,z*.53-depth*.46)-.5)*Math.min(1,t*12)
      const grain=fbm(1.33*x+seed+depth*.48,z*1.17+depth*.26,4)
      const line=depth*(1+.34*bedding)+.57*fault+grain*.25
      const layer=noise(line*1.86,seed+fault*3)+.21*noise(line*5.1,seed+bedding*2)
      const block=noise(x*.98+seed+depth*.13,z*1.04-depth*.18)
      const shoulder=smooth(saturate((block-.29)*2.58))-.5
      const foot=smooth(saturate((seaY+1.21-y)/1.98))
      r=.94+.068*Math.sin(Math.min(t*14,Math.PI*.5))+
        (.102*(grain-.5)+.041*(layer-.5)+.074*shoulder)*Math.min(t*12,1)+.24*foot
      color=new T.Color(1,.97,.92).multiplyScalar(.65+.32*layer+.24*grain+.14*shoulder)
      const spray=seaY+1.04+.51*fault+.48*(grain-.5)
      color.lerp(wetColor,smooth(saturate((spray-y)/1.13)))
      const sod=.074+.062*fault
      if(t<sod)color.lerp(new T.Color(.58,.62,.29),1-t/sod)
      if(foot>.69)color.lerp(new T.Color(1.38,1.22,.95),saturate((foot-.69)*5))
      ;[u,v]=wallUV(loops[i],y)
    }
    return [x*r,y,z*r,u,v,color]
  })
  // 崖壁起始圈复制草台边缘，共用位置和法线，独立使用按弧长计的纹理坐标。
  const cut=count*topRows*6
  const topGeo=field.clone()
  topGeo.setDrawRange(0,cut)
  field.setDrawRange(cut,field.index.count-cut)
  for(let i=0;i<=count;i++){
    const k=topRows*(count+1)+i
    field.attributes.uv.setXY(k,...wallUV(loops[i],field.attributes.position.getY(k)))
  }
  // 烘入根部和车轮接地点附近的柔和遮蔽，低档关闭投影时也能看出接触。
  const groundColor=topGeo.attributes.color,groundPos=topGeo.attributes.position
  function occlude(x,z,rx,rz,amount){
    for(let i=0;i<(topRows+1)*(count+1);i++){
      const dx=(groundPos.getX(i)-x)/rx,dz=(groundPos.getZ(i)-z)/rz
      const value=1-amount*saturate(1-dx*dx-dz*dz)**2
      groundColor.setXYZ(i,groundColor.getX(i)*value,groundColor.getY(i)*value,groundColor.getZ(i)*value)
    }
  }
  mesh(parent,topGeo,m.grass)
  mesh(parent,field,m.rock)
  return {outline,terrace,occlude}
}

function leaves() {
  const rand=random(77)
  const atlas=canvasMap(512,(g,n)=>{
    for(let k=0;k<4;k++){
      g.save()
      g.translate(k%2*n/2,Math.floor(k/2)*n/2)
      for(let i=0;i<78;i++){
        const x=39+rand()*177,h=(48+rand()*166)*(1-.45*Math.abs(x-128)/100)
        const lean=(x-124)*.44+rand()*44-17,tipX=x+lean,tipY=255-h
        const width=2+rand()*7
        const tint=g.createLinearGradient(x,256,tipX,tipY)
        tint.addColorStop(0,'#313914')
        tint.addColorStop(.55,['#a09b38','#868b34','#849543','#bd9e45'][k])
        tint.addColorStop(1,i%3?'#d2c15e':'#ffdc7c')
        g.fillStyle=tint
        g.beginPath();g.moveTo(x-width,256)
        g.quadraticCurveTo(x-width*.42,tipY+h*.29,tipX,tipY)
        g.quadraticCurveTo(x+width,tipY+h*.23,x+width,256)
        g.fill()
      }
      g.restore()
    }
  })
  const mat=new T.MeshLambertMaterial({map:atlas,side:T.DoubleSide,alphaTest:.37})
  const clock={value:0}
  mat.onBeforeCompile=shader=>{
    shader.uniforms.breeze=clock
    shader.vertexShader='uniform float breeze;\n'+shader.vertexShader.replace('#include <begin_vertex>',`
      vec3 transformed=position;
      transformed.x+=.093*pow(position.y+.5,2.)*sin(breeze*2.33+instanceMatrix[3].x*2.+instanceMatrix[3].z);
    `)
  }
  return {mat,clock}
}

function crowns(clock){
  const mat=canopyMaterial()
  mat.onBeforeCompile=shader=>{
    shader.uniforms.breeze=clock
    shader.vertexShader='uniform float breeze;\n'+shader.vertexShader.replace('#include <begin_vertex>',`
      vec3 transformed=position;
      #ifdef USE_INSTANCING
        float wind=breeze*1.9+dot(instanceMatrix[3].xz,vec2(1.32,.7));
        transformed.x+=.026*(position.y+1.)*sin(wind);
      #endif
    `)
  }
  const clusters=[0xbec84c,0xa7b53d,0x96ad43].map((tint,j)=>{
    const g=pebble(81+j,.62,16,10).clone(),p=g.attributes.position
    const colors=[],top=new T.Color(tint),base=new T.Color(0x405323)
    for(let i=0;i<p.count;i++){
      const x=p.getX(i),y=p.getY(i),z=p.getZ(i)
      const shade=fbm(3*x+z+9*j,4*y-z,4)-.5
      const c=base.clone().lerp(top,saturate(.44+.52*y+.68*shade))
      colors.push(c.r,c.g,c.b)
    }
    g.setAttribute('color',new T.Float32BufferAttribute(colors,3))
    return g
  })
  return {clusters,mat,trunk:new T.CylinderGeometry(.015,.035,1,10)}
}

export function island(scene,m,fort=false) {
  const land=group(scene),rand=random(fort?715:3)
  const top=fort?-.018:1,rx=fort?7.15:5.55,rz=fort?4.17:4.85
  const {outline,terrace,occlude}=landform(land,m,rx,rz,top,fort?11:17)
  if(!fort){
    occlude(1.93,0,3.58,1.97,.48)
    for(const x of [.36,4.04])for(const z of [-1.34,1.34])occlude(x,z,.74,.58,.71)
  }
  // 水线以上逐步褪去湿润颜色。实例变换后按实际高度着色。
  const rock=m.boulderRock.clone()
  rock.onBeforeCompile=shader=>{
    shader.vertexShader='varying float wet;\n'+shader.vertexShader.replace('#include <project_vertex>',`
      #include <project_vertex>
      vec4 pt=vec4(transformed,1.);
      #ifdef USE_INSTANCING
        pt=instanceMatrix*pt;
      #endif
      wet=smoothstep(-4.04,-3.39,(modelMatrix*pt).y);
    `)
    shader.fragmentShader='varying float wet;\n'+shader.fragmentShader.replace('#include <roughnessmap_fragment>',`
      #include <roughnessmap_fragment>
      diffuseColor.rgb*=mix(.32,1.,wet);
      roughnessFactor*=mix(.45,1.,wet);
    `)
  }
  for(let i=0;i<19;i++){
    const a=rand()*tau,r=outline(a)*(1.04+rand()*.29),s=.21+rand()**2*1.14
    const o=mesh(land,pebble(43+i%3,.54),rock,rx*Math.cos(a)*r,seaY+.03,rz*Math.sin(a)*r,
      s*1.29,s*(.51+rand()*.74),s*.87)
    o.castShadow=false
    o.rotation.set(.29*rand(),rand()*tau,.38*rand())
  }
  const {mat,clock}=m.leaves??=leaves()
  const cards=Array.from({length:4},(_,k)=>{
    const g=new T.PlaneGeometry(1,1,1,3),uv=g.attributes.uv
    for(let i=0;i<uv.count;i++)uv.setXY(i,(uv.getX(i)+k%2)/2,(uv.getY(i)+Math.floor(k/2))/2)
    return g
  })
  const bloom=new T.SphereGeometry(1,7,5)
  const {clusters,mat:foliage,trunk}=m.crowns??=crowns(clock)
  function shrub(x,z,h,tree=false){
    occlude(x,z,.65*h,.54*h,.57)
    const y=top-.07
    const a=rand()*tau,lean=.04+rand()*.095,spread=.215+rand()*.06
    const fork=a+2.7+rand()*.68,tilt=.1*rand(),fullness=.91+rand()*.17
    const side=a+1.31+rand()*.7,extra=rand()>.55
    function clump(index,angle,offset,lift,r){
      const s=h*r*fullness,dx=x+h*offset*Math.cos(angle),dz=z+h*offset*Math.sin(angle)
      const o=mesh(land,clusters[index],foliage,dx,y+lift*h,dz,s*1.16,s*.79,s)
      o.rotation.set(tilt,angle,.16*Math.cos(angle))
      o.castShadow=false
      return o.position.toArray()
    }
    if(!tree){
      clump(0,a,.1,.42,.37)
      clump(1,fork,spread,.27+tilt,.29)
      if(extra)clump(2,side,.29,.26,.22)
      return
    }
    const tip=clump(0,a,lean,.867,.178)
    clump(1,fork,.048,.697,.244)
    const left=clump(2,a,spread,.49+tilt,.18)
    const right=clump(1,fork,spread*.91,.61-tilt,.196)
    clump(0,side,.204,.742-tilt,.154)
    if(extra)clump(2,side+Math.PI,.226,.59,.145)
    function limb(t,end,scale){
      const start=[x+(tip[0]-x)*t,y+(tip[1]-y)*t,z+(tip[2]-z)*t]
      pole(land,m.post,start,end,h*scale,h*scale,trunk).castShadow=false
    }
    limb(0,tip,1)
    limb(.32,left,.61)
    limb(.44,right,.54)
  }
  for(let i=0;i<(fort?215:360);i++){
    const a=rand()*tau,r=(.49+rand()*.43)*outline(a)
    const x=Math.cos(a)*rx*r,z=Math.sin(a)*rz*r
    if(fort?Math.abs(x)<5.36&&Math.abs(z)<2.1:Math.abs(z)<1.83&&x>-.7)continue
    const h=.21+rand()*.47,y=top-.074+terrace(x,z)*.31
    if(i%33===0){shrub(x,z,h*1.24);continue}
    if(i%32===0){
      occlude(x,z,h*1.52,h*1.22,.64)
      mesh(land,pebble(6,.45),rock,x,y,z,h*.84,h*.56,h*.73).castShadow=false
      continue
    }
    const geo=cards[i%4]
    for(let j=0;j<2;j++){
      const o=mesh(land,geo,mat,x,y+h*.5,z,h*1.55,h,1)
      o.castShadow=false;o.rotation.y=a+1.45*j
    }
    if(i%8===0)for(let j=0;j<3;j++){
      const s=.022+rand()*.035
      mesh(land,bloom,paint(i%3?0xffbf38:0xf58c36),x+(rand()-.5)*.43,y+h*(.42+rand()*.23),
        z+rand()*.18,s,s*.88,s).castShadow=false
    }
  }
  for(const [x,z,h] of (fort?[[-5.7,-.68,1.77],[-5,-1.35,2.56],[5.59,-.36,2.4],[5.86,.32,1.56]]:
    [[-2,-3,2.42],[-1.25,-3.72,1.66],[2.3,-3.48,1.53],[-4,2,1.05]]))shrub(x,z,h,true)
  batch(land)
  land.userData.wind=clock
  return land
}

export function stacks(scene){
  const rand=random(527),columns=[]
  for(let i=0;i<28;i++){
    const a=i*.082-.42+rand()*.044,range=61+rand()*45
    const x=Math.sin(a)*range,z=-Math.cos(a)*range
    const gap=Math.min(Math.abs(a-.164),Math.abs(a-1.035))
    const h=(6+rand()**1.5*18)*(.36+.64*saturate(gap*9)),r=1.46+rand()*2.65
    const lean=rand()-.5
    columns.push(rings(24,14,(angle,j)=>{
      const t=1-j/14,dx=Math.cos(angle),dz=Math.sin(angle)
      const n=fbm(dx*1.62+t*1.44+i,dz*1.76+t*3.2,4)
      const cap=Math.sqrt(1-saturate((t-.82)/.18)**2)
      const radius=r*cap*(.58+(1-t)**2*1.46+.96*(n-.45)+.099*Math.sin(t*25+n))
      const warm=saturate(.51+dx*.4-dz*.32)
      const c=new T.Color(.065,.117,.181).lerp(new T.Color(.32,.246,.216),warm)
      c.multiplyScalar(.63+.52*n).lerp(new T.Color(.35,.4,.44),.71*(1-t)**3)
      return [x+radius*dx+t*h*lean*.25,seaY-1+h*(t+.076*(n-.55)*cap),z+radius*dz,t,0,c]
    }))
  }
  const backdrop=new T.Mesh(mergeGeometries(columns),new T.MeshBasicMaterial({vertexColors:true}))
  for(const geo of columns)geo.dispose()
  scene.add(backdrop)
  return backdrop
}
