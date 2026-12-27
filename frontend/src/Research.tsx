import { useState } from 'react'
import { Download, FlaskConical, Play } from 'lucide-react'
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { download, post, isArm, type Plan } from './PlanEditor'
import { labels, type Example, type Result } from './types'

type Row={prompt:string;repeat:number;source:string;status:string;ai_ms?:number|null;engine_ms?:number;mean_jerk?:number;foot_slide_m?:number;trajectory_error_m?:number|null;turn_error_deg?:number|null;error?:string;plan?:Plan;semantic_f1?:number|null;reference_order_ok?:boolean|null}
export function Experiments({examples,configured,onLoad}:{examples:Example[];configured:boolean;onLoad:(r:Result)=>void}) {
  const [text,setText]=useState('')
  const [references,setReferences]=useState('')
  const [repeats,setRepeats]=useState(1)
  const [source,setSource]=useState<'demo'|'gemini'>('demo')
  const [rows,setRows]=useState<Row[]>([])
  const [csv,setCsv]=useState('')
  const [busy,setBusy]=useState(false)
  const [error,setError]=useState('')
  const run=async()=>{
    setBusy(true);setError('')
    try {
      const prompts=text.split('\n').map(s=>s.trim()).filter(Boolean)
      if(!prompts.length||prompts.length>8) throw new Error('Podaj od 1 do 8 poleceń, po jednym w wierszu.')
      const refs=references.trim()?references.trim().split('\n').map(s=>s.split(',').map(t=>t.trim()).filter(Boolean)):null
      const r=await post<{rows:Row[];csv:string}>('/api/experiments',{prompts,repeats,source,references:refs})
      setRows(r.rows);setCsv(r.csv)
    } catch(e){setError(e instanceof Error?e.message:'Błąd eksperymentu.')}
    finally{setBusy(false)}
  }
  const load=async(plan:Plan)=>{
    setError('')
    try {onLoad(await post<Result>('/api/plan',{plan,foot_lock:true}))}
    catch(e){setError(e instanceof Error?e.message:'Błąd planu.')}
  }
  return <section className="research panel">
    <div className="panel-heading"><div className="section-icon"><FlaskConical size={18}/></div><div><h2>Eksperymenty</h2><p>Porównuj wyniki dla zestawu poleceń</p></div></div>
    <div className="research-grid"><div><label className="field-label" htmlFor="experiment">Polecenia</label>
      <textarea id="experiment" value={text} onChange={e=>setText(e.target.value)} placeholder="Jedno polecenie w wierszu, maksymalnie 8"/>
      <button className="small-btn" onClick={()=>setText(examples.slice(0,8).map(e=>e.prompt).join('\n'))}>Wstaw przykłady</button>
      <details className="reference-input"><summary>Wzorce zgodności semantycznej (opcjonalne)</summary>
        <p>Jeden wiersz na polecenie. Typy czynności oddziel przecinkami, np. walk, stop, turn.</p>
        <textarea value={references} onChange={e=>setReferences(e.target.value)} placeholder="walk, stop"/>
      </details>
    </div><div className="research-options">
      <label>Źródło<select value={source} onChange={e=>setSource(e.target.value as 'demo'|'gemini')}><option value="demo">Demo</option><option value="gemini" disabled={!configured}>Gemini</option></select></label>
      <label>Powtórzenia<select value={repeats} onChange={e=>setRepeats(Number(e.target.value))}>{[1,2,3].map(n=><option key={n}>{n}</option>)}</select></label>
      <button className="generate" disabled={busy||!text.trim()} onClick={()=>void run()}><Play size={15}/> {busy?'Trwa eksperyment…':'Uruchom eksperyment'}</button>
      {source==='gemini'&&<small>Każde powtórzenie wysyła polecenie do Gemini i zużywa limit API.</small>}
    </div></div>
    {error&&<div className="error">{error}</div>}
    {rows.some(r=>r.status==='ok')&&<div className="comparison-charts">
      {(['mean_jerk','foot_slide_m'] as const).map(metric=><div key={metric} className="comparison-chart">
        <h3>{metric==='mean_jerk'?'Jerk · m/s³':'Poślizg · mm/próbkę'}</h3>
        <ResponsiveContainer width="100%" height={150}><BarChart data={rows.filter(r=>r.status==='ok').map((r,i)=>({trial:String(i+1),value:metric==='mean_jerk'?r.mean_jerk:(r.foot_slide_m??0)*1000}))}>
          <CartesianGrid stroke="#263444" vertical={false}/><XAxis dataKey="trial" tick={{fill:'#91a2b3',fontSize:11}}/><YAxis width={42} tick={{fill:'#91a2b3',fontSize:11}}/>
          <Tooltip contentStyle={{background:'#192532',border:'1px solid #354354'}}/><Bar dataKey="value" fill="#a6d678" isAnimationActive={false}/>
        </BarChart></ResponsiveContainer>
      </div>)}
    </div>}
    {rows.length>0&&<><button className="small-btn" onClick={()=>download('eksperyment.csv',csv,'text/csv;charset=utf-8')}><Download size={15}/> Pobierz CSV</button>
      <div className="table-scroll"><table><thead><tr><th>Polecenie</th><th>Próba</th><th>Jerk</th><th>Poślizg [mm]</th><th>Tor [m]</th><th>Obrót [°]</th><th>F1 wzorca</th><th>Plan</th><th>Stan</th></tr></thead>
      <tbody>{rows.map((r,i)=><tr key={i}><td>{r.prompt}</td><td>{r.repeat}</td><td>{r.mean_jerk?.toFixed(2)??'—'}</td><td>{r.foot_slide_m==null?'—':(r.foot_slide_m*1000).toFixed(2)}</td><td>{r.trajectory_error_m?.toFixed(2)??'—'}</td><td>{r.turn_error_deg?.toFixed(2)??'—'}</td><td>{r.semantic_f1?.toFixed(2)??'—'}</td><td>{r.plan&&<details><summary>Podgląd</summary><pre className="json">{JSON.stringify(r.plan,null,2)}</pre><button className="small-btn" onClick={()=>void load(r.plan!)}>Wczytaj</button></details>}</td><td>{r.error??'OK'}</td></tr>)}</tbody></table></div></>}
  </section>
}

export function MotionTimeline({result,active,time,onSeek}:{result:Result;active:number;time:number;onSeek:(t:number)=>void}) {
  const lanes=['body','right','left'] as const
  return <div className="multi-timeline">{lanes.map(lane=>{
    const items=result.segments.map((s,i)=>({s,i})).filter(({i})=>{
      const a=result.plan.actions[i]
      return lane==='body'?!isArm(a.type):isArm(a.type)&&(a.arm===lane||a.arm==='both')
    })
    if(!items.length)return null
    return <div className="timeline-lane" key={lane}><span>{lane==='body'?'Ciało':lane==='right'?'Prawa':'Lewa'}</span><div className="lane-track">
      {items.map(({s,i})=><button key={i} title={labels[s.type]} className={'segment seg'+(i%5)+(time>=s.start&&time<s.end?' active':'')} style={{left:(s.start/result.duration*100)+'%',width:((s.end-s.start)/result.duration*100)+'%'}} onClick={()=>onSeek(s.start)}>{labels[s.type]}</button>)}
    </div></div>
  })}</div>
}
