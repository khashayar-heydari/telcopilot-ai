import wasm from './node_modules/onnxruntime-web/dist/ort-wasm-simd-threaded.wasm?url'
import runtime from './node_modules/onnxruntime-web/dist/ort-wasm-simd-threaded.mjs?url'

async function bootstrap(){
  const {loadEncoder}=await import('./encoder')
  return loadEncoder(async file=>{
    const response=await fetch('/model/'+file,{signal:AbortSignal.timeout(45000)})
    if(!response.ok)throw Error('Missing model asset')
    return response.arrayBuffer()
  },wasm,new URL(runtime,location.href).href)
}
let ready:ReturnType<typeof bootstrap>|undefined
export async function classify(text:string){
  ready??=bootstrap()
  try{
    const predict=await ready
    const {score,margin,label}=await predict(text)
    return score>=0.61 && (margin>=0.035||score>=0.86) ? label : 'unknown'
  }catch(error){
    console.error("MiniLM initialization failed",String(error))
    ready=undefined
    return null
  }
}
