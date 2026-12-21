import fs from 'node:fs'
const read=p=>fs.readFileSync(p,'utf8')
const buf=fs.readFileSync('weights/model.safetensors'),start=8+buf.readUInt32LE()
const header=JSON.parse(buf.subarray(8,start))
const tensors={}
for(const [name,t] of Object.entries(header)){
 if(!/^bert\.(encoder|embeddings)/.test(name)||t.dtype!=='F32')continue
 const size=t.shape.reduce((a,b)=>a*b)
 const x=new Float32Array(buf.buffer,buf.byteOffset+start+t.data_offsets[0],name.includes('position_embeddings')?312*48:size)
 const width=t.shape.at(-1),q=Buffer.alloc(x.length),scales=Buffer.alloc(4*x.length/width)
 for(let i=0;i<x.length;i+=width){
 let max=0
 for(let j=i;j<i+width;j++)max=Math.max(max,Math.abs(x[j]))
 scales.writeFloatLE(max/127,4*i/width)
 for(let j=i;j<i+width;j++)q[j]=Math.round(x[j]*127/max)
 }
 tensors[name.slice(5)]=[width,q.toString('base64'),scales.toString('base64')]
}
const vocab=read('weights/vocab.txt').split(/\r?\n/)
const bundle=read('rubert.js').replace('/*weights*/',()=>JSON.stringify(tensors)).replace('/*vocabulary*/',()=>JSON.stringify(vocab).replaceAll('<','\\u003c'))
fs.writeFileSync('weights/runtime.js',bundle)
