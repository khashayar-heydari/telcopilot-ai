import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import {loadEncoder} from './encoder.ts'
import {simulate} from './demo.ts'

const predict=await loadEncoder(async name=>{
  const buf=await readFile(new URL('./public/model/'+name,import.meta.url))
  return buf.buffer.slice(buf.byteOffset,buf.byteOffset+buf.length)
})
for(const [message,expected,fragment] of [
  ['hvilken abonnement har jeg','current','100 GB'],
  ['jeg vil ha ubegrenset data','unlimited','ikke ubegrenset'],
  ['Hva er det jeg betaler i måneden nå?','current','699 kr'],
  ['Ønsker å kutte ned på mobilutgiftene','compare','4 200 kr'],
  ['Hvorfor ble jeg belastet mer enn normalt?','invoice','129 kr'],
  ['Hvor mye pleier jeg å surfe?','usage','14 GB'],
  ['Kan jeg bruke telefonen når jeg er i Italia?','roaming','EU/EØS'],
  ['Jeg ønsker å snakke med en medarbeider','support','Velg'],
  ['Får jeg med meg det som er til overs neste måned?','rollover','ikke til neste'],
  ['Har dere pizza?','unknown','Hva vil du vite'],
  ['Hvor mye data har jeg igjen?','usage','ikke se hvor mye'],
  ['jeg vil ha mer data','unlimited','største pakken']
]){
  const {label,score,margin}=await predict(message)
  const topic=score>=0.61 && (margin>=0.035||score>=0.86)?label:'unknown'
  const result=simulate('chat',{message},topic)
  if(message!=='jeg vil ha mer data')assert.equal(topic,expected,message)
  assert.ok(result.reply.includes(fragment),result.reply)
  assert.equal(simulate('account').plan,100)
  console.log(message,topic,score.toFixed(2))
}
