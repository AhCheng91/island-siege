import {levels,chapters} from '../levels/levels.js'
import {accessible,ammoNames,canTrigger,current,qualities,unlocked} from '../game/rules.js'
import {icon,preview} from './illustrations.js'

const num=id=>String(id).padStart(2,'0')
const btn=(id,title,cls='',glyph)=>'<button data-action="'+id+'" class="'+cls+'">'+(glyph?icon(glyph):'')+title+'</button>'
const tool=(id,label,glyph)=>'<button aria-label="'+label+'" class="tool" data-action="'+id+'">'+icon(glyph)+'</button>'
const stars=n=>'<span class="stars">'+[1,2,3].map(i=>'<i class="'+(i<=n?'lit':'')+'">'+icon('star')+'</i>').join('')+'</span>'
const rule=word=>'<div class="rule"><b></b>'+word+'<b></b></div>'
const album=()=>btn('select','关卡图鉴','secondary','map')
export class UI {
  constructor(root,game) {
    this.root=root
    this.g=game
    root.addEventListener('click',e=>{
      const action=e.target.closest('button')?.dataset.action
      if(action)game.action(action)
    })
  }
  sound(){
    return tool('mute',this.g.save.muted?'开启声音':'静音',this.g.save.muted?'muted':'sound')
  }
  settings(){
    return '<div class="settings"><div class="modes">'+qualities.map(q=>btn(q.id,q.name,q.id===this.g.save.quality?'active':'')).join('')+'</div>'+this.sound()+'</div>'
  }
  draw(){
    const {screen,paused,round:r,isRecord,save}=this.g
    this.root.className=screen+(paused?' paused':'')
    let page=''
    if(screen==='title') page=`
      <div class="logo">${rule(icon('crown'))}<h1>海岛石堡</h1><div class="subtitle"><i></i>物理投石<i></i></div></div>
      <div class="dock">${btn('start','开始攻关','primary','play')}${album()}${this.settings()}</div>`
    if(screen==='select')page=this.gallery()
    if(screen==='play')page=paused?`
      <div class="panel"><h2>暂停攻城</h2>${rule(r.level.name)}<small class="tip">${r.level.subtitle}</small>
      ${btn('resume','继续','primary','play')}${btn('retry','重玩','secondary','retry')}${album()}${this.settings()}
      ${btn('title','返回标题','link')}</div>`:this.hud()
    if(screen==='result'){
      const won=r.phase==='won',last=r.level.id===12
      page=`<div class="panel resultbox">
        ${rule(r.level.chapter+' · '+num(r.level.id)+' '+r.level.name)}
        <h2>${won?'攻城成功':'弹药耗尽'}</h2>
        ${won?stars(r.stars):'<p>还剩 '+r.crowns+' 枚王冠，再试一次吧</p>'}
        <div class="tally"><div>破坏与连击<b>${r.base}</b></div><div>剩余弹药奖励<b>+${r.reward}</b></div>
        <strong>总分${isRecord?'<em>新纪录</em>':''}<b>${r.score}</b></strong></div>
        ${won?btn(last?'select':'next',last?'返回关卡':'下一关','primary','play')+btn('retry','重玩','secondary','retry'):btn('retry','重试','primary','retry')}
        ${won&&last?'':album()}</div>`
    }
    this.root.innerHTML=page
    if(screen==='select')for(const cell of this.root.querySelectorAll('[data-preview]')){
      cell.prepend(preview(levels[Number(cell.dataset.preview)-1]))
    }
    this.last=''
    this.update()
  }
  gallery(){
    const {save,chapter}=this.g
    const cards=levels.slice(chapter*6,chapter*6+6).map(l=>{
      const record=save.records[l.id-1],locked=!accessible(save,l.id)
      return `<button class="card ${locked?'locked':record?'complete':'open'}" data-action="go${l.id}" ${locked?'disabled':''}>
        <span class="view" data-preview="${l.id}"><span class="badge">${icon(chapter?'cliff':'bay')}${num(l.id)}</span>
        ${locked?'<i class="padlock">'+icon('lock')+'</i>':''}</span>
        <strong>${l.name}</strong><span class="meta">${stars(record?.stars??0)}<small>${record?record.score+' 分':'未通关'}</small></span>
      </button>`
    }).join('')
    return `<section class="book"><header>${tool('back','返回','back')}<h2>关卡图鉴</h2><span>已解锁 <b>${unlocked(save)}/12</b></span></header>
    <nav>${chapters.map((ch,i)=>btn('chapter'+i,ch,chapter===i?'chosen':'',i?'cliff':'bay')).join('')}</nav>
    <div class="cards">${cards}</div></section>`
  }
  hud() {
    const l=this.g.round.level
    return `<div class="hud">
      <div class="top"><div class="level"><small>${icon(l.id>6?'cliff':'bay')}${l.chapter} · ${num(l.id)}</small><b>${l.name}</b></div>
      <div class="stock"><span>${icon('crown')}<b id="crowns"></b></span><div id="ammunition"></div></div>
      <div class="score"><small>得分</small><b id="points"></b></div>
      ${this.sound()}${tool('pause','暂停','pause')}</div>
      <div class="fps"></div>
      <div class="bottom"><div class="info"><span id="ball"></span><div><b id="ammoLabel"></b><span id="hint"></span></div></div></div>
      <div class="gauge" hidden><div><i></i></div><b></b></div>${btn('cancel','取消','cancel')}
    </div>`
  }
  update(){
    const g=this.g
    if(g.screen!=='play'||g.paused)return
    const r=g.round
    const get=s=>this.root.querySelector(s)
    const key=[r.phase,r.ammo.triggered,r.remaining,r.crowns,g.aiming,g.save.muted].join(',')
    if(key!==this.last) {
      this.last=key
      const a=r.phase==='aim'?current(r.ammo):r.ammo.active
      get('#crowns').textContent='× '+r.crowns
      get('#ammunition').innerHTML=r.ammo.list.map((type,i)=>'<i class="'+(i<r.ammo.used?'used':i===r.ammo.used?'next':'')+'">'+icon(type)+'</i>').join('')
      get('#ball').innerHTML=icon(a)
      get('#ammoLabel').textContent=ammoNames[a]+' · 余 '+r.remaining+' 发'
      get('#hint').textContent=r.phase==='aim'?(g.aiming?'松手发射 · 回拖取消':'向下拖拽瞄准 · 松手发射'):
        canTrigger(r.ammo)?(a==='fire'?'再点一下屏幕引爆':'再点一下屏幕分裂'):r.phase==='flying'?'石弹飞行中':'等待碎块落定'
      get('.gauge').hidden=!g.aiming
      get('.cancel').hidden=!g.aiming
    }
    if(g.aiming){
      get('.gauge i').style.width=r.aim.power*100+'%'
      get('.gauge b').textContent=Math.round(r.aim.angle)+'° · '+Math.round(r.aim.power*100)+'%'
    }
    const score=Math.round(g.displayScore).toLocaleString('zh-CN')
    if(get('#points').textContent!==score)get('#points').textContent=score
    const fps=Math.round(g.fps)+' FPS'
    if(get('.fps').textContent!==fps)get('.fps').textContent=fps
  }
}
