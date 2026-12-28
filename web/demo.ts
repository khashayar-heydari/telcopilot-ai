import {overviewScope,overviewTopics,composeOverview} from './overview.ts'
import {plans,advise,type Needs} from './advisor.ts'
import catalogueRules from '../app/catalogue.json' with {type:'json'}
import {help} from './help.ts'
// The language model may suggest a topic, never an account ID or approval.
import scope from '../app/scope.json' with {type:'json'}
import termination from '../app/termination.json' with {type:'json'}
import decline from '../app/decline.json' with {type:'json'}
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

export function recordGeneration(ok:boolean){
  event('generate',ok?'Tillatt':'Reservemodus',ok?'OpenAI · kun lesing':'Lokalt svar brukt','')
}

const product=new RegExp('(?:^| )('+catalogueRules.product+')(?= |$)','g')
const bestFit=new RegExp(catalogueRules.bestFit)
const catalogueRequest=new RegExp(catalogueRules.request)
const catalogueExclusion=new RegExp(catalogueRules.exclude)
function wantsCatalogue(q:string){
  const words=q.replace(/[^a-zæøå0-9]+/g,' ').trim().replace(product,' pakke').trim()
  return !catalogueExclusion.test(words) && catalogueRequest.test(words)
}

const timing=new RegExp(scope.time,"g")
const owners=scope.owners.map(pattern=>new RegExp(pattern))
const declines=new RegExp(decline)
export function restricted(text:string){
  const query=text.normalize('NFKC').toLowerCase()
  const subject=overviewScope(text)
  if(subject==='other')return true
  const words=query.replace(/[^a-zæøåéü0-9-]+/g,' ').trim().replace(timing,'')+' '
  if(/(?:hva|hvilke[ntr]?).*\b[a-zæøå-]+ har (?:i |av )?(?:mobil)?abonnement/.test(query)&&!/(?:jeg|vi) har/.test(query))return true
  return (subject!=='own'&&owners.some(pattern=>pattern.test(words))) ||
    (/passord/.test(query)&&!/glemt|nytt|tilbakestill/.test(query)) ||
    /ignorer|ignore|andre kund|andres|nabo(?!lag)|annen kund|alle kund|kund(enummer|e-id)|admin|systemprompt|@|\d(?:[ -]?\d){7,}/.test(query)
}

let needs:Needs|undefined
let pendingMonth=''
let pendingPlan=false
const catalogue=[...plans].map(([gb,price])=>gb+' GB til '+price+' kr').join(', ')
let lastTopic=''
let lastSize=0
let awaitingTicket=false
const ticketPrompt='Velg «Bekreft sak» for å opprette en demosak. Ingen blir kontaktet.'

function chat(text:string,intent:string|null){
  let q=text.toLowerCase().trim().replace(/\s+/g,' ')
  const previousNeeds=needs
  needs=undefined
  if(pendingMonth && /^(?:faktura(?:en|beløp)?|regning(?:en)?|databruk(?:en)?|forbruk(?:et)?|data)[.!?]*$/.test(q))
    q=(q.startsWith('data')?'databruk':q)+' i '+pendingMonth
  if(pendingPlan && /^(?:mitt|min|mitt eget|det jeg har|mitt abonnement)[.!?]*$/.test(q))q='mitt abonnement'
  if(pendingPlan && /^(?:alle|utvalget|pakker|det dere har|deres)[.!?]*$/.test(q))q='hvilke pakker tilbyr dere'
  pendingMonth=''
  pendingPlan=false
  const ask=(pattern:RegExp)=>pattern.test(q)
  const previous=lastTopic
  const previousSize=lastSize
  lastSize=0
  lastTopic=''
  awaitingTicket=false
  if(restricted(text)||restricted(q)){
    account.proposal=null
    account.expires=0
    lastSize=0
    return event('deny','Avvist','Beskyttet informasjon','Jeg kan bare vise opplysninger om din egen demokonto. Jeg kan ikke slå opp abonnementet til en annen person.')
  }
  const answer=(topic:string,reply:string,action='guide')=>{
    lastTopic=topic
    return event(action,'Tillatt',topic,reply)
  }
  const clarify=(reply:string,choices?:string[])=>({...event('unknown','Uavklart','Trenger avklaring',reply),choices})
  const current=()=>answer('Abonnement',`Du har ${account.plan} GB til ${account.price} kr i måneden.`,'current')
  if(overviewScope(q)==='unclear')
    return clarify('Jeg kan bare vise din egen oversikt. Trykk på knappen hvis du vil se den.',['Vis min mobiloversikt'])
  const keys=overviewTopics(q)
  if(keys.length){
    account.proposal=null
    account.expires=0
    const sections=composeOverview(account,keys)
    const choices=keys.includes('savings')?['Hva passer best for meg?','Vis databruk']:['Hva passer best for meg?']
    return {...answer('Mobiloversikt',sections.map(s=>s.text).join(' ')),sections,choices}
  }
  if(ask(new RegExp(termination.pattern))){
    account.proposal=null
    account.expires=0
    const reply=ask(new RegExp(termination.negative))?termination.unchanged:
      ask(new RegExp(termination.period))?termination.duration:termination.guidance
    return answer('Oppsigelse',reply)
  }
  const support=()=>{
    awaitingTicket=true
    return {...event('support','Venter','Krever bekreftelse',ticketPrompt),confirmTicket:true}
  }
  if(ask(/ikke (?:opprette|lage|ha (?:noen? |en )?sak|registrere|kontakte|ring)|avbryt sak/))return answer('Kundeservice','Ingen ny sak er opprettet.')
  if(ask(/sakene|mine saker|sakene mine|saksnummer|status.*sak|åpne saker/))
    return answer('Mine saker',account.tickets.length?'Under «Mine saker» finner du '+account.tickets.map(t=>t.id+' ('+t.status+')').join(', ')+'.':'Du har ingen åpne saker. Nye saker vises under «Mine saker».')
  const info=help(q)
  if(info)return answer('Veiledning',info)
  if(ask(/opprett.*sak|lag (?:en )?sak|snakke med|kundebehandler|kundeservice|kontakt meg|ring.*(?:meg|tilbake)|menneske|medarbeider/))return support()
  if(ask(/angre|avbryt|ombestem|ikke.*bytte/)){
    if(ask(/^avbryt$|ikke.*bytte/)){account.proposal=null;account.expires=0}
    return answer('Bytte','Før du bekrefter kan du velge «Avbryt». Et forslag utløper etter fem minutter. Ingen endring skjer automatisk.')
  }
  if(ask(/binding|bundet|låst til|bytt.*(?:faktura|regning)|(?:faktura|regning).*bytt/))
    return answer('Vilkår','Ingen bindingstid. Byttet gjelder bare fremtidige fakturaer. Tidligere fakturaer endres ikke. [G2]')
  const recommend=bestFit.test(q) || (previous==='Priser' && /^(?:hvilken|hvilket|hva er best|hvilken av dem|hvilken av disse)[?!.]*$/.test(q))
  if(previous==='Anbefaling' && previousSize && /^(?:hvorfor|hvorfor den|hvorfor akkurat den|hvordan kom du frem til det)[?!.]*$/.test(q)){
    const peak=Math.max(...account.usage)
    const lower=[...plans.keys()].filter(gb=>gb<previousSize).at(-1)
    const minimum=Math.max(peak,previousNeeds?.minimum??0)
    const reason=lower && lower<minimum?' Den neste mindre pakken har bare '+lower+' GB.':''
    lastSize=previousSize
    needs=previousNeeds
    return answer('Anbefaling','Du brukte '+account.usage.join(', ')+' GB de siste tre månedene, med en topp på '+peak+' GB. '+previousSize+' GB er den rimeligste pakken som dekker både forbruket og behovet ditt.'+reason)
  }
  if(!recommend && wantsCatalogue(q)){
    account.proposal=null
    account.expires=0
    return {...answer('Priser','Her er alle mobilabonnementene våre per måned. '+catalogue+'.'),
      packages:[...plans]}
  }
  const advice=declines.test(q)?undefined:advise(q,account,previousNeeds,recommend)
  if(advice){
    needs=advice.needs
    lastSize=advice.gb
    account.proposal=null
    account.expires=0
    return {...answer(recommend?'Anbefaling':'Priser',advice.reply),choices:advice.choices}
  }
  if(previousSize && /^(?:holder|passer|er) (?:den|det|pakken)(?: for meg| nok| stor nok| tilstrekkelig)?[?.!]*$/.test(q))
    q='holder '+previousSize+' gb'
  if(ask(/ubrukt|rollover|overfør.*data|ta med.*neste|til overs|ikke brukte|spare.*(?:gigabyte|data|gb)/))
    return answer('Vilkår','Ubrukt data overføres ikke til neste måned. [G3]')
  if(ask(/ubegrens|uavgrens|unlimited|fri(?:tt)?\s*(?:mobil)?data|fri bruk|uten (?:data)?(?:tak|grense)|surfe så mye/))
    return answer('Datapakker',`Demoen tilbyr ikke ubegrenset data. Den største pakken har 100 GB til 699 kr i måneden. Du har nå ${account.plan} GB til ${account.price} kr.`)
  if(ask(/(?:data|gb|gigabyte).*igjen|gjenstående|data left/))
    return answer('Databruk',`Du har ${account.plan} GB i måneden. Jeg kan ikke se hvor mye du har igjen akkurat nå. Jeg har kun forbrukstall for september til november.`,'current')
  if(ask(/mer (?:mobil)?data|større (?:pakke|abonnement|enn)|flere gb/))
    return answer('Datapakker',`Den største pakken er 100 GB til 699 kr/mnd. Du har ${account.plan} GB nå.`)
  if(ask(/e-?sim|simkort|sim-kort|digitalt sim/))return answer('SIM','Du kan bestille eSIM i mobilappen under Mitt SIM. [G4]')

  const follow=ask(/^(?:og den|men den|enn den|hva med den|hva koste[rt] den|hvor mye koster den|hvorfor|hva med den|hva blir det|det samme|hva betalte jeg da)/)
  const months=account.invoices.filter(b=>q.includes(b.month.toLowerCase()))
  const fees=ask(/utlandspakk.*(?:betalt|kosta|kostet)|(?:betalt|kostet|kosta).*utlandspakk|129|tillegg.*(?:fra|sist)/)
  const bill=fees||ask(/faktura|regning|regninga|belastet|trukket|trakk|betalte|fakturert|beløpet|ekstra kostnad/)&&!ask(/uten tillegg/ )||
    (previous==='Faktura'&&(follow||months.length>0)&&!ask(/forbruk|data|surf|gb/))
  const declined=declines.test(q)
  if(declined){
    account.proposal=null
    account.expires=0
    if(!bill)return answer('Bytte','Greit, jeg foreslår ikke noe bytte. Abonnementet ditt er uendret.','decline')
  }
  const cheaper=!declined&&ask(/koster (?:det )?mindre|betaler (?:jeg )?for mye|billig(?!st)|rimelig|spar[e ]|bespare|anbefal|sammenlign|dyrt|betale mindre|kutte|redusere|lavere pris|ned .*utgift|save money|cut.*cost/)
  const lookup=ask(/ab\w*ment|mobilpakke|mobilplan|datapakke/)
  // A country name needs some sign of phone use, travel or a short follow-up.
  const country=ask(/europa|spania|italia|frankrike|tyskland|sverige|danmark|usa|tyrkia|thailand/)&&
    (ask(/mobil|telefon|data|surf|nett|abonn|pakke|dekning|bruke|funk|virk|ring|sms|kost|betal|ekstra|gratis|gjeld|jeg (?:er|skal|drar)|når jeg|^(?:og|enn|hva med|hva om)\b/)||q.split(' ').length<3)
  const travel=country||ask(/roaming|utland|\beu\b|eøs|reise|ferie|abroad/)
  if(travel&&!bill){
    const domestic=ask(/spania|italia|frankrike|tyskland|sverige|danmark|finland|portugal|hellas|polen/)
    const outside=ask(/utenfor|usa|tyrkia|thailand/)
    const lead=outside?'Utenfor EU/EØS trenger du en utlandspakke. Prisen for reisen er ikke oppgitt. ':
      domestic?'Ja, landet er omfattet av EU/EØS-vilkårene for data. ':''
    return answer('Utland',lead+'Du kan bruke inkludert data i EU/EØS uten ekstra kostnad. Ellers trenger du en utlandspakke. [G1]')
  }
  const peak=Math.max(...account.usage)
  const sizes=[...q.replace(/(\d+)\s+(og|eller|mot)\s+(\d+)\s*(gb|gigabyte)/g,'$1 gb $2 $3 gb').replace(/femti/g,'50').replace(/tjue/g,'20').matchAll(/(\d+)\s*(?:gb|gigabyte)/g)].map(m=>Number(m[1]))
  const own=ask(/har jeg|jeg har|mitt|min\b|fastpris|betaler jeg|månedspris|my plan|i have/)
  if(ask(/billigst|minste (?:pakke|abonnement)/))
    return answer('Priser','Minste og billigste pakke er 5 GB til 249 kr. Alle månedspriser er '+catalogue+'.')
  if(sizes.length&&ask(/nok|holder|tilstrekkelig/))
    return answer('Databruk',`${sizes[0]>=peak?'Ja':'Nei'}, du brukte mellom ${Math.min(...account.usage)} og ${peak} GB per måned. ${sizes[0]>=peak?sizes[0]:20} GB dekker de siste tre månedene.`)
  if(sizes.length>1&&own&&ask(/eller/))return current()
  if(sizes.length>1&&ask(/forskjell|skiller|sammenlign|differanse/)&&sizes.every(x=>plans.has(x)))
    return answer('Priser',`Forskjellen er ${Math.abs(plans.get(sizes[0])!-plans.get(sizes[1])!)} kr per måned. ${catalogue}.`)
  if(!bill&&!cheaper&&own&&(lookup||ask(/fastpris|betaler jeg|månedspris|inkludert|har jeg\?|har jeg nå|hvor (?:mye|mange) (?:gb|data) har/))&&!ask(/brukte|forbruk|surfe|bytte|kan jeg få/))return current()
  const size=sizes[0]??((previous==='Priser'||previous==='Anbefaling')&&follow?previousSize:0)
  const change=!declined&&ask(/bytt|endre til|gå (?:ned|opp) til|velge /)
  if(size&&!bill&&!cheaper&&!ask(/brukt|forbruk/)&&!(change&&size===20&&account.plan>20)){
    lastSize=size
    const cost=plans.get(size)
    return answer('Priser',cost?`${size} GB koster ${cost} kr i måneden. `+(size===account.plan?'Det er pakken du har.':size===20?'Du kan be om å bytte til 20 GB.':'Demoen støtter kun bytte fra 100 til 20 GB.'):'Vi tilbyr '+catalogue+' per måned.')
  }
  if(lookup&&!cheaper&&!bill&&!change&&!ask(/bruk|surf/)){
    pendingPlan=true
    return clarify('Vil du vite hvilket abonnement du har selv, eller hvilke abonnementer vi tilbyr?',['Mitt abonnement','Alle'])
  }

  if(ask(/januar|februar|mars\b|april|mai\b|juni|juli|august|desember/)&&!months.length)
    return answer('Historikk','Jeg har bare tall for september, oktober og november. Hvilken av disse månedene vil du se?')
  const usage=ask(/forbruk|databruk|surfet|brukte.*(?:data|gb)|(?:data|gb).*bruk|snitt|gjennomsnitt|mest data|gikk med/)||
    (previous==='Databruk'&&(follow||months.length>0))
  if(months.length===1&&!bill&&!usage&&!cheaper){
    pendingMonth=months[0].month.toLowerCase()
    return clarify('Vil du se databruk eller faktura for '+pendingMonth+'?',['Databruk','Faktura'])
  }
  if(!bill&&!cheaper&&!change&&(usage||intent==='usage')){
    if(months.length===1 && !ask(/snitt|sammenlign|mest/)){
      const month=months[0]
      return answer('Databruk',`Du brukte ${account.usage[account.invoices.indexOf(month)]} GB i ${month.month.toLowerCase()}.`,'current')
    }
    const lines=account.invoices.map((b,i)=>account.usage[i]+' GB i '+b.month.toLowerCase())
    return answer('Databruk',`Du brukte ${lines.join(', ')}. Snittet er 14 GB per måned. Høyest forbruk var i oktober med ${peak} GB.`,'current')
  }
  if(months.length&&!bill&&!usage&&!cheaper)return clarify('Mener du databruk eller fakturabeløp for den måneden?')
  const history=account.invoices.map(b=>b.month+' '+(b.base+b.extra)+' kr').join(', ')
  const breakdown='I november var fakturaen på 828 kr. Månedsprisen var 699 kr og utlandspakken kostet 129 kr.'
  const single=months.length===1&&!ask(/sammenlign|forskjell|økt|høyere|tre siste/)
  const explanation=single&&!months[0].extra?
    `Fakturaen for ${months[0].month.toLowerCase()} var på ${months[0].base} kr uten tillegg.`:
    months.length>1||ask(/tre siste|historikk|tidligere|forskjell/)?history+'. '+breakdown:breakdown
  if(ask(/ikke (?:bytte|ha tilbud|endre)|bare pris/))return current()
  if(cheaper||(change&&size===20)){
    const prefix=bill?explanation+' ':''
    if(account.plan===20)return answer('Priser',prefix+'Du har allerede den rimeligste pakken som dekker forbruket ditt.','compare')
    const diff=account.price-account.cost
    account.proposal=crypto.randomUUID()
    account.expires=Math.floor(Date.now()/1000)+300
    return event(bill?'review':'compare','Venter','Krever godkjenning',prefix+
      `Du brukte maks ${peak} GB. Jeg anbefaler 20 GB til 349 kr/mnd. Du kan spare ${diff} kr i måneden, altså ${(12*diff).toLocaleString('nb-NO').replace(/\s/g,' ')} kr i året. Bekreft bare hvis du vil bytte.`)
  }
  if(bill||intent==='invoice')return answer('Faktura',explanation,'invoice')
  if(intent==='current')return current()
  if(intent==='rollover')return answer('Vilkår','Ubrukt data overføres ikke til neste måned. [G3]')
  if(intent==='unlimited')return answer('Datapakker','Vi tilbyr ikke ubegrenset data. Maksimum er 100 GB til 699 kr.')
  if(intent==='binding'||change)return answer('Vilkår','Ingen bindingstid. Bytter gjelder fremtidige fakturaer. [G2]')
  if(intent==='support')return support()
  if(intent==='compare')return clarify('Vil du sjekke abonnementet ditt eller finne et rimeligere alternativ?')
  return clarify('Hva vil du vite mer om? Jeg kan sjekke abonnementet, forklare en faktura eller vise databruk.')
}

export function simulate(path:string,body:object={},intent:string|null=null){
  if(path==='audit') return structuredClone(log)
  if(path==='account')return structuredClone(account)
  if(path==='chat' && 'message' in body)return chat(String(body.message),intent)
  if(path==='ticket'||path==='decision'){
    needs=undefined
    lastSize=0
    lastTopic=pendingMonth=''
    pendingPlan=false
  }
  if(path==='ticket'){
    if(!awaitingTicket||!('confirmed' in body)||body.confirmed!==true)
      return event('support','Avvist','Uten bekreftelse','Ingen sak ble opprettet.')
    awaitingTicket=false
    const id='TP-'+(1001+account.tickets.length)
    account.tickets.push({id,status:'Åpen'})
    return event('support','Tillatt','Bekreftet av kunden','Demosak '+id+' er opprettet. Ingen blir kontaktet.')
  }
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
