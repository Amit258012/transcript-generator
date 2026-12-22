import {useState,useEffect,useRef} from 'react'
import {createRoot} from 'react-dom/client'
import {AudioLines,UploadCloud,LockKeyhole,ArrowRight,FileAudio,Download,ArrowLeft} from 'lucide-react'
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

function Home(){
 const [file,pick]=useState<File>(),[model,select]=useState('tiny'),[message,set]=useState('')
 async function start(){
  if(!file)return
  const body=new FormData()
  body.append('file',file)
  set('Uploading…')
  try{location.href='?job='+await api('?model='+model,{method:'POST',body})}
  catch{set('Upload failed. Try again.')}
 }
 return <><section><h1>Transcribe audio in one place.</h1><p>Edit the text, then download plain TXT, TXT with timings, or SRT.</p></section>
 <article><label onDragOver={e=>e.preventDefault()} onDrop={e=>{e.preventDefault();pick(e.dataTransfer.files[0])}}>
 <input hidden type="file" accept="audio/*,.m4a,.flac,.aiff" onChange={e=>pick(e.target.files?.[0])}/>
 {file?<FileAudio/>:<UploadCloud/>}<strong>{file?.name||'Drop your audio here'}</strong>
 <small>MP3 · WAV · M4A · FLAC · AAC · OGG</small><span>{file?'Change file':'Browse files'}</span></label>
 <div className="row"><select aria-label="Model" value={model} onChange={e=>select(e.target.value)}><option value="turbo">Balanced · Turbo</option><option value="tiny">Fast · Tiny</option></select>
 <button disabled={!file||message==='Uploading…'} onClick={start}>Transcribe audio <ArrowRight/></button></div>{message}</article>
 <p><LockKeyhole/> Download before stopping the app. Audio stays on this Mac. Models download on first use.</p>
 </>
}
function Player({id,tick,audio}:{id:string,tick:(n:number)=>void,audio:React.RefObject<HTMLAudioElement|null>}){
 const box=useRef<HTMLDivElement>(null)
 useEffect(()=>{
 const wave=WaveSurfer.create({container:box.current!,media:audio.current!,waveColor:'#b6b0eb',progressColor:'#553bd5',height:66,barWidth:3,barGap:2,barRadius:2})
 return ()=>wave.destroy()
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
 return <><a href="/"><ArrowLeft/> New transcription</a>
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
const id=new URLSearchParams(location.search).get('job')
createRoot(document.getElementById('root')!).render(<><header><a href="/"><AudioLines/> Local Transcript</a><small>● On device</small></header><main>{id?<Editor id={encodeURIComponent(id)}/>:<Home/>}</main></>)
