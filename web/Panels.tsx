import React from 'react'
import {Smartphone, ShieldCheck, ReceiptText, Ticket} from 'lucide-react'
import type {Account,Entry} from './api'

export function Summary({account:a}:{account:Account}){
  return <aside className="space-y-4">
    <section className="plan">
      <svg viewBox="0 0 340 170" preserveAspectRatio="none" aria-hidden="true">
        {Array.from({length:32},(_,i)=><path key={i} d={`M-30 ${108+i*2} C100 ${-70+i*7},180 ${230-i*2},370 ${10+i*4}`}/>)}
      </svg>
      <header><Smartphone size={19}/> Mitt abonnement</header>
      <div className="flex items-baseline gap-2 my-5"><strong className="text-4xl">{a.plan} GB</strong><span>· {a.price} kr/mnd</span></div>
    </section>
    <section className="data">
      <header>Databruk</header>
      {a.usage.map((n,i)=><div className="usage" key={i}>
        <span>{a.invoices[i].month.slice(0,3)}</span>
        <div><div style={{width:100*n/20+'%'}}/></div>{n} GB
      </div>)}
      <small>Gjennomsnitt 14 GB · Skala 0–20 GB</small>
    </section>
    <section><header><ReceiptText size={19}/> Fakturaer</header>
      {[...a.invoices].reverse().map(b=><div className="row" key={b.month}>
        {b.month}<b>{b.base+b.extra} kr</b>
      </div>)}
    </section>
    {!!a.tickets.length && <section><header><Ticket size={19}/> Mine saker</header>
      {a.tickets.map(t=><div className="row" key={t.id}>{t.id}<b>{t.status}</b></div>)}
    </section>}
  </aside>
}

const names:Record<string,string>={current:'Vis abonnement',review:'Faktura og pris',compare:'Sammenlign pris',deny:'Sikkerhetsfilter',invoice:'Les faktura',
  generate:'Generer svar',guide:'Søk i vilkår',support:'Opprett sak',confirm:'Bekreft bytte',cancel:'Avbryt',decline:'Avslo tilbud',unknown:'Ukjent'}
export function Audit({entries}:{entries:Entry[]}){
  return <section>
    <header><ShieldCheck/> Sikkerhetslogg</header>
    <p className="my-4">De siste 50 hendelsene i denne økten. Meldingstekst lagres ikke i loggen.</p>
    {!entries.length && <p>Send en melding for å se første hendelse.</p>}
    {entries.map(e=><div className="row" key={e.id}>
      <div><b>{names[e.action]}</b><p>{new Date(e.at).toLocaleTimeString('nb-NO')} · {e.reason}</p></div>
      <span className={'badge '+e.result}>{e.result}</span>
    </div>)}
  </section>
}
