import {chromium} from 'playwright-core'
import {AxeBuilder} from '@axe-core/playwright'
import {start} from '../src/server.ts'
import assert from 'node:assert/strict'
const browser=await chromium.launch(process.env.CHROME_PATH?{executablePath:process.env.CHROME_PATH}:{channel:'msedge'})
try{
 for(const width of [360,768,1440]){
  const {server,origin,url}=await start()
  const ctx=await browser.newContext({viewport:{width,height:820},reducedMotion:'reduce'})
  try{
   const outside:string[]=[]
   await ctx.route('**/*',route=>{
    if(new URL(route.request().url()).origin===origin)return route.continue()
    outside.push(new URL(route.request().url()).origin)
    return route.abort()
   })
   const page=await ctx.newPage()
   page.setDefaultTimeout(10000)
   const opened=performance.now()
   await page.goto(url)
   const complete=page.getByText('All checks passed.')
   await complete.waitFor()
   const elapsed=Math.round(performance.now()-opened)
   assert.equal(page.url(),origin+'/')
   assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth))
   const results=await new AxeBuilder({page}).analyze()
   assert.deepEqual(results.violations.map(v=>v.id),[])
   await page.reload()
   await complete.waitFor()
   await page.keyboard.press('Tab')
   await page.keyboard.press('Tab')
   assert.equal(await page.evaluate(()=>document.activeElement?.textContent),'Run again')
   await page.keyboard.press('Enter')
   await complete.waitFor()
   await page.getByRole('button',{name:'End session'}).click()
   await page.getByText('Session ended.').waitFor()
   assert.deepEqual(outside,[])
   console.log({width,firstChecksMs:elapsed,axeViolations:0,externalAppRequests:0})
  }finally{await ctx.close();server.close();server.closeAllConnections()}
 }
}finally{await browser.close()}
