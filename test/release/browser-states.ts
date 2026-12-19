import {chromium} from 'playwright-core'
import {AxeBuilder} from '@axe-core/playwright'
import assert from 'node:assert/strict'
import {mkdirSync} from 'node:fs'
import {join} from 'node:path'
import {start} from '../../src/server.ts'
import {schedule} from './pilot-plan.ts'
import {createPilotFixture} from './pilot-fixture.ts'
import type {HandoffProjection} from '../../src/handoff/projection.ts'

const screenshots=process.env.COLLECTIVE_P15_SCREENSHOTS
if(screenshots)mkdirSync(screenshots,{recursive:true})
const browser=await chromium.launch(process.env.CHROME_PATH?{executablePath:process.env.CHROME_PATH}:{channel:'msedge'})
try{
  for(const caseId of ['head-advanced','missing-artifact'] as const){
    for(const width of [360,1440]){
      const trial=schedule().find(p=>p.caseId===caseId&&p.method==='markdown')!
      const fixture=await createPilotFixture(trial)
      const app=await start(30*60_000,'standard',fixture.adapter)
      const ctx=await browser.newContext({viewport:{width,height:820},reducedMotion:'reduce'})
      try{
        const outside:string[]=[],errors:string[]=[]
        await ctx.route('**/*',route=>{
          if(new URL(route.request().url()).origin===app.origin)return route.continue()
          outside.push('denied');return route.abort()
        })
        const page=await ctx.newPage()
        page.on('pageerror',()=>errors.push('page error'))
        page.setDefaultTimeout(45000)
        await page.goto(app.url)
        await page.getByRole('heading',{name:'Dashboard',exact:true}).waitFor()
        await page.getByRole('button',{name:/Waitlist/}).click()
        await page.getByRole('heading',{name:'Waitlist',exact:true}).waitFor()
        const handoff=page.getByRole('region',{name:'Project handoff'})
        await handoff.getByRole('button',{name:'Prepare handoff preview'}).click()
        await handoff.getByRole('heading',{name:'Recipient preview'}).waitFor()
        await page.waitForFunction(()=>document.activeElement?.textContent==='Recipient preview')
        const text=await handoff.getByLabel('Exact Markdown file and canonical MCP data').inputValue()
        const match=/\x60{3}json\n([\s\S]+?)\n\x60{3}\n$/.exec(text)
        assert.ok(match)
        const p=JSON.parse(match[1]) as HandoffProjection
        assert.equal(p.project,'waitlist')
        assert.equal(p.objectives[0].tasks[0].criteria[0].recordedVerdict,'pass')
        assert.equal(p.objectives[0].tasks[0].criteria[0].currentVerdict,'unverified')
        assert.equal(p.objectives[0].tasks[0].currentState,'blocked')
        if(caseId==='head-advanced'){
          assert.equal(p.freshness,'changed')
          await handoff.getByText('Source changed',{exact:true}).waitFor()
          assert.notEqual(p.recordedSource?.head,p.observedSource?.head)
        }else{
          assert.equal(p.freshness,'unknown')
          await handoff.getByText('Source unknown',{exact:true}).waitFor()
          assert.match(text,/artifact\.txt is missing/)
          await handoff.getByText('Pause for the missing synthetic artifact; request it from the owner and obtain fresh evidence.',{exact:true}).waitFor()
        }
        assert.equal(await handoff.getByRole('button',{name:'Download Markdown'}).isDisabled(),true)
        assert.equal(await handoff.getByRole('button',{name:'Issue local MCP grant'}).isDisabled(),true)
        assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth))
        const scan=await new AxeBuilder({page}).analyze()
        assert.deepEqual(scan.violations.map(v=>({id:v.id,nodes:v.nodes.map(n=>n.target)})),[])
        assert.deepEqual(outside,[])
        assert.deepEqual(errors,[])
        assert.equal(fixture.unchanged(),true)
        if(screenshots)await page.screenshot({path:join(screenshots,'p15-'+width+'-'+caseId+'.png'),fullPage:true,animations:'disabled'})
        await page.getByRole('button',{name:'End session'}).click()
        await page.getByRole('heading',{name:'Session ended.'}).waitFor()
        console.log(JSON.stringify({caseId,width,browser:browser.version(),journey:'pass',axeViolations:0,externalAppRequests:0,pageErrors:0,fixtureTreeUnchanged:true}))
      }finally{
        await ctx.close();app.server.close();app.server.closeAllConnections();fixture.adapter.close()
      }
    }
  }
}finally{await browser.close()}
