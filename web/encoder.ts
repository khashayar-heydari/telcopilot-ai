import * as ort from 'onnxruntime-web/wasm'

type Vocabulary = [string,number][]
type Read = (file:string)=>Promise<ArrayBuffer>

// Unigram segmentation: find the most likely sequence of subwords in each word.
export function makeTokenizer(vocab:Vocabulary){
  const table=new Map(vocab.map(([piece,score],id)=>[piece,{score,id}]))
  const longest=Math.max(...vocab.map(([piece])=>piece.length))
  return (text:string)=>{
    const ids=[0]
    for(const word of text.normalize('NFKC').toLowerCase().trim().split(/\s+/)){
      const s='▁'+word
      const best=[0],previous:number[]=[],token:number[]=[]
      for(let i=0;i<s.length;i++){
        for(let j=i+1;j<=Math.min(s.length,i+longest);j++){
          const part=table.get(s.slice(i,j))
          if(!part && j!==i+1)continue
          const score=best[i]+(part?.score??-30)
          if(best[j]===undefined||score>best[j]){
            best[j]=score;previous[j]=i;token[j]=part?.id??3
          }
        }
      }
      const pieces=[]
      for(let end=s.length;end>0;end=previous[end])pieces.push(token[end])
      ids.push(...pieces.reverse())
      if(ids.length>=95)break
    }
    return [...ids.slice(0,95),2]
  }
}

export async function loadEncoder(read:Read,wasm?:string,runtime?:string){
  ort.env.wasm.numThreads=1
  if(runtime)ort.env.wasm.wasmPaths={mjs:runtime}
  if(wasm)ort.env.wasm.wasmBinary=await (await fetch(wasm)).arrayBuffer()
  const json=async(path:string)=>JSON.parse(new TextDecoder().decode(await read(path)))
  const {labels,parts}:{labels:string[],parts:string[]}=await json('index.json')
  const [tokens,vectors,...chunks]=await Promise.all([json('tokens.json'),read('vectors.bin'),...parts.map(read)])
  const tokenize=makeTokenizer(tokens.model.vocab)
  const refs=new Float32Array(vectors)
  const bytes=new Uint8Array(await new Blob(chunks).arrayBuffer())
  const session=await ort.InferenceSession.create(bytes,{executionProviders:['wasm']})
  return async(text:string)=>{
    const ids=tokenize(text)
    const tensor=(a:number[])=>new ort.Tensor('int64',BigInt64Array.from(a.map(BigInt)),[1,a.length])
    const result=await session.run({input_ids:tensor(ids),attention_mask:tensor(ids.map(()=>1)),
      token_type_ids:tensor(ids.map(()=>0))})
    const hidden=result.last_hidden_state.data as Float32Array
    const v=new Float32Array(384)
    for(let i=0;i<hidden.length;i++)v[i%384]+=hidden[i]
    const norm=Math.hypot(...v)
    const scores=new Map<string,number>()
    labels.forEach((label,k)=>{
      let dot=0
      for(let j=0;j<v.length;j++)dot+=v[j]*refs[k*v.length+j]
      scores.set(label,Math.max(scores.get(label)??-1,dot/norm))
    })
    const [[label,score],[,second]]=[...scores].sort((a,b)=>b[1]-a[1])
    return {label,score,margin:score-second}
  }
}
