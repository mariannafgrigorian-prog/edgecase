// No uploaded content leaves the browser. The demo uses a packaged JSON file.
const dbReady=()=>new Promise((resolve,reject)=>{
 const req=indexedDB.open('edgecase-browser-v1',1)
 req.onupgradeneeded=()=>req.result.createObjectStore('reports',{autoIncrement:true})
 req.onsuccess=()=>resolve(req.result)
 req.onerror=()=>reject(Error('Браузер заблокировал локальную историю.'))
})
async function localStore(fn){
 const db=await dbReady()
 return new Promise((ok,fail)=>{
 const tx=db.transaction('reports','readwrite'),request=fn(tx.objectStore('reports'))
 tx.oncomplete=()=>{db.close();ok(request.result)}
 tx.onabort=()=>{db.close();fail(Error('Не удалось сохранить данные. Проверьте свободное место в браузере.'))}
 })
}
async function pdfText(url){
 const pdfjs=await import('./vendor/pdf.mjs')
 pdfjs.GlobalWorkerOptions.workerSrc=new URL('./vendor/pdf.worker.mjs',location.href).href
 const pdf=await pdfjs.getDocument({data:Uint8Array.from(atob(url.split(',')[1]),x=>x.charCodeAt(0)),isEvalSupported:false,useSystemFonts:true}).promise
 try{
 if(pdf.numPages>30)throw Error('Выберите PDF до 30 страниц.')
 let parts=[]
 for(let i=1;i<=pdf.numPages;i++){
 const page=await pdf.getPage(i)
 const content=await page.getTextContent()
 parts.push(content.items.map(t=>t.str+(t.hasEOL?'\n':' ')).join(''))
 }
 return parts.join('\n')
 }finally{await pdf.destroy()}
}
function words(t){
 const skip=/^(?:нужно|долж\w*|должен|должна|должны|должно|отображается|отображать|отобразить|видны|видно|показать|показывается|показываются|экран[аеуы]?|кнопк[аиеу]|поле|для|или|при|после|перед|если|быть|также|fr|пользователь)$/
 return [...new Set((t.toLowerCase().replaceAll('ё','е').match(/[а-яa-z0-9]{3,}/g)||[]).filter(w=>!skip.test(w)).map(w=>w.length>5?w.slice(0,5):w))]
}
function matchLine(quote,texts,id){
 const keys=words(quote)
 const ranked=texts.map((t,i)=>{
 const tokens=words(t),hits=keys.filter(k=>tokens.includes(k))
 return {hits,i}
 }).sort((a,b)=>b.hits.length-a.hits.length)
 const {hits,i}=ranked[0],status=!hits.length?2:hits.length===keys.length?0:1
 const original=quote.toLowerCase().replaceAll('ё','е').match(/[а-яa-z0-9]{3,}/g)||[]
 const names=ks=>ks.map(k=>original.find(w=>w.startsWith(k))||k).join(', ')
 return {id,title:quote.slice(0,65)+(quote.length>65?'…':''),quote,screen:hits.length?i+1:0,status,
 found:hits.length?['Совпали слова или их начала: '+names(hits)]:[],
 missing:status?[keys.length?'Нет совпадения: '+names(keys.filter(k=>!hits.includes(k))):'Нет ключевых слов для поиска']:[],
 advice:'Проверьте смысл и расположение вручную. '+(hits.length?'Распознанный текст: '+texts[i].slice(0,450):'Попробуйте указать точные надписи из макета.')}
}
async function browserAnalyze({title,text,pdf,images}){
 if(!title.trim())throw Error('Введите название проекта.')
 if(pdf)text=await pdfText(pdf)
 if(!text.trim()||text.length>30000)throw Error('Нужен текст ТЗ до 30 000 символов. Для скана вставьте текст вручную.')
 let lines=text.split(/\r?\n/).map(x=>x.trim()).filter(Boolean)
 if(lines.some(t=>/^FR-\d+/i.test(t)))lines=text.split(/(?=^FR-\d+)/im).filter(t=>/^FR-\d+/i.test(t)).map(t=>t.trim())
 if(lines.length>30)throw Error('До 30 требований. Запишите каждое с новой строки.')
 const base=new URL('./vendor/',location.href).href
 $('msg').textContent='Загружаем распознавание текста…'
 const worker=await Tesseract.createWorker('rus+eng',1,{workerPath:base+'worker.min.js',corePath:base+'tesseract-core-lstm.wasm.js',langPath:base.slice(0,-1),workerBlobURL:false,cacheMethod:'none'})
 const texts=[]
 try{
 await worker.setParameters({tessedit_pageseg_mode:'11'})
 for(const [i,url] of images.entries()){
 $('msg').textContent='Распознаём макет '+(i+1)+' из '+images.length
 const img=new Image();img.src=url;await img.decode()
 if(img.width*img.height>25000000)throw Error('Изображение слишком большое. Уменьшите разрешение.')
 const c=document.createElement('canvas'),s=Math.min(2,2400/Math.max(img.width,img.height))
 c.width=img.width*s;c.height=img.height*s
 const ctx=c.getContext('2d');ctx.fillStyle='white';ctx.fillRect(0,0,c.width,c.height);ctx.drawImage(img,0,0,c.width,c.height)
 texts.push((await worker.recognize(c)).data.text.trim())
 }
 }finally{await worker.terminate()}
 if(!texts.some(Boolean))throw Error('Текст не распознан. Попробуйте более чёткий макет.')
 const rows=lines.map((q,i)=>matchLine(q,texts,i+1))
 const score=Math.round(rows.reduce((n,r)=>n+100-50*r.status,0)/rows.length)
 const id=await localStore(s=>s.add({title:title.trim(),rows,score,images,ideas:[],engine:'ocr',stamp:new Date().toISOString()}))
 return {id}
}
async function browserRequest(path,obj){
 if(path==='list'){
 const keys=await localStore(s=>s.getAllKeys()),items=[]
 for(const id of keys.reverse()){
 const d=await localStore(s=>s.get(id));if(d)items.push({id,title:d.title,stamp:d.stamp,score:d.score})
 }
 return {items}
 }
 if(path==='analyze')return browserAnalyze(obj)
 const id=Number(path.split('/')[1])
 if(path.startsWith('delete/'))return localStore(s=>s.delete(id))
 if(path.startsWith('report/')){const report=await localStore(s=>s.get(id));if(report)return report}
 throw Error('Откройте сохранённую проверку в «Моих проектах».')
}
