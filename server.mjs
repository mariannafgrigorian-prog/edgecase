import http from 'node:http'
import {DatabaseSync} from 'node:sqlite'
import {readFileSync,existsSync} from 'node:fs'
import {fileURLToPath} from 'node:url'
import {analyze,makeFlow} from './ai.mjs'
process.chdir(fileURLToPath(new URL('.',import.meta.url)))
if(existsSync('.env'))process.loadEnvFile('.env')
const port=4781,host='127.0.0.1:'+port,db=new DatabaseSync('history.sqlite')
db.exec('CREATE TABLE IF NOT EXISTS reports(id INTEGER PRIMARY KEY AUTOINCREMENT,title TEXT, score INTEGER,stamp TEXT, data TEXT)')
let busy=false
http.createServer(async(req,res)=>{
 function send(obj,status=200,type='application/json'){res.writeHead(status,{'Content-Type':type+'; charset=utf-8','Cache-Control':'no-store','X-Frame-Options':'DENY','X-Content-Type-Options':'nosniff'});res.end(type==='application/json'?JSON.stringify(obj):obj)}
 if(req.headers.host!==host||req.headers.origin&&req.headers.origin!=='http://'+host)return send({},403)
 const path=req.url
 try{
 if(req.method==='GET'){
 if(path==='/'||path==='/demo')return send(readFileSync('index.html'),200,'text/html')
 if(path==='/demo/data')return send(JSON.parse(readFileSync('sample/demo.json','utf8')))
 if(path==='/list')return send({api:!!process.env.OPENAI_API_KEY,items:db.prepare('SELECT id,title,score,stamp FROM reports ORDER BY id DESC').all()})
 if(/^\/report\/\d+$/.test(path)){let row=db.prepare('SELECT data FROM reports WHERE id=?').get(Number(path.slice(8)));return row?send(JSON.parse(row.data)):send({error:'Отчёт не найден'},404)}
 }
 if(req.method!=='POST'||req.headers.origin!=='http://'+host||req.headers['content-type']!=='application/json')return send({},403)
 if(/^\/delete\/\d+$/.test(path)){db.prepare('DELETE FROM reports WHERE id=?').run(Number(path.slice(8)));return send({})}
 const mapId=path.match(/^[/]map[/]([0-9]+)$/)?.[1]
 if(!mapId&&path!=='/analyze')return send({},404)
 if(busy)return send({error:'Уже идёт проверка. Попробуйте позже.'},409)
 busy=true
 try{
 let chunks=[],size=0
 for await(const chunk of req){size+=chunk.length;if(size>24000000)return send({error:'Слишком большой запрос.'},413);chunks.push(chunk)}
 const x=JSON.parse(Buffer.concat(chunks).toString())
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
 try{data.flow=await makeFlow(data,x.key)}catch{ /* Сохраняем проверку, карта доступна для повторного запуска. */ }
 const id=db.prepare('INSERT INTO reports(title,score,stamp,data) VALUES(?,?,?,?)').run(data.title,data.score,new Date().toISOString(),JSON.stringify(data)).lastInsertRowid
 send({id})
 }finally{busy=false}
 }catch(e){send({error:/^[А-ЯЁ]/.test(e.message)?e.message:'Сбой соединения, хранилища или формата ответа. Повторите проверку.'},400)}
}).listen(port,'127.0.0.1',()=>console.log('EdgeCase http://'+host))
