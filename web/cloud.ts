import {restricted} from './demo'
import type {Reply} from './api'
export async function available(){
  try{
    const response=await fetch('/api/answer',{signal:AbortSignal.timeout(3000)})
    return response.ok && (await response.json()).enabled===true
  }catch{return false}
}
let previous:{question:string,answer:string}|undefined
export function clearQuestions(){previous=undefined}
export function remember(question:string,answer:string){
  previous={question,answer}
}

const unavailable='OpenAI er utilgjengelig'
// Returns the generated reply, or a short reason to show beside the local answer.
export async function generate(question:string,plan:number):Promise<Reply|string>{
  if(restricted(question))return unavailable
  try{
    const response=await fetch('/api/answer',{method:'POST',headers:{'Content-Type':'application/json'},
      body:JSON.stringify({questions:[question],previous,plan}),signal:AbortSignal.timeout(15000)})
    if(response.status===429)return 'dagens OpenAI-grense er nådd'
    if(response.status===422)return (await response.json()).reason==='model'?
      'OpenAI svarte ikke på dette':'OpenAI-svaret ble stoppet av filteret'
    if(!response.ok)return unavailable
    const {answer}=await response.json()
    if(typeof answer!=='string'||!answer.trim())return unavailable
    return {reply:answer,source:'OpenAI-svar',result:'ingen endringer er gjort'}
  }catch{return unavailable}
}
