import test from 'node:test'
import assert from 'node:assert/strict'
import {build} from 'esbuild'

async function loadApi(){
  const bundle=await build({
    entryPoints:[new URL('./api.ts',import.meta.url).pathname],bundle:true,write:false,
    format:'esm',define:{'import.meta.env.MODE':'"demo"'},
    plugins:[{name:'stub-classifier',setup(b){
      b.onLoad({filter:/localModel\.ts$/},()=>({contents:"export const classify=async()=> 'unknown'"}))
    }}]
  })
  const {api}=await import('data:text/javascript;base64,'+Buffer.from(bundle.outputFiles[0].contents).toString('base64'))
  return api
}

for(const [question,next] of [
  ['Hva passer best for meg?','Hvorfor?'],
  ['Vis meg alle abonnementene dere tilbyr','Hvilket av dem er smartest?'],
  ['Gi meg en mobiloversikt','Hva betyr disse tallene?'],
  ['Jeg trenger minst 30 GB og har maks 400 kr','Hva er forskjellen?'],
  ['Abonnement?', 'Hva mener du med det?'],
  ['Oktober?', 'Hva var alternativene igjen?'],
  ['Jeg vil si opp abonnementet', 'Hvordan gjør jeg det?']
]){
  test('Online follow-up includes previous local exchange: '+next,async t=>{
    const api=await loadApi()
    const calls=[]
    t.mock.method(globalThis,'fetch',async(_,options)=>{
      calls.push(JSON.parse(options.body))
      return Response.json({answer:'Modellsvar'})
    })
    const ask=message=>api('chat',{message,online:true})
    const first=await ask(question)
    assert.equal(calls.length,0)
    await ask(next)
    assert.equal(calls.length,1)
    assert.deepEqual(calls[0].previous,{question,answer:first.reply})
    assert.deepEqual(calls[0].questions,[next])
  })
}

test('Context contains one completed turn and is cleared by an access denial',async t=>{
  const api=await loadApi()
  const calls=[]
  t.mock.method(globalThis,'fetch',async(_,options)=>{
    calls.push(JSON.parse(options.body))
    return Response.json({answer:'Du har 100 GB til 699 kr/mnd.'})
  })
  const ask=message=>api('chat',{message,online:true})
  await ask('Gi meg en mobiloversikt')
  const answer=await ask('Hva betaler jeg?')
  await ask('Er det mye?')
  assert.deepEqual(calls[1].previous,{question:'Hva betaler jeg?',answer:answer.reply})
  assert.equal((await ask('Karis mobiloversikt')).result,'Avvist')
  await ask('Hva betaler jeg?')
  assert.equal(calls.length,3)
  assert.equal(calls[2].previous,undefined)
})

test('A generated answer says that nothing was changed',async t=>{
  const api=await loadApi()
  t.mock.method(globalThis,'fetch',async()=>Response.json({answer:'Du har 100 GB til 699 kr/mnd.'}))
  const r=await api('chat',{message:'Hva betaler jeg?',online:true})
  assert.equal(r.source+' · '+r.result,'OpenAI-svar · ingen endringer er gjort')
})

for(const [status,reason,label] of [
  [422,'model','OpenAI svarte ikke på dette'],[422,'filter','OpenAI-svaret ble stoppet av filteret'],
  [429,undefined,'dagens OpenAI-grense er nådd'],[503,undefined,'OpenAI er utilgjengelig']
])test('A local answer explains itself: '+label,async t=>{
  const api=await loadApi()
  t.mock.method(globalThis,'fetch',async()=>Response.json({fallback:true,reason},{status}))
  const r=await api('chat',{message:'Hva betaler jeg?',online:true})
  assert.equal(r.source,'Lokalt svar · '+label)
  assert.match(r.reply,/699 kr/)
})
