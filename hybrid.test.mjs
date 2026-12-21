import vm from 'node:vm'
import fs from 'node:fs'
import assert from 'node:assert/strict'
import test from 'node:test'
const read=p=>fs.readFileSync(p,'utf8')
test('Полный запрос без ТЗ, обрезка, пересечение, мелкий шрифт и переход',async()=>{
 let result,focus
 const box=(x,y,width,height)=>({x,y,width,height})
 const frame={name:'Экран',visible:true,type:'FRAME',width:100,height:100,absoluteBoundingBox:box(0,0,100,100),clipsContent:true,exportAsync:async()=>new Uint8Array([1]),findAllWithCriteria:()=>[a,b]}
 const a={parent:frame,visible:true,characters:'Цена',fontSize:10,absoluteBoundingBox:box(60,40,50,20)}
 const b={...a,characters:'Сумма',fontSize:16,absoluteBoundingBox:box(50,45,40,20)}
 const figma={showUI(){},on(){},currentPage:{selection:[frame]},ui:{postMessage:m=>result=m},base64Encode:()=> 'image',viewport:{scrollAndZoomIntoView:n=>focus=n[0]}}
 vm.runInNewContext(read('EdgeCase-Hybrid/code.js'),{figma,__html__:''})
 await figma.ui.onmessage({kind:'check',text:''})
 assert.equal(result.kind,'result')
 const issues=result.visuals[0].issues
 assert.equal(issues.length,3)
 assert.match(issues[1].text,/10 px/)
 assert.match(issues[2].text,/Пересечение/)
 figma.ui.onmessage({kind:'focus',index:issues[2].index})
 assert.equal(focus,b)
})
test('Серый текст на белом отмечается, чёрный проходит',()=>{
 const ctx={}
 vm.runInNewContext(read('visual-ui.js'),ctx)
 const v={issues:[],texts:[0,.8].map(c=>({x:.2,y:.3,w:.6,h:.2,color:{r:c,g:c,b:c},size:16,alpha:1}))}
 ctx.contrast(v,new Uint8Array(40000).fill(255),100,100)
 assert.equal(v.issues.length,1)
 assert.match(v.issues[0].text,/1.61/)
})
test('Афиша: пять подсказок, кнопка и логотип без подтверждения',()=>{
 const ctx={}
 vm.runInNewContext(read('evidence.js'),ctx)
 const rows=['Название мероприятия «Ярмарка страхов»','Дата проведения мероприятия','День недели','Время начала мероприятия','Время окончания мероприятия','Кнопка «Купить билет»','Логотип мероприятия'].map(phrase=>({phrase,matches:[]}))
 ctx.findEvidence(rows,['ярмарка страхов ярмарка страхов','29 ОКТ','ПЯТНИЦА','22:00 - 03:15'].map(text=>({text,name:'Desktop'})))
 assert.deepEqual(rows.map(r=>r.evidence.length),[1,1,1,1,1,0,0])
 assert.match(rows[3].evidence[0].label,/22:00/)
 assert.match(rows[4].evidence[0].label,/03:15/)
 assert.equal(rows[6].manual,true)
})
const context={}
vm.runInNewContext(read('evidence.js')+'\n'+read('context.js'),context)
function compare(phrase,sets){
 return context.compareFrames([{phrase,matches:[]}],sets,sets.flatMap((list,frame)=>list.map(text=>({text,frame,name:'Frame'}))),new Map())[0]
}
test('Афиша · одна дата, разное начало, пропущенное окончание',()=>{
 const sets=[['29 окт','22:00–03:15'],['29 окт','23:00–03:15'],['29 окт']]
 const parts=context.splitRequirements('Покажите дату и время начала мероприятия.')
 assert.equal(parts.length,2)
 assert.equal(compare(parts[0],sets).found,3)
 assert.equal(compare(parts[1],sets).varied,true)
 assert.equal(compare('Время окончания',sets).found,2)
})
test('Перевод · комиссия, дословная кнопка и ограничения',()=>{
 const sets=[['Комиссия 30 ₽','Скачать чек'],['Комиссия 50 ₽','Поделиться чеком']]
 assert.ok(compare('На экране должна быть комиссия',sets).varied)
 assert.equal(compare('Кнопка «Скачать чек»',sets).found,1)
 assert.equal(compare('Комиссия 30 ₽',sets).found,1)
 assert.ok(compare('Не показывать комиссию',sets).manual)
 assert.ok(compare('По нажатию скачать чек',sets).manual)
})
test('Запрет не превращается в положительное требование',()=>{
 assert.equal(context.splitRequirements('Не показывать цену и комиссию').length,1)
 assert.equal(context.splitRequirements('Покажите дату, время и кнопку «Купить билет»').length,3)
})

test('Даты и несколько значений',()=>{
 assert.equal(compare('Дата проведения',[['29 окт'],['29 октября'],['29.10']]).diff,false)
 for(const set of [['22:00–03:15','23:00–03:15'],['22:00–03:15 и 23:00–03:15']]){
 const r=compare('Время начала',[['22:00–03:15'],set])
 assert.ok(r.conflict&&r.diff)
 assert.equal(r.cells[1].values.length,2)
 assert.equal(compare('Время окончания',[['22:00–03:15'],set]).diff,false)
 }
 assert.ok(compare('Комиссия',[['Комиссия 0%'],['Комиссия 0% и комиссия 2%']]).conflict)
})
test('Декор, подписи и акцент',()=>{
 const ctx={}
 vm.runInNewContext(read('visual-ui.js'),ctx)
 const check=(title,text)=>ctx.classifyIssue({title,text,bottom:true},true)
 assert.equal(check('страх страх страх стр','Контраст'),'decor')
 assert.equal(check('Автор','Мелкий текст'),'note')
 assert.equal(check('29 окт 22:00','Выход за край'),'main')
 const frames=[30,12].map(size=>({issues:[],texts:[{title:'22:00',size},{title:'abc',size:16},{title:'xyz',size:16}]}))
 ctx.hierarchy(frames)
 assert.equal(frames[1].issues.length,1)
})

const bankRows=['Имя получателя','Банк получателя','Карта списания','Сумма перевода','Комиссия','Кнопка «Перевести»','Кнопка «Изменить данные»','Итог к списанию','Доступный остаток'].map(phrase=>({phrase,matches:[]}))
const bankLayers=[0,2].flatMap((fee,frame)=>['Алина К.','Банк Север · СБП','Карта списания','Сумма перевода','Комиссия '+fee+'%','Перевести','Изменить данные','5 000 ₽'].map((text,i)=>({name:'СБП',text,frame,box:{x:100,y:i*30}})))
test('Два адаптива СБП · 7 найдено и 2 пропуска, разные комиссии',()=>{
 const rows=context.compareFrames(bankRows,[{},{}],bankLayers,new Map())
 const counts=context.reportCounts(rows,false)
 assert.equal(counts.confirmed,7)
 assert.equal(counts.remaining,2)
 assert.deepEqual(rows.filter(counts.review).map(r=>r.phrase),['Итог к списанию','Доступный остаток'])
 assert.deepEqual(rows.filter(r=>r.diff).map(r=>r.phrase),['Комиссия'])
 assert.equal(rows[4].cells[0].value,'0%')
 assert.equal(rows[4].cells[1].value,'2%')
 assert.equal(context.compareFrames(bankRows,[{},{}],bankLayers.map(c=>({...c,text:c.text.replace('2%','0%')})),new Map()).some(r=>r.diff),false)
})
test('Одиночное имя не подтверждает роль, итог не подменяется картой',()=>{
 const r=compare('Имя получателя',[['Мария А.']])
 assert.ok(r.uncertain)
 assert.equal(context.reportCounts([r],false).confirmed,0)
 assert.equal(compare('Итог к списанию',[['Карта списания','Сумма перевода']]).found,0)
 assert.equal(compare('Итог к списанию',[['Итого к списанию 5000 ₽']]).found,1)
 assert.equal(compare('Доступный остаток',[['Доступно 500 ₽']]).found,1)
})

test('Кнопка демо открывает только публичный пример без данных проверки',()=>{
 let url
 const figma={showUI(){},on(){},ui:{},openExternal:x=>url=x}
 vm.runInNewContext(read('EdgeCase-Hybrid/code.js'),{figma,__html__:''})
 figma.ui.onmessage({kind:'webDemo',text:'private'})
 assert.equal(url,'https://mariannafgrigorian-prog.github.io/edgecase/')
 assert.ok(read('hybrid-ui.js').includes("el('webDemo').onclick=()=>send({kind:'webDemo'})"))
})

test('Абзац заказчика → 9 требований, 2 пропуска, комиссия 0% и 2%',()=>{
 const list=context.splitRequirements('На экране подтверждения перевода необходимо отобразить имя получателя, банк получателя и карту списания. В блоке операции нужно показать сумму перевода, комиссию, итог к списанию и доступный остаток. Добавьте кнопки «Перевести» и «Изменить данные».')
 assert.deepEqual(Array.from(list).sort(),bankRows.map(r=>r.phrase).sort())
 const rows=context.compareFrames(list.map(phrase=>({phrase,matches:[]})),[{},{}],bankLayers,new Map())
 assert.equal(context.reportCounts(rows,false).confirmed,7)
 assert.equal(context.reportCounts(rows,true).changed,1)
 assert.equal(context.reportCounts(rows,true).remaining,2)
})
test('Разбор текста сохраняет кавычки, суммы и условия',()=>{
 const list=context.splitRequirements('Техническое задание\n1. Покажите комиссию 0,5% и кнопку «Сохранить и продолжить».\n2. Если нет сети, показать ошибку.\n3. Комиссия 0,5%')
 assert.deepEqual(Array.from(list),['Комиссия 0,5%','Кнопка «Сохранить и продолжить»','Если нет сети, показать ошибку'])
 assert.ok(context.intent(list[2]).manual)
 assert.equal(context.splitRequirements('На экране необходимо не показывать цену и комиссию.').length,1)
 const fr=context.splitRequirements(read('sample/requirements.txt'))
 assert.ok(fr.includes('Имя получателя')&&fr.includes('Кнопка «Скачать чек»'))
})
test('Большое ТЗ, лимиты и реальный обработчик плагина',async()=>{
 const source=Array.from({length:100},(_,i)=>'Кнопка «Пункт '+i+'»').join('\n').padEnd(30000,' ')
 const list=context.splitRequirements(source)
 assert.equal(list.length,100)
 assert.equal(context.validateSpec(source,list),'')
 assert.ok(context.validateSpec(source+'x',list))
 assert.ok(context.validateSpec('текст',[...list,'ещё']))
 let msg
 const frame={name:'Тест',width:390,height:844,type:'FRAME',findAllWithCriteria:()=>[],exportAsync:async()=>new Uint8Array()}
 const figma={showUI(){},on(){},currentPage:{selection:[frame]},base64Encode:()=>'',ui:{postMessage:m=>msg=m}}
 vm.runInNewContext(read('EdgeCase-Hybrid/code.js'),{figma,__html__:''})
 await figma.ui.onmessage({kind:'check',text:list.join('\n')})
 assert.equal(msg.rows.length,100)
 await figma.ui.onmessage({kind:'check',text:list.join('\n')+'\n101'})
 assert.equal(msg.kind,'error')
})

test('Свободный текст вне банковских сценариев',()=>{
 const list=context.splitRequirements('На главной странице должны отображаться название мероприятия, дата и время проведения. На экране авторизации должны быть поля «Телефон» и «Пароль», а также кнопка «Войти».')
 assert.deepEqual(Array.from(list),['Название мероприятия','Дата','Время проведения','Поле «Телефон»','Поле «Пароль»','Кнопка «Войти»'])
})
