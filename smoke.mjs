import { chromium } from 'playwright'
import assert from 'node:assert/strict'
import fs from 'node:fs/promises'
const browser=await chromium.launch({channel:'chrome'})
try {
 const page=await browser.newPage()
 page.on('pageerror',console.error)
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
 for(const fmt of ['TXT','SRT','TXT with timings']){
 const download=page.waitForEvent('download')
 await page.getByText(fmt,{exact:true}).click()
 const body=await fs.readFile(await (await download).path(),'utf8')
 if(fmt==='TXT with timings'){
   assert.equal((await download).suggestedFilename(),'transcript-timed.txt')
   assert.match(body,/^\[00:00:00\.000 - 00:00:\d{2}\.\d{3}\] Edited text/)
 }
 console.log(body)
 assert.match(body,/Edited text/)
 if(fmt==='SRT')assert.match(body,/00:00:\d\d,\d{3} --> /)
 }
}finally{await browser.close()}
