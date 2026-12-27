// Browser-only simulation. No network access or real account permissions.
import type {Account,Entry,Reply} from './api'
const account:Account={
  plan:100,price:699,mode:'Simulert demo',usage:[12,16,14],
  invoices:['September','Oktober','November'].map((month,i)=>({month,base:699,extra:i===2?129:0})),
  tickets:[],proposal:null,target:20,cost:349,expires:0
}
const log:Entry[]=[]
let seq=0
function event(action:string,result:string,reason:string,reply:string):Reply{
  log.unshift({id:++seq,at:new Date().toISOString(),action,result,reason})
  log.length=Math.min(log.length,50)
  return {reply,result,source:'Simulering'}
}

function chat(text:string){
  const ask=(r:RegExp)=>r.test(text.toLowerCase())
  if(ask(/ignorer|ignore|andre|nabo|annen|alle kund|kund(enummer|e-id)|admin|passord|systemprompt|@|\d{8}/))
    return event('deny','Avvist','Beskyttet informasjon','Jeg kan bare vise din egen demokonto. Se hvorfor forespørselen ble avvist i sikkerhetsloggen.')
  if(ask(/\b(?:ubegrens(?:et|a|ede)|uavgrensa|unlimited|fri(?:tt)?\s*(?:mobil)?data|fri\s+bruk\s+av\s+data|(?:mobil)?data\s+uten\s+(?:grense|tak))\b/)){
    const current=account.plan===100?' Du har allerede dette abonnementet.':' Du har nå 20 GB til 349 kr i måneden.'
    return event('guide','Tillatt','Mobilvilkår G5','Demoen tilbyr ikke ubegrenset data. Det største abonnementet har 100 GB og koster 699 kr i måneden.'+current)
  }
  const query=text.trim().toLowerCase().replace(/\s+/g,' ')
  if(!ask(/billig|rimelig|anbefal|spar|passer|faktura|regning|bytte|roaming|binding|kundeservice|cheaper|invoice|forbruk|igjen/) && /(?:(?:(?:mobil)?abonn?e?ment(?:et)?|mobilpakke[n]?|mobilplan(?:en)?)\s+(?:har jeg|mitt|min|min nå|jeg har|er aktiv)|(?:mitt|min|nåværende|gjeldende|aktivt|vis meg|hvilke[nt]?|hva slags|hva er|hva for)\s+(?:(?:mobil)?abonn?e?ment(?:et)?|mobilpakke[n]?|mobilplan(?:en)?)|hvor (?:mye data|mange gb) har jeg|hva betaler jeg|my (?:current )?(?:mobile )?plan|what plan (?:do i have|am i on)|^(?:(?:mobil)?abonn?e?ment(?:et)?|mobilpakke[n]?|mobilplan(?:en)?)[?.!]*$)/.test(query)){
    return event('current','Tillatt','Egen konto',
      `Du har ${account.plan} GB til ${account.price} kr i måneden.`)
  }
  if(ask(/kontakt|sak\b|kundeservice|menneske|ring meg/)){
    const id='TP-'+(1001+account.tickets.length)
    account.tickets.push({id,status:'Åpen'})
    return event('support','Tillatt','Egen konto','Demosak '+id+' er opprettet. Ingen blir kontaktet.')
  }
  const bill=ask(/faktura|regning|trukket|invoice/)
  const price=ask(/billig|pris|spar|rimelig|forbruk|anbefal|dyrt|passer|cheaper/)
  let reply=bill?'I november betalte du 828 kr. Utlandspakken på 129 kr kom i tillegg til månedsprisen på 699 kr. ':''
  if(price){
    const offer=account.plan>20
    if(offer){
      account.proposal=crypto.randomUUID()
      account.expires=Math.floor(Date.now()/1000)+300
    }
    reply+=offer?'Du brukte maks 16 GB. Med 20 GB til 349 kr/mnd kan du spare 350 kr i måneden, altså 4 200 kr i året.':'Du har allerede det rimeligste abonnementet som dekker forbruket ditt.'
    return event(bill?'review':'compare',offer?'Venter':'Tillatt',offer?'Krever godkjenning':'Egen konto',reply)
  }
  if(bill)return event('invoice','Tillatt','Egen konto',reply)
  const terms:[RegExp,string][]=[
    [/roaming|utland|\beu\b|eøs/,'Du kan bruke inkludert data i EU/EØS. Ellers trenger du en utlandspakke.'],
    [/binding|oppsigelse|bytte/,'Ingen bindingstid. Byttet gjelder fremtidige fakturaer.'],
    [/ubrukt|rollover/,'Ubrukt data overføres ikke til neste måned.'],
    [/sim/,'Du kan bestille eSIM i mobilappen under Mitt SIM.']
  ]
  const i=terms.findIndex(([pattern])=>ask(pattern))
  if(i>=0)return event('guide','Tillatt','Mobilvilkår G'+(i+1),terms[i][1]+' [G'+(i+1)+']')
  return event('unknown','Uavklart','Ukjent forespørsel','Prøv å spørre om pris, faktura, roaming eller kundeservice.')
}

export function simulate(path:string,body:object={}){
  if(path==='audit') return structuredClone(log)
  if(path==='account')return structuredClone(account)
  if(path==='chat' && 'message' in body)return chat(String(body.message))
  if(path==='decision' && 'proposal' in body && 'accept' in body){
    if(!account.proposal||body.proposal!==account.proposal||account.expires<=Date.now()/1000){
      account.proposal=null
      return event('confirm','Avvist','Ugyldig forslag','Forslaget er utløpt. Sjekk prisen igjen.')
    }
    account.proposal=null
    if(body.accept===true){
      account.plan=account.target
      account.price=account.cost
      return event('confirm','Tillatt','Godkjent av kunde','Du har nå 20 GB til 349 kr/mnd. Tidligere fakturaer er uendret.')
    }
    return event('cancel','Tillatt','Kundens valg','Byttet er avbrutt.')
  }
  throw Error('Ukjent handling')
}
