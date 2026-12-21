import test from 'node:test'
import {spawn} from 'node:child_process'
import {readFileSync} from 'node:fs'
import assert from 'node:assert/strict'
test('Figma localhost',async()=>{
 const origin=JSON.parse(readFileSync('figma/manifest.json')).networkAccess.devAllowedDomains[0]
 assert.equal(origin,'http://localhost:4781')
 assert.ok(readFileSync('figma/code.js','utf8').includes(origin+'/figma'))
 const child=spawn(process.execPath,['server.mjs'],{env:{...process.env,EDGECASE_TEST:'1'},windowsHide:true})
 try{
 let out=''
 child.stdout.on('data',s=>out+=s)
 for(let i=0;i<60&&!out.includes('4796');i++)await new Promise(r=>setTimeout(r,50))
 const url=origin.replace('4781','4796')
 const ping=code=>fetch(url+'/figma',{method:'POST',headers:{'Content-Type':'application/json','X-EdgeCase':code,Origin:'null'},body:'{"ping":true}'})
 assert.equal((await ping('bad')).status,403)
 assert.equal((await ping(out.match(/code: (\w+)/)[1])).status,200)
 assert.equal((await fetch(url+'/list')).status,403)
 }finally{child.kill()}
})
