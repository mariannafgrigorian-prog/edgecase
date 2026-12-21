import fs from 'node:fs'
const read=p=>fs.readFileSync(p,'utf8')
const dir='EdgeCase-Hybrid/'
fs.mkdirSync(dir,{recursive:true})
const manifest=JSON.parse(read('EdgeCase-AI/manifest.json'))
manifest.name='EdgeCase · Hybrid'
manifest.id='1580294738105264915'
fs.writeFileSync(dir+'manifest.json',JSON.stringify(manifest,null,2))
let code=read('EdgeCase-AI/code.js')
.replace('candidates.push({text:', 'candidates.push({box:item.node.absoluteBoundingBox,text:')
.replace("if(m.kind==='ready')","if(m.kind==='webDemo')return figma.openExternal('https://mariannafgrigorian-prog.github.io/edgecase/')\n if(m.kind==='ready')")
.replace('width:410','width:560')
.replaceAll('name:frames[i].name','frame:i,name:frames[i].name').replace('const frames=selected()','const frames=selected().sort((a,b)=>b.width-a.width)')
.replace('function refresh(){','let generation=0;function refresh(){generation++;')
.replace('||!phrases.length','').replace('phrases.length>30','phrases.length>100').replace('и введите 1–30 строк','и введите до 100 строк')
.replace("send({kind:'result',rows,candidates})","return renderFrames(frames,layers,rows,candidates,++generation).catch(e=>send({kind:'error',text:String(e)}))")
fs.writeFileSync(dir+'code.js',code+read('visual-main.js'))
const core=read('docs/vendor/tesseract-core-lstm.wasm.js')
const visual=read('visual-ui.js').replace('LANG_DATA',fs.readFileSync('docs/vendor/rus.traineddata.gz').toString('base64'))
const template=read('reviewer-template.html')
const demo=template.slice(template.indexOf('const reports='),template.indexOf("el('check').onclick")).replace('/*reports*/',()=>read('sample/demo.json').replaceAll('<','\\u003c'))
const html=read('hybrid.html')
.replace('<!--bank-->',()=>template.slice(template.indexOf('<section id="bank"'),template.indexOf('<section id="own"')))
.replace('/*demo*/',()=>demo)
.replace('/*logic*/',()=>read('context.js')+'\n'+read('hybrid-ui.js'))
.replace('/*engine*/',()=>[core,read('evidence.js'),visual,read('weights/runtime.js')].join('\n'))
new Function(html.split('<script>')[1].split('</script>')[0])
fs.writeFileSync(dir+'ui.html',html)
for(const name of ['NOTICE.txt','LICENSE.txt'])fs.copyFileSync('docs/vendor/'+name,dir+name)
fs.copyFileSync('EdgeCase-AI/MODEL.md',dir+'MODEL.md')


