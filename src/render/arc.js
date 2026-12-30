import * as T from 'three'
import {pathToTarget} from '../game/trajectory.js'

// 用一组面向相机的四边形同时画白芯、轮廓与光晕，远近都保持可读。
export function makeArc(scene) {
  const geometry=new T.InstancedBufferGeometry().copy(new T.PlaneGeometry(1,1))
  const path=new T.InstancedBufferAttribute(new Float32Array(36*4),4)
  geometry.setAttribute('node',path)
  const material=new T.ShaderMaterial({
    transparent:true,depthWrite:false,
    vertexShader:`
      attribute vec4 node;
      varying vec2 point;
      varying float stage;
      void main(){
        vec4 center=modelViewMatrix*vec4(node.xyz,1.);
        stage=node.w;
        float width=clamp(-center.z*.026,.435,.615);
        center.xy+=position.xy*width*(1.-.22*stage);
        point=uv*2.-1.;
        gl_Position=projectionMatrix*center;
      }`,
    fragmentShader:`
      varying vec2 point;
      varying float stage;
      void main(){
        float d=length(point);
        float glow=.83*exp(-4.2*d*d)*(1.-smoothstep(.67,1.,d));
        float core=1.-smoothstep(.232,.41,d);
        float edge=1.-smoothstep(.371,.589,d);
        vec3 col=mix(vec3(1.95,.94,.21),vec3(1.,.39,.026),edge);
        col=mix(col,vec3(2.1,1.57,.81),core);
        gl_FragColor=vec4(col,max(edge,glow)*(1.-stage*.23));
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`
  })
  const obj=new T.Mesh(geometry,material)
  obj.renderOrder=4
  obj.frustumCulled=false
  scene.add(obj)
  return (r,visible)=>{
    obj.visible=visible
    if(!visible)return
    const pieces=[...r.sim.things].filter(o=>o.data).map(o=>({...o.data,...o.body.position}))
    const points=pathToTarget(r.level.launcher,r.aim,pieces)
    geometry.instanceCount=points.length
    points.forEach((p,i)=>path.setXYZW(i,p.x,p.y,p.z,i/points.length))
    path.needsUpdate=true
  }
}
