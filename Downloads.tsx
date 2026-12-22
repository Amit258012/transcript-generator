import {useRef,useState} from 'react'
import {Download} from 'lucide-react'

type Format='txt'|'srt'|'timed'
const labels={txt:'TXT',srt:'SRT',timed:'TXT with timings'}
type Props={id:string,name:string,disabled:boolean,timed:()=>Blob}

type PickerWindow=Window & {
 showSaveFilePicker?:(options:{
  suggestedName:string
  types:{description:string,accept:Record<string,string[]>}[]
 })=>Promise<FileSystemFileHandle>
}
const browser=window as PickerWindow
const canPick=typeof browser.showSaveFilePicker==='function'

function validate(name:string){
 if(!name)return 'Enter a file name.'
 if(/[<>:"/\\|?*\x00-\x1f]/.test(name)||name.endsWith('.'))return 'Remove special characters or a trailing period.'
 if(/^(con|prn|aux|nul|com[1-9]|lpt[1-9])(\.|$)/i.test(name))return 'Choose a different name. This one is reserved.'
 if(new TextEncoder().encode(name).length>251)return 'Shorten the file name.'
 return ''
}

export function Downloads({id,name,disabled,timed}:Props){
 const dialog=useRef<HTMLDialogElement>(null)
 const input=useRef<HTMLInputElement>(null)
 const [format,choose]=useState<Format>('txt')
 const [draft,rename]=useState('')
 const [busy,setBusy]=useState(false)
 const [error,setError]=useState('')
 const key='download-name:'+id
 const extension=format==='srt'?'.srt':'.txt'
 const stem=draft.trim().replace(/(\.(txt|srt))+$/i,'').trim()
 const invalid=validate(stem)

 function open(f:Format){
  let base=name.replace(/\.[^.]+$/,'')||'transcript'
  let timedName:string|null=null
  try{
   base=sessionStorage.getItem(key)||base
   timedName=sessionStorage.getItem(key+'-timed')
  }catch{}
  choose(f)
  rename(f==='timed' ? timedName || (/-timed$/i.test(base)?base:base+'-timed') : base)
  setError('')
  dialog.current!.showModal()
  input.current!.focus()
  requestAnimationFrame(()=>input.current?.select())
 }
 async function save(){
  if(disabled||busy||invalid)return
  setBusy(true)
  setError('')
  try{
   // Open the picker before fetching so the browser still sees the user gesture.
   const handle=canPick?await browser.showSaveFilePicker!({
    suggestedName:stem+extension,
    types:[{description:labels[format],accept:{'text/plain':[extension]}}]
   }):null
   let blob:Blob
   if(format==='timed')blob=timed()
   else{
    const response=await fetch('/api/jobs/'+encodeURIComponent(id)+'/export/'+format)
    if(!response.ok)throw Error()
    blob=await response.blob()
   }
   if(handle){
    const writer=await handle.createWritable()
    try{
     await writer.write(blob)
     await writer.close()
    }catch(reason){
     await writer.abort().catch(()=>{})
     throw reason
    }
   }else{
    const link=document.createElement('a')
    link.href=URL.createObjectURL(blob)
    link.download=stem+extension
    link.click()
    setTimeout(()=>URL.revokeObjectURL(link.href),10000)
   }
   const confirmed=handle?.name.replace(/\.(txt|srt)$/i,'')||stem
   try{
    if(format==='timed')sessionStorage.setItem(key+'-timed',confirmed)
    else if(sessionStorage.getItem(key)!==confirmed)sessionStorage.removeItem(key+'-timed')
    sessionStorage.setItem(key,format==='timed'?confirmed.replace(/-timed$/i,''):confirmed)
   }catch{}
   dialog.current!.close()
  }catch(reason){
   if(!(reason instanceof DOMException&&reason.name==='AbortError'))
    setError('Could not save. Check folder permissions and the local server, then retry.')
  }
  finally{setBusy(false)}
 }
 return <>
 {(['txt','srt','timed'] as const).map(f=>
  <button key={f} disabled={disabled} onClick={()=>open(f)}><Download/>{labels[f]}</button>)}
 <dialog ref={dialog} aria-labelledby="download-title" onCancel={e=>{if(busy)e.preventDefault()}}>
  <form onSubmit={e=>{e.preventDefault();save()}}>
   <h2 id="download-title">Download transcript</h2>
   <small>Format · {labels[format]}</small>
   <label htmlFor="filename">File name</label>
   <div className="filename">
    <input id="filename" ref={input} value={draft} disabled={busy} aria-invalid={!!invalid}
      aria-describedby="file-help" onChange={e=>{rename(e.target.value);setError('')}}/>
    <small>{extension}</small>
   </div>
   <small id="file-help" aria-live="polite" className={invalid||error?'invalid':''}>
    {invalid||error||'Save as '+stem+extension}
   </small>
   <div className="row">
    <button type="button" disabled={busy} onClick={()=>dialog.current!.close()}>Cancel</button>
    <button type="submit" disabled={!!invalid||busy||disabled}><Download/>{canPick?'Choose location…':'Download'}</button>
   </div>
  </form>
 </dialog>
 </>
}
