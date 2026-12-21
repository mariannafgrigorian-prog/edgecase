let current=0,encoder,count=0
const comparing=()=>el('scope').value==='compare'
let parsedSource='',edited=false
function listForCheck(){
 return el('items').value.split(/\r?\n/).map(s=>s.trim()).filter(Boolean)
}
function refreshList(){
 const text=el('phrases').value,list=listForCheck()
 el('specCount').textContent=text.length.toLocaleString('ru')+' / 30 000 символов · до 100 требований'
 el('extract').hidden=!text.trim()||text.length>specLimit
 el('extracted').textContent='Требований · '+list.length+(edited?' · отредактировано':' · проверить разбор')
 const error=validateSpec(text,list)
 el('specError').textContent=error
 el('specError').hidden=!error
 update()
}
function extractList(){
 parsedSource=el('phrases').value
 edited=false
 el('items').value=parsedSource.length>specLimit?'':splitRequirements(parsedSource).join('\n')
 refreshList()
}
el('phrases').oninput=extractList
el('items').oninput=()=>{edited=true;refreshList()}
el('restoreList').onclick=extractList
function update(){
 el('hint').textContent=(el('mode').value==='art'?'Декоративные повторы и ленты учитываются отдельно. ':'')+(comparing()?'Выберите 2–10 версий одного экрана. Без ТЗ сравним надписи с самым широким фреймом.':'Ищем требования на любом из выбранных экранов.')
 el('check').textContent=comparing()?'Сравнить адаптивы':'Проверить макеты'
 el('check').disabled=count<(comparing()?2:1)||count>10||!!el("specError").textContent
}
function reset(){
 current++
 el('form').hidden=false;el('back').hidden=true
 el('status').textContent='';el('results').replaceChildren();update()
}
el('scope').onchange=el('mode').onchange=update
el('webDemo').onclick=()=>send({kind:'webDemo'})
el('back').onclick=reset
el('check').onclick=()=>{
 if(parsedSource!==el('phrases').value)extractList()
 const list=listForCheck()
 if(validateSpec(parsedSource,list))return
 el('results').replaceChildren();el('form').hidden=true;el('back').hidden=false;el('status').textContent='Читаем слои…'
 send({kind:'check',text:list.join('\n')})
}
function renderReport(root,rows,frames){
 const compare=comparing()
 const {review,changed,remaining,confirmed}=reportCounts(rows,compare)
 const summary=add(root,'div','')
 root.prepend(summary)
 add(summary,'h2',compare?'Сравнение адаптивов':'Сверка требований')
 const stats=add(summary,'div','');stats.className='stats'
 for(const [number,label] of [[rows.length,'Пунктов'],[compare?changed:confirmed,compare?'Есть различия':'Найдено'],[remaining,compare?'Ещё проверить':'Требуют проверки']]){
 const cell=add(stats,'div','');add(cell,'b',number);add(cell,'small',label)
 }
 if(compare&&!changed&&rows.some(r=>r.found&&!r.uncertain))add(summary,'p','Различий в найденных значениях не обнаружено.')
 add(summary,'p',compare?'Нажмите ячейку для перехода к макету. Прочерк означает пропуск, ? — возможное совпадение. Под таблицей доступны исходные тексты.':'Нажмите строку для перехода к слою. Текст кнопки не подтверждает действие.')
 const tabs=add(summary,'div','');tabs.className='tabs filters'
 const list=add(summary,'div','')
 const options=[['Все',r=>true],compare?['Различия',r=>r.diff]:['Найдено',r=>!review(r)],[compare?'Ещё проверить':'Требуют проверки',r=>review(r)&&!(compare&&r.diff)]]
 function draw(idx){
 list.replaceChildren()
 Array.from(tabs.children).forEach((b,i)=>b.setAttribute('aria-pressed',i===idx))
 const chosen=rows.filter(options[idx][1]).sort((a,b)=>compare?Number(b.diff)-Number(a.diff):a.found-b.found)
 if(!chosen.length)add(list,'p','В этой группе нет пунктов.')
 if(compare&&chosen.length){
 const wrap=add(list,'div','');wrap.className='matrix'
 const table=add(wrap,'table',''),head=table.createTHead().insertRow()
 add(head,'th','Требование')
 frames.forEach(v=>{const th=add(head,'th',v.width+' px');th.title=v.name;add(th,'small',v.name)})
 const body=table.createTBody()
 for(const r of chosen){
 const tr=body.insertRow()
 const th=add(tr,'th',r.phrase)
 if(r.diff)add(th,'small',r.conflict?'Несколько значений':r.varied?'Разные значения':'Есть пропуски').className='warn'
 frames.forEach((v,i)=>{
 const c=r.cells[i],td=tr.insertCell()
 if(r.manual){td.textContent='Вручную';return}
 if(!c){const b=add(td,'button','—');b.className='warn';b.title='Не найдено · '+v.name;b.onclick=()=>send({kind:'focus',index:v.index});return}
 for(const item of c.values||[c]){
 const value=item.value||item.text
 const b=add(td,'button',(item.uncertain?'? ':'')+(value.length>28?value.slice(0,27)+'…':value))
 b.title=v.name+' · '+item.text
 b.className=r.varied||item.uncertain?'warn':'ok'
 b.onclick=()=>send({kind:'focus',index:item.index})
 }
 })
 }
 add(list,'h2','Подробности')
 }
 for(const row of chosen){
 const d=add(list,'details',''),s=add(d,'summary',row.phrase)
 const gap=row.found<frames.length
 const label=row.manual?'Нужна ручная проверка':!row.found?'Не найдено ни на одном экране':row.conflict?'Несколько значений на экране':compare&&row.varied?'Разные значения':compare&&gap?'Есть пропуски':row.uncertain?'Возможное совпадение':gap?'Найдено':frames.length===1?'Найдено на экране':'Найдено на всех экранах'
 add(s,'span',label+(gap&&row.found?' · '+row.found+' из '+frames.length:'')).className=review(row)?'warn':'ok'
 frames.forEach((v,i)=>{
 const cell=row.cells[i]
 for(const c of cell&&cell.values||[cell]){
 if(!compare&&!c&&row.found)return
 const b=add(d,'button',(c?'↗ ':'○ ')+v.name+' · '+(v.width||'?')+' px')
 add(b,'small','  '+(c?c.label+' · '+c.text.slice(0,95):row.manual?'Проверить вручную':'Нет подтверждения'))
 b.onclick=()=>send({kind:'focus',index:c?c.index:v.index})
 }
 })
 }
 }
 options.forEach(([text],i)=>add(tabs,'button',text).onclick=()=>draw(i))
 draw(0)
}
onmessage=async e=>{
 const m=e.data.pluginMessage
 if(!m)return
 const root=el('results')
 if(m.kind==='selection'){
 count=m.names.length;reset()
 el('count').textContent=count?'Выбрано фреймов · '+count:'Выберите фреймы на холсте'
 el('screens').replaceChildren()
 for(const name of m.names)add(el('screens'),'span',name)
 return
 }
 if(m.kind==='progress'){if(!el('form').hidden)return;el('status').textContent=m.text;return}
 if(m.kind==='error'){reset();el('status').textContent=m.text;return}
 if(m.kind!=='result'||el('form').hidden===false)return
 const task=++current
 root.replaceChildren();el('status').textContent=''
 if(comparing()&&!m.rows.length){
 const unique=new Set()
 for(const c of m.candidates.filter(c=>c.frame===0)){
 const key=tidy(c.text)
 if(key.length<2||unique.has(key))continue
 unique.add(key)
 m.rows.push({phrase:c.text,matches:m.candidates.filter(x=>tidy(x.text)===key)})
 if(m.rows.length===30)break
 }
 el('status').textContent='Основа · '+m.visuals[0].name+' · до 30 уникальных текстовых слоёв'+(!m.rows.length?'. Нет текста. Добавьте ТЗ.':'')
 }
 await visuals(m,task,root)
 if(task!==current||!m.rows.length)return
 const cache=new Map()
 const pending=m.rows.map(r=>intent(r.phrase)).filter(q=>!q.manual&&!q.literal&&q.query.length<=240)
 if(pending.length){
 const status=add(root,'p','Запускаем RuBERT…')
 const pause=()=>new Promise(r=>setTimeout(r,12))
 await pause()
 try{
 if(!encoder)encoder=createEncoder()
 for(const text of new Set([...pending.map(q=>q.query),...m.candidates.map(c=>c.text)])){
 if(task!==current)return
 if(text.length>240)continue
 cache.set(text,encoder(text))
 if(cache.size%5===0){status.textContent='Сопоставляем тексты · '+cache.size;await pause()}
 }
 status.remove()
 }catch(err){status.textContent='Модель недоступна. Используем текст и правила.'}
 }
 if(task===current)renderReport(root,compareFrames(m.rows,m.visuals,m.candidates,cache),m.visuals)
}
tab(true);show(0);extractList();send({kind:'ready'})

