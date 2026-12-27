import type {Account} from './api'

export const plans=new Map([[5,249],[20,349],[50,499],[100,699]])
type Profile=Pick<Account,'usage'|'plan'|'price'>
export type Needs={minimum?:number,budget?:number,strictSize?:boolean,strictPrice?:boolean}

// This module can read prices and usage. It has no access to account actions.
export function advise(q:string,profile:Profile,previous?:Needs,recommend=false){
  if(/faktura|regning|utland|roaming|tillegg|betalte|binding|ikke (?:ha|bytte)|ubrukt|overfør/.test(q))return
  q=q.replace(/(\d)[ \u00a0](\d{3})\s*(kr|kroner)/g,'$1$2 $3')
  const sizes=[...q.matchAll(/(\d+(?:[.,]\d+)?)\s*(?:gb|gigabyte)\b/g)]
  const amounts=[...q.matchAll(/(\d+(?:[.,]\d+)?)\s*(?:kr|kroner)\b/g)]
  if(sizes.length>1||amounts.length>1)return
  const number=(s?:string)=>s===undefined?undefined:Number(s.replace(',','.'))
  const size=number(sizes[0]?.[1])
  const amount=number(amounts[0]?.[1])
  const follow=previous && /^(?:og |men |hva (?:med|om) |enn |da |\d|maks|minst|budsjett)/.test(q)
  const saving=size!==undefined && /spar(?:e|er)|billigere med|prisforskjell/.test(q)
  const need=size!==undefined && /trenger|minst|behov|må ha|bruker ca|vil ha|mer enn/.test(q)
  const limit=amount!==undefined && /budsjett|mindre enn|maks|opptil|inntil|under|høyst|råd til|får jeg for|kan betale|ikke mer enn/.test(q)
  if(/ikke (?:ha|trenger|vil)|trenger ikke|vil ikke ha/.test(q))return
  if(!recommend&&!saving&&!need&&!limit&&!(follow&&(size!==undefined||amount!==undefined)))return
  const strictSize=size===undefined?!!(follow&&previous.strictSize):/mer enn \d+(?:[.,]\d+)?\s*(gb|gigabyte)/.test(q)
  const strictPrice=amount===undefined?!!(follow&&previous.strictPrice):/(?:under|mindre enn) \d+(?:[.,]\d+)?\s*(kr|kroner)/.test(q)
  const needs:Needs=recommend?{...previous}:{strictSize,strictPrice,
    minimum:size??(follow?previous.minimum:undefined),
    budget:amount??(follow?previous.budget:undefined)
  }
  const peak=Math.max(...profile.usage)
  const {minimum,budget,strictSize:above,strictPrice:below}=needs
  const list=[...plans]
  const enough=([gb]:number[])=>minimum===undefined||(above?gb>minimum:gb>=minimum)
  const affordable=([,kr]:number[])=>budget===undefined||(below?kr<budget:kr<=budget)
  const fits=list.filter(row=>enough(row)&&(!recommend||row[0]>=peak))
  const within=list.filter(affordable)
  const format=([gb,kr]:number[])=>gb+' GB til '+kr+' kr/mnd'
  const result=(reply:string,gb=0,choices?:string[])=>({needs,reply,gb,choices})
  if(saving&&!plans.has(size))return result('Vi har ingen pakke på '+size+' GB. Vi tilbyr 5, 20, 50 og 100 GB.')
  if(!fits.length)return result('Ingen pakke dekker databehovet ditt. Den største er '+format(list.at(-1)!)+'.')
  if(!within.length)return result('Ingen pakke passer budsjettet. Den rimeligste er '+format(list[0])+'.')
  if(!affordable(fits[0]))return result('Ingen pakke oppfyller begge kravene. For å dekke databehovet trenger du '+format(fits[0])+'. Innenfor budsjettet får du opptil '+format(within.at(-1)!)+'.',0,
    ['Maks '+fits[0][1]+' kr','Minst '+within.at(-1)![0]+' GB'])
  const plan=!recommend&&minimum===undefined?within.at(-1)!:fits[0]
  const [gb,price]=plan
  const delta=profile.price-price
  const cost=delta===0?'Det er pakken du har i dag.':delta>0?
    'Du sparer '+delta+' kr i måneden ('+(delta*12).toLocaleString('nb-NO')+' kr i året) sammenlignet med dagens pakke.':
    'Det koster '+(-delta)+' kr mer i måneden enn i dag.'
  if(recommend){
    const reason='Du brukte opptil '+peak+' GB i måneden de siste tre månedene.'
    const choice=delta===0?'Behold '+gb+' GB til '+price+' kr/mnd.':'Jeg anbefaler '+format(plan)+'.'
    const margin=gb>peak?' Det gir deg '+(gb-peak)+' GB mer enn du brukte på det meste.':''
    const choices=gb===20 && profile.plan===100?['Bytt til 20 GB','Vis databruk']:['Vis databruk']
    return result(choice+' '+reason+margin+(delta===0?'':' '+cost),gb,choices)
  }
  const usage=gb<peak?' Du brukte opptil '+peak+' GB, så pakken ville vært for liten.':
    ' Det dekker de siste tre månedene, da du brukte opptil '+peak+' GB.'
  return result((saving?'Du vurderer ':minimum===undefined?'For budsjettet får du opptil ':'Rimeligste pakke som dekker behovet er ')+format(plan)+'. '+cost+usage,gb)
}
