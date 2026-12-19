import { Client } from '@modelcontextprotocol/sdk/client/index.js'
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js'
import { fileURLToPath } from 'node:url'

const origin=process.env.COLLECTIVE_HANDOFF_ORIGIN??''
const token=process.env.COLLECTIVE_HANDOFF_GRANT??''
const match=/^http:\/\/127\.0\.0\.1:([1-9][0-9]{0,4})$/.exec(origin)
if(!match||Number(match[1])>65535||!/^[a-f0-9]{64}$/.test(token)){
  console.error('Use a current owner-approved local fixture grant.')
  process.exitCode=1
}else{
  const client=new Client({name:'collective-local-fixture-client',version:'0.1.0'})
  const transport=new StdioClientTransport({
    command:process.execPath,
    args:[fileURLToPath(new URL('./stdio.ts',import.meta.url))],
    env:{COLLECTIVE_HANDOFF_ORIGIN:origin,COLLECTIVE_HANDOFF_GRANT:token},
    stderr:'ignore',
  })
  const parse=(value:unknown):Record<string,unknown>=>{
    if(!value||typeof value!=='object'||('isError' in value&&value.isError===true)||!('content' in value)||!Array.isArray(value.content))
      throw Error('Local read denied')
    const item=value.content[0]
    if(!item||item.type!=='text'||typeof item.text!=='string')throw Error('Invalid local response')
    const parsed:unknown=JSON.parse(item.text)
    if(!parsed||typeof parsed!=='object'||!('ok' in parsed)||parsed.ok!==true)throw Error('Local read denied')
    return parsed as Record<string,unknown>
  }
  try{
    await client.connect(transport,{timeout:5000})
    const tools=(await client.listTools({},{timeout:5000})).tools.map(t=>t.name).sort()
    if(JSON.stringify(tools)!==JSON.stringify(['compare_revision','get_checkpoint']))throw Error('Unexpected capabilities')
    const result=parse(await client.callTool({name:'get_checkpoint',arguments:{}},undefined,{timeout:12000}))
    const p=result.projection
    if(!p||typeof p!=='object'||!('checkpointId' in p)||typeof p.checkpointId!=='string'||!/^(dashboard|waitlist)-v[1-9][0-9]{0,2}$/.test(p.checkpointId))
      throw Error('Invalid checkpoint')
    const compared=parse(await client.callTool({name:'compare_revision',arguments:{checkpointId:p.checkpointId}},undefined,{timeout:12000}))
    // Only the approved fixture data and comparison are displayed, never credentials.
    console.log(JSON.stringify({projection:p,comparison:compared.comparison},null,2))
  }catch{
    console.error('Local handoff unavailable or changed. Return to the workspace and prepare a new preview.')
    process.exitCode=1
  }finally{await client.close()}
}
