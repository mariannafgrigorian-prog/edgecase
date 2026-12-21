function important(s){return /\d|₽|%|купить|комисси|оплатить|адрес|перевести|отправить|продолжить/i.test(s)}
function classifyIssue(q,art){
 if(!art||important(q.title))return 'main'
 const s=q.title.toLowerCase()
 if(/(.)\1{5}|(\S{2,})(?:\s+\2){2}|^(.{5,}?)\s+\3/.test(s)||/^(Выход за|Пересечение)/.test(q.text))return 'decor'
 return q.bottom&&/^Мелкий/.test(q.text)?'note':'main'
}
function hierarchy(frames){
 const refs=new Map()
 for(const v of frames){
 const sizes=v.texts.map(t=>t.size).sort((a,b)=>a-b)
 if(sizes.length<3)continue
 const median=sizes[Math.floor(sizes.length/2)]
 for(const t of v.texts){
 const key=t.title.toLowerCase().replace(/\s+/g,' ').trim()
 if(!important(key))continue
 const ratio=t.size/median
 if(v===frames[0])refs.set(key,ratio)
 else if(refs.get(key)>=1.2&&ratio<refs.get(key)*.6&&ratio<=1)
 v.issues.push({title:t.title,index:t.index,text:'Проверьте акцент · текст стал заметно мельче относительно других надписей по сравнению с '+frames[0].width+' px'})
 }
 }
}
let ocrPromise
async function makeOCR(){
 const t=await TesseractCore()
 const raw=Uint8Array.from(atob('LANG_DATA'),c=>c.charCodeAt(0))
 const stream=new Blob([raw]).stream().pipeThrough(new DecompressionStream('gzip'))
 t.FS.writeFile('/rus.traineddata',new Uint8Array(await new Response(stream).arrayBuffer()))
 const api=new t.TessBaseAPI()
 if(api.Init('/','rus',1)!==0)throw Error('OCR init')
 api.SetVariable('tessedit_pageseg_mode','11')
 return bytes=>{
  const ptr=t._malloc(bytes.length),addr=t._malloc(4)
  t.HEAPU8.set(bytes,ptr)
  const pix=t._pixReadMem(ptr,bytes.length)
  t._free(ptr)
  t.HEAPU32[addr>>2]=pix
  try{
   if(!pix)throw Error('PNG')
   api.SetImage(t.wrapPointer(pix,t.Pix))
   return api.GetUTF8Text()
  }finally{api.Clear();t._pixDestroy(addr);t._free(addr)}
 }
}
function contrast(v,pixels,W,H){
 const luminance=c=>c.reduce((s,a,j)=>s+[.2126,.7152,.0722][j]*(a<=.04045?a/12.92:((a+.055)/1.055)**2.4),0)
 for(const t of v.texts){
 const samples=[]
 for(let i=0;i<12;i++)for(const y of [Math.floor(t.y*H)-2,Math.ceil((t.y+t.h)*H)+1]){
  const x=Math.floor((t.x+t.w*(i+.5)/12)*W)
  const p=4*(x+y*W)
  if(x>=0&&x<W&&y>=0&&y<H&&pixels[p+3]===255)samples.push([pixels[p]/255,pixels[p+1]/255,pixels[p+2]/255])
 }
 if(samples.length<12)continue
 const bg=samples[0]
 if(samples.some(s=>s.some((a,j)=>Math.abs(a-bg[j])>.035)))continue
 const fg=[t.color.r,t.color.g,t.color.b].map((a,j)=>a*t.alpha+bg[j]*(1-t.alpha))
 const a=luminance(bg),b=luminance(fg),ratio=(Math.max(a,b)+.05)/(Math.min(a,b)+.05)
 if(ratio<(t.size>=24?3:4.5))v.issues.push({title:t.title,index:t.index,text:'Проверьте контраст · ≈ '+ratio.toFixed(2)+':1 по фону вокруг текста'})
 }
}
async function visuals(m,task,root){
 const progress=add(root,'p','Анализируем макеты…')
 const art=el('mode').value==='art'
 const block=add(root,'details','')
 block.open=!m.rows.length
 const summary=add(block,'summary','Визуальная проверка')
 let total=0
 if(comparing())hierarchy(m.visuals)
 
 for(const [frame,v] of m.visuals.entries()){const seen=new Set(m.candidates.filter(c=>c.frame===frame).map(c=>c.text.toLowerCase().trim()))
 if(task!==current)return
 progress.textContent='Анализируем · '+v.name
 const card=add(block,'article','')
 const heading=add(card,'b',v.name)
 if(v.png){
 try{
 const img=add(card,'img','')
 img.alt=v.name
 img.src='data:image/png;base64,'+v.png
 await img.decode()
 const canvas=document.createElement('canvas')
 canvas.width=img.naturalWidth;canvas.height=img.naturalHeight
 const ctx=canvas.getContext('2d')
 ctx.drawImage(img,0,0)
 contrast(v,ctx.getImageData(0,0,canvas.width,canvas.height).data,canvas.width,canvas.height)
 canvas.width=0
 if(m.rows.length&&el('ocr').checked){
 const recognize=await (ocrPromise||(ocrPromise=makeOCR()))
 const lines=recognize(Uint8Array.from(atob(v.png),c=>c.charCodeAt(0))).split(/\n/).map(s=>s.trim()).filter(s=>s.length>=3&&s.length<=150)
 const details=add(card,'details','')
 add(details,'summary','Распознано строк · '+lines.length)
 add(details,'p',lines.join(' · '))
 for(const line of lines){
 const key=line.toLowerCase()
 if(seen.has(key)||m.candidates.length>=450)continue
 seen.add(key)
 m.candidates.push({frame,ocr:true,name:v.name+' · OCR',index:v.index,text:line})
 }
 }
 }catch(err){add(card,'p','Часть анализа изображения недоступна. '+err.message)}
 }else add(card,'p','Не удалось экспортировать экран.')

 for(const [kind,label] of [['main','Замечания'],['note','Мелкие подписи внизу'],['decor','Возможный декор и пересечения']]){
 const group=v.issues.filter(q=>classifyIssue(q,art)===kind).sort((a,b)=>Number(important(b.title))-Number(important(a.title)))
 let parent=card
 if(kind==='main'){
 total+=group.length
 heading.textContent=v.name+' · замечания · '+group.length
 }else{
 if(!group.length)continue
 parent=add(card,'details','')
 add(parent,'summary',label+' · '+group.length)
 }
 for(const q of group){
 add(parent,'p',q.text)
 add(parent,'button','Показать · '+q.title).onclick=()=>send({kind:'focus',index:q.index})
 }
 }
 }
 progress.remove()
 summary.textContent='Визуальная проверка · замечания · '+total
}
