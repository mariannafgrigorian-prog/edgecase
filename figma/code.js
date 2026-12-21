console.log('[EdgeCase] 1/3 code.js loaded')
try {
 figma.showUI(__html__,{width:390,height:610,themeColors:true})
 console.log('[EdgeCase] 2/3 showUI called')
} catch(err) {
 console.error('[EdgeCase] showUI failed',String(err))
 throw err
}
const base='http://127.0.0.1:4781'
let running=false,previous=[],report=0
const send=m=>figma.ui.postMessage(m)
function selection(){
 const nodes=figma.currentPage.selection
 if(!nodes.length||nodes.length>10||nodes.some(n=>!['FRAME','COMPONENT','INSTANCE'].includes(n.type)))return []
 return nodes.slice().sort((a,b)=>a.absoluteTransform[1][2]-b.absoluteTransform[1][2]||a.absoluteTransform[0][2]-b.absoluteTransform[0][2])
}
function refresh(){
 const nodes=selection()
 send({kind:'selection',names:nodes.map(n=>n.name),ids:nodes.map(n=>n.id),page:figma.currentPage.name})
}
figma.on('selectionchange',refresh)
figma.on('currentpagechange',refresh)
async function post(code,body){
 let response
 try{response=await fetch('http://localhost:4781/figma',{method:'POST',headers:{'Content-Type':'application/json','X-EdgeCase':code},body:JSON.stringify(body)})}
 catch(e){throw Error('Нет связи с EdgeCase. Запустите start.cmd. Если связь прервалась, проверьте историю перед повтором.')}
 const result=await response.json()
 if(response.status===403)send({kind:'paired',ok:false})
 if(!response.ok)throw Error(response.status===403?'Скопируйте код заново через «Получить код».':result.error||'Ошибка сервера')
 return result
}
figma.ui.onmessage=async m=>{
 if(m.kind==='ready'){
  refresh()
  try{send({kind:'paired',ok:!!(await figma.clientStorage.getAsync('edgecase.key'))})}catch(e){send({kind:'paired',ok:false})}
  return
 }
 if(m.kind==='connect')return figma.openExternal(base+'/connect')
 if(m.kind==='forget'){
  await figma.clientStorage.deleteAsync('edgecase.key')
  return send({kind:'paired',ok:false})
 }
 if(m.kind==='open'&&report)return figma.openExternal(base+'/#r'+report)
 if(m.kind==='focus'){
  const n=previous[m.index]
  if(!n||n.removed)return figma.notify('Фрейм больше недоступен')
  let p=n.parent
  while(p&&p.type!=='PAGE')p=p.parent
  if(!p||p.id!==figma.currentPage.id)return figma.notify('Вернитесь на исходную страницу')
  figma.viewport.scrollAndZoomIntoView([n])
  return
 }
 if(running||m.kind!=='run')return
 running=true
 try{
  const nodes=selection()
  if(!nodes.length||JSON.stringify(nodes.map(n=>n.id))!==JSON.stringify(m.ids))throw Error('Выделение изменилось. Проверьте список.')
  send({kind:'progress',text:'Подключаемся к EdgeCase…'})
  const code=m.code||await figma.clientStorage.getAsync('edgecase.key')
  if(!code)throw Error('Получите код подключения.')
  await post(code,{ping:true})
  if(m.code&&figma.clientStorage){
   await figma.clientStorage.setAsync('edgecase.key',code)
   send({kind:'paired',ok:true})
  }
  const images=[],names=[]
  let bytes=0
  for(const n of nodes){
   send({kind:'progress',text:'Экспортируем '+(images.length+1)+' из '+nodes.length})
   const png=await n.exportAsync({format:'PNG',constraint:{type:'SCALE',value:Math.min(2,2048/Math.max(n.width,n.height))},contentsOnly:true})
   bytes+=png.length
   if(bytes>17000000)throw Error('Макеты занимают больше 17 МБ. Выберите меньше экранов.')
   images.push('data:image/png;base64,'+figma.base64Encode(png))
   names.push(n.name.slice(0,200))
  }
  send({kind:'progress',text:'ИИ сверяет макеты с ТЗ. Оставьте плагин открытым.'})
  const result=await post(code,{images,names,title:m.title,text:m.text,engine:m.engine})
  previous=nodes
  report=result.id
  send({kind:'result',result,names})
 }catch(e){send({kind:'error',text:e.message})}
 finally{running=false;refresh()}
}



