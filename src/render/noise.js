// 同一种子在材质、地貌和固定步长粒子中均可重放。
export function random(seed=812) {
  return ()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296}
}
const rand=random(853)
const grid=Float32Array.from({length:65536},rand)
export const saturate=x=>Math.min(1,Math.max(0,x))
export const smooth=x=>x*x*(3-2*x)
export const mix=(a,b,t)=>a+(b-a)*t

// 周期须是 2 的幂。周期边界两侧共享插值端点和导数。
export function noise(x,y,period=256) {
  const a=Math.floor(x),b=Math.floor(y),mask=period-1
  const u=smooth(x-a),v=smooth(y-b)
  const l=a&mask,r=a+1&mask,t=(b&mask)<<8,s=(b+1&mask)<<8
  return mix(mix(grid[t+l],grid[t+r],u),mix(grid[s+l],grid[s+r],u),v)
}
export function fbm(x,y,octaves=5,period=256){
  let value=0,amplitude=.5
  for(let i=0;i<octaves;i++){
    value+=amplitude*noise(x,y,period)
    x=x*2+23;y=y*2+15
    period=Math.min(256,period*2)
    amplitude*=.5
  }
  return value/(1-amplitude*2)
}

// 纹理第 0 行对应 v=0，切线空间 Y 正向与贴图行号同向。
export function sobel(heights,n,strength=1) {
  const out=new Uint8Array(n*n*4),mask=n-1,h=heights
  for(let y=0;y<n;y++)for(let x=0;x<n;x++){
    const l=x-1&mask,r=x+1&mask,u=(y+1&mask)*n,d=(y-1&mask)*n,c=y*n
    const tl=h[u+l],tr=h[u+r],bl=h[d+l],br=h[d+r]
    const dx=strength*(tl+bl-tr-br+2*(h[c+l]-h[c+r]))
    const dy=strength*(bl+br-tl-tr+2*(h[d+x]-h[u+x]))
    const scale=127/Math.sqrt(1+dx*dx+dy*dy),i=(c+x)*4
    out[i]=128+dx*scale;out[i+1]=128+dy*scale
    out[i+2]=128+scale;out[i+3]=255
  }
  return out
}
