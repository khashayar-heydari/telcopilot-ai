import test from 'node:test'
import assert from 'node:assert/strict'
import {build} from 'esbuild'

test('Why after local advice stays grounded even with OpenAI enabled',async t=>{
  const bundle=await build({
    entryPoints:[new URL('./api.ts',import.meta.url).pathname],bundle:true,write:false,
    format:'esm',define:{'import.meta.env.MODE':'"demo"'},
    plugins:[{name:'stub-classifier',setup(b){
      b.onLoad({filter:/localModel\.ts$/},()=>({contents:"export const classify=async()=> 'unknown'"}))
    }}]
  })
  const {api}=await import('data:text/javascript;base64,'+Buffer.from(bundle.outputFiles[0].contents).toString('base64'))
  const fetch=t.mock.method(globalThis,'fetch',async()=>Response.json({answer:'Mangler kontekst'}))
  const ask=message=>api('chat',{message,online:true})
  assert.match((await ask('Hva passer best for meg?')).reply,/20 GB/)
  const why=await ask('Hvorfor?')
  assert.equal(fetch.mock.callCount(),0)
  assert.match(why.reply,/16 GB.*20 GB/)
})
