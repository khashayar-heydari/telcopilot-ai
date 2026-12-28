import {restricted} from './demo'
import type {Reply} from './api'
export async function available(){
  try{
    const response=await fetch('/api/answer',{signal:AbortSignal.timeout(3000)})
    return response.ok && (await response.json()).enabled===true
  }catch{return false}
}
let questions:string[]=[]
export function clearQuestions(){questions=[]}

export async function generate(question:string,plan:number):Promise<Reply|undefined>{
  if(restricted(question))return
  const recent=[...questions.slice(-2),question]
  try{
    const response=await fetch('/api/answer',{method:'POST',headers:{'Content-Type':'application/json'},
      body:JSON.stringify({questions:recent,plan}),signal:AbortSignal.timeout(15000)})
    if(!response.ok)return
    const {answer}=await response.json()
    if(typeof answer!=='string'||!answer.trim())return
    questions=recent
    return {reply:answer,source:'OpenAI',result:'Lesesvar'}
  }catch{return}
}
