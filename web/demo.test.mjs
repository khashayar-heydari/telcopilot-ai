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
