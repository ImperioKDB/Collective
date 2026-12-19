import { chromium, type Page } from 'playwright-core'
import { AxeBuilder } from '@axe-core/playwright'
import { start } from '../src/server.ts'
import assert from 'node:assert/strict'
import { mkdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'

const screenshotDir=process.env.COLLECTIVE_P14_SCREENSHOTS??process.env.COLLECTIVE_P13_SCREENSHOTS
const screenshotPrefix=process.env.COLLECTIVE_P14_SCREENSHOTS?'p14':'p13'
if(screenshotDir)mkdirSync(screenshotDir,{recursive:true})
const browser=await chromium.launch(process.env.CHROME_PATH?{executablePath:process.env.CHROME_PATH}:{channel:'msedge'})
async function inspect(page:Page, width:number, label:string){
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'Horizontal overflow: '+label+' '+width)
  assert.ok(await page.evaluate(()=>matchMedia('(prefers-reduced-motion: reduce)').matches))
  if(width===360){
    const geometry=await page.locator('button.task-row').evaluateAll(rows=>rows.map(row=>{
      const bounds=row.getBoundingClientRect()
      const copy=row.querySelector('.task-copy')!.getBoundingClientRect()
      const state=row.querySelector('.state')!.getBoundingClientRect()
      return { title:row.querySelector('.task-copy strong')?.textContent, rowWidth:bounds.width,
        copyWidth:copy.width, copyBottom:copy.bottom, stateTop:state.top,
        copyRight:copy.right, stateRight:state.right, rowRight:bounds.right }
    }))
    for(const g of geometry){
      assert.ok(g.copyWidth>=g.rowWidth*.65,'Mobile task text column too narrow: '+JSON.stringify(g))
      assert.ok(g.stateTop>=g.copyBottom-1,'Mobile status must be below task text: '+JSON.stringify(g))
      assert.ok(g.copyRight<=g.rowRight+1&&g.stateRight<=g.rowRight+1,'Mobile task content outside row: '+JSON.stringify(g))
    }
  }
  const results=await new AxeBuilder({page}).analyze()
  assert.deepEqual(results.violations.map(v=>({id:v.id,nodes:v.nodes.map(n=>n.target)})),[],label+' '+width)
  if(screenshotDir)await page.screenshot({path:join(screenshotDir,screenshotPrefix+'-'+width+'-'+label+'.png'),fullPage:true,animations:'disabled'})
}
try{
  for(const width of [360,768,1440]){
    const {server,origin,url}=await start()
    const ctx=await browser.newContext({viewport:{width,height:820},reducedMotion:'reduce'})
    try{
      const outside:string[]=[],errors:string[]=[]
      await ctx.route('**/*',route=>{
        if(new URL(route.request().url()).origin===origin)return route.continue()
        outside.push(new URL(route.request().url()).origin)
        return route.abort()
      })
      const page=await ctx.newPage()
      page.on('pageerror',e=>errors.push(e.message))
      page.setDefaultTimeout(45000)
      const opened=performance.now()
      await page.goto(url)
      const portfolio=page.getByRole('heading',{name:'Project portfolio',exact:true})
      await portfolio.waitFor()
      const elapsed=Math.round(performance.now()-opened)
      assert.equal(page.url(),origin+'/')
      await page.getByRole('heading',{name:'Dashboard',exact:true}).waitFor()
      await page.getByRole('heading',{name:'Reconcile interrupted review',exact:true}).waitFor()
      await inspect(page,width,'portfolio')
      const handoff=page.getByRole('region',{name:'Project handoff'})
      await handoff.getByRole('button',{name:'Prepare handoff preview'}).click()
      await handoff.getByRole('heading',{name:'Recipient preview'}).waitFor()
      await page.waitForFunction(()=>document.activeElement?.textContent==='Recipient preview')
      const markdown=await handoff.getByLabel('Exact Markdown file and canonical MCP data').inputValue()
      assert.match(markdown,/dashboard-v\d+/)
      assert.equal(markdown.includes('waitlist'),false)
      assert.equal(await handoff.getByRole('button',{name:'Download Markdown'}).isDisabled(),true)
      assert.equal(await handoff.getByRole('button',{name:'Issue local MCP grant'}).isDisabled(),true)
      await handoff.getByLabel('I reviewed the exact permitted fixture data.').check()
      assert.equal(await handoff.getByRole('button',{name:'Issue local MCP grant'}).isDisabled(),true)
      const downloadPromise=page.waitForEvent('download')
      await handoff.getByRole('button',{name:'Download Markdown'}).click()
      const download=await downloadPromise
      assert.match(download.suggestedFilename(),/^collective-dashboard-v\d+\.md$/)
      const downloaded=await download.path()
      assert.ok(downloaded)
      assert.equal(readFileSync(downloaded,'utf8'),markdown)
      await handoff.getByLabel('I authorize a local synthetic MCP client to read this checkpoint for up to two minutes.').check()
      await handoff.getByRole('button',{name:'Issue local MCP grant'}).click()
      const credential=handoff.getByLabel('Temporary grant credential')
      await credential.waitFor()
      assert.equal(await credential.getAttribute('type'),'password')
      // Do not capture or print a credential, including a masked grant field.
      await handoff.getByRole('button',{name:'Revoke local MCP grant'}).click()
      await credential.waitFor({state:'hidden'})
      await handoff.getByText('MCP grant revoked. Markdown preview remains available until expiry.',{exact:true}).waitFor()
      assert.equal(await handoff.getByLabel('Exact Markdown file and canonical MCP data').inputValue(),markdown)
      await inspect(page,width,'handoff')
      // Skip link and keyboard navigation, with the launch secret already stripped.
      await page.getByRole('link',{name:'Skip to main content'}).focus()
      await page.keyboard.press('Enter')
      await page.waitForFunction(()=>document.activeElement?.id==='main')

      if(width===360){
        const outcome='Synthetic browser objective'
        await page.getByRole('button',{name:'New objective',exact:true}).click()
        await page.waitForFunction(()=>document.activeElement?.id==='outcome')
        await page.getByLabel('Expected outcome').fill(outcome)
        await page.getByLabel('Task 1 title').fill('Inspect synthetic record')
        await page.getByLabel('Task 1 acceptance criteria').fill('Record a supported synthetic observation')
        await page.getByRole('button',{name:'Add task'}).click()
        await page.getByLabel('Task 2 title').fill('Review synthetic record')
        await page.getByLabel('Task 2 acceptance criteria').fill('Check the recorded outcome')
        await page.getByLabel('Task 1: Inspect synthetic record').check()
        await inspect(page,width,'editor')
        // A simulated HTTP conflict is separate from the real API conflict tests.
        await ctx.route(origin+'/portfolio/action',route=>route.fulfill({status:409,contentType:'application/json',body:JSON.stringify({ok:false,message:'Simulated revision conflict; retry your draft.'})}),{times:1})
        await page.getByRole('button',{name:'Save objective'}).click()
        await page.getByRole('alert').waitFor()
        assert.equal(await page.getByLabel('Expected outcome').inputValue(),outcome)
        await page.getByRole('button',{name:'Save objective'}).click()
        await page.getByRole('heading',{name:'New objective',exact:true}).waitFor({state:'hidden'})
        await page.waitForFunction(()=>document.activeElement?.textContent==='New objective')
        await page.getByLabel('Saved objective').selectOption({label:outcome})
        await page.getByRole('heading',{name:outcome,exact:true}).waitFor()
        await page.getByRole('button',{name:/Review synthetic record/}).click()
        await page.getByRole('heading',{name:'Review synthetic record',exact:true}).waitFor()
        assert.match(await page.locator('.task-detail').innerText(),/Waiting on dependencies/)
        await page.getByLabel('Saved objective').selectOption('continuity')
        await page.getByRole('button',{name:/Reconcile interrupted review/}).click()

        await page.getByLabel('Reconciliation note').fill('Synthetic fixture has no outstanding external action')
        await page.getByLabel('I confirm this synthetic assignment has no outstanding external action.').check()
        await page.getByRole('button',{name:'Reconcile interruption'}).click()
        await page.getByRole('button',{name:'Record local assignment'}).waitFor()
        await page.getByRole('button',{name:'Record local assignment'}).click()
        await page.getByLabel('Synthetic result summary').fill('Synthetic user-reported result')
        await page.getByRole('button',{name:'Attach reported result'}).click()
        await page.getByText('Attach a reported claim',{exact:true}).click()
        await page.getByLabel('Reported result').selectOption('pass')
        await page.getByLabel('Claim note').fill('Founder-reported synthetic claim')
        await page.getByRole('button',{name:'Record claim'}).click()
        await page.getByText('Reported claim',{exact:true}).waitFor()
        await page.getByLabel('Review decision reason').fill('Review reported evidence')
        assert.equal(await page.getByRole('button',{name:'Accept evidence'}).isDisabled(),true)
        await inspect(page,width,'unverified')
      }
      await page.getByRole('button',{name:/Waitlist/}).click()
      await page.getByRole('button',{name:/Review the captured baseline/}).click()
      await page.getByRole('heading',{name:'Review the captured baseline',exact:true}).waitFor()
      await page.getByText('Synthetic check passed',{exact:true}).waitFor()
      await inspect(page,width,'evidence')
      await page.getByLabel('Review decision reason').fill('Reviewed the disposable capture')
      await page.getByRole('button',{name:'Accept evidence'}).click()
      await page.getByRole('button',{name:'Reopen review'}).waitFor()
      await page.getByRole('button',{name:/Authorize local checklist review/}).click()
      await page.getByLabel('Approval reason').fill('Local fixture only')
      await page.getByLabel('I approve this local fixture task only.').check()
      await page.getByRole('button',{name:'Record approval'}).click()
      await page.getByRole('button',{name:'Record local assignment'}).waitFor()
      await page.reload()
      await portfolio.waitFor()
      assert.equal(page.url(),origin+'/')
      await page.getByRole('button',{name:/Waitlist/}).click()
      await page.getByRole('button',{name:/Review the captured baseline/}).click()
      await page.getByRole('button',{name:'Reopen review'}).waitFor()
      if(width===1440){
        await page.getByText('Source and access details',{exact:true}).click()
        await page.getByLabel('Confirm revocation for this fixture').check()
        await page.getByRole('button',{name:'Revoke fixture access'}).click()
        await page.getByText('Access revoked. Recorded history is read-only.',{exact:true}).waitFor()
        assert.equal(await page.getByRole('button',{name:'Refresh evidence'}).isDisabled(),true)
        assert.equal(await page.getByRole('button',{name:'New objective'}).isDisabled(),true)
        assert.equal(await page.getByRole('button',{name:'Prepare handoff preview'}).isDisabled(),true)
        assert.equal(await page.locator('.task-list').getByText('Fixture access revoked; no further task actions permitted.',{exact:true}).count(),3)
        assert.equal(await page.locator('.task-detail').getByText('Fixture access revoked; no further task actions permitted.',{exact:true}).count(),1)
        assert.equal(await page.getByText('Refresh before relying on it.',{exact:false}).count(),0)
        await page.getByText('Source identifiers are historical. Refresh is unavailable after access revocation.',{exact:true}).waitFor()
        await inspect(page,width,'revoked')
      }
      await page.getByRole('button',{name:'Diagnostics',exact:true}).click()
      const complete=page.getByRole('heading',{name:'All checks passed.',exact:true})
      await complete.waitFor()
      await page.getByRole('button',{name:'Run again'}).focus()
      await page.keyboard.press('Enter')
      await complete.waitFor()
      await inspect(page,width,'diagnostics')
      await page.getByRole('button',{name:'End session'}).click()
      await page.getByRole('heading',{name:'Session ended.',exact:true}).waitFor()
      assert.deepEqual(outside,[])
      assert.deepEqual(errors,[])
      console.log({width,firstWorkspaceMs:elapsed,browser:browser.version(),axeViolations:0,externalAppRequests:0,pageErrors:0,journey:'pass'})
    }finally{await ctx.close();server.close();server.closeAllConnections()}
  }
}finally{await browser.close()}
