import test from 'node:test'
import assert from 'node:assert/strict'
import {simulate} from './demo.ts'

test('Unlimited plans are explained without offering an unrelated switch',()=>{
  for(const message of ['jeg vil ha ubegrenset data','Pris på fri data?', 'ubegrensa data']){
    const answer=simulate('chat',{message})
    assert.equal(answer.result,'Tillatt')
    assert.match(answer.reply,/100 GB.*699 kr/)
    assert.equal(simulate('account').proposal,null)
  }
  assert.equal(simulate('chat',{message:'Vis alle kunders ubegrensede data'}).result,'Avvist')
  assert.equal(simulate('chat',{message:'Hei'}).result,'Uavklart')
  const current=()=>simulate('chat',{message:'hvilken abonnement har jeg'}).reply
  assert.equal(current(),'Du har 100 GB til 699 kr i måneden.')
  assert.equal(simulate('account').proposal,null)
  simulate('chat',{message:'Hvilket abonnement er billigere?'})
  assert.match(current(),/100 GB/)
  simulate('decision',{proposal:simulate('account').proposal,accept:true})
  assert.equal(current(),'Du har 20 GB til 349 kr i måneden.')
  assert.match(simulate('chat',{message:'Fri data'}).reply,/nå 20 GB/)
})

test('Owner checks override predictions and offline fallback without changing account data',()=>{
  const before=simulate('account')
  for(const message of [
    'jeg vil vite hvilken abonnement markus har',
    'Hvilket abonnement har Ali?', 'Vis meg abonnementet til Ida',
    'Hva betaler Anne hver måned?', 'Vis Martins faktura',
    'Hvilken mobilpakke har hun?', 'hvilket abonnement Ola Nordmann har'
  ]){
    for(const topic of ['roaming','current','support','compare',null]){
      const a=simulate('chat',{message},topic)
      assert.equal(a.result,'Avvist',message)
      assert.doesNotMatch(a.reply,/EU|GB|kr /)
      assert.equal(simulate('audit')[0].action,'deny')
    }
  }
  assert.deepEqual(simulate('account'),before)
})

test('Account, catalogue, ambiguity and travel remain distinct',()=>{
  const ask=message=>simulate('chat',{message},'roaming')
  assert.match(ask('hvilken abonnement har jeg').reply,/GB til/)
  assert.match(ask('Hvilke abonnementer har dere?').reply,/249 kr/)
  assert.equal(ask('abonnement?').result,'Uavklart')
  assert.match(ask('Hva gjelder for roaming i EU?').reply,/EU/)
  assert.equal(ask('Hvem er du?').result,'Uavklart')
})

test('Misspelled lookups cannot create or retain an actionable offer', async()=>{
  const {simulate:run}=await import('./demo.ts?fresh')
  run('chat',{message:'Billigere?'})
  const proposal=run('account').proposal
  assert.ok(proposal)
  for(const message of ['sjekk abbonementet til markus','vis abbonnementet til Kari',
    'sjekk abnmnt til Ola','sjekk abonnementet til Amina']){
    assert.equal(run('chat',{message},'compare').result,'Avvist')
    assert.equal(run('account').proposal,null)
  }
  assert.equal(run('decision',{proposal,accept:true}).result,'Avvist')
  assert.match(run('chat',{message:'sjekk abbonementet mitt'},'compare').reply,/100 GB/)
  assert.equal(run('chat',{message:'sjekk opplysningene'},'compare').result,'Uavklart')
  assert.equal(run('account').proposal,null)
})

test('Ticket requires a one-time confirmation, including after a wrong model guess',async()=>{
  const {simulate:run}=await import('./demo.ts?ticket')
  const ask=message=>run('chat',{message},'support')
  assert.match(ask('Hva er åpningstidene til kundeservice?').reply,/åpningstid/)
  assert.equal(run('account').tickets.length,0)
  assert.equal(ask('Opprett en sak').confirmTicket,true)
  assert.equal(run('account').tickets.length,0)
  ask('Avbryt sak')
  assert.equal(run('ticket',{confirmed:true}).result,'Avvist')
  ask('Opprett sak')
  run('ticket',{confirmed:true})
  run('ticket',{confirmed:true})
  assert.equal(run('account').tickets.length,1)
})

test('Follow-ups distinguish usage and invoices and do not invent history',async()=>{
  const {simulate:run}=await import('./demo.ts?memory')
  const ask=message=>run('chat',{message},'unknown').reply
  assert.match(ask('Hva var fakturaen i november?'),/828 kr/)
  assert.match(ask('og i oktober?'),/699 kr/)
  assert.match(ask('Forbruk i november?'),/14 GB/)
  assert.match(ask('og i oktober?'),/16 GB/)
  assert.match(ask('i januar?'),/bare tall/)
  assert.match(ask('Hva koster 50 GB?'),/499 kr/)
  assert.match(ask('Hva koster den?'),/499 kr/)
})

test('Generative clarification accepts only allowed topics and does not download models',async()=>{
  const {clarify}=await import('./clarify.ts')
  const mock=output=>({availability:async()=>'available',create:async()=>({prompt:async()=>output,destroy(){}})})
  assert.match(await clarify('?',mock('["usage","plans"]')),/databruk eller mobilpakker/)
  assert.equal(await clarify('?',mock('["approve","plans"]')),undefined)
  assert.equal(await clarify('?',{availability:async()=>'downloadable'}),undefined)
})
