import { start } from '../../src/server.ts'
import type { FixtureProfile } from '../../src/repository/intelligence.ts'

const profile = process.argv[2]
if (!process.send || (profile !== 'standard' && profile !== 'scale-2000')) throw Error('Qualification child only')
const {server,url,origin}=await start(30*60_000,profile as FixtureProfile)
let stopping=false
function stop(){
  if(stopping)return
  stopping=true
  server.close()
  server.closeAllConnections()
  if(process.connected)process.disconnect()
}
process.on('message',message=>{if(message==='stop')stop()})
process.once('disconnect',stop)
process.send({origin,url})
