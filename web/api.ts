export type Account = {
  plan:number, price:number, usage:number[], mode:string,
  invoices:{month:string,base:number,extra:number}[],
  tickets:{id:string,status:string}[], proposal:string|null,
  target:number, cost:number, expires:number
}
export type Entry = {id:number,at:string,action:string,result:string,reason:string}
export type Reply = {reply:string,source?:string,result?:string}

let tokens: {customer:string,reviewer:string}
export async function start(){
  const res = await fetch('/api/session',{method:'POST'})
  if(!res.ok) throw Error('Kunne ikke starte demoen.')
  tokens = await res.json()
}
export async function api<T>(path:string, body?:object):Promise<T>{
  const token = path==='audit'?tokens.reviewer:tokens.customer
  const res = await fetch('/api/'+path,{
    method:body?'POST':'GET',
    headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},
    body:JSON.stringify(body)
  })
  if(!res.ok) throw Error(res.status===409?'Ugyldig eller utløpt forslag.':'Økten kan være utløpt. Start en ny demo.')
  return res.json()
}
