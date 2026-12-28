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

export async function generate(question:string,plan:number):Promise<Reply|undefined>{
  if(restricted(question))return
  try{
    const response=await fetch('/api/answer',{method:'POST',headers:{'Content-Type':'application/json'},
      body:JSON.stringify({questions:[question],previous,plan}),signal:AbortSignal.timeout(15000)})
    if(!response.ok)return
    const {answer}=await response.json()
    if(typeof answer!=='string'||!answer.trim())return
    return {reply:answer,source:'OpenAI-svar',result:'ingen endringer er gjort'}
  }catch{return}
}
