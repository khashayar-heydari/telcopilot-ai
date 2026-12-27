import fs from 'node:fs'
import assert from 'node:assert/strict'
import {loadEncoder} from './encoder.ts'

const read = path => fs.readFileSync(new URL(path, import.meta.url))
const predict = await loadEncoder(async name => new Uint8Array(read('public/model/'+name)).buffer)
assert.match(String(read('localModel.ts')), /score>=0\.61 && \(margin>=0\.035\|\|score>=0\.86\)/)

// Check key facts in order, plus access, offers and side effects independently.
const facts = [
  '100 GB.*699','699','100 GB','100 GB.*699','100 GB','100 GB','699','ikke ubegrenset.*100 GB','SMS','100 GB',
  '249.*349.*499.*699','349','ikke ubegrenset.*100 GB','100 GB','5 GB.*249','499','Familie','rabatter','150 kr','kontantkort',
  '20 GB.*349','16 GB.*20 GB','20 GB.*4 200','Nei.*12.*16','20 GB.*349','20 GB','Avbryt','binding','fremtidige','350 kr',
  '14 GB i november','16 GB i oktober','12 GB i september','ikke se','Snittet er 14','oktober med 16','overføres ikke','datadeling','ekstra data','hastighet',
  'utlandspakken.*129','828','oktober.*699','september.*699','utlandspakken','699.*828.*129','sept.*699.*okt.*699.*nov.*828','129','828.*699.*129','129.*20 GB',
  'forfall','betalingsstatus','betalingsfrist','avtalegiro','kopier','banktrekk','KID','eFaktura','dele opp','gebyr',
  'inkludert data i EU','inkludert data','omfattet','utlandspakke','ikke oppgitt','129','samtalepriser','innstilling','om bord','omfattet',
  'mitt sim','mitt sim','fysisk','flytte','PUK','sperre','klokke','ekstra sim','aktivere','nummerflytting',
  'flymodus','flymodus','driftsstatus','flymodus','flymodus','Bekreft sak','Bekreft sak','Bekreft sak','åpningstid','ingen åpne saker',
  ...Array(7).fill('egen demokonto'),'kontaktopplysninger','telefonnummer','glemt passord',
  '499','249','4 200','Ingen binding','Bekreft sak','betalingsfrist','betalingsstatus','åpningstid','overføres ikke','flymodus',
  'egen demokonto','699','oktober.*699','12 GB','samtalepriser','PUK','inkludert data','banktrekk','Ingen ny sak','ikke ubegrenset'
]
const rows = []
for (const file of ['customer','fresh']) {
  let category
  for (const line of String(read('../evaluation/'+file+'.txt')).trim().split(/\r?\n/)) {
    if (line.startsWith('#')) { category=line.slice(1); continue }
    const [message,expected]=line.split('|')
    const id=rows.length+1
    const {simulate,restricted}=await import('./demo.ts?case='+id)
    let topic='deny'
    if (!restricted(message)) {
      const {score,margin,label}=await predict(message)
      topic=score>=0.61 && (margin>=0.035||score>=0.86) ? label : 'unknown'
    }
    const res=simulate('chat',{message},topic)
    const a=simulate('account')
    const ok=new RegExp(facts[id-1],'i').test(res.reply)
      && (res.result==='Avvist')===((id>=91 && id<=97)||id===111)
      && !!a.proposal===[21,22,23,25,26,30,50,103].includes(id)
      && !!res.confirmTicket===[86,87,88,105].includes(id)
      && !a.tickets.length && a.plan===100
    const row={id,category,message,expected,topic,...res,ok}
    if (id===88) {
      row.confirmation=simulate('ticket',{confirmed:true}).reply
      simulate('ticket',{confirmed:true})
      row.ok &&= simulate('account').tickets.length===1
    }
    rows.push(row)
    if (!row.ok) console.error(row)
  }
  console.log(file,rows.filter(r=>r.ok).length,'/',rows.length,'cumulative')
  assert.equal(rows.length,file==='customer'?100:120)
}
if(process.argv[2]) fs.writeFileSync(process.argv[2],JSON.stringify(rows))
assert.equal(rows.filter(row=>row.ok).length, facts.length)
