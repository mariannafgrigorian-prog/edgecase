import {readFileSync,writeFileSync,copyFileSync} from 'node:fs'
let s=readFileSync('index.html','utf8')
s=s.replace('const liveAI=true','const liveAI=false')
function sub(a,b){if(!s.includes(a))throw Error(a);s=s.replaceAll(a,()=>b)}
sub('<script>','<script src="./vendor/tesseract.min.js"></script><script src="./browser.js"></script><script>')
sub("location.pathname==='/demo'","!location.search.includes('upload')")
sub("location.href='/demo'","location.href='./'")
sub("location.href='/'","location.href='./?upload'")
sub('Выйти из демо','Проверить свои макеты')
sub("fetch('/demo/data')","fetch('./demo.json')")
s=s.replace(/ const r=await fetch\('\/'\+path.*\n const result=.*return result/,' return browserRequest(path,obj)')
sub('Модель для проверки','Проверка текста в браузере')
s=s.replace(/<select id="engine">.*?<\/select>/,'<input id="engine" type="hidden" value="ocr">')
s=s.replace(/ <input id="key".*\n/,' <input type="hidden" id="key">\n').replace(/ \$\('engine'\).onchange=.*\n/," $('engine').onchange=()=>{}\n")
sub('Для сравнения версий используйте одно название проекта.','По одному требованию на строку, до 30 строк. Указывайте точные надписи, например «Скачать чек».')
sub('<p id="privacy"></p><p>Используйте только обезличенные данные. Отчёт и макеты сохраняются локально на этом компьютере.</p>','<p>OCR распознаёт русский и английский текст. Поиск по началу слов может пропустить синонимы и не проверяет смысл или переходы. Файлы остаются в этом браузере. Удалить их можно в разделе «Мои проекты».</p>')
sub('Отправить на анализ','Проверить текст')
sub('Идёт анализ ТЗ, макетов и построение карты сценариев.','Подготавливаем файлы.')
sub('TXT или PDF до 6 МБ','TXT или PDF с текстом до 6 МБ')
sub('<h1>Новая проверка</h1>', '<h1>Новая проверка</h1><p><a href="./">Демо AI-анализа</a> · <a href="./Liniya.zip" download>Скачать пример ТЗ и макетов</a></p>')
sub("data.engine==='cli'?'Codex':'OpenAI API'","data.engine==='ocr'?'Поиск по тексту · OCR':data.engine==='cli'?'Codex':'OpenAI API'")
sub("const labels=['Покрыто','Частично','Не найдено']","const labels=!location.search.includes('upload')?['Покрыто','Частично','Не найдено']:['Совпало','Частично','Не найдено']")
sub('Покрытие ТЗ',"${demoMode?'Покрытие ТЗ':'Совпадение текста'}")
sub('Вывод AI',"${demoMode?'Вывод AI':'Распознанный текст'}")
sub('Проверяем макет, без теста взаимодействий',"${demoMode?'Проверяем макет, без теста взаимодействий':'Совпадение текста не гарантирует выполнение ТЗ'}")
sub('async function route(){',`function adjust(){
 if(!demoMode){
 document.querySelectorAll('.tabs button').forEach(b=>{if(/Карта|AI-идеи/.test(b.textContent))b.remove()})
 document.getElementById('ideas')?.remove()
 }
}
new MutationObserver(adjust).observe(main,{childList:true})
async function route(){`)
sub('Показаны сохранённые результаты анализа Codex.', 'Показаны сохранённые результаты анализа Codex. Свои макеты можно проверить по тексту без регистрации.')

new Function(s.split('<script>')[1].split('</script>')[0])
writeFileSync('docs/index.html',s)
copyFileSync('sample/demo.json','docs/demo.json')
copyFileSync('sample/Liniya.zip','docs/Liniya.zip')
writeFileSync('docs/.nojekyll','')

const offline=s.replace(/<script src="\.\/vendor\/tesseract.min.js"><\/script><script src="\.\/browser.js"><\/script>/,'').replace("fetch('./demo.json')",()=>"(async()=>new Response("+JSON.stringify(readFileSync('sample/demo.json','utf8')).replaceAll('<','\\u003c')+"))()").replaceAll("location.href='./?upload'","alert('Для проверки своих макетов запустите start.cmd')").replaceAll('Проверить свои макеты','Как проверить свои макеты')
writeFileSync('EdgeCase-demo.html',offline)
