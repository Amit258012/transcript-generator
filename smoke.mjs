import {parse} from 'node:path'
import { chromium } from 'playwright'
import assert from 'node:assert/strict'
import fs from 'node:fs/promises'
const browser=await chromium.launch({channel:'chrome'})
try {
 const page=await browser.newPage()
 page.on('pageerror',console.error)
 await page.addInitScript(()=>{window.showSaveFilePicker=undefined})
 await page.goto('http://127.0.0.1:18765')
 await page.locator('input').setInputFiles(process.argv[2])
 await page.selectOption('select','tiny')
 await page.getByRole('button',{name:'Transcribe audio'}).click()
 const area=page.locator('textarea').first()
 await area.waitFor({timeout:120000})
 console.log(await area.inputValue())
 assert.match(await area.inputValue(),/welcome|local|test/i)
 await page.locator('.segment button').first().click()
 await page.waitForFunction(()=>document.querySelector('audio').currentTime>0)
 await area.fill('Edited text')
 await page.getByText('In memory',{exact:true}).waitFor()
 await page.reload()
 assert.equal(await area.inputValue(),'Edited text')
 const input=page.getByLabel('File name',{exact:true})
 const submit=page.getByRole('button',{name:'Download',exact:true})
 await page.getByRole('button',{name:'TXT',exact:true}).click()
 assert.equal(await input.inputValue(),parse(process.argv[2]).name)
 for(const invalid of [' ','../name','NUL','bad?name','.txt','x'.repeat(252)]){
  await input.fill(invalid)
  assert.ok(await submit.isDisabled())
 }
 await page.keyboard.press('Escape')
 await page.getByRole('button',{name:'TXT with timings',exact:true}).click()
 assert.equal(await input.inputValue(),parse(process.argv[2]).name+'-timed')
 await page.getByText('Cancel',{exact:true}).click()
 for(const fmt of ['TXT','SRT','TXT with timings']){
 const download=page.waitForEvent('download')
 await page.getByRole('button',{name:fmt,exact:true}).click()
 if(fmt==='TXT')await input.fill('Episode 2.txt')
 if(fmt==='SRT'){
  assert.equal(await input.inputValue(),'Episode 2')
  await input.fill('Episode 2.SRT')
 }
 if(fmt==='TXT with timings')assert.equal(await input.inputValue(),'Episode 2-timed')
 if(fmt==='TXT')await input.press('Enter')
 else await submit.click()
 assert.equal((await download).suggestedFilename(),{'TXT':'Episode 2.txt','SRT':'Episode 2.srt','TXT with timings':'Episode 2-timed.txt'}[fmt])
 const body=await fs.readFile(await (await download).path(),'utf8')
 if(fmt==='TXT with timings'){

   assert.match(body,/^\[00:00:00\.000 - 00:00:\d{2}\.\d{3}\] Edited text/)
 }
 console.log(body)
 assert.match(body,/Edited text/)
 if(fmt==='SRT')assert.match(body,/00:00:\d\d,\d{3} --> /)
 }
}finally{await browser.close()}
