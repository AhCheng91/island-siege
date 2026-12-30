import * as T from 'three'
import {EffectComposer} from 'three/addons/postprocessing/EffectComposer.js'
import {RenderPass} from 'three/addons/postprocessing/RenderPass.js'
import {UnrealBloomPass} from 'three/addons/postprocessing/UnrealBloomPass.js'
import {OutputPass} from 'three/addons/postprocessing/OutputPass.js'

export function environment(renderer,sky){
  const dome=sky.clone()
  dome.scale.setScalar(.25)
  const temp=new T.Scene()
  temp.add(dome)
  const generator=new T.PMREMGenerator(renderer)
  try{
    return generator.fromScene(temp,.04)
  }finally{
    // 克隆的穹顶与可见天空共享材质和几何，只有过滤器的中间缓冲属于临时资源。
    temp.clear()
    generator.dispose()
  }
}

export class Post {
  constructor(renderer,scene,camera){
    this.renderer=renderer
    this.scene=scene
    this.camera=camera
    this.size=new T.Vector2()
  }
  resize(quality){
    if(!quality.post){
      if(this.composer){
        for(const pass of this.composer.passes)pass.dispose()
        this.composer.dispose()
        this.composer=this.bloom=null
      }
      return
    }
    const {x,y}=this.renderer.getDrawingBufferSize(this.size)
    if(!this.composer){
      const target=new T.WebGLRenderTarget(1,1,{type:T.HalfFloatType})
      const composer=this.composer=new EffectComposer(this.renderer,target)
      // 统一按实际像素分配，避免窗口和画质同时变化时重复乘 DPR。
      composer.setPixelRatio(1)
      const bloom=this.bloom=new UnrealBloomPass(new T.Vector2(64,64),quality.bloom,.48,1.06)
      // r188 合成器有三倍兼容增益，以偏暖的线性染色控制日晕。
      for(const tint of bloom.bloomTintColors)tint.set(.33,.297,.243)
      composer.addPass(new RenderPass(this.scene,this.camera))
      composer.addPass(bloom)
      composer.addPass(new OutputPass())
    }
    this.composer.setSize(x,y)
    this.bloom.strength=quality.bloom
    // 主场景保留全分辨率，提亮和模糊链以较低分辨率开始。
    const scale=quality.id==='balanced'?.54:.74
    this.bloom.setSize(Math.max(64,Math.round(x*scale)),Math.max(64,Math.round(y*scale)))
  }
  render(){
    this.renderer.info.reset()
    if(this.composer)this.composer.render()
    else this.renderer.render(this.scene,this.camera)
  }
}
