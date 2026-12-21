function inspect(frame,layers){
 const issues=[],texts=[],box=frame.absoluteBoundingBox
 const focus=hits.push(frame)-1
 const group=new Map()
 for(const item of layers){
  const n=item.node,b=n.absoluteBoundingBox
  if(!b||!item.value||!box)continue
  const index=hits.push(n)-1
  const title=n.characters.slice(0,80)
  function warn(text){issues.push({index,title,text,bottom:(b.y-box.y)/box.height>.9})}
  if(typeof n.fontSize==='number'&&n.fontSize<12)warn('Мелкий текст · '+Number(n.fontSize.toFixed(1))+' px')
  for(let p=n.parent;p&&p.type!=='PAGE';p=p.parent){
   const r=p.absoluteBoundingBox
   if(r&&p.clipsContent&&!p.rotation){
    const cut=Math.max(r.x-b.x,r.y-b.y,b.x+b.width-r.x-r.width,b.y+b.height-r.y-r.height)
    if(cut>1){warn('Выход за обрезающий фрейм «'+p.name+'» на '+Math.ceil(cut)+' px');break}
   }
   if(p===frame)break
  }
  const siblings=group.get(n.parent)||[]
  for(const other of siblings){
   const o=other.b
   const w=Math.min(b.x+b.width,o.x+o.width)-Math.max(b.x,o.x)
   const h=Math.min(b.y+b.height,o.y+o.height)-Math.max(b.y,o.y)
   if(w>2&&h>2&&w*h>.15*Math.min(b.width*b.height,o.width*o.height)){
    warn('Пересечение с «'+other.title+'» · '+Math.round(w)+' × '+Math.round(h)+' px');break
   }
  }
  siblings.push({b,title});group.set(n.parent,siblings)
  const fill=Array.isArray(n.fills)&&n.fills.filter(f=>f.visible!==false)
  if(fill&&fill.length===1&&fill[0].type==='SOLID'&&!n.rotation&&!frame.rotation&&typeof n.fontSize==='number'){
   const f=fill[0]
   texts.push({title,index,color:f.color,alpha:(f.opacity===undefined?1:f.opacity)*n.opacity,size:n.fontSize,x:(b.x-box.x)/box.width,y:(b.y-box.y)/box.height,w:b.width/box.width,h:b.height/box.height})
  }
 }
 return {issues,texts,width:Math.round(frame.width),name:frame.name,index:focus}
}
async function renderFrames(frames,layers,rows,candidates,job){
 const visuals=frames.map((f,i)=>inspect(f,layers[i]))
 for(let i=0;i<frames.length;i++){
  if(job!==generation)return
  const f=frames[i]
  send({kind:'progress',text:'Рендерим экран '+(i+1)+' из '+frames.length})
  try{
   const bytes=await f.exportAsync({format:'PNG',contentsOnly:true,useAbsoluteBounds:true,constraint:{type:'SCALE',value:Math.min(2,1400/Math.max(f.width,f.height))}})
   if(job!==generation)return
   visuals[i].png=figma.base64Encode(bytes)
  }catch(e){visuals[i].error=true}
 }
 if(job===generation)send({kind:'result',rows,candidates,visuals})
}

