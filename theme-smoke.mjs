import {chromium} from 'playwright'
import assert from 'node:assert/strict'
const browser=await chromium.launch({channel:'chrome'})
try {
 const page=await browser.newPage({colorScheme:'dark',viewport:{width:390,height:844}})
 const errors=[]
 page.on('pageerror',e=>errors.push(e.message))
 await page.addInitScript(()=>{
  window.saved=[]
  window.cancelPicker=true
  window.showSaveFilePicker=async options=>{
   if(!navigator.userActivation.isActive)throw Error('Missing user gesture')
   if(window.cancelPicker)throw new DOMException('Cancelled','AbortError')
   const name=options.suggestedName
   return {name,createWritable:async()=>({
    write:async blob=>{window.pending=await blob.text()},
    close:async()=>window.saved.push([name,window.pending])
   })}
  }
 })
 await page.goto('http://127.0.0.1:18765')
 async function check(theme){
  await page.getByRole('button',{name:'Switch to '+(theme==='dark'?'light':'dark')+' theme'}).waitFor()
  assert.equal(await page.evaluate(()=>getComputedStyle(document.body).backgroundColor),theme==='dark'?'rgb(16, 18, 27)':'rgb(248, 249, 253)')
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth))
 }
 await check('dark')
 await page.emulateMedia({colorScheme:'light'})
 await check('light')
 await page.click('.theme')
 await page.reload()
 await check('dark')
 await page.locator('input').setInputFiles([process.argv[2],process.argv[2]])
 await page.getByText('Transcribe 2 files').click()
 await page.locator('.task').first().waitFor()
 await check('dark')
 await page.click('.theme')
 await check('light')
 await page.getByText('Open transcript').first().click({timeout:120000})
 await page.locator('textarea').first().fill('Theme check')
 await page.getByText('In memory',{exact:true}).waitFor()
 await check('light')
 await page.setViewportSize({width:1280,height:800})
 await page.waitForFunction(()=>document.querySelector('audio').readyState>=2)
 await page.locator('audio').evaluate(a=>a.currentTime=1)
 await page.click('.theme')
 await check('dark')
 assert.equal(await page.locator('textarea').first().inputValue(),'Theme check')
 assert.equal(await page.locator('audio').evaluate(a=>a.currentTime),1)
 await page.getByRole('button',{name:'TXT',exact:true}).click()
 const input=page.locator('#filename')
 const original=await input.inputValue()
 await input.fill('Private name')
 let downloads=0
 page.on('download',()=>downloads++)
 await input.press('Enter')
 await page.getByRole('button',{name:'Choose location…'}).waitFor()
 assert.deepEqual(await page.evaluate(()=>window.saved),[])
 await page.evaluate(()=>window.cancelPicker=false)
 await input.press('Enter')
 await input.waitFor({state:'hidden'})
 for(const name of ['SRT','TXT with timings']){
  await page.getByRole('button',{name,exact:true}).click()
  await page.getByRole('button',{name:'Choose location…'}).click()
  await input.waitFor({state:'hidden'})
 }
 const saved=await page.evaluate(()=>window.saved)
 assert.deepEqual(saved.map(([name])=>name),['Private name.txt','Private name.srt','Private name-timed.txt'])
 assert.ok(saved.every(([,text])=>text.includes('Theme check')))
 assert.equal(downloads,0)
 await page.getByText('Back to queue').click()
 await page.getByText('Open transcript').nth(1).click()
 await page.getByRole('button',{name:'TXT',exact:true}).click()
 assert.equal(await input.inputValue(),original)
 await page.keyboard.press('Escape')
 await check('dark')
 assert.deepEqual(errors,[])
 console.log('Theme checks passed')
}finally{await browser.close()}
