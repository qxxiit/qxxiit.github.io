import {test} from 'node:test'
import assert from 'node:assert/strict'
import {syncBuiltinESMExports} from 'node:module'
import childProcess,{execFileSync} from 'node:child_process'
import fs from 'node:fs'
import {login,publishHome} from './publisher.mjs'

test('Existing CLI and app sign-in use separate profiles and recheck access before Git',async t=>{
 const binary='/opt/homebrew/bin/gh',calls=[]
 let user='qxxiit',canPush='true'
 // No local credentials, subprocesses, Git checkout or network are used.
 t.after(()=>{t.mock.restoreAll();syncBuiltinESMExports()})
 t.mock.method(fs,'existsSync',name=>name===binary)
 t.mock.method(fs,'mkdtempSync',()=>'/mock-checkout')
 t.mock.method(fs,'rmSync',()=>{})
 t.mock.method(childProcess,'spawn',()=>assert.fail('Unexpected interactive login'))
 const mockExec=t.mock.method(childProcess,'execFileSync',(file,args,{env})=>{
  calls.push({file,args,env})
  if(file===binary){
   if(args.join(' ')==='api user --jq .login')return user
   if(args.join(' ')==='api repos/qxxiit/qxxiit.github.io --jq .permissions.push')return canPush
   assert.fail('Unexpected CLI command')
  }
  assert.equal(file,'/usr/bin/git')
  if(args.includes('ls-tree'))return Buffer.from('100644 blob '+'a'.repeat(40)+'\t_src/home.json\n')
  if(args.includes('rev-parse'))return Buffer.from('b'.repeat(40))
  return Buffer.alloc(0)
 })
 syncBuiltinESMExports()
 assert.equal(execFileSync,mockExec)
 for(const [mode,kind] of [['gh-existing','gh-existing'],['check','gh']]){
  calls.length=0
  assert.equal(await login(mode),kind)
  assert.equal(calls.length,2)
  // Stop after checkout via an intentional version mismatch, before any build.
  assert.throws(()=>publishHome({},'c'.repeat(40),kind),/다른 버전/)
  assert.deepEqual(calls.slice(0,4).map(c=>c.args[1]),['user','repos/qxxiit/qxxiit.github.io','user','repos/qxxiit/qxxiit.github.io'])
  assert.ok(calls.some(c=>c.args.includes('fetch')))
  for(const {file,args,env} of calls){
   if(kind==='gh-existing')assert.equal(Object.hasOwn(env,'GH_CONFIG_DIR'),false)
   else assert.ok(env.GH_CONFIG_DIR.endsWith('/Library/Application Support/Qxxiit Editor/GitHub'))
   assert.equal(env.GH_HOST,'github.com')
   assert.equal(env.GIT_CONFIG_GLOBAL,'/dev/null')
   assert.equal(env.GIT_TERMINAL_PROMPT,'0')
   if(file==='/usr/bin/git')assert.ok(args.includes('credential.helper=!'+binary+' auth git-credential'))
  }
 }
 for(const access of [['someone-else','true'],['qxxiit','false']]){
  ;[user,canPush]=access
  calls.length=0
  await assert.rejects(login('gh-existing'),/쓰기 권한/)
  assert.throws(()=>publishHome({},null,'gh-existing'),/쓰기 권한/)
  assert.ok(calls.length>0&&calls.every(c=>c.file===binary))
 }
})
