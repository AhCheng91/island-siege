// u 沿城墙横轴，v 沿其纵深；高度以基座为零点。所有单位均为米。
export const chapters = ['海湾', '断崖']
export const launcher = { x: -11.65, y: 4.45, z: 0 }
export const seaY = -4
export const fortYaw = -.92
export const materials = ['stone', 'wood', 'glass', 'keg', 'crown']
export const ammoTypes = ['boulder', 'scatter', 'fire']
export const bounds = { x: [3, 18], y: [0, 12], z: [-6, 6] }
const S = 'stone', W = 'wood', G = 'glass', K = 'keg', C = 'crown'
const B = 'boulder', F = 'fire', A = 'scatter'

function piece(type, u, bottom, w, h, d, v = 0) {
  return { type, u, bottom, w, h, d, v }
}
const beam = (u, y, w, type = W) => piece(type,u,y,w,.5,2.2)
const crown = (u,y) => piece(C,u,y,1.6,1.35,1.45)
const keg = (u,y=0) => piece(K,u,y,1.14,1.55,1.14)
const windowPane = (u,y,h=2.5,w=1.4) => piece(G,u,y,w,h,.44,.54)
const crate = (u,y=0) => piece(W,u,y,1.45,1.45,1.45)
function pier(u,y,type,h=2.5) {
  return type===S ? [piece(S,u,y,.85,h/2,1.8),piece(S,u,y+h/2,.85,h/2,1.8)]
    : [piece(type,u,y,.66,h,1.68)]
}
function span(u,y,w,left,right,cap=W,h=2.5) {
  return [...pier(u-w/2+.5,y,left,h), ...pier(u+w/2-.5,y,right,h), beam(u,y+h,w,cap)]
}
function teeth(u,y,w=3) {
  return [-1,0,1].map(i=>piece(S,u+i*(w/2-.37),y,.66,.66,1.64))
}
function tower(u,y,w,base,top,fill,roof=S) {
  return [...span(u,y,w,base,base,top), ...fill, ...span(u,y+3,w-.26,W,W,roof),
    windowPane(u,y+3,2.5,w-2.25),crown(u,y+6)]
}
function level(id,name,subtitle,ammo,stars,parts) {
  const center = id < 7 ? 9.2 : 10.35
  const c=Math.cos(fortYaw), s=Math.sin(fortYaw)
  const blocks = parts.map(({type,u,v,bottom,w,h,d},i)=>({
    id:i, type, u, v, w, h, d, yaw:fortYaw,
    x:center+u*c+v*s, z:-u*s+v*c, y:bottom+h/2,
    ...(type===C ? {clearBelowY:bottom-1} : {})
  }))
  return {id,name,subtitle,chapter:chapters[id<=6?0:1],ammo,shots:ammo.length,stars,center,
    blocks,launcher,crowns:blocks.filter(b=>b.type===C).length}
}

export const levels = [
  level(1,'潮汐哨站','晚潮初涨，瞄准塔下的红桶。',[B,B,A],[1000,2500,6050],[
    ...span(0,0,4.4,S,S,S), keg(0),
    ...span(0,3,4,W,W,S),windowPane(0,3,2.5,2.05),crown(0,6),
    ...span(-3.5,0,2.6,W,S),windowPane(-3.5,0,2.5,.68),...teeth(-3.5,3,2.6),
    ...span(3.75,0,3.1,W,S,S),keg(3.7),...teeth(3.75,3,2.8)
  ]),
  level(2,'风帆栈桥','木栈桥上，风穿过两道门。',[B,A,B],[1000,2350,4300],[
    ...span(-2.25,0,4.5,S,W),windowPane(-2.25,0,2.5,2.45),
    ...span(2.25,0,4.5,W,S),crate(2.25),
    ...span(-.6,3,5,W,W),keg(-.6,3),crown(-.6,6),...teeth(3.3,3,2.3)
  ]),
  level(3,'琉璃双塔','飞行中点按散石，分袭两翼。',[A,B,B,B],[2000,3600,6000],[
    ...tower(-3.02,0,3.7,G,W,[keg(-3.02)]),
    ...span(3.02,0,3.7,S,G,S), windowPane(3.02,0),crown(3.02,3)
  ]),
  level(4,'赤焰港口','火药堆在拱门下，一点就着。',[B,F,B],[2000,4550,8200],[
    ...tower(-3.25,0,3.35,W,S,[keg(-3.25)]), ...tower(3.25,0,3.35,S,W,[keg(3.25)]),
    keg(0), ...span(0,0,3,S,S,W),...teeth(0,3)
  ]),
  level(5,'落日长廊','西侧铜冠，藏在石梁下。',[F,A,B],[2000,3650,6350],[
    ...span(0,0,9,S,S,S), ...pier(0,0,W),keg(-1.7),windowPane(2,0,2.5,2.4),
    ...span(-2.25,3,4.5,G,W,S),crown(-2.25,3),...teeth(-2.25,6,4),
    ...span(2.25,3,4.5,W,S,W),keg(2.25,3),crown(2.25,6)
  ]),
  level(6,'海湾要塞','越过城垛，点燃上层火药。',[A,F,B,B],[2000,4650,8750],[
    ...span(-3,0,3.5,S,S,S),keg(-3),crown(-3,3),
    ...span(3,0,3.5,S,S,S),windowPane(3,0),
    ...span(0,0,2.5,W,W),windowPane(0,0,2.5,.6),
    ...span(.65,3,5,S,W,S),keg(.5,3),
    ...span(.65,6,3.5,G,G),crown(.65,9),piece(S,4,3,.96,.68,1.6)
  ]),
  level(7,'断崖前哨','石墙高耸，双翼迎风。',[B,A,F,B],[2000,4750,7200],[
    ...tower(-2.85,0,3.8,S,S,[windowPane(-2.85,0)]),
    ...tower(2.85,0,3.8,S,S,[crate(2.85)]),
    ...pier(0,0,W),beam(0,2.5,1.9,S),crate(0,3)
  ]),
  level(8,'回声石门','厚重的石门在风中低鸣。',[A,B,F,B],[2000,5000,8200],[
    ...span(0,0,9.5,S,S,S), ...pier(-1.6,0,S),...pier(1.6,0,S),keg(0),
    windowPane(-3,0,2.5,1.6),windowPane(3,0,2.5,1.6),
    ...span(0,3,5.8,S,S,W),crown(-3.8,3),crate(1,3),crate(-1,3),
    ...span(0,6,4.3,W,G,S),crown(0,6),...teeth(0,9,4)
  ]),
  level(9,'风暴列岛','三座孤塔，一阵疾风。',[A,A,B,F],[3000,4800,6850],[
    ...span(-3.5,0,3,S,S,S),keg(-3.5),crown(-3.5,3),
    ...span(3.5,0,3,W,S,S),windowPane(3.5,0,2.5,1),crown(3.5,3),
    ...tower(0,0,4,W,S,[crate(0)])
  ]),
  level(10,'雾海灯楼','层层石梁，拱卫高处的王冠。',[B,F,A,B],[2000,5300,8200],[
    ...span(-2.5,0,4.6,S,S,S),windowPane(-2.5,0,2.5,2.6),
    ...span(2.5,0,4.6,S,S,S),crate(2.5),
    ...span(-2.5,3,4.6,S,G,S),keg(-2.5,3),...span(2.5,3,4.6,W,S,W),crown(2.5,3),
    ...span(-1,6,4.2,S,W,S),windowPane(-1,6),crown(-1,9),...teeth(3,6)
  ]),
  level(11,'赤岩王座','红岩之上，王冠分列三层。',[B,A,F,B],[3000,6000,9700],[
    ...span(-3.25,0,3.4,S,S,S),windowPane(-3.25,0),crown(-3.25,3),
    ...span(.2,0,3.5,W,S,S),crate(.2),...span(3.6,0,3.3,S,W,S),keg(3.6),
    ...span(2,3,6.4,S,S,S),...pier(1.55,3,W),crown(3.4,6),windowPane(.44,3,2.5,1.32),
    ...span(.4,6,3.2,W,G,S),keg(.4,6),crown(.4,9)
  ]),
  level(12,'天涯石堡','最后一道城墙，守着落日余晖。',[A,B,F,A,B],[3000,7900,12800],[
    ...span(-3.4,0,3.5,S,S,S),keg(-3.4),...span(3.4,0,3.5,S,S,S),windowPane(3.4,0,2.5,1.3),
    ...span(0,0,3.3,S,S,S),windowPane(0,0,2.5,1.3),
    ...span(-3.4,3,3.5,W,S,S),crown(-3.4,3),...teeth(-3.4,6),
    ...span(3.4,3,3.5,S,W,S),crown(3.4,3),...teeth(3.4,6),
    ...span(0,3,3.3,W,W,S),keg(0,3),...span(0,6,3.3,S,S,W),windowPane(0,6,2.5,1.3),crown(0,9)
  ])
]

export function validateLevel(l) {
  if (!Number.isInteger(l.id) || !l.ammo.length || l.shots!==l.ammo.length ||
      l.ammo.some(a=>!ammoTypes.includes(a)) || !l.crowns || l.crowns!==l.blocks.filter(b=>b.type===C).length ||
      l.stars.length!==3 || !l.stars.every((n,i)=>Number.isFinite(n)&&n>(l.stars[i-1]??0))) return false
  return l.blocks.every(b=> materials.includes(b.type) && Number.isFinite(b.yaw) &&
    [b.w,b.h,b.d].every(n=>Number.isFinite(n)&&n>0) &&
    Object.entries(bounds).every(([k,[lo,hi]])=>b[k]>=lo && b[k]<=hi) &&
    (b.type!==C || (b.clearBelowY<b.y && b.clearBelowY>0)))
}
