import { memo, useEffect, useRef, useState } from 'react'
import { Activity, ArrowDown, ArrowUp, AudioLines, Box, Braces, Camera, Check, ChevronRight, CirclePause, CirclePlay, Compass, Cpu, Footprints, Gauge, Layers3, LoaderCircle, RotateCcw, ScanLine, SlidersHorizontal, Sparkles, Square, Timer, Trash2, Waves, Zap } from 'lucide-react'
import { Area, AreaChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { Scene } from './Scene'
import { PlanEditor } from './PlanEditor'
import { Experiments, MotionTimeline } from './Research'
import { labels, type Example, type Result } from './types'
import './style.css'

const icons: Record<string, typeof Activity> = { idle: Square, walk: Footprints, run: Zap, stop: Square, turn: RotateCcw, raise_arm: ArrowUp, lower_arm: ArrowDown, wave: Waves, jump: ArrowUp, squat: ArrowDown }
const directions: Record<string,string> = {forward:'do przodu',backward:'do tyłu',left:'w lewo',right:'w prawo'}
const arms: Record<string,string> = {right:'prawa',left:'lewa',both:'obie'}
const fmt = (n:number, digits=1) => n.toLocaleString('pl-PL',{minimumFractionDigits:digits,maximumFractionDigits:digits})
const clock = (n:number) => '00:' + Math.floor(n).toString().padStart(2,'0') + '.' + Math.floor((n%1)*10).toString()
async function api<T>(url:string, options?:RequestInit):Promise<T> {
  const response=await fetch(url,options)
  const data=await response.json()
  if (!response.ok) throw new Error(typeof data.detail==='string' ? data.detail : 'Nie udało się przetworzyć żądania.')
  return data as T
}
function BrandMark() {
  return <svg viewBox="0 0 40 40" aria-hidden="true"><path d="M20 3 35 11.5v17L20 37 5 28.5v-17Z" fill="none" stroke="currentColor" strokeWidth="2.2"/><path d="m9 14 11 6 11-6M20 20v13M12 11l8-4 8 4-8 5Z" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinejoin="round"/><circle cx="20" cy="20" r="2.5" fill="currentColor"/></svg>
}
function App() {
  const [status,setStatus]=useState<{mode:string;model:string;configured:boolean}|null>(null)
  const [offline,setOffline]=useState(false)
  const [examples,setExamples]=useState<Example[]>([])
  const [prompt,setPrompt]=useState('')
  const [selected,setSelected]=useState('')
  const [result,setResult]=useState<Result|null>(null)
  const [busy,setBusy]=useState(false)
  const [error,setError]=useState('')
  const [tab,setTab]=useState<'plan'|'json'>('plan')
  const [playing,setPlaying]=useState(false)
  const [time,setTime]=useState(0)
  const [rate,setRate]=useState(1)
  const [showRig,setShowRig]=useState(true)
  const [cameraReset,setCameraReset]=useState(0)
  const [preset,setPreset]=useState('perspective')
  const [editing,setEditing]=useState(false)
  const [trajectory,setTrajectory]=useState(false)
  const [skeletonOnly,setSkeletonOnly]=useState(false)
  const [useContext,setUseContext]=useState(false)
  const timeRef=useRef(0)
  const requestId=useRef(0)
  const generate=async (value:string) => {
    const id=++requestId.current
    setBusy(true); setError(''); setPlaying(false)
    try {
      const r=await api<Result>('/api/generate',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({prompt:value,previous_plan:useContext?result?.plan:undefined})})
      if (id!==requestId.current) return
      setResult(r); setTime(0); timeRef.current=0; setTab('plan')
    } catch (e) { if (id===requestId.current) setError(e instanceof Error ? e.message : 'Błąd połączenia z backendem.') }
    finally { if (id===requestId.current) setBusy(false) }
  }
  useEffect(()=>{
    let live=true
    Promise.all([api<{mode:string;model:string;configured:boolean}>('/api/status'),api<Example[]>('/api/examples')])
      .then(([s,ex])=>{
        if (!live) return
        setStatus(s); setExamples(ex); setOffline(false)
        const initial=ex.find(e=>e.id==='sequence') ?? ex[0]
        if (initial) { setPrompt(initial.prompt); setSelected(initial.id); if (s.mode==='demo') void generate(initial.prompt) }
      }).catch(()=>{if(live) setOffline(true)})
    return ()=>{live=false}
  },[])
  useEffect(()=>{
    if (!playing || !result) return
    let id=0, previous=performance.now()
    const tick=(now:number)=>{
      const next=Math.min(result.duration,timeRef.current+(now-previous)/1000*rate)
      previous=now; timeRef.current=next; setTime(next)
      if (next>=result.duration) {setPlaying(false);return}
      id=requestAnimationFrame(tick)
    }
    id=requestAnimationFrame(tick)
    return ()=>cancelAnimationFrame(id)
  },[playing,rate,result])
  const seek=(v:number)=>{timeRef.current=v;setTime(v)}
  const toggle=()=>{
    if (!result) return
    if (time>=result.duration) seek(0)
    setPlaying(!playing)
  }
  const choose=(ex:Example)=>{setPrompt(ex.prompt);setSelected(ex.id);setError('')}
  const active=result?.segments.findIndex(s=>time>=s.start && time<s.end) ?? -1
  return <div className="app">
    <header className="topbar">
      <div className="brand"><div className="brand-mark"><BrandMark/></div><div>AI Motion <strong>Studio</strong></div><span className="version">MVP</span></div>
      <div className="header-status"><span className={'status-dot '+(offline?'bad':'')}/><span>{offline?'Backend offline':status?'Backend online':'Łączenie…'}</span><span className="divider"/><Cpu size={15}/><span className="model-name">{status?.configured ? (result?.mode==='gemini' ? 'Gemini połączone · ' : 'Gemini skonfigurowane · ') + status.model : 'Tryb demonstracyjny'}</span></div>
    </header>
    <main>
      <div className="workspace-heading"><div><div className="eyebrow"><span className="eyebrow-line"/> STUDIO ANIMACJI</div><h1>Pracownia ruchu</h1></div><div className="workspace-tag"><Layers3 size={15}/> Przestrzeń robocza</div></div>
      {offline && <div className="error">Backend jest niedostępny. Uruchom serwer FastAPI na porcie 8000 i odśwież stronę.</div>}
      <div className="workspace">
        <aside className="panel input-panel">
          <div className="panel-heading"><div className="section-icon"><Sparkles size={17}/></div><div><h2>Opis ruchu</h2><p>Instrukcja dla modelu</p></div></div>
          <div className="field-label"><label htmlFor="prompt">Polecenie</label><button className="icon-btn subtle" title="Wyczyść pole" onClick={()=>{setPrompt('');setSelected('')}}><Trash2 size={15}/></button></div>
          <textarea id="prompt" maxLength={2000} value={prompt} placeholder="Opisz ruch postaci…" onChange={e=>{setPrompt(e.target.value);setSelected('')}}/>
          <div className="count">{prompt.length} / 2000</div>
          {status?.configured&&result&&<label className="check-label context-check"><input type="checkbox" checked={useContext} onChange={e=>setUseContext(e.target.checked)}/> Uwzględnij poprzedni plan</label>}
          <button className="generate" disabled={!prompt.trim() || busy || offline} onClick={()=>void generate(prompt)}>{busy?<LoaderCircle className="spin" size={17}/>:<Sparkles size={17}/>} {busy?'Przygotowywanie…':'Generuj animację'}</button>
          {error && <div className="error" role="alert">{error}</div>}
          <div className="examples-title">Przykładowe polecenia</div>
          <div className="examples">{examples.map((ex,i)=><button key={ex.id} className={'example '+(selected===ex.id?'selected':'')} onClick={()=>choose(ex)}><span className="example-num">{String(i+1).padStart(2,'0')}</span><span>{ex.prompt}</span><ChevronRight size={14}/></button>)}</div>
          <div className="mode-note"><span className="status-dot"/><span>{status?.configured?'Interpretacja Gemini':'Tryb demo · gotowe przykłady'}</span></div>
        </aside>
        <section className="center-column">
          <div className="viewport-panel">
            <div className="viewport-bar"><div className="view-title"><Box size={17}/><h2>Widok 3D</h2><span className="live-tag">SCENA</span></div><div className="view-tools">
              <button className={'tool '+(trajectory?'on':'')} title="Pokaż tor miednicy" onClick={()=>setTrajectory(!trajectory)}>Tor</button>
              <button className={'tool '+(skeletonOnly?'on':'')} title="Pokaż tylko szkielet" onClick={()=>{setSkeletonOnly(!skeletonOnly);setShowRig(true)}}>Szkielet</button>
              <button className={'tool '+(showRig?'on':'')} title="Pokaż lub ukryj szkielet" onClick={()=>{setShowRig(!showRig);if(showRig)setSkeletonOnly(false)}}><ScanLine size={16}/> <span>Rig</span></button>
              <label className="rate camera-select"><Camera size={15}/><select aria-label="Perspektywa kamery" value={preset} onChange={e=>{setPreset(e.target.value);setCameraReset(n=>n+1)}}><option value="perspective">Perspektywa</option><option value="front">Przód</option><option value="top">Góra</option></select></label>
              <button className="tool" title="Resetuj kamerę" onClick={()=>{setPreset('perspective');setCameraReset(n=>n+1)}}><RotateCcw size={15}/></button>
            </div></div>
            <div className="stage"><Scene frames={result?.frames ?? []} time={time} fps={result?.fps ?? 30} showRig={showRig} cameraReset={cameraReset} preset={preset} trajectory={trajectory} skeletonOnly={skeletonOnly}/>
              <div className="stage-label"><span className="crosshair">✛</span> PERSPEKTYWA</div>
              <div className="axis"><svg viewBox="0 0 64 64"><path d="M28 37V8 M28 37 53 48 M28 37 9 49" strokeWidth="2.5" fill="none" strokeLinecap="round" stroke="#8195a3"/><text x="24" y="8" fill="#8fe7a3">Y</text><text x="53" y="53" fill="#f09988">X</text><text x="1" y="55" fill="#88b8ff">Z</text></svg></div>
              <div className="orbit-hint"><Compass size={13}/> Obrót · zoom</div>
            </div>
          </div>
          <div className="transport panel">
            <div className="transport-top"><div className="transport-buttons">
              <button className="play" disabled={!result} onClick={toggle} title={playing?'Pauza':'Odtwórz'}>{playing?<CirclePause size={21}/>:<CirclePlay size={21}/>}</button>
              <button className="icon-btn" title="Resetuj odtwarzanie" onClick={()=>{setPlaying(false);seek(0)}}><RotateCcw size={17}/></button>
              <span className="timecode">{clock(time)} <i>/</i> {clock(result?.duration ?? 0)}</span>
            </div><label className="rate"><Gauge size={15}/><select value={rate} onChange={e=>setRate(Number(e.target.value))} aria-label="Prędkość odtwarzania">{[.5,1,1.5,2].map(n=><option key={n} value={n}>{n}×</option>)}</select></label></div>
            <div className="timeline-title"><span>Oś czasu</span><span>{result?.segments.length ?? 0} czynności</span></div>
            <input className="scrubber" type="range" min="0" max={result?.duration || 1} step=".01" value={time} disabled={!result} onChange={e=>seek(Number(e.target.value))} aria-label="Pozycja na osi czasu"/>
            {result&&<MotionTimeline result={result} active={active} time={time} onSeek={t=>{setPlaying(false);seek(t)}}/>}
          </div>
        </section>
        <aside className="panel plan-panel">
          <div className="panel-heading"><div className="section-icon"><AudioLines size={17}/></div><div><h2>Plan ruchu</h2><p>Interpretacja instrukcji</p></div></div>
          <div className="tabs"><button className={tab==='plan'?'chosen':''} onClick={()=>setTab('plan')}><Layers3 size={14}/> Czynności</button><button className={tab==='json'?'chosen':''} onClick={()=>setTab('json')}><Braces size={14}/> JSON</button></div>
          {result ? <><div className="source-tag"><span className="status-dot"/>{result.mode==='gemini'?'Wynik Gemini':result.mode==='edited'?'Plan edytowany':'Plan demonstracyjny'}</div>
            {tab==='json'?<pre className="json">{JSON.stringify(result.plan,null,2)}</pre>:<div className="actions">{result.plan.actions.map((a,i)=>{
              const Icon=icons[a.type] ?? Activity
              const detail=a.type==='turn'?directions[a.direction]+' · '+a.angle+'°': ['raise_arm','lower_arm','wave'].includes(a.type)?'Ręka: '+arms[a.arm]+(a.type==='wave'?' · '+a.repetitions+'×':''):['walk','run'].includes(a.type)?directions[a.direction]+' · '+fmt(a.speed,1)+'×':['jump','squat'].includes(a.type)?a.repetitions+'× powtórzenia':'Postawa neutralna'
              return <button className={'action '+(result.segments[i] && time>=result.segments[i].start && time<result.segments[i].end?'current':'')} key={i} onClick={()=>{setPlaying(false);seek(result.segments[i].start)}}><span className="action-icon"><Icon size={16}/></span><span className="action-body"><strong>{labels[a.type] ?? a.type}</strong><small>{detail}</small></span><span className="duration">{fmt(a.duration)} s</span></button>
            })}</div>}
            <button className="small-btn edit-button" onClick={()=>{setPlaying(false);setEditing(true)}}><SlidersHorizontal size={15}/> Edytuj plan / eksportuj</button>
            <div className="validation"><Check size={15}/> Schemat zwalidowany · IK {result.foot_lock?'włączone':'wyłączone'}</div>
          </>:<div className="empty">Wygeneruj animację, aby zobaczyć plan ruchu.</div>}
        </aside>
      </div>
      <Analysis result={result}/>
      <Experiments examples={examples} configured={status?.configured??false} onLoad={r=>{setResult(r);seek(0);setPlaying(false)}}/>
      {editing&&result&&<PlanEditor plan={result.plan} footLock={result.foot_lock} onClose={()=>setEditing(false)} onApply={r=>{setResult(r);seek(0);setPlaying(false)}}/>}
    </main>
  </div>
}
const Analysis=memo(function Analysis({result}:{result:Result|null}) {
  const metrics=result?.metrics
  return (
      <section className="analysis-section"><div className="analysis-heading"><div><div className="eyebrow"><span className="eyebrow-line"/> ANALIZA</div><h2>Parametry ruchu</h2></div><span className="measured"><Activity size={14}/> Pomiary próbek</span></div>
        {metrics ? <><div className="metric-grid">
          <Metric icon={Activity} title="Średnia prędkość" value={fmt(metrics.smoothness.mean_speed,2)} unit="m/s" note="Średnia stawów"/>
          <Metric icon={AudioLines} title="Szarpnięcie (jerk)" value={fmt(metrics.smoothness.mean_jerk,1)} unit="m/s³" note={'Przysp. '+fmt(metrics.smoothness.mean_acceleration,2)+' m/s²'}/>
          <Metric icon={Footprints} title="Poślizg stóp" value={fmt(metrics.feet.mean_slide_per_sample*1000,1)} unit="mm/próbkę" note="Kontakt szacowany fazą ruchu"/>
          <Metric icon={Check} title="Zgodność kolejności" value={metrics.plan.order_ok?'Tak':'Nie'} unit="" note={metrics.plan.actions_executed+' / '+metrics.plan.actions_expected+' czynności · '+(metrics.stability.finite?'stabilne dane':'błąd danych')}/>
        </div><div className="chart-panel panel"><div className="chart-header"><div><h3>Prędkość stawów w czasie</h3><p>Średnia prędkość przestrzenna stawów · m/s</p></div><div className="chart-time"><Timer size={15}/> {fmt(result?.timing.engine_ms ?? 0,0)} ms silnik {result?.timing.ai_ms!=null && ' · '+fmt(result.timing.ai_ms,0)+' ms AI'}</div></div>
          <div className="chart"><ResponsiveContainer width="100%" height="100%"><AreaChart data={metrics.chart} margin={{top:8,right:12,bottom:0,left:0}}><defs><linearGradient id="fill" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="#b9ef70" stopOpacity={.35}/><stop offset="100%" stopColor="#b9ef70" stopOpacity={0}/></linearGradient></defs><XAxis dataKey="time" tick={{fill:'#8293a5',fontSize:11}} tickFormatter={v=>fmt(Number(v),1)+'s'} minTickGap={45} axisLine={false} tickLine={false}/><YAxis width={38} tick={{fill:'#8293a5',fontSize:11}} axisLine={false} tickLine={false}/><Tooltip contentStyle={{background:'#192532',border:'1px solid #354354',borderRadius:8}} formatter={v=>[String(v)+' m/s','Prędkość']}/><Area type="monotone" dataKey="speed" stroke="#b9ef70" strokeWidth={2} fill="url(#fill)" isAnimationActive={false}/></AreaChart></ResponsiveContainer></div>
          <div className="analysis-foot">Stabilność: {metrics.stability.finite?'wartości skończone':'nieprawidłowe wartości'} · wysokość miednicy {fmt(metrics.stability.min_root_height,2)}–{fmt(metrics.stability.max_root_height,2)} m · błąd toru {metrics.accuracy.trajectory_endpoint_error_m==null?'—':fmt(metrics.accuracy.trajectory_endpoint_error_m,3)+' m'} · błąd obrotu {metrics.accuracy.turn_error_deg==null?'—':fmt(metrics.accuracy.turn_error_deg,2)+'°'} · powtórzenia {metrics.plan.repetitions_executed} / {metrics.plan.repetitions_requested} · {metrics.plan.repetitions_ok ? 'zgodne' : 'niezgodne'}</div>
        </div></>:<div className="panel empty">Brak pomiarów. Wygeneruj animację.</div>}
      </section>
  )
})
function Metric({icon:Icon,title,value,unit,note}:{icon:typeof Activity;title:string;value:string;unit:string;note:string}) {
  return <div className="metric panel"><div className="metric-title"><Icon size={16}/>{title}</div><div className="metric-value">{value} <span>{unit}</span></div><div className="metric-note">{note}</div></div>
}
export default App
