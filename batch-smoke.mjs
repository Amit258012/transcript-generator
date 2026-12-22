import {chromium} from 'playwright'
import assert from 'node:assert/strict'
import {execFileSync} from 'node:child_process'
import {mkdtempSync,readFileSync,rmSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'

const folder=mkdtempSync(join(tmpdir(),'batch-test-'))
const browser=await chromium.launch({channel:'chrome'})
try {
 const page=await browser.newPage({viewport:{width:390,height:844}})
 const errors=[]
 page.on('pageerror',e=>errors.push(e.message))
 const base='http://127.0.0.1:18765'
 await page.goto(base)
 const sample=(text,id)=>{
   const path=join(folder,id+'.aiff')
   execFileSync('say',['-o',path,text])
   return {name:'same.aiff',mimeType:'audio/aiff',buffer:readFileSync(path)}
 }
 const short=sample('Welcome to the local transcription test. Today we are recording a short audio sample.',1)
 const long=sample(Array.from({length:95},(_,i)=>'Chapter '+(i+1)+'. The train left the station early in the morning.').join(' '),2)
 const bad={name:'invalid.wav',mimeType:'audio/wav',buffer:Buffer.from('not audio')}
 await page.locator('input').setInputFiles([short,bad,long,short,bad])
 await page.getByText('Remove').last().click()
 await page.selectOption('select',process.argv[2]||'tiny')
 await page.getByText('Transcribe 4 files').click()
 const rows=page.locator('.task')
 await rows.first().waitFor()
 assert.equal(await rows.count(),4)
 const batch=new URL(page.url()).searchParams.get('batch')
 const url=base+'/api/batches/'+batch
 const data=async()=>await (await page.request.get(url)).json()
 const initial=await data()
 assert.equal(new Set(initial.map(x=>x.id)).size,4)
 await page.reload()
 await page.waitForFunction(()=>document.querySelectorAll('.task progress')[2]?.value>0,null,{timeout:180000})
 const mid=await data()
 console.log(mid.map(x=>[x.status,x.progress,x.eta]))
 assert.equal(mid[0].status,'Ready')
 assert.equal(mid[1].status,'Failed')
 assert.ok(mid[2].progress>0&&mid[2].progress<100)
 assert.ok(mid[2].eta>0&&mid[3].eta>mid[2].eta)
 assert.equal(mid[3].status,'Queued')
 await rows.nth(3).getByText(/About .* left/).waitFor()
 assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth))
 await rows.first().getByText('Open transcript').click()
 await page.locator('textarea').first().fill('Only the first file')
 await page.getByText('In memory',{exact:true}).waitFor()
 await page.getByText('Back to queue').click()
 await page.getByText('3 of 4 ready · 1 failed').waitFor({timeout:300000})
 const final=await data()
 assert.deepEqual(final.map(x=>x.progress),[100,0,100,100])
 assert.ok(final.every(x=>x.eta===null))
 for(const [index,row] of final.entries()){
  if(index===1)continue
  for(const fmt of ['txt','srt']){
   const body=await (await page.request.get(base+'/api/jobs/'+row.id+'/export/'+fmt)).text()
   assert.ok(body.length>10)
   assert.equal(body.includes('Only the first file'),index===0)
  }
 }
 await page.goto(base)
 await page.locator('label').evaluate(label=>{
   const dt=new DataTransfer()
   for(const name of ['one.wav','two.wav'])dt.items.add(new File(['invalid'],name))
   label.dispatchEvent(new DragEvent('drop',{dataTransfer:dt,bubbles:true}))
 })
 await page.getByText('Transcribe 2 files').click()
 await page.getByText('0 of 2 ready · 2 failed').waitFor()
 assert.equal(await page.getByText('Open transcript').count(),0)
 assert.deepEqual(errors,[])
 console.log('Batch passed')
}finally{
 await browser.close()
 rmSync(folder,{recursive:true,force:true})
}
