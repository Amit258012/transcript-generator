import {useState,useEffect,useRef} from 'react'
import {createRoot} from 'react-dom/client'
import {AudioLines,UploadCloud,LockKeyhole,ArrowRight,FileAudio,Download,ArrowLeft,Moon,Sun} from 'lucide-react'
import WaveSurfer from 'wavesurfer.js'

type Job={id:string,name:string,status:string,revision:number,segments:{text:string,start:number,end:number}[]}
async function api(path='',options?:RequestInit){
 const r=await fetch('/api/jobs'+path,options)
 if(!r.ok)throw Error('Request failed')
 return r.json()
}
function downloadTimedText(segments: Job['segments']){
 function timestamp(seconds:number){
  const ms=Math.round(seconds*1000)
  const pad=(n:number)=>String(Math.floor(n)).padStart(2,'0')
  return pad(ms/3600000)+':'+pad(ms/60000%60)+':'+pad(ms/1000%60)+'.'+String(ms%1000).padStart(3,'0')
 }
 const text=segments.filter(s=>s.text.trim()).map(s=>
  `[${timestamp(s.start)} - ${timestamp(s.end)}] ${s.text}`
 ).join('\n\n')
 const link=document.createElement('a')
 link.href=URL.createObjectURL(new Blob([text+'\n'],{type:'text/plain;charset=utf-8'}))
 link.download='transcript-timed.txt'
 link.click()
 setTimeout(()=>URL.revokeObjectURL(link.href),10000)
}

type Summary=Pick<Job,'id'|'name'|'status'>&{progress:number,eta:number|null,error?:string}
function remaining(seconds:number){
 const mins=Math.floor(seconds/60)
 return (mins?mins+'m ':'')+seconds%60+'s'
}
function Batch({batch}:{batch:string}){
 const [rows,setRows]=useState<Summary[]>([])
 const [error,setError]=useState('')
 useEffect(()=>{
  let stopped=false,timer:number
  async function poll(){
   try{
    const response=await fetch('/api/batches/'+encodeURIComponent(batch))
    if(response.status===404){setError('Batch unavailable. The server may have restarted.');return}
    if(!response.ok)throw Error()
    const data:Summary[]=await response.json()
    if(stopped)return
    if(data.length===1&&data[0].status==='Ready'){
     location.replace('?job='+data[0].id)
     return
    }
    setRows(data)
    setError('')
    if(data.every(row=>['Ready','Failed'].includes(row.status)))return
   }catch{setError('Connection lost. Retrying…')}
   if(!stopped)timer=window.setTimeout(poll,600)
  }
  poll()
  return ()=>{stopped=true;clearTimeout(timer)}
 },[batch])
 const ready=rows.filter(r=>r.status==='Ready').length
 const failed=rows.filter(r=>r.status==='Failed').length
 return <><a href="/"><ArrowLeft/> New transcription</a>
 <h2>Transcription queue</h2>
 <div role="status">{rows.length?ready+' of '+rows.length+' ready'+(failed?' · '+failed+' failed':''):!error&&'Loading…'}</div>
 {error&&<p role="alert">{error}</p>}
 {rows.map((row,i)=><article className="task" key={row.id}>
 <div className="row"><strong>{i+1}. {row.name}</strong>
 {row.status==='Ready'&&<a href={'?batch='+encodeURIComponent(batch)+'&job='+row.id}>Open transcript <ArrowRight/></a>}</div>
 <progress aria-label={row.name} value={row.progress} max={100}/>
 <div className="row"><small>{row.status} {row.status!=='Failed'&&row.progress+'%'}</small>
 {row.error?<small className="error">{row.error}</small>:row.status!=='Ready'&&
 <small>{row.eta===null?'Estimating…':'About '+remaining(row.eta)+' left'}</small>}</div>
 </article>)}
 {ready+failed<rows.length&&<p>Times include queue wait and update as audio is processed. First model download may take a few minutes.</p>}
 </>
}
function Home(){
 const [files,pick]=useState<File[]>([]),[model,select]=useState('tiny'),[message,set]=useState('')
 const uploading=message==='Uploading…'
 async function start(){
  if(!files.length||uploading)return
  const body=new FormData()
  files.forEach(file=>body.append('files',file))
  set('Uploading…')
  try{
   const response=await fetch('/api/batches?model='+model,{method:'POST',body})
   if(!response.ok)throw Error()
   location.href='?batch='+await response.json()
  }catch{set('Upload failed. Try again.')}
 }
 return <><section><h1>Transcribe audio in one place.</h1><p>Choose one or more recordings. Edit and export each transcript.</p></section>
 <article><label onDragOver={e=>e.preventDefault()} onDrop={e=>{e.preventDefault();if(!uploading)pick(Array.from(e.dataTransfer.files))}}>
 <input hidden multiple disabled={uploading} type="file" accept="audio/*,.m4a,.flac,.aiff" onChange={e=>{pick(Array.from(e.target.files||[]));e.target.value=''}}/>
 {files.length?<FileAudio/>:<UploadCloud/>}<strong>{files.length?files.length+' selected':'Drop your audio files here'}</strong>
 <small>MP3 · WAV · M4A · FLAC · AAC · OGG</small><span>{files.length?'Change selection':'Browse files'}</span></label>
 {files.map((file,i)=><div key={i} className="row"><strong>{file.name}</strong>
 <button disabled={uploading} onClick={()=>pick(files.filter((_,j)=>i!==j))}>Remove</button></div>)}
 <div className="row"><select disabled={uploading} aria-label="Model" value={model} onChange={e=>select(e.target.value)}><option value="turbo">Balanced · Turbo</option><option value="tiny">Fast · Tiny</option></select>
 <button disabled={!files.length||uploading} onClick={start}>{files.length>1?'Transcribe '+files.length+' files':'Transcribe audio'} <ArrowRight/></button></div><div role="status">{message}</div></article>
 <p><LockKeyhole/> Download before stopping the app. Audio stays on this Mac. Models download on first use.</p>
 </>
}
function ThemeButton(){
 const root=document.documentElement
 const [dark,setDark]=useState(()=>root.dataset.theme==='dark')
 useEffect(()=>{
  const media=matchMedia('(prefers-color-scheme: dark)')
  function sync(){
   if(!root.dataset.automatic)return
   root.dataset.theme=media.matches?'dark':'light'
   setDark(media.matches)
  }
  media.addEventListener('change',sync)
  return ()=>media.removeEventListener('change',sync)
 },[])
 const action=dark?'Switch to light theme':'Switch to dark theme'
 return <button className="theme" title={action} aria-label={action} onClick={()=>{
  delete root.dataset.automatic
  root.dataset.theme=dark?'light':'dark'
  try{localStorage.setItem('theme',root.dataset.theme)}catch{}
  setDark(!dark)
 }}>{dark?<Sun/>:<Moon/>}</button>
}

function Player({id,tick,audio}:{id:string,tick:(n:number)=>void,audio:React.RefObject<HTMLAudioElement|null>}){
 const box=useRef<HTMLDivElement>(null)
 useEffect(()=>{
 function colors(){
  const style=getComputedStyle(document.documentElement)
  return {waveColor:style.getPropertyValue('--wave').trim(),progressColor:style.getPropertyValue('--played').trim()}
 }
 const wave=WaveSurfer.create({container:box.current!,media:audio.current!,...colors(),height:66,barWidth:3,barGap:2,barRadius:2})
 const refresh=()=>wave.setOptions(colors())
 const observer=new MutationObserver(refresh)
 observer.observe(document.documentElement,{attributes:true,attributeFilter:['data-theme']})
 return ()=>{observer.disconnect();wave.destroy()}
 },[])
 return <><div ref={box}/><audio controls ref={audio} src={'/api/jobs/'+id+'/audio'} onTimeUpdate={e=>tick(e.currentTarget.currentTime)}/></>
}
function Editor({id}:{id:string}){
 const [job,show]=useState<Job>(),[status,set]=useState('Loading…'),[saved,report]=useState('In memory'),[time,tick]=useState(0)
 const audio=useRef<HTMLAudioElement>(null),busy=useRef(false),version=useRef(0)
 useEffect(()=>{
 let timer:number
 async function poll(){
 try{const j=await api('/'+id)
 if(j.status==='Ready')show(j)
 else if(['Failed','Interrupted'].includes(j.status))set('Transcription failed. Check the audio and model connection, then upload again.')
 else{set(j.status+'…');timer=window.setTimeout(poll,1000)}
 }catch{set('Cannot open project. Reload to retry.')}
 }
 poll()
 return ()=>clearTimeout(timer)
 },[])
 useEffect(()=>{
 function warn(e:BeforeUnloadEvent){if(saved!=='In memory'){e.preventDefault();e.returnValue=true}}
 window.addEventListener('beforeunload',warn)
 return ()=>window.removeEventListener('beforeunload',warn)
 },[saved])
 async function save(){
 if(!job||busy.current)return
 busy.current=true
 report('Updating…')
 try{
 let v
 do{
 v=version.current
 job.revision=await api('/'+id,{method:'PUT',headers:{'Content-Type':'application/json'},body:JSON.stringify({revision:job.revision,texts:job.segments.map(s=>s.text)})})
 }while(v!==version.current)
 report('In memory')
 }catch{report('Unsaved. Check connection or edits in another tab.')}
 finally{busy.current=false}
 }
 return <><a href={batch?"?batch="+encodeURIComponent(batch):"/"}><ArrowLeft/> {batch?"Back to queue":"New transcription"}</a>
 {!job?<article><h2>{status}</h2>First use may take a few minutes.</article>:<>
 <h2>{job.name}</h2><article><Player id={id} tick={tick} audio={audio}/></article>
 <div className="row"><small aria-live="polite">{saved}</small>{saved.startsWith('Unsaved')&&<button onClick={save}>Retry</button>}
 {['txt','srt'].map(f=><button key={f} disabled={saved!=='In memory'} onClick={()=>location.href='/api/jobs/'+id+'/export/'+f}><Download/>{f.toUpperCase()}</button>)}
 <button disabled={saved!=='In memory'} onClick={()=>downloadTimedText(job.segments)}><Download/>TXT with timings</button></div>
 {job.segments.length===0&&<p>No speech detected.</p>}
 {job.segments.map((s,i)=><div key={i} className={'segment '+(time>=s.start&&time<s.end?'active':'')}>
 <button onClick={()=>{audio.current!.currentTime=s.start;audio.current!.play()}}>{Math.floor(s.start/60)}:{String(Math.floor(s.start%60)).padStart(2,'0')}</button>
 <textarea aria-label={'Segment '+(i+1)} defaultValue={s.text} onChange={e=>{s.text=e.target.value;version.current++;save()}}/></div>)}</>}</>
}
const batch=new URLSearchParams(location.search).get("batch")
const id=new URLSearchParams(location.search).get('job')
createRoot(document.getElementById('root')!).render(<><header><a href="/"><AudioLines/> Local Transcript</a><small>● On device</small><ThemeButton/></header><main>{id?<Editor id={encodeURIComponent(id)}/>:batch?<Batch batch={batch}/>:<Home/>}</main></>)
