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
