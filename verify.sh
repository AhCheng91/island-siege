#!/bin/bash
set -euo pipefail
cd /data/home/island-siege
npm test
npm run build
test -s 海岛石堡.html
if grep -Eiq 'https?://' dist/index.html; then
  echo '首页含外部地址' >&2
  exit 1
fi
bytes=$(du -sb dist | cut -f1)
du -sh dist
du -sb dist
find dist -type f -printf '%s %p\n' | sort -n
test "$bytes" -le 2500000
node scripts/capture.mjs
node --input-type=module <<'NODE'
import {readFileSync} from 'node:fs'
import assert from 'node:assert/strict'
const files=['01-mobile-title','02-mobile-aiming','03-mobile-impact','04-mobile-level-select',
 '05-desktop-play','06-mobile-blast','07-desktop-level-select','08-mobile-result']
const report=JSON.parse(readFileSync('screenshots/report.json'))
assert.ok(!report.failure&&report.shots.length===files.length)
assert.ok(report.checks.length>=17)
for(const name of ['console','log','failed','exceptions','external'])assert.equal(report.counts[name],0)
for (const name of files) {
 const file=name+'.png',buf=readFileSync('screenshots/'+file)
 assert.equal(buf.subarray(0,8).toString('hex'),'89504e470d0a1a0a')
 assert.equal(buf.toString('ascii',12,16),'IHDR')
 const size=name.includes('mobile')?[780,1688]:[1280,720]
 assert.deepEqual([buf.readUInt32BE(16),buf.readUInt32BE(20)],size)
 const entry=report.shots.find(s=>s.file===file)
 assert.deepEqual([entry.width,entry.height],size)
 assert.ok(entry.triangles>0&&entry.drawCalls>0)
}
console.log('八张截图尺寸与浏览器报告验证通过')
NODE
