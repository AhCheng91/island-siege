import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync,existsSync,readdirSync} from 'node:fs'
import {levels} from '../src/levels/levels.js'

const read=path=>readFileSync(path,'utf8')
const source=readdirSync('src',{recursive:true,withFileTypes:true}).filter(f=>f.isFile()).map(f=>read(f.parentPath+'/'+f.name)).join('\n')
test('源码与构建首页无远程地址',()=>{
  for(const path of ['index.html','dist/index.html'])if(existsSync(path))assert.doesNotMatch(read(path),/https?:\/\//i)
})
test('源文件不引用任何外部媒体资源',()=>{
  assert.doesNotMatch(source,/\.(?:png|jpg|jpeg|webp|mp3|wav|ogg|glb|gltf|woff2?|ttf)\b/i)
})
test('仅使用三项已有依赖和 ESM 脚本',()=>{
  const pkg=JSON.parse(read('package.json'))
  assert.equal(pkg.type,'module')
  for(const k of ['dev','build','preview','test'])assert.ok(pkg.scripts[k])
  assert.deepEqual(Object.keys({...pkg.dependencies,...pkg.devDependencies}).sort(),['cannon-es','three','vite'])
})
test('构建采用相对基路径',()=>assert.match(read('vite.config.js'),/base:\s*['"]\.\/['"]/))
test('图鉴取用关卡中文名称，画质和章节中文齐全',()=>{
  const ui=read('src/ui/ui.js')
  assert.ok(ui.includes('l.name')&&ui.includes('levels.slice'))
  for(const word of ['流畅','均衡','极致','海湾','断崖',...levels.map(l=>l.name)])assert.ok(source.includes(word))
})
test('纯逻辑层与浏览器、渲染、物理分离',()=>{
  for(const f of ['levels/levels','game/rules','game/trajectory'])assert.doesNotMatch(read('src/'+f+'.js'),/\b(window|document|three|cannon-es)\b/)
})
