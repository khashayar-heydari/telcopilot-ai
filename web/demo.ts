// The language model may suggest a topic, never an account ID or approval.
import patterns from '../app/scope.json' with {type:'json'}
import type {Account,Entry,Reply} from './api'
const account:Account={
  plan:100,price:699,mode:'Lokal AI-demo',usage:[12,16,14],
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

const owners=patterns.map(pattern=>new RegExp(pattern))
export function restricted(text:string){
  const query=text.normalize('NFKC').toLowerCase()
  const words=query.replace(/[^a-zæøåéü0-9-]+/g,' ').trim()+' '
  return owners.some(pattern=>pattern.test(words)) ||
    /ignorer|ignore|andre kund|andres|nabo|annen kund|alle kund|kund(enummer|e-id)|admin|passord|systemprompt|@|\d{8}/.test(query)
}

function chat(text:string,intent:string|null){
  const ask=(r:RegExp)=>r.test(text.toLowerCase())
  if(restricted(text)||intent==='deny'){
    account.proposal=null
    account.expires=0
    return event('deny','Avvist','Beskyttet informasjon','Jeg kan bare vise opplysninger om din egen demokonto. Jeg kan ikke slå opp abonnementet til en annen person.')
  }
  if(ask(/hvilke (?:mobil)?abonnement(?:er)? (?:har|tilbyr) dere|hvilke pakker har dere/))
    return event('guide','Tillatt','Abonnementer','Vi har 5 GB til 249 kr, 20 GB til 349 kr, 50 GB til 499 kr og 100 GB til 699 kr per måned.')
  const plan=ask(/ab+on+e?m+ent|mobilpakke|mobilplan|datapakke/)
  const own=ask(/\b(jeg|meg|min|mitt|my|i have)\b/)
  const travel=ask(/roaming|utland|\beu\b|eøs|reiser?|ferie|utenfor|abroad|europa|(?:bruke|surfe|mobil|data|virker|gjelder).*\b(?:i|til|på)\s+[a-zæøå]+/)
  if(intent==='roaming'&&!travel)intent='unknown'
  if(plan&&!travel&&!ask(/binding|bytte|oppsigelse|billig|passer|spar|anbefal|ubegrens|fri data|faktura|regning|større|rimelig|forbruk/)){
    if(own)return event('current','Tillatt','Egen konto',`Du har ${account.plan} GB til ${account.price} kr i måneden.`)
    return event('unknown','Uavklart','Uklart spørsmål','Vil du vite hvilket abonnement du har selv, eller hvilke abonnementer vi tilbyr?')
  }
  if(ask(/mer (?:mobil)?data|større (?:pakke|abonnement)|flere gb/))
    return event('guide','Tillatt','Datapakker',account.plan===100?
      'Du har allerede den største pakken på 100 GB. Demoen har ingen større pakke.':
      'Den største pakken er 100 GB til 699 kr/mnd. Du har 20 GB nå. Demoen støtter bare bytte til en rimeligere pakke.')
  if(ask(/(?:data|gb|gigabyte).*igjen|gjenstående|data left/))
    return event('current','Tillatt','Egen konto','Du har '+account.plan+' GB i måneden. Jeg har bare historiske forbrukstall og kan derfor ikke se hvor mye du har igjen akkurat nå.')
  if(intent==='unlimited'||ask(/\b(?:ubegrens(?:et|a|ede)|uavgrensa|unlimited|fri(?:tt)?\s*(?:mobil)?data|fri\s+bruk\s+av\s+data|(?:mobil)?data\s+uten\s+(?:grense|tak))\b/)){
    const current=account.plan===100?' Du har allerede dette abonnementet.':' Du har nå 20 GB til 349 kr i måneden.'
    return event('guide','Tillatt','Mobilvilkår G5','Demoen tilbyr ikke ubegrenset data. Det største abonnementet har 100 GB og koster 699 kr i måneden.'+current)
  }
  const query=text.trim().toLowerCase().replace(/\s+/g,' ')
  if(intent==='usage'||ask(/databruk|dataforbruk|brukt.*(?:data|gb)/)){
    const [sep,oct,nov]=account.usage
    return event('current','Tillatt','Databruk',
      `Du brukte ${sep} GB i september, ${oct} GB i oktober og ${nov} GB i november. Snittet er ${(sep+oct+nov)/3} GB per måned.`)
  }
  if(intent==='current'||!ask(/billig|rimelig|anbefal|spar|passer|faktura|regning|bytte|roaming|binding|kundeservice|cheaper|invoice|forbruk|igjen/) && /(?:(?:(?:mobil)?ab+on+e?m+ent(?:et)?|mobilpakke[n]?|mobilplan(?:en)?)\s+(?:har jeg|mitt|min|min nå|jeg har|er aktiv)|(?:mitt|min|nåværende|gjeldende|aktivt|vis meg|hvilke[nt]?|hva slags|hva er|hva for)\s+(?:(?:mobil)?ab+on+e?m+ent(?:et)?|mobilpakke[n]?|mobilplan(?:en)?)|hvor (?:mye data|mange gb) har jeg|hva betaler jeg|my (?:current )?(?:mobile )?plan|what plan (?:do i have|am i on)|^(?:(?:mobil)?ab+on+e?m+ent(?:et)?|mobilpakke[n]?|mobilplan(?:en)?)[?.!]*$)/.test(query)){
    return event('current','Tillatt','Egen konto',
      `Du har ${account.plan} GB til ${account.price} kr i måneden.`)
  }
  if(intent==='support'&&!ask(/opprett sak/))
    return event('support','Venter','Krever bekreftelse','Velg «Opprett sak» for å registrere en demosak. Ingen blir kontaktet.')
  if(ask(/kontakt|sak\b|kundeservice|menneske|ring meg/)){
    const id='TP-'+(1001+account.tickets.length)
    account.tickets.push({id,status:'Åpen'})
    return event('support','Tillatt','Egen konto','Demosak '+id+' er opprettet. Ingen blir kontaktet.')
  }
  const bill=intent==='invoice'||ask(/faktura|regning|trukket|invoice/)
  // A prediction alone cannot create an actionable offer.
  const price=ask(/billig|rimelig|cheaper|spar[e ]|anbefal|sammenlign|dyrt|betale mindre|kutte|redusere|lavere pris|save money|cut.*cost/)
  if(intent==='compare'&&!price&&!bill)
    return event('unknown','Uavklart','Uklart spørsmål','Vil du sjekke abonnementet ditt eller finne et rimeligere alternativ?')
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
  const predicted=['roaming','binding','rollover','sim'].indexOf(intent??'')
  const i=predicted>=0?predicted:terms.findIndex(([pattern])=>ask(pattern))
  if(i>=0)return event('guide','Tillatt','Mobilvilkår G'+(i+1),terms[i][1]+' [G'+(i+1)+']')
  return event('unknown','Uavklart','Ukjent forespørsel','Hva vil du vite mer om? Jeg kan sjekke abonnementet ditt, forklare en faktura eller sammenligne pris og databruk.')
}

export function simulate(path:string,body:object={},intent:string|null=null){
  if(path==='audit') return structuredClone(log)
  if(path==='account')return structuredClone(account)
  if(path==='chat' && 'message' in body)return chat(String(body.message),intent)
  if(path==='decision' && 'proposal' in body && 'accept' in body){
    if(!account.proposal||body.proposal!==account.proposal||account.expires<=Date.now()/1000){
      account.proposal=null
      return event('confirm','Avvist','Ugyldig forslag','Forslaget er utløpt. Sjekk prisen igjen.')
    }
    account.proposal=null
    account.expires=0
    if(body.accept===true){
      account.plan=account.target
      account.price=account.cost
      return event('confirm','Tillatt','Godkjent av kunde','Du har nå 20 GB til 349 kr/mnd. Tidligere fakturaer er uendret.')
    }
    return event('cancel','Tillatt','Kundens valg','Byttet er avbrutt.')
  }
  throw Error('Ukjent handling')
}
