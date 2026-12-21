function createEncoder(){
 const data=/*weights*/
 const vocab=new Map(/*vocabulary*/.map((s,i)=>[s,i]))
 const weights={}
 function bytes(str){
 const s=atob(str),b=new Int8Array(s.length)
 for(let i=0;i<s.length;i++)b[i]=s.charCodeAt(i)
 return b
 }
 let words,scale
 for(const [key,[width,q,s]] of Object.entries(data)){
 const b=bytes(q),k=new Float32Array(bytes(s).buffer)
 if(key==='embeddings.word_embeddings.weight'){words=b;scale=k;continue}
 const values=new Float32Array(b.length)
 for(let j=0;j<b.length;j++)values[j]=b[j]*k[Math.floor(j/width)]
 weights[key]=values
 }
 function tokenize(text){
 const ids=[2]
 for(const word of text.match(/[\p{L}\p{N}]+|[^\s]/gu)||[]){
 let i=0
 while(i<word.length){
 let j=word.length
 while(j>i&&!vocab.has((i?'##':'')+word.slice(i,j)))j--
 if(j===i){ids.push(1);break}
 ids.push(vocab.get((i?'##':'')+word.slice(i,j)));i=j
 if(ids.length>=47)return ids.concat(3)
 }
 }
 return ids.slice(0,47).concat(3)
 }
 function dense(x,key){
 const W=weights[key+'.weight'],y=weights[key+'.bias'].slice()
 for(let i=0,k=0;i<y.length;i++){
 let sum=y[i]
 for(let j=0;j<x.length;j++)sum+=x[j]*W[k++]
 y[i]=sum
 }
 return y
 }
 function normalize(x,key,res){
 const w=weights[key+'.weight'],b=weights[key+'.bias']
 let sum=0,sq=0
 for(let i=0;i<312;i++){
 if(res)x[i]+=res[i]
 sum+=x[i];sq+=x[i]*x[i]
 }
 const mean=sum/312,sd=Math.sqrt(sq/312-mean*mean+1e-12)
 for(let i=0;i<312;i++)x[i]=(x[i]-mean)/sd*w[i]+b[i]
 return x
 }
 return text=>{
 let X=tokenize(text).map((id,p)=>{
 const x=new Float32Array(312)
 for(let j=0;j<312;j++)x[j]=words[id*312+j]*scale[id]+weights['embeddings.position_embeddings.weight'][p*312+j]+weights['embeddings.token_type_embeddings.weight'][j]
 return normalize(x,'embeddings.LayerNorm')
 })
 for(let l=0;l<3;l++){
 const a='encoder.layer.'+l+'.',att=a+'attention.'
 const project=k=>X.map(x=>dense(x,att+'self.'+k))
 const K=project('key'),V=project('value')
 X=(l===2?X.slice(0,1):X).map(x=>{
 const Q=dense(x,att+'self.query'),y=new Float32Array(312)
 for(let h=0;h<312;h+=26){
 const logits=K.map(k=>{let z=0;for(let j=h;j<h+26;j++)z+=k[j]*Q[j];return z/Math.sqrt(26)})
 const max=Math.max(...logits),e=logits.map(z=>Math.exp(z-max)),sum=e.reduce((a,b)=>a+b,0)
 for(let i=0;i<V.length;i++)for(let j=h;j<h+26;j++)y[j]+=V[i][j]*e[i]/sum
 }
 const u=normalize(dense(y,att+'output.dense'),att+'output.LayerNorm',x)
 const v=dense(u,a+'intermediate.dense').map(z=>0.5*z*(1+Math.tanh(0.79788456*(z+0.044715*z*z*z))))
 return normalize(dense(v,a+'output.dense'),a+'output.LayerNorm',u)
 })
 }
 const len=Math.hypot(...X[0])
 return X[0].map(z=>z/len)
 }
}
