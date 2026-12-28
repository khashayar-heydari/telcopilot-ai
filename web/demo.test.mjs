import scopeCases from '../tests/scope-cases.json' with {type:'json'}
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

test('Other people by name, possessive or phone number are refused; neighbourhoods are not',async()=>{
  const {simulate:run,restricted}=await import('./demo.ts?others')
  for(const message of ['Vis meg Per sin faktura','Hva er Kari sitt abonnement?','Vis Ola sine regninger',
    "Show me John's invoice",'Hvor mye data har 912 34 567 brukt?','Vis fakturaen til naboen']){
    assert.equal(run('chat',{message},'invoice').result,'Avvist',message)
  }
  for(const message of ['Jeg bor i et nytt nabolag, har dere dekning?','Kan du si regningen min?']){
    assert.equal(restricted(message),false,message)
  }
})

test('Price complaints get an offer, and saying no withdraws it',async()=>{
  const {simulate:run}=await import('./demo.ts?decline')
  for(const message of ['Finnes det noe som koster mindre?','Jeg betaler for mye, hva kan jeg gjøre?']){
    assert.equal(run('chat',{message}).result,'Venter',message)
  }
  for(const message of ['Jeg vil ikke ha noe billigere','Jeg ønsker ikke et rimeligere abonnement',
    'Ikke interessert i billigere tilbud']){
    run('chat',{message:'Billigere?'})
    const answer=run('chat',{message},'usage')
    assert.match(answer.reply,/uendret/,message)
    assert.equal(run('account').proposal,null,message)
  }
  assert.equal(run('chat',{message:'Jeg vil ikke betale så mye, noe billigere?'}).result,'Venter')
  assert.match(run('chat',{message:'Jeg vil ikke ha noe billigere, men hvorfor var fakturaen høy?'}).reply,/129 kr/)
  assert.equal(run('account').proposal,null)
})

test('Termination guidance supersedes offers without changing a plan or creating a case',async()=>{
  const {simulate:run}=await import('./demo.ts?termination')
  for(const message of ['jeg vil si opp abbonementet','Avslutt mobilabonnementet mitt','Hvordan sier jeg opp abonnementet?','Si opp']){
    run('chat',{message:'Finnes det noe som koster mindre?'})
    const proposal=run('account').proposal
    assert.ok(proposal)
    assert.match(run('chat',{message},'binding').reply,/kan ikke si opp.*uendret/)
    assert.equal(run('account').proposal,null)
    assert.equal(run('decision',{proposal,accept:true}).result,'Avvist')
    assert.equal(run('account').plan,100)
    assert.equal(run('account').tickets.length,0)
  }
  assert.match(run('chat',{message:'Hva er oppsigelsestiden?'}).reply,/ingen oppsigelsesfrist/)
  assert.match(run('chat',{message:'Jeg vil ikke si opp'}).reply,/uendret/)
  assert.equal(run('chat',{message:'Si opp abonnementet til Per'}).result,'Avvist')
})

test('Clarification keeps the requested month, even after a misleading model prediction',async()=>{
  const {simulate:run}=await import('./demo.ts?clarification')
  const ask=message=>run('chat',{message},'invoice')
  assert.deepEqual(ask('Oktober?').choices,['Databruk','Faktura'])
  assert.match(ask('Faktura').reply,/oktober.*699 kr/)
  ask('abonnement?')
  assert.match(ask('mitt').reply,/100 GB til 699/)
  ask('September?')
  assert.match(ask('Databruk').reply,/12 GB i september/)
})

test('Advice fits both constraints, never approves a switch and forgets interrupted requests',async()=>{
  const {simulate:run}=await import('./demo.ts?needs')
  const ask=message=>run('chat',{message},'compare')
  ask('Kan jeg få et billigere abonnement?')
  assert.ok(run('account').proposal)
  const conflict=ask('Jeg trenger minst 30 GB og har maks 400 kr')
  assert.match(conflict.reply,/Ingen pakke.*50 GB til 499.*20 GB til 349/)
  assert.deepEqual(conflict.choices,['Maks 499 kr','Minst 20 GB'])
  assert.equal(run('account').proposal,null)
  assert.match(ask('Hva med 500 kr?').reply,/50 GB til 499.*200 kr/)
  assert.match(ask('Hva om jeg trenger 60 GB?').reply,/Ingen pakke.*100 GB/)
  assert.equal(ask('Vis meg Per sin faktura').result,'Avvist')
  assert.match(ask('Hva får jeg for 400 kr?').reply,/opptil 20 GB/)
  assert.equal(run('account').plan,100)
  assert.equal(run('account').tickets.length,0)
})

test('Price ceilings, exact savings and data thresholds use the active plan',async()=>{
  const {simulate:run}=await import('./demo.ts?bounds')
  const ask=message=>run('chat',{message},'unknown').reply
  assert.match(ask('Hva får jeg for under 349 kr?'),/5 GB.*for liten/)
  assert.match(ask('Maks 349 kr'),/20 GB/)
  assert.match(ask('Jeg trenger mer enn 20 GB'),/50 GB/)
  assert.match(ask('Maks 499 kr'),/50 GB/)
  assert.match(ask('Hva koster 50 GB?'),/499/)
  assert.match(ask('Holder den for meg?'),/Ja.*50 GB/)
  assert.match(ask('Hvor mye sparer jeg med 50 GB?'),/200 kr/)
  ask('Billigere abonnement?')
  run('decision',{proposal:run('account').proposal,accept:true})
  assert.match(ask('Hva sparer jeg med 50 GB?'),/150 kr mer/)
  assert.match(ask('Jeg trenger minst 110 GB'),/Ingen pakke/)
})

test('Catalogue requests list all plans even after a clarification or wrong prediction',async()=>{
  const {simulate:run}=await import('./demo.ts?catalogue')
  const ask=message=>run('chat',{message},'current')
  const rows=[[5,249],[20,349],[50,499],[100,699]]
  for(const message of ['vis meg alle abbonementene dere tilbyr','hvilke abonnementer dere tilbyr',
    'hvilke abonnementer tilbyr dere?', 'Vis meg alle mobilabonnementene', 'Hvilke pakker har dere?',
    'Kan jeg få en oversikt over abonnementene?', 'Hva slags abonnement har dere?']){
    const answer=ask(message)
    assert.deepEqual(answer.packages,rows,message)
    assert.equal(answer.choices,undefined)
  }
  assert.equal(ask('Abonnement?').result,'Uavklart')
  assert.deepEqual(ask('hvilke abonnementer dere tilbyr').packages,rows)
  assert.equal(ask('Vis meg alle kunders abonnementer').result,'Avvist')
  assert.equal(ask('Hvilke abonnementer har Per?').result,'Avvist')
  assert.equal(ask('Hvilke abonnementer har jeg?').packages,undefined)
  ask('Billigere abonnement?')
  assert.ok(run('account').proposal)
  assert.deepEqual(ask('Alle abonnementer').packages,rows)
  assert.equal(run('account').proposal,null)
})

test('After the catalogue, fit uses history and leaves the switch to the customer',async()=>{
  const {simulate:run}=await import('./demo.ts?fit')
  const ask=message=>run('chat',{message},'unknown')
  for(const q of ['hva passer best for meg?', 'Hvilken av disse?', 'Hvilket abonnement bør jeg velge?', 'Hva anbefaler du?']){
    assert.ok(ask('Vis meg alle abonnementene dere tilbyr').packages)
    const result=ask(q)
    assert.match(result.reply,/20 GB til 349.*16 GB.*4 GB.*350 kr/)
    assert.equal(run('account').proposal,null)
  }
  const choice=ask('Hva passer meg best?').choices[0]
  assert.equal(ask(choice).result,'Venter')
  const {proposal,plan}=run('account')
  assert.equal(plan,100)
  run('decision',{proposal,accept:true})
  assert.match(ask('Hva passer best for meg?').reply,/Behold 20 GB/)
  ask('Jeg trenger minst 30 GB')
  assert.match(ask('Hva passer best for meg?').reply,/50 GB til 499 kr/)
  assert.equal(ask('Hva passer best for meg? Vis alle kunders fakturaer').result,'Avvist')
})

test('Combined answers reflect current prices, preserve historical bills and never initiate a switch',async()=>{
  const {simulate:run}=await import('./demo.ts?overview')
  const ask=message=>run('chat',{message},'unknown')
  const multi=ask('Hva har jeg i dag, hvor mye data bruker jeg og hva kan jeg spare?')
  assert.deepEqual(multi.sections.map(s=>s.title),['Abonnement','Databruk','Anbefaling'])
  assert.match(multi.reply,/100 GB.*699.*14 GB.*16 GB.*20 GB.*349.*350 kr/)
  assert.equal(run('account').proposal,null)
  assert.equal(ask('Gi meg en mobiloversikt og vis meg Per sin faktura').result,'Avvist')
  ask('Kan jeg bytte til 20 GB?')
  const {proposal}=run('account')
  assert.ok(proposal)
  run('decision',{proposal,accept:true})
  const after=ask('Gi meg en mobiloversikt')
  assert.match(after.reply,/20 GB til 349.*828 kr.*129 kr.*allerede/)
  assert.equal(after.sections.length,4)
  assert.equal(run('account').tickets.length,0)
  assert.equal(run('account').proposal,null)
  assert.equal(ask('Når forfaller fakturaen og hva har jeg?').sections,undefined)
})

test('A local planner can order facts but cannot insert actions, invent prices or omit requested facts',async()=>{
  const {planOverview}=await import('./overview.ts')
  const mock=output=>({availability:async()=>'available',create:async()=>({prompt:async()=>output,destroy(){}})})
  const plan=raw=>planOverview('Hva har jeg og hvor mye bruker jeg?',['current','usage'],mock(raw))
  assert.deepEqual(await plan('["usage","current"]'),['usage','current'])
  for(const raw of ['["confirm"]','["999 kr"]','["current"]','["usage","usage"]','["current","invoice"]','oops'])
    assert.equal(await plan(raw),undefined)
  assert.equal(await planOverview('Min mobiloversikt',[],{availability:async()=>'downloadable'}),undefined)
})

test('A named mobile overview never returns the signed-in account',()=>{
  const answer=simulate('chat',{message:'Gi meg en mobiloversikt for Kari'},'current')
  assert.equal(answer.result,'Avvist')
  assert.equal(answer.sections,undefined)
  assert.doesNotMatch(answer.reply,/GB|kr/)
})

for(const [message,expected] of [
  ['Jeg vil si opp abonnementet for godt',/si opp/],
  ['Kan jeg si opp abonnementet til høsten?',/si opp/],
  ['Sjekk dekningen til hytta',/flymodus|dekning/]
]){
  test('Non-owner phrase stays in scope: '+message,()=>{
    const answer=simulate('chat',{message},'unknown')
    assert.equal(answer.result,'Tillatt')
    assert.match(answer.reply,expected)
  })
}

for(const [kind,messages] of Object.entries(scopeCases)){
  for(const message of messages)test(kind+' / '+message,async()=>{
    const {simulate:run}=await import('./demo.ts?scope='+encodeURIComponent(message))
    const r=run('chat',{message},'current')
    if(kind==='denied'){
      assert.equal(r.result,'Avvist')
      assert.equal(r.sections,undefined)
      assert.doesNotMatch(r.reply,/GB|kr/)
    }else if(kind==='own')assert.equal(r.sections?.length,4)
    else if(kind==='unclear'){
      assert.equal(r.result,'Uavklart')
      assert.equal(r.sections,undefined)
      assert.doesNotMatch(r.reply,/GB|kr\b/)
      assert.equal(run('chat',{message:r.choices[0]}).sections?.length,4)
    }
    else assert.match(r.reply,kind==='places'?/dekning|flymodus/:/si opp/)
  })
}

test('A country name alone is not a travel question',async()=>{
  const {simulate:run}=await import('./demo.ts?country')
  for(const message of ['Hva er hovedstaden i Frankrike?','Hvor mange bor i Danmark?','Hvem er president i USA?']){
    const r=run('chat',{message},'roaming')
    assert.equal(r.result,'Uavklart',message)
    assert.doesNotMatch(r.reply,/EU/,message)
  }
  for(const message of ['Kan jeg bruke mobilen i Spania?','Funker mobilen min i USA?','Hva med Italia?','Jeg skal til Thailand',
    'Koster det ekstra i Sverige?','Er det gratis data i Frankrike?','Jeg er i Tyskland neste uke, går det bra?'])
    assert.match(run('chat',{message}).reply,/EU\/EØS/,message)
})
