const tidy=s=>s.toLowerCase().replace(/ё/g,'е').replace(/\s+/g,' ').trim()
function intent(phrase){
 const s=tidy(phrase)
 const literal=s.match(/[«“"]([^»”"]+)[»”"]/)
 const manual=/логотип|иконк|иллюстрац|фотограф|по нажатию|при нажатии|кликабель|переход на/.test(s)
 const negative=/(?:^| )(?:не |без |скрыть|запретить|отсутств)/.test(s)
 const query=s.replace(/^(?:на (?:экране|странице|афише|макете|плакате)[^,]{0,35}? )?(?:(?:необходимо|нужно|долж[а-я]+|быть|присутствовать|вид[а-я]+|покажите|добавьте|укажите|разместите|показать|показыва[а-я]+|указать|указан[а-я]*|отобра[а-я]+|разместить|добавить|предусмотреть|есть|размещен[а-я]*)\s+)+/,'').replace(/[.;]$/,'')
 return {s,manual:manual||negative,query:literal?literal[1]:query||s,literal:!!literal,button:/кнопк/.test(s)}
}
function splitRequirements(text){
 return text.split(/\r?\n|;\s*|[.!?]\s+(?=[А-ЯA-Z])/).flatMap(line=>{
 const s=line.replace(/^\s*(?:[-•*]|\d+[.)]|FR-\d+[.:]?)\s*/i,'').trim()
 if(intent(s).manual)return [s]
 const parts=s.split(/(?:,\s*|\s+и\s+)(?=(?:дат[ау]|день недели|время|адрес|стоимость|комисси[яю]|итог|сумм[ау]|поле|кнопк[ау]|номер телефона|имя получателя|доступный остаток)(?:\s|$|[,.]))/i)
 return parts
 }).map(s=>s.trim()).filter(Boolean)
}
function evidenceFor(q,items){
 const r={phrase:q.query.replace(/^дату/, 'дата'),matches:[]}
 findEvidence([r],items)
 const phrase=q.query.replace(/[^\p{L}\p{N}]+/gu,' ').trim()
 
 const has=(s,w)=>(' '+s+' ').includes(' '+w+' ')
 for(const c of items){
 const s=tidy(c.text).replace(/[^\p{L}\p{N}]+/gu,' ').trim()
 if(phrase&&has(s,phrase))return {...c,label:q.button?'Текст кнопки · проверьте действие':'Фраза в тексте',value:q.literal?phrase:tidy(c.text)}
 }
 if(q.literal||/\d/.test(q.query))return null
 if(r.evidence.length)return {...r.evidence[0],value:r.evidence[0].label.startsWith('Возмож')?tidy(r.evidence[0].text):r.evidence[0].label}
 const patterns=[
 [/комисси/,/комисси[яиюей]|сбор за перевод/],
 [/итог|всего к списанию/,/итого|всего к списанию|итог к списанию/],
 [/остаток|баланс/,/доступно|баланс|остаток/],
 [/номер телефона|телефон получателя/,/телефон|\+7[\d\s()-]{10,}/],
 [/адрес|место проведения/,/(?:^|\s)(?:ул\.|улица |проспект |переулок |наб\.|шоссе )/],
 [/контакт/,/@[\w.-]+\.|\+7[\d\s()-]{10,}/],
 [/скачать чек|загрузить квитанцию/,/(скачать|загрузить|сохранить) (чек|квитанцию)/]]
 for(const [a,b] of patterns)if(a.test(q.query)){
 const c=items.find(x=>b.test(tidy(x.text)))
 if(c)return {...c,label:'Возможное соответствие',value:tidy(c.text)}
 }
 return null
}
// Collect all values before falling back to phrase similarity.
function facts(q,items){
 if(q.literal||/\d/.test(q.query))return null
 const month='янв фев мар апр май июн июл авг сен окт ноя дек'.split(' ')
 const pad=n=>String(n).padStart(2,'0')
 const hits=new Map()
 for(const c of items){
 const s=tidy(c.text)
 const put=(value,label)=>{
 const ocr=c.ocr===true
 if(!hits.has(value)||!ocr)hits.set(value,{...c,value,label:label+' · '+value,uncertain:ocr})
 }
 if(/^дат[ау]( |$)/.test(q.query)){
 for(const m of s.matchAll(/(?<![\d:])(0?[1-9]|[12]\d|3[01])(?:\s*(янв|фев|мар|апр|ма[йя]|ию[нл]|авг|сен|окт|ноя|дек)[а-я]*\.?|[./-](0?[1-9]|1[012]))(?:[ ./-](\d{4}|\d\d)(?![\d:]))?(?![\d:])/g)){
 const mo=m[3]||month.indexOf(m[2].replace('мая','май'))+1
 put(pad(m[1])+'.'+pad(mo)+(m[4]?'.'+m[4]:''),'Дата')
 }
 }else if(/время/.test(q.query)){
 for(const m of s.matchAll(/(?<!\d)([01]?\d|2[0-3]):([0-5]\d)\s*[-–—−]\s*([01]?\d|2[0-3]):([0-5]\d)(?!\d)/g)){
 const a=pad(m[1])+':'+m[2],b=pad(m[3])+':'+m[4]
 if(/начал/.test(q.query))put(a,'Начало')
 else if(/окончан/.test(q.query))put(b,'Окончание')
 else put(a+'–'+b,'Время')
 }
 for(const m of s.matchAll(/(начало|окончание)\s*[:в]?\s*([01]?\d|2[0-3]):([0-5]\d)(?!\d)/g)){
 if(q.query.includes(m[1].slice(0,-1)))put(pad(m[2])+':'+m[3],m[1])
 }
 }else if(/день недели/.test(q.query)){
 for(const m of s.matchAll(/(?<![а-я])(понедельник|вторник|среда|четверг|пятница|суббота|воскресенье)(?![а-я])/g))put(m[1],'День')
 }else if(/комисси/.test(q.query)){
 for(const m of s.matchAll(/(?:комисси[яюи]|сбор за перевод)\s*[:—-]?\s*(\d+(?:[.,]\d+)?)\s*(%|₽|руб[а-я]*)/g))put(Number(m[1].replace(',','.'))+(m[2]==='%'?'%':' ₽'),'Комиссия')
 }
 }
 const all=Array.from(hits.values())
 const native=all.filter(c=>!c.ocr)
 const values=native.length?native:all
 if(!values.length)return null
 return {...values[0],values,conflict:values.length>1}
}
function transferEvidence(q,items){
 if(q.literal||/\d/.test(q.query))return undefined
 const name=/^(?:имя|фио) получателя$/.test(q.query)
 const bank=/^банк[а]? получателя$/.test(q.query)
 const total=/^(?:итог[о]?|всего)(?: к списанию)?$/.test(q.query)
 const balance=/^(?:доступный остаток|доступный баланс)(?: в рублях)?$/.test(q.query)
 if(!(name||bank||total||balance))return undefined
 const explicit=items.find(c=>{
 const s=tidy(c.text)
 if(total)return /^(?:итого?|всего к списанию|к списанию|общая сумма к списанию)(?:$|[\s:·—])/u.test(s)
 if(balance)return /^(?:доступно|доступный остаток|доступный баланс|остаток по карте)(?:$|[\s:·—])/u.test(s)
 return s===q.query||s.startsWith(q.query+':')
 })
 const hit=(c,label,weak=false)=>({...c,label,value:tidy(c.text),uncertain:weak||!!c.ocr})
 if(explicit)return hit(explicit,'Найдена подпись')
 // Categories with different financial meanings must not match on similarity alone.
 if(total||balance)return null
 const people=items.filter(c=>/^[А-ЯЁ][а-яё-]{1,30}\s+[А-ЯЁ]\.?$/u.test(c.text.trim()))
 const banks=items.filter(c=>/^(?:банк\s+(?!отправителя|получателя|списания)[а-яёa-z0-9-]+|[а-яёa-z-]+банк)(?:\s|$|[·,])/i.test(tidy(c.text)))
 const nearby=(p,b)=>p.box&&b.box&&Math.abs(p.box.x-b.box.x)<80&&Math.abs(p.box.y-b.box.y)<85
 const pairs=people.flatMap(p=>banks.filter(b=>nearby(p,b)).map(b=>({p,b})))
 const native=pairs.filter(({p,b})=>!p.ocr&&!b.ocr)
 const transfer=items.some(c=>/^(?:сумма перевода|перевести|получатель|перевод по номеру)/.test(tidy(c.text)))
 if(native.length===1&&transfer){
 const {p,b}=native[0]
 return hit(name?p:b,'Имя и банк рядом в блоке перевода')
 }
 const possible=(name?people:banks)[0]
 return possible?hit(possible,'Возможное совпадение',true):null
}
function reportCounts(rows,compare){
 const review=r=>!!(!r.found||r.uncertain||r.conflict||(compare&&r.diff))
 const changed=rows.filter(r=>r.diff).length
 const remaining=rows.filter(r=>review(r)&&!(compare&&r.diff)).length
 return {review,changed,remaining,confirmed:rows.filter(r=>!review(r)).length}
}
function compareFrames(rows,frames,candidates,cache){
 return rows.map(row=>{
 const q=intent(row.phrase)
 const cells=frames.map((v,i)=>{
 const items=candidates.filter(c=>c.frame===i)
 const exact=row.matches.find(h=>h.frame===i)
 if(q.manual)return null
 const transfer=transferEvidence(q,items)
 if(transfer!==undefined)return transfer
 const data=facts(q,items)
 if(data)return data
 if(exact)return {...exact,text:row.phrase,label:'Дословно',exact:true,value:q.query}
 const hit=evidenceFor(q,items)
 if(hit)return {...hit,uncertain:!!hit.ocr||/^Возмож/.test(hit.label)}
 const x=cache.get(q.query)
 if(!x||q.literal||/\d/.test(q.query))return null
 let best=null,high=.82
 for(const c of items){
 const y=cache.get(c.text)
 if(!y)continue
 const score=y.reduce((s,v,j)=>s+v*x[j],0)
 if(score>high){high=score;best={...c,uncertain:true,label:'Похожий текст · AI',value:tidy(c.text)}}
 }
 return best
 })
 const found=cells.filter(Boolean)
 const conflict=found.some(c=>c.conflict),uncertain=found.some(c=>c.uncertain)
 const varied=conflict||new Set(found.map(c=>c.value)).size>1
 return {phrase:row.phrase,cells,conflict,uncertain,manual:q.manual,found:found.length,varied,diff:found.length>0&&(found.length<frames.length||varied)}
 })
}



