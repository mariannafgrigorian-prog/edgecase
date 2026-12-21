figma.showUI(__html__,{width:410,height:600,themeColors:true})
const send=m=>figma.ui.postMessage(m)
const selected=()=>figma.currentPage.selection.filter(n=>['FRAME','COMPONENT','INSTANCE'].includes(n.type))
function refresh(){send({kind:'selection',names:selected().map(n=>n.name)})}
figma.on('selectionchange',refresh)
figma.on('currentpagechange',refresh)
const norm=s=>s.toLowerCase().replace(/ё/g,'е').replace(/\s+/g,' ').trim()
let hits=[]
figma.ui.onmessage=m=>{
 if(m.kind==='ready')return refresh()
 if(m.kind==='focus'){
  const node=hits[m.index]
  if(!node||node.removed)return figma.notify('Повторите проверку')
  figma.viewport.scrollAndZoomIntoView([node])
  return
 }
 if(m.kind!=='check')return
 const frames=selected()
 const phrases=m.text.split(/\r?\n/).map(s=>s.trim()).filter(Boolean)
 if(!frames.length||frames.length>10||!phrases.length||phrases.length>30)return send({kind:'error',text:'Выберите 1–10 фреймов и введите 1–30 строк.'})
 try{
 const layers=frames.map(frame=>frame.findAllWithCriteria({types:['TEXT']}).filter(n=>{
  for(let p=n;p&&p.type!=='PAGE';p=p.parent)if(!p.visible||p.opacity===0)return false
  return true
 }).map(n=>({node:n,value:norm(n.characters)})))
 hits=[]
 
 const candidates=[]
 for(let i=0;i<layers.length;i++){
 for(const item of layers[i]){
 if(!item.value||item.value.length>240)continue
 if(candidates.length>=350)throw Error('limit')
 candidates.push({text:item.node.characters,name:frames[i].name,index:hits.push(item.node)-1})
 }}
 const rows=phrases.map(phrase=>{
  const matches=[]
  layers.forEach((list,i)=>{
   const hit=list.find(t=>t.value===norm(phrase))
   if(hit)matches.push({name:frames[i].name,index:hits.push(hit.node)-1})
  })
  return {phrase,matches}
 })
 send({kind:'result',rows,candidates})
 }catch(e){send({kind:'error',text:e.message==='limit'?'Больше 350 слоёв. Выберите меньше фреймов.':'Не удалось прочитать слои. Выберите фреймы заново.'})}
}
