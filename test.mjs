import test from 'node:test'
import assert from 'node:assert/strict'
import {analyze,combine,validate} from './ai.mjs'
const x={title:'Перевод',text:'Показать сумму и комиссию',images:['data:image/png;base64,iVBORw0KGgoAAAA='],engine:'cli'}
const q={title:'Комиссия',quote:x.text},c={id:1,screen:1,found:['Сумма'],missing:['Комиссия'],advice:'Добавить комиссию'}
test('две стадии и покрытие',async()=>{
let calls=0
const result=await analyze(x,async(p,s,images)=>{assert.equal(images.length,calls++);return calls===1?{requirements:[q]}:{checks:[c],ideas:['Лимит']}})
assert.equal(result.score,50);assert.equal(calls,2)
assert.equal(combine([q],{checks:[{...c,missing:[]}],ideas:[]},1).score,100)
assert.equal(combine([q],{checks:[{...c,found:[],screen:0}],ideas:[]},1).score,0)
})
test('чужая цитата',()=>assert.rejects(analyze(x,async()=>({requirements:[{...q,quote:'Не из документа'}]}))))
test('несуществующий экран',()=>assert.throws(()=>combine([q],{checks:[{...c,screen:3}],ideas:[]},1)))
test('валидация',()=>{for(const o of [{text:''},{images:[]},{images:['bad']},{engine:'other'},{images:Array(11).fill(x.images[0])}])assert.throws(()=>validate({...x,...o}))})
test('API и повтор при 429',async t=>{
let n=0
t.mock.method(globalThis,'fetch',async(url,{body})=>{
const b=JSON.parse(body);assert.ok(b.text.format.strict)
if(!n++)return new Response('',{status:429})
return Response.json({output:[{content:[{type:'output_text',text:JSON.stringify(n===2?{requirements:[q]}:{checks:[c],ideas:[]})}]}]})
})
assert.equal((await analyze({...x,engine:'api',key:'test'})).score,50)
assert.equal(n,3)
})
import {readFileSync} from 'node:fs'
import {runInNewContext} from 'node:vm'
const html=readFileSync(new URL('./index.html',import.meta.url),'utf8')
const diff=runInNewContext('('+html.slice(html.indexOf('function compareRows'),html.indexOf('function compareLink'))+')')
test('сравнение по цитате независимо от порядка и названия',()=>{
 const a={quote:'Имя',status:0},b={quote:'Баланс',status:1}
 const pairs=diff([a,b],[{quote:' баланс ',status:0},{...a,status:2}])
 assert.equal(pairs[0].kind,'fixed');assert.equal(pairs[1].kind,'worse')
})
test('дубликаты и изменения ТЗ не засчитываются как исправления',()=>{
 const a={quote:'Баланс',status:1}
 assert.ok(diff([a,a],[{...a,status:0},{quote:'Итог',status:0}]).every(x=>x.kind==='unmatched'))
})
test('пример Линия: четыре исправления и два без изменений',()=>{
 const report=path=>JSON.parse(readFileSync(new URL('./sample/'+path+'visual-report.json',import.meta.url),'utf8'))
 const a=report(''),b=report('v2/'),pairs=diff(a.rows,b.rows)
 assert.equal(b.score-a.score,42)
 assert.equal(pairs.filter(p=>p.kind==='fixed').length,4)
 assert.equal(pairs.filter(p=>p.kind==='same').length,2)
})
import {normalizeFlow,flowNodes} from './ai.mjs'
const screens={images:['a','b'],rows:[{id:1,screen:1,quote:'Подтверждение платежа'},{id:2,screen:0,quote:'При задержке показать статус'},{id:3,screen:1,quote:'Сумма'}]}
test('карта сохраняет экраны без привязки и требования без макета',()=>{
 const nodes=flowNodes(screens)
 assert.deepEqual(nodes.map(n=>n.requirements),[[1,3],[],[2]])
})
test('дубли, вымышленные узлы и неподтверждённые цитаты',()=>{
 const edge={from:'s1',to:'s2',label:'Далее',quote:'Несуществующая цитата'}
 const f=normalizeFlow(screens,{nodes:[],edges:[edge,edge,{...edge,to:'s8'},{...edge,to:'r2',quote:screens.rows[1].quote}]})
 assert.equal(f.edges.length,2)
 assert.equal(f.edges[0].quote,'')
 assert.equal(f.edges[1].quote,screens.rows[1].quote)
})
test('разметка циклов и независимых экранов',()=>{
 const layout=runInNewContext('('+html.slice(html.indexOf('function layoutFlow'),html.indexOf('let graphZoom'))+')')
 const {pos}=layout(flowNodes(screens),[{from:'s1',to:'s2',label:'А'},{from:'s2',to:'s1',label:'Б'}])
 assert.equal(Object.keys(pos).length,3)
 assert.notEqual(pos.s1.x,pos.s2.x)
})
test('демо содержит две версии, карты и макеты без доступа к истории',()=>{
 const versions=JSON.parse(readFileSync(new URL('./sample/demo.json',import.meta.url),'utf8'))
 assert.deepEqual(versions.map(v=>[v.id,v.score,v.images.length,v.flow.nodes.length]),[[1,58,5,6],[2,100,6,6]])
 assert.equal(diff(...versions.map(v=>v.rows)).filter(p=>p.kind==='fixed').length,4)
 for(const v of versions)assert.ok(v.images.every(s=>s.startsWith('data:image/png;base64,')))
})
const spec=runInNewContext('('+html.slice(html.indexOf('function specChanges'),html.indexOf('function specKey('))+')')
const original=[{title:'FR-01. Сумма',quote:'Сумма',screen:2},{title:'FR-02. Чек',quote:'Чек',screen:4}]
test('Сверка сохраняет связь с экраном и различает три типа изменений',()=>{
 const result=spec(original,'FR-03. Статус\nFR-01. Сумма и комиссия')
 assert.deepEqual(Array.from(result,c=>c.kind),['Изменено','Нет в новой версии','Добавлено'])
 assert.equal(result[0].screen,2)
 assert.equal(result[2].screen,undefined)
})
test('Перестановка строк и пробелы не меняют результат',()=>assert.equal(spec(original,'FR-2. Чек\nFR-01.  Сумма').length,0))
test('Неоднозначные и неполные строки требуют исправления',()=>{
 for(const text of ['','FR-1. А\nFR-01. Б','FR-1. А\nпродолжение'])assert.throws(()=>spec(original,text))
})
test('Обе версии демо связывают новую комиссию и чек с макетами',()=>{
 for(const v of JSON.parse(readFileSync('sample/demo.json','utf8'))){
 const changes=spec(v.rows,v.exampleSpec)
 assert.deepEqual(Array.from(changes,c=>c.id),['4','6','7'])
 assert.ok(changes[0].screen&&changes[1].screen&&!changes[2].screen)
 }
})


import {semantic} from './ai.mjs'
const before=[{quote:'Показать сумму',screen:4}]
const match={old:1,kind:'same',quote:'Отобразить сумму',reason:'Перефразировка'}
const check=matches=>semantic(before,match.quote,'cli','',async()=>({matches}))
test('Смысловая сверка без номеров сохраняет экран',async()=>{
 const [result]=await check([match])
 assert.equal(result.screen,4)
 assert.equal(result.same,true)
})
test('Отбрасываем пропуски, дубли и выдуманные цитаты',async()=>{
 for(const matches of [[],[match,match],[{...match,quote:'Комиссия'}],[{...match,old:2}]])await assert.rejects(check(matches))
})
test('Добавленное требование не наследует прежний экран',async()=>{
 const result=await check([{...match,kind:'missing',quote:''},{...match,old:0,kind:'added'}])
 assert.equal(result[1].screen,0)
})
test('После перезапуска Figma код берётся из clientStorage',async()=>{
 const saved=new Map()
 const clientStorage={getAsync:k=>saved.get(k),setAsync:(k,v)=>saved.set(k,v),deleteAsync:k=>saved.delete(k)}
 const script=readFileSync('figma/code.js','utf8')
 for(const code of ['test-code','']){
 const ui={postMessage(){}},requests=[]
 const figma={clientStorage,ui,showUI(){},on(){},currentPage:{selection:[{id:'a',name:'A',type:'FRAME',width:10,height:10,exportAsync:async()=>[]} ]},base64Encode:()=>''}
 runInNewContext(script,{figma,__html__:'',fetch:async(url,options)=>{requests.push(options.headers['X-EdgeCase']);return {ok:true,json:async()=>({id:1})}}})
 await ui.onmessage({kind:'ready'})
 await ui.onmessage({kind:'run',ids:['a'],code})
 assert.deepEqual(requests,['test-code','test-code'])
 if(!code)await ui.onmessage({kind:'forget'})
 }
 assert.equal(saved.size,0)
})
