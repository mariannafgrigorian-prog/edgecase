function findEvidence(rows,candidates){
 const tidy=s=>s.toLowerCase().replace(/ё/g,'е').replace(/\s+/g,' ').trim()
 const clock='(?:[01]?\\d|2[0-3]):[0-5]\\d'
 const period=new RegExp('(?:^|\\D)('+clock+')\\s*[-–—−]\\s*('+clock+')(?!\\d)')
 for(const row of rows){
 const q=tidy(row.phrase),quote=q.match(/[«“"]([^»”"]+)[»”"]/)
 row.evidence=[]
 if(/логотип|иконк|иллюстрац/.test(q))row.manual=true
 if(row.matches.length||row.manual)continue
 const frames=new Set()
 for(const c of candidates){
 const s=tidy(c.text)
 let label=''
 if(quote){
 if((' '+s.replace(/[^\p{L}\p{N}]+/gu,' ')+' ').includes(' '+quote[1].replace(/[^\p{L}\p{N}]+/gu,' ').trim()+' '))label=q.includes('кнопк')?'Надпись, проверьте кнопку':'Найдена фраза'
 }else if(/^дата( |$)/.test(q)){
 const date=s.match(/(?<!\d)(?:0?[1-9]|[12]\d|3[01])(?:\s*(?:янв|фев|мар|апр|ма[йя]|ию[нл]|авг|сен|окт|ноя|дек)[а-я]*|[./-](?:0?[1-9]|1[012])(?:[./-](?:\d{4}|\d\d))?)(?!\d)/)
 if(date)label='Дата · '+date[0]
 }else if(q.includes('день недели')){
 const day=s.match(/(?:^|[^а-я])(понедельник|вторник|среда|четверг|пятница|суббота|воскресенье)(?![а-я])/)
 if(day)label='День · '+day[1]
 }else if(q.includes('время')){
 const range=s.match(period)
 if(range)label=q.includes('окончан')?'Окончание · '+range[2]:q.includes('начал')?'Начало · '+range[1]:'Время · '+range[1]+'–'+range[2]
 }else if(/стоимость|цена/.test(q)&&/\d\s*(?:₽|руб)|бесплатн/.test(s))label='Возможная цена'
 else if(q.includes('возраст')&&/(?:^|\D)(?:0|6|12|16|18)\+/.test(s))label='Возраст'
 const key=c.name.replace(/ · OCR$/,'')
 if(label&&!frames.has(key)){frames.add(key);row.evidence.push({...c,label})}
 }
 }
}
