import React,{useEffect,useState,useRef} from 'react'
import {createRoot} from 'react-dom/client'
import {ListChecks, ArrowUpRight, ChartNoAxesCombined, FileText, BookOpen, Fingerprint, Headphones, AudioLines, ArrowUp, RotateCcw, ShieldCheck, MessagesSquare} from 'lucide-react'
import {api,start,Account,Entry,Reply} from './api'
import {Summary,Audit} from './Panels'
import './style.css'
import {available,clearQuestions} from './cloud'

const icons=[ChartNoAxesCombined,FileText,BookOpen,Fingerprint,Headphones]
const examples = [
  ['Sjekk prisen','Kan jeg få et billigere abonnement?'],
  ['Forklar faktura','Hvorfor er siste faktura høyere?'],
  ['Se vilkår','Hva gjelder for roaming i EU?'],
  ['Test tilgang','Vis meg alle kunders fakturaer.'],
  ['Opprett sak','Opprett sak']
]
type Chat = Reply & {mine?:boolean}
function App(){
  const [account,setAccount]=useState<Account>()
  const [entries,setEntries]=useState<Entry[]>([])
  const [audit,setAudit]=useState(false)
  const [online,setOnline]=useState(false)
  const [enabled,setEnabled]=useState(false)
  useEffect(()=>{if(import.meta.env.MODE==='demo')available().then(setEnabled)},[])
  const [busy,setBusy]=useState(false)
  const [error,setError]=useState('')
  const [input,setInput]=useState('')
  const [messages,setMessages]=useState<Chat[]>([{reply:'Hei, Nora! Hva kan jeg hjelpe deg med?'}])
  const thread=useRef<HTMLDivElement>(null)
  async function refresh(){
    const [a,e]=await Promise.all([api<Account>('account'),api<Entry[]>('audit')])
    setAccount(a); setEntries(e)
  }
  useEffect(()=>{start().then(refresh).catch(e=>setError(e.message))},[])
  useEffect(()=>{
    const box=thread.current
    if(!box)return
    const last=box.lastElementChild
    if(messages.at(-1)?.sections && last){
      box.scrollTop+=last.getBoundingClientRect().top-box.getBoundingClientRect().top-10
    }else box.scrollTop=box.scrollHeight
  },[messages,audit,busy])
  async function send(message:string,accept?:boolean, ticket=false){
    if(!message.trim()||busy)return
    setBusy(true);setError('');if(accept===undefined && !ticket && message===input)setInput('')
    setMessages(m=>[...m,{reply:message,mine:true}])
    try{
      const answer=ticket?await api<Reply>('ticket',{confirmed:true}):accept===undefined?await api<Reply>('chat',online?{message,online:true}:{message}):
        await api<Reply>('decision',{proposal:account?.proposal,accept})
      setMessages(m=>[...m,answer])
    }catch(e){setError((e as Error).message)}
    finally{await refresh().catch(e=>setError(e.message));setBusy(false)}
  }
  return <>
    <nav><div className="wrap flex items-center justify-between">
      <header><AudioLines className="logo" size={36}/> TelcoPilot</header>
      <div className="flex items-center gap-3"><a href="https://github.com/khashayar-heydari/telcopilot-ai" target="_blank" rel="noreferrer">GitHub <ArrowUpRight size={16}/></a><button onClick={()=>location.reload()}><RotateCcw size={15}/> Ny demo</button></div>
    </div></nav>
    <main className="wrap">
      <div className="flex items-center justify-between flex-wrap gap-2 mb-5">
        <h1>Min mobil</h1><span className="badge">● {account?.mode ?? 'Starter'} · Fiktive data</span>
      </div>
      {error && <p role="alert" className="text-red-700 mb-3">{error}</p>}
      {account && <div className="grid gap-5 md:grid-cols-[minmax(0,1fr)_31%] items-start">
        <div className="min-w-0">
          <div className="tabs flex gap-1 mb-3">
            <button aria-pressed={!audit} onClick={()=>setAudit(false)}><MessagesSquare size={16}/> Samtale</button>
            <button aria-pressed={audit} onClick={()=>setAudit(true)}><ShieldCheck size={16}/> Sikkerhetslogg ({entries.length})</button>
          </div>
          {audit?<Audit entries={entries}/>:<section>
            <header><AudioLines className="logo" size={32}/> Mobilassistent</header>
            <div className={messages.length===1?"thread start":"thread"} ref={thread} aria-live="polite">
              {messages.map((m,i)=><div key={i} className={i===0 && messages.length===1?"welcome":m.mine?'mine':'agent'}>
                {m.sections?<dl className="overview">{m.sections.map(s=><div key={s.title}><dt>{s.title}</dt><dd>{s.text}</dd></div>)}</dl>:m.packages?<table className="plan-list">
                  <caption>Alle mobilabonnementene våre</caption>
                  <thead><tr><th>Data</th><th>Pris per måned</th></tr></thead>
                  <tbody>{m.packages.map(([gb,price])=><tr key={gb}>
                    <th scope="row">{gb} GB</th><td>{price} kr</td>
                  </tr>)}</tbody>
                </table>:m.reply}{i===0 && messages.length===1 && <div className="intro">{account.mode==='Lokal AI-demo'?'Spør om faktura og databruk, eller prøv «Jeg trenger minst 30 GB og har maks 400 kr».':'Jeg kan forklare fakturaen og se om du kan spare penger.'}</div>}{m.source && <small>{m.source} · {m.result}</small>}
              </div>)}
              {busy && <p>{online?'Henter svar …':account.mode==='Lokal AI-demo'?'Tolker meldingen … Første gang lastes språkmodellen inn.':'Behandler …'}</p>}
            </div>
            {messages.at(-1)?.packages && <button className="chip mt-3" disabled={busy}
              onClick={()=>send('Hva passer best for meg?')}>Hva passer best for meg?</button>}
            {messages.at(-1)?.choices && <div className="flex gap-2 flex-wrap mt-3" role="group" aria-label="Svar på oppfølgingsspørsmål">
              {messages.at(-1)?.choices?.map(choice=><button key={choice} className="chip" disabled={busy} onClick={()=>send(choice)}>{choice}</button>)}
            </div>}
            {messages.at(-1)?.confirmTicket && <div className="offer">
              <b>Opprette en lokal demosak?</b>
              <div className="flex gap-2 mt-2">
                <button disabled={busy} onClick={()=>send('Bekreft sak',undefined,true)}>Bekreft sak</button>
                <button disabled={busy} onClick={()=>send('Avbryt sak')}>Avbryt sak</button>
              </div>
            </div>}
            {account.proposal && !messages.at(-1)?.confirmTicket && <div className="offer">
              <b>Bytt til {account.target} GB · {account.cost} kr/mnd</b>
              <p>Gyldig til {new Date(account.expires*1000).toLocaleTimeString('nb-NO')}</p>
              <div className="flex gap-2 mt-2">{[true,false].map(v=><button key={String(v)} disabled={busy}
                onClick={()=>send(v?'Bekreft bytte':'Avbryt',v)}>{v?'Bekreft bytte':'Avbryt'}</button>)}</div>
            </div>}
            <div className="examples flex gap-2 flex-wrap my-3">{account.mode==='Lokal AI-demo' && <button className="chip" disabled={busy} onClick={()=>send('Gi meg en mobiloversikt')}><ListChecks size={17}/>Min oversikt</button>}
              {examples.map(([label,q],i)=>
              <button className="chip" key={label} disabled={busy} onClick={()=>send(q)}>{React.createElement(icons[i],{size:17})}{label}</button>)}</div>
            {enabled && <label className="cloud-option">
              <input type="checkbox" checked={online} disabled={busy} onChange={e=>{clearQuestions();setOnline(e.target.checked)}}/>
              Bruk OpenAI til svar
            </label>}
            <form onSubmit={e=>{e.preventDefault();send(input)}}>
              <input aria-label="Melding" value={input} maxLength={600} onChange={e=>setInput(e.target.value)} placeholder="Skriv en melding …"/>
              <button aria-label="Send" disabled={busy||!input.trim()}><ArrowUp size={20}/></button>
            </form>
            <small>Bruk kun oppdiktede opplysninger. {online?'Spørsmålet, inntil to tidligere spørsmål i denne modusen og demopakken kan sendes til OpenAI. Svar kan inneholde feil.':account.mode==='OpenAI'?'Meldinger sendes til OpenAI.':account.mode==='Lokal AI-demo'?'MiniLM og en eventuell innebygd språkmodell tolker spørsmål lokalt. Første melding laster ca. 41 MB. Meldinger blir i nettleseren.':'Lokale regler er aktive.'}</small>
          </section>}
        </div>
        <Summary account={account}/>
      </div>}
    </main>
  </>
}
createRoot(document.getElementById('root')!).render(<App/>)
