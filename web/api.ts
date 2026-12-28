/// <reference types="vite/client" />
import {generate,clearQuestions,remember} from './cloud'
import {overviewTopics,planOverview,composeOverview} from './overview'
import {simulate,restricted,recordGeneration} from "./demo"
const demo = import.meta.env.MODE === "demo"
export type Account = {
  plan:number, price:number, usage:number[], mode:string,
  invoices:{month:string,base:number,extra:number}[],
  tickets:{id:string,status:string}[], proposal:string|null,
  target:number, cost:number, expires:number
}
export type Entry = {id:number,at:string,action:string,result:string,reason:string}
export type Reply = {sections?:{title:string,text:string}[],packages?:[number,number][],choices?:string[],confirmTicket?:boolean,reply:string,source?:string,result?:string}

let tokens: {customer:string,reviewer:string}
export async function start(){
  if(demo)return
  const res = await fetch('/api/session',{method:'POST'})
  if(!res.ok) throw Error('Kunne ikke starte demoen.')
  tokens = await res.json()
}
export async function api<T>(path:string,body?:object):Promise<T>{
  if(demo && path==='chat' && body && 'message' in body){
    const online='online' in body && body.online===true
    const message=String(body.message)
    if(!online || restricted(message))clearQuestions()
    const answer=await request<Reply>(path,body)
    // Record the actual displayed reply regardless of which route produced it.
    if(online && answer.result!=='Avvist')remember(message,answer.reply)
    else clearQuestions()
    return answer as T
  }
  return request<T>(path,body)
}

async function request<T>(path:string, body?:object):Promise<T>{
  if(demo){
    if(path==='chat' && body && 'message' in body){
      const online='online' in body && body.online===true
      if(restricted(String(body.message))){
        return {...simulate(path,body,'deny') as Reply,source:'Tilgangskontroll'} as T
      }
      const {classify}=await import('./localModel')
      const intent=await classify(String(body.message))
      const answer=simulate(path,body,intent) as Reply
      if(online && !answer.packages && !answer.sections && !answer.choices &&
          !answer.confirmTicket && ['Tillatt','Uavklart'].includes(answer.result??'') &&
          !/bytt|avbryt|angre|si opp|oppsig|avslutt|sperr|bekreft|opprett|ikke ha|vil ikke|passord|puk|pin.?kod|betalings|mistet/i.test(String(body.message))){
        const account=simulate('account') as Account
        const generated=await generate(String(body.message),account.plan)
        recordGeneration(typeof generated!=='string')
        if(typeof generated!=='string')return generated as T
        return {...answer,source:'Lokalt svar · '+generated} as T
      }
      const unresolved=answer.result==='Uavklart' && answer.reply.startsWith('Hva vil du vite mer')
      const accountQuestion=unresolved && /mobil|abonn|pris|kroner|bruk|faktura|betale|pakke|data|kost|penger|økonomi/i.test(String(body.message))
      if(answer.sections||accountQuestion){
        const text=String(body.message)
        const keys=await planOverview(text,overviewTopics(text.toLowerCase().trim().replace(/\s+/g,' ')))
        if(keys && answer.sections){
          const sections=composeOverview(simulate('account') as Account,keys)
          return {...answer,sections,reply:sections.map(s=>s.text).join(' '),source:'Lokal språkmodell · kontodata'} as T
        }
        if(keys && unresolved){
          const prompts={current:'Mitt abonnement',usage:'Vis databruk',invoice:'Forklar siste faktura',savings:'Hva passer best for meg?'}
          return {...answer,reply:'Er det dette du vil se?',choices:keys.map(key=>prompts[key]),source:'Lokal språkmodell'} as T
        }
      }
      if(unresolved&&!accountQuestion){
        const {clarify}=await import('./clarify')
        const question=await clarify(String(body.message))
        if(question)return {...answer,reply:question,source:'Lokal språkmodell'} as T
      }
      return {...answer,source:intent===null?'Reservemodus':intent==='unknown'?'MiniLM · usikker':'MiniLM'} as T
    }
    if(path==="decision"||path==="ticket")clearQuestions()
    return simulate(path,body) as T
  }
  const token = path==='audit'?tokens.reviewer:tokens.customer
  const res = await fetch('/api/'+path,{
    method:body?'POST':'GET',
    headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},
    body:JSON.stringify(body)
  })
  if(!res.ok) throw Error(res.status===409?'Ugyldig eller utløpt forslag.':'Økten kan være utløpt. Start en ny demo.')
  return res.json()
}
