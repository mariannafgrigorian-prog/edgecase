import http from 'node:http'
import {randomBytes} from 'node:crypto'
import {join,dirname} from 'node:path'
import {mkdirSync,writeFileSync} from 'node:fs'
import {homedir} from 'node:os'
function connectionCode(){
 if(process.env.EDGECASE_TEST==='1')return randomBytes(16).toString('hex')
 const dir=join(homedir(),'.edgecase')
 mkdirSync(dir,{recursive:true,mode:0o700})
 const file=join(dir,'figma.key')
 if(!existsSync(file))writeFileSync(file,randomBytes(16).toString('hex'),{flag:'wx',mode:0o600})
 const key=readFileSync(file,'utf8').trim()
 if(!/^[a-f0-9]{32}$/.test(key))throw Error('Invalid EdgeCase key')
 return key
}
const pairing=connectionCode()
if(process.argv[2]&&existsSync(process.argv[2]))process.env.PATH=dirname(process.argv[2])+';'+process.env.PATH

import {DatabaseSync} from 'node:sqlite'
import {readFileSync,existsSync} from 'node:fs'
import {fileURLToPath} from 'node:url'
import {analyze,makeFlow,semantic} from './ai.mjs'
process.chdir(fileURLToPath(new URL('.',import.meta.url)))
if(existsSync('.env'))process.loadEnvFile('.env')
const port=process.env.EDGECASE_TEST==="1"?4796:4781,host='127.0.0.1:'+port,db=new DatabaseSync(process.env.EDGECASE_TEST==='1'?':memory:':'history.sqlite')
db.exec('CREATE TABLE IF NOT EXISTS reports(id INTEGER PRIMARY KEY AUTOINCREMENT,title TEXT, score INTEGER,stamp TEXT, data TEXT)')
let busy=false
http.createServer(async(req,res)=>{
 function send(obj,status=200,type='application/json'){res.writeHead(status,{'Content-Type':type+'; charset=utf-8','Cache-Control':'no-store','X-Frame-Options':'DENY','X-Content-Type-Options':'nosniff'});res.end(type==='application/json'?JSON.stringify(obj):obj)}
 const path=req.url
 if(req.headers.host!==host&&!(path==='/figma'&&req.headers.host==='localhost:'+port))return send({},403)
 const plugin=path==='/figma'
 if(plugin){
 res.setHeader('Access-Control-Allow-Origin','*')
 res.setHeader('Access-Control-Allow-Headers','Content-Type, X-EdgeCase')
 res.setHeader('Access-Control-Allow-Methods','POST, OPTIONS')
 if(req.method==='OPTIONS')return send({})
 if(req.method!=='POST'||req.headers['x-edgecase']!==pairing)return send({error:'Проверьте код подключения в окне сервера.'},403)
 }else if(req.headers.origin&&req.headers.origin!=='http://'+host)return send({},403)
 try{
 if(req.method==='GET'){
 if(path==='/connect')return send('<!doctype html><meta charset="utf-8"><title>EdgeCase</title><main style="max-width:480px;margin:12vh auto;font:18px system-ui"><h1>Подключить Figma</h1><p>Вставьте код один раз в плагин EdgeCase. Не передавайте его другим людям.</p><button style="padding:14px" onclick="copyKey(this)">Скопировать код</button><script>async function copyKey(b){const r=await fetch("/connect",{method:"POST",headers:{"Content-Type":"application/json"},body:"{}"});if(!r.ok)return;const k=await r.json();try{await navigator.clipboard.writeText(k);b.textContent="Скопировано · вернитесь в Figma"}catch{b.textContent=k}}</script></main>',200,'text/html; charset=utf-8')
 if(path==='/'||path==='/demo')return send(readFileSync('index.html'),200,'text/html')
 if(path==='/demo/data')return send(JSON.parse(readFileSync('sample/demo.json','utf8')))
 if(path==='/list')return send({api:!!process.env.OPENAI_API_KEY,items:db.prepare('SELECT id,title,score,stamp FROM reports ORDER BY id DESC').all()})
 if(/^\/report\/\d+$/.test(path)){let row=db.prepare('SELECT data FROM reports WHERE id=?').get(Number(path.slice(8)));return row?send(JSON.parse(row.data)):send({error:'Отчёт не найден'},404)}
 }
 if(req.method!=='POST'||(!plugin&&req.headers.origin!=='http://'+host)||req.headers['content-type']!=='application/json')return send({},403)
 if(path==='/connect')return send(pairing)
 if(/^\/delete\/\d+$/.test(path)){db.prepare('DELETE FROM reports WHERE id=?').run(Number(path.slice(8)));return send({})}
 const mapId=path.match(/^[/]map[/]([0-9]+)$/)?.[1]
 const diff=path.match(/^\/semantic\/(demo|report)\/(\d+)$/)
 if(!plugin&&!diff&&!mapId&&path!=='/analyze')return send({},404)
 if(busy)return send({error:'Уже идёт проверка. Попробуйте позже.'},409)
 busy=true
 try{
 let chunks=[],size=0
 for await(const chunk of req){size+=chunk.length;if(size>24000000)return send({error:'Слишком большой запрос.'},413);chunks.push(chunk)}
 const x=JSON.parse(Buffer.concat(chunks).toString())
 if(plugin){
 if(x.ping)return send({ready:true})
 if(x.key||x.pdf||!Array.isArray(x.names)||x.names.length!==x.images?.length||x.names.some(n=>typeof n!=='string'||n.length>200))return send({error:'Проверьте список фреймов.'},400)
 }
 if(diff){
 const record=diff[1]==='demo'?JSON.parse(readFileSync('sample/demo.json','utf8')).find(r=>r.id===+diff[2]):JSON.parse(db.prepare('SELECT data FROM reports WHERE id=?').get(+diff[2])?.data||'null')
 if(!record)return send({error:'Отчёт не найден'},404)
 return send(await semantic(record.rows,x.text,x.engine,x.key))
 }
 if(mapId){
 const record=db.prepare('SELECT data FROM reports WHERE id=?').get(Number(mapId))
 if(!record)return send({error:'Отчёт не найден'},404)
 const d=JSON.parse(record.data)
 if(!d.flow){
 d.flow=await makeFlow(d,x.key)
 db.prepare('UPDATE reports SET data=? WHERE id=?').run(JSON.stringify(d),Number(mapId))
 }
 return send(d.flow)
 }
 const result=await analyze(x)
 const data={...result,images:x.images,title:x.title.trim(),engine:x.engine}
 if(plugin)data.frameNames=x.names
 else try{data.flow=await makeFlow(data,x.key)}catch{ /* Сохраняем проверку, карта доступна для повторного запуска. */ }
 const id=db.prepare('INSERT INTO reports(title,score,stamp,data) VALUES(?,?,?,?)').run(data.title,data.score,new Date().toISOString(),JSON.stringify(data)).lastInsertRowid
 send(plugin?{id,score:data.score,rows:data.rows.map(({title,status,screen,missing})=>({title,status,screen,missing}))}:{id})
 }finally{busy=false}
 }catch(e){send({error:/^[А-ЯЁ]/.test(e.message)?e.message:'Сбой соединения, хранилища или формата ответа. Повторите проверку.'},400)}
}).listen(port,'127.0.0.1',()=>{console.log('EdgeCase http://'+host);console.log('Figma connection code:',pairing);console.log('Keep this window open.')})



