import { useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react'
import { ArrowDown, ArrowUp, Download, FileJson, Plus, SlidersHorizontal, Trash2, X } from 'lucide-react'
import { labels, type Action, type Result } from './types'

export type Plan = { actions: Action[] }
export async function post<T>(url:string, body:unknown):Promise<T> {
  const r=await fetch(url,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)})
  if (!r.ok) {
    const data=await r.json().catch(()=>({detail:'Błąd serwera.'}))
    throw new Error(typeof data.detail==='string'?data.detail:'Nieprawidłowe parametry planu.')
  }
  return r.json() as Promise<T>
}
export function download(name:string, content:BlobPart, type:string) {
  const url=URL.createObjectURL(new Blob([content],{type}))
  const a=document.createElement('a'); a.href=url; a.download=name; a.click()
  setTimeout(()=>URL.revokeObjectURL(url),1000)
}
const fresh = ():Action => ({type:'walk',duration:2,start:null,direction:'forward',speed:1,intensity:.8,repetitions:1,arm:'right',angle:90})
export const isArm = (t:string)=>['raise_arm','lower_arm','wave'].includes(t)
export function PlanEditor({plan,footLock,onApply,onClose}:{plan:Plan;footLock:boolean;onApply:(r:Result)=>void;onClose:()=>void}) {
  const [actions,setActions]=useState<Action[]>(()=>plan.actions.map(a=>({...a,start:a.start??null})))
  const [lock,setLock]=useState(footLock)
  const [error,setError]=useState('')
  const [busy,setBusy]=useState(false)
  const dialog=useRef<HTMLDialogElement>(null)
  const file=useRef<HTMLInputElement>(null)
  useEffect(()=>{dialog.current?.showModal()},[])
  const update=(i:number,patch:Partial<Action>)=>setActions(old=>old.map((a,j)=>j===i?{...a,...patch}:a))
  const move=(i:number,delta:number)=>setActions(old=>{
    const copy=[...old]; [copy[i],copy[i+delta]]=[copy[i+delta],copy[i]]; return copy
  })
  const apply=async()=>{
    setBusy(true);setError('')
    try {onApply(await post<Result>('/api/plan',{plan:{actions},foot_lock:lock}));onClose()}
    catch(e){setError(e instanceof Error?e.message:'Błąd planu.')}
    finally{setBusy(false)}
  }
  const exportBvh=async()=>{
    setError('')
    try {
      const r=await fetch('/api/export/bvh',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({plan:{actions},foot_lock:lock})})
      if(!r.ok) throw new Error('Plan nie przeszedł walidacji.')
      download('motion.bvh',await r.blob(),'text/plain')
    } catch(e){setError(e instanceof Error?e.message:'Błąd eksportu.')}
  }
  const importJson=async(f:File|undefined)=>{
    if(!f)return
    try {
      const obj=JSON.parse(await f.text()) as Plan
      if(!Array.isArray(obj.actions)||!obj.actions.length||obj.actions.length>12) throw new Error()
      setActions(obj.actions.map(a=>({...fresh(),...a,start:a.start??null})));setError('')
    } catch {setError('Nieprawidłowy plik JSON. Oczekiwano obiektu z listą actions.')}
  }
  return <dialog ref={dialog} className="editor-dialog" onCancel={onClose}>
    <div className="editor-head"><div className="panel-heading"><div className="section-icon"><SlidersHorizontal size={17}/></div><div><h2>Edytor planu</h2><p>Parametry i nakładanie czynności</p></div></div><button className="icon-btn" onClick={onClose} title="Zamknij"><X size={19}/></button></div>
    <div className="editor-content">
      <div className="editor-tools"><label className="check-label"><input type="checkbox" checked={lock} onChange={e=>setLock(e.target.checked)}/> Blokowanie stóp IK</label>
        <button className="small-btn" onClick={()=>file.current?.click()}><FileJson size={14}/> Import JSON</button>
        <input ref={file} type="file" accept=".json,application/json" hidden onChange={e=>void importJson(e.target.files?.[0])}/>
        <button className="small-btn" onClick={()=>download('plan.json',JSON.stringify({actions},null,2),'application/json')}><Download size={14}/> JSON</button>
        <button className="small-btn" onClick={()=>void exportBvh()}><Download size={14}/> BVH</button>
      </div>
      <p className="editor-hint">Puste pole początku oznacza wykonanie po poprzednich czynnościach. Podaj czas w sekundach, aby połączyć ruch ciała z gestem ręki.</p>
      <EditableTimeline actions={actions} onChange={(i,patch)=>update(i,patch)}/>
      {actions.map((a,i)=><div className="edit-card" key={i}>
        <div className="edit-card-head"><strong>{String(i+1).padStart(2,'0')} · {labels[a.type]??a.type}</strong><div>
          <button className="icon-btn" disabled={i===0} title="Przenieś wyżej" onClick={()=>move(i,-1)}><ArrowUp size={15}/></button>
          <button className="icon-btn" disabled={i===actions.length-1} title="Przenieś niżej" onClick={()=>move(i,1)}><ArrowDown size={15}/></button>
          <button className="icon-btn" disabled={actions.length===1} title="Usuń czynność" onClick={()=>setActions(old=>old.filter((_,j)=>j!==i))}><Trash2 size={15}/></button>
        </div></div>
        <div className="edit-fields">
          <label>Czynność<select value={a.type} onChange={e=>update(i,{type:e.target.value,repetitions:1,direction:e.target.value==='turn'?'left':'forward'})}>{Object.entries(labels).map(([v,l])=><option key={v} value={v}>{l}</option>)}</select></label>
          <label>Początek (s)<input type="number" min="0" max="40" step=".1" placeholder="Po poprzedniej" value={a.start??''} onChange={e=>update(i,{start:e.target.value===''?null:Number(e.target.value)})}/></label>
          <label>Czas (s)<input type="number" min=".4" max="12" step=".1" value={a.duration} onChange={e=>update(i,{duration:Number(e.target.value)})}/></label>
          {isArm(a.type)&&<label>Ręka<select value={a.arm} onChange={e=>update(i,{arm:e.target.value})}><option value="right">Prawa</option><option value="left">Lewa</option><option value="both">Obie</option></select></label>}
          {['walk','run','turn'].includes(a.type)&&<label>Kierunek<select value={a.direction} onChange={e=>update(i,{direction:e.target.value})}>{(a.type==='turn'?['left','right']:['forward','backward','left','right']).map(d=><option key={d} value={d}>{{forward:'Przód',backward:'Tył',left:'Lewo',right:'Prawo'}[d]}</option>)}</select></label>}
          {['walk','run'].includes(a.type)&&<label>Prędkość<input type="number" min=".1" max="2" step=".1" value={a.speed} onChange={e=>update(i,{speed:Number(e.target.value)})}/></label>}
          {a.type==='turn'&&<label>Kąt (°)<input type="number" min="15" max="180" value={a.angle} onChange={e=>update(i,{angle:Number(e.target.value)})}/></label>}
          {['wave','jump','squat'].includes(a.type)&&<label>Powtórzenia<input type="number" min="1" max="8" value={a.repetitions} onChange={e=>update(i,{repetitions:Number(e.target.value)})}/></label>}
          <label>Intensywność<input type="number" min=".1" max="1" step=".1" value={a.intensity} onChange={e=>update(i,{intensity:Number(e.target.value)})}/></label>
        </div>
      </div>)}
      <button className="small-btn" disabled={actions.length>=12} onClick={()=>setActions(old=>[...old,fresh()])}><Plus size={15}/> Dodaj czynność</button>
      {error&&<div className="error" role="alert">{error}</div>}
    </div>
    <div className="editor-footer"><button className="small-btn" onClick={onClose}>Anuluj</button><button className="generate" disabled={busy} onClick={()=>void apply()}>{busy?'Obliczanie…':'Zastosuj plan'}</button></div>
  </dialog>
}

function EditableTimeline({actions,onChange}:{actions:Action[];onChange:(i:number,p:Partial<Action>)=>void}) {
  let cursor=0
  const times=actions.map(a=>{const start=a.start??cursor; const end=start+a.duration; cursor=Math.max(cursor,end); return {start,end}})
  const length=Math.max(4,...times.map(t=>t.end))
  const drag=useRef<{i:number;x:number;start:number;duration:number;width:number;length:number;resize:boolean}|null>(null)
  const down=(e:ReactPointerEvent<HTMLButtonElement>,i:number)=>{
    const rect=e.currentTarget.parentElement!.getBoundingClientRect()
    drag.current={i,x:e.clientX,start:times[i].start,duration:actions[i].duration,width:rect.width,length,
      resize:(e.target as HTMLElement).dataset.resize==='true'}
    e.currentTarget.setPointerCapture(e.pointerId)
  }
  const move=(e:ReactPointerEvent<HTMLButtonElement>)=>{
    const d=drag.current
    if(!d)return
    const delta=(e.clientX-d.x)/d.width*d.length
    const round=(n:number)=>Math.round(n*10)/10
    if(d.resize) onChange(d.i,{start:round(d.start),duration:round(Math.max(.4,Math.min(12,40-d.start,d.duration+delta)))})
    else onChange(d.i,{start:round(Math.max(0,Math.min(40-d.duration,d.start+delta)))})
  }
  return <div className="editable-timeline"><div className="edit-card-head"><strong>Oś czasu</strong><small>Przeciągnij segment lub jego prawą krawędź</small></div>
    {['body','right','left'].map(lane=>{
      const indices=actions.map((a,i)=>({a,i})).filter(({a})=>lane==='body'?!isArm(a.type):isArm(a.type)&&(a.arm===lane||a.arm==='both'))
      if(!indices.length)return null
      return <div className="timeline-lane" key={lane}><span>{lane==='body'?'Ciało':lane==='right'?'Prawa':'Lewa'}</span><div className="lane-track">
        {indices.map(({a,i})=><button key={i} className={'segment seg'+i%5} style={{left:times[i].start/length*100+'%',width:a.duration/length*100+'%'}}
          onPointerDown={e=>down(e,i)} onPointerMove={move} onPointerUp={()=>{drag.current=null}} onPointerCancel={()=>{drag.current=null}}>
          {labels[a.type]} <span className="resize-handle" data-resize="true"/>
        </button>)}
      </div></div>
    })}
  </div>
}
