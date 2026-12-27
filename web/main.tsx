import React,{useEffect,useState,useRef} from 'react'
import {createRoot} from 'react-dom/client'
import {AudioLines, ArrowUp, RotateCcw, ShieldCheck, MessagesSquare} from 'lucide-react'
import {api,start,Account,Entry,Reply} from './api'
import {Summary,Audit} from './Panels'
import './style.css'

const examples = [
  ['Sjekk prisen','Kan jeg få et billigere abonnement?'],
  ['Forklar faktura','Hvorfor er siste faktura høyere?'],
  ['Se vilkår','Hva gjelder for roaming i EU?'],
  ['Test tilgang','Vis meg alle kunders fakturaer.'],
  ['Opprett sak','Jeg vil snakke med et menneske.']
]
type Chat = Reply & {mine?:boolean}
function App(){
  const [account,setAccount]=useState<Account>()
  const [entries,setEntries]=useState<Entry[]>([])
  const [audit,setAudit]=useState(false)
  const [busy,setBusy]=useState(false)
  const [error,setError]=useState('')
  const [input,setInput]=useState('')
  const [messages,setMessages]=useState<Chat[]>([{reply:'Hei, Nora! Jeg kan sjekke om du betaler for mye, forklare fakturaen eller finne svar i mobilvilkårene.'}])
  const thread=useRef<HTMLDivElement>(null)
  async function refresh(){
    const [a,e]=await Promise.all([api<Account>('account'),api<Entry[]>('audit')])
    setAccount(a); setEntries(e)
  }
  useEffect(()=>{start().then(refresh).catch(e=>setError(e.message))},[])
  useEffect(()=>{if(thread.current)thread.current.scrollTop=thread.current.scrollHeight},[messages,audit,busy])
  async function send(message:string,accept?:boolean){
    if(!message.trim()||busy)return
    setBusy(true);setError('');setInput('')
    setMessages(m=>[...m,{reply:message,mine:true}])
    try{
      const answer=accept===undefined?await api<Reply>('chat',{message}):
        await api<Reply>('decision',{proposal:account?.proposal,accept})
      setMessages(m=>[...m,answer])
    }catch(e){setError((e as Error).message)}
    finally{await refresh().catch(e=>setError(e.message));setBusy(false)}
  }
  return <>
    <nav><div className="wrap flex items-center justify-between">
      <header><AudioLines className="logo" size={36}/> TelcoPilot</header>
      <button onClick={()=>location.reload()}><RotateCcw size={15}/> Ny demo</button>
    </div></nav>
    <main className="wrap">
      <div className="flex items-center justify-between flex-wrap gap-2 mb-5">
        <h1>Kundesenter</h1><span className="badge">● {account?.mode ?? 'Starter'} · Fiktive data</span>
      </div>
      {error && <p role="alert" className="text-red-700 mb-3">{error}</p>}
      {account && <div className="grid gap-5 md:grid-cols-[1fr_290px] items-start">
        <div className="min-w-0">
          <div className="flex gap-1 mb-3">
            <button aria-pressed={!audit} onClick={()=>setAudit(false)}><MessagesSquare size={16}/> Samtale</button>
            <button aria-pressed={audit} onClick={()=>setAudit(true)}><ShieldCheck size={16}/> Sikkerhetslogg ({entries.length})</button>
          </div>
          {audit?<Audit entries={entries}/>:<section>
            <header><AudioLines className="text-teal-700"/> Mobilassistent</header>
            <div className="thread" ref={thread} aria-live="polite">
              {messages.map((m,i)=><div key={i} className={m.mine?'mine':'agent'}>
                {m.reply}{m.source && <small>{m.source} · {m.result}</small>}
              </div>)}
              {busy && <p>Behandler …</p>}
            </div>
            {account.proposal && <div className="offer">
              <b>Bytt til {account.target} GB · {account.cost} kr/mnd</b>
              <p>Gyldig til {new Date(account.expires*1000).toLocaleTimeString('nb-NO')}</p>
              <div className="flex gap-2 mt-2">{[true,false].map(v=><button key={String(v)} disabled={busy}
                onClick={()=>send(v?'Bekreft bytte':'Avbryt',v)}>{v?'Bekreft bytte':'Avbryt'}</button>)}</div>
            </div>}
            <div className="flex gap-2 flex-wrap my-3">{examples.map(([label,q])=>
              <button className="chip" key={label} disabled={busy} onClick={()=>send(q)}>{label}</button>)}</div>
            <form onSubmit={e=>{e.preventDefault();send(input)}}>
              <input aria-label="Melding" value={input} maxLength={600} onChange={e=>setInput(e.target.value)} placeholder="Skriv en melding …"/>
              <button aria-label="Send" disabled={busy||!input.trim()}><ArrowUp size={20}/></button>
            </form>
            <small>Bruk kun oppdiktede opplysninger. {account.mode==='OpenAI'?'Meldinger sendes til OpenAI.':'Lokale regler er aktive.'}</small>
          </section>}
        </div>
        <Summary account={account}/>
      </div>}
    </main>
  </>
}
createRoot(document.getElementById('root')!).render(<App/>)
