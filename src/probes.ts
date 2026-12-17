import { DatabaseSync } from 'node:sqlite'
import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { mkdtempSync, rmSync, readFileSync, writeFileSync, readdirSync, lstatSync, realpathSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { Client } from '@modelcontextprotocol/sdk/client/index.js'
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js'
import { fileURLToPath } from 'node:url'

function env(home:string) {
  return { PATH:process.env.PATH ?? '', ...(process.platform==='win32'?{SystemRoot:process.env.SystemRoot ?? 'C:\\Windows'}:{}),
    HOME:home, USERPROFILE:home, GIT_CONFIG_NOSYSTEM:'1',GIT_CONFIG_GLOBAL:join(home,'empty-config'),
    GIT_OPTIONAL_LOCKS:'0',GIT_TERMINAL_PROMPT:'0',GIT_ALLOW_PROTOCOL:'' }
}
export function fixture(home:string,name:string){
  const dir=join(home,name)
  execFileSync('git',['init','-q','--template=','-b','main',dir],{cwd:home,env:env(home),timeout:5000})
  writeFileSync(join(dir,'status.txt'),name)
  return dir
}
function digest(root:string){
  const hash=createHash('sha256')
  function walk(p:string){
    for(const name of readdirSync(p).sort()){
      const child=join(p,name),stat=lstatSync(child)
      if(stat.isSymbolicLink())throw Error('link refused')
      hash.update(JSON.stringify([child,stat.size,stat.mtimeMs]))
      if(stat.isDirectory())walk(child)
      else if(stat.isFile())hash.update(readFileSync(child))
      else throw Error('special file refused')
    }
  }
  walk(root)
  return hash.digest('hex')
}
// Disposable fixtures only. Never expose a user-selected path to this probe.
export function inspectFixture(home:string,dir:string){
  if(!['dashboard','waitlist'].some(n=>join(home,n)===dir) || realpathSync(dir)!==join(realpathSync(home),dir.slice(home.length+1)))throw Error('outside fixture')
  const before=digest(dir)
  const cfg=readFileSync(join(dir,'.git','config'),'utf8')
  const allowed=/^(?:\[core\]|(?:repositoryformatversion\s*=\s*0|(?:filemode|bare|logallrefupdates|symlinks|ignorecase|precomposeunicode)\s*=\s*(?:true|false)))$/i
  if(cfg.split(/\r?\n/).some(l=>l.trim()&&!allowed.test(l.trim())))throw Error('unsupported configuration')
  const result=execFileSync('git',['--no-optional-locks','-c','core.fsmonitor=false','-c','core.hooksPath='+join(home,'no-hooks'),'status','--porcelain=v2','--untracked-files=normal'],{cwd:dir,env:env(home),timeout:5000,maxBuffer:65536,encoding:'utf8'})
  if(before!==digest(dir)||result.trim()!=='? status.txt')throw Error('unexpected fixture state')
}
export function gitProbe(){
  const home=mkdtempSync(join(tmpdir(),'collective-'))
  try{
    for(const name of ['dashboard','waitlist'])inspectFixture(home,fixture(home,name))
  }finally{rmSync(home,{recursive:true,force:true})}
}
export function sqliteProbe(){
  const db=new DatabaseSync(':memory:')
  try{
    db.exec('CREATE TABLE sample(id INTEGER PRIMARY KEY); BEGIN; INSERT INTO sample VALUES(1); ROLLBACK;')
    if(db.prepare('SELECT * FROM sample').get())throw Error('rollback failed')
  }finally{db.close()}
}
export async function mcpProbe(){
  const client=new Client({name:'collective-check',version:'0.1.0'})
  const transport=new StdioClientTransport({command:process.execPath,args:[fileURLToPath(new URL('./stdio.ts',import.meta.url))],stderr:'ignore'})
  const timeout=setTimeout(()=>void client.close(),8000)
  try{
    await client.connect(transport,{timeout:5000})
    const result=await client.listTools({},{timeout:2000})
    if(result.tools.length!==0)throw Error('unexpected capability')
  }finally{clearTimeout(timeout);await client.close()}
}
export async function probe(){
  const checks=[]
  for(const run of [sqliteProbe,gitProbe,mcpProbe]){
    try{await run();checks.push(true)}catch{checks.push(false)}
  }
  return {checks,node:process.version,platform:process.platform}
}
