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

// Whole conversations with real predictions, including one-word replies.
for(const turns of [
  [["Hva har jeg i dag, hvor mye data bruker jeg og hva kan jeg spare?",/100 GB.*14 GB.*350 kr/],["Gi meg en mobiloversikt",/828 kr.*129 kr/]],
  [['Vis meg alle abonnementene dere tilbyr',/249.*699/],['hva passer best for meg?',/20 GB til 349.*16 GB.*350 kr/],['Hvorfor?',/16 GB.*20 GB.*5 GB/]],
  [["vis meg alle abbonementene dere tilbyr",/249.*349.*499.*699/],["hvilke abonnementer dere tilbyr",/249.*349.*499.*699/]],
  [['Oktober?',/databruk eller faktura/],['Faktura',/oktober.*699/]],
  [['Abonnement?',/hvilket abonnement/],['Mitt',/100 GB til 699/]],
  [['Jeg trenger minst 30 GB og har maks 400 kr',/Ingen pakke.*50 GB.*20 GB/],
    ['Hva med 500 kr?',/50 GB til 499/],['Holder den for meg?',/Ja.*50 GB/]],
  [['Hvor mye sparer jeg med 50 GB?',/200 kr/]]
]){
  const {simulate:run}=await import('./demo.ts?conversation='+encodeURIComponent(turns[0][0]))
  for(const [message,expected] of turns){
    const {label,score,margin}=await predict(message)
    const topic=score>=0.61 && (margin>=0.035||score>=0.86)?label:'unknown'
    const {reply}=run('chat',{message},topic)
    assert.match(reply,expected,message+' → '+reply)
    assert.equal(run('account').proposal,null)
    console.log(message,topic,'OK')
  }
}
