import assert from 'node:assert/strict'
import {createRequire} from 'node:module'
import {readFileSync,readdirSync} from 'node:fs'
const require=createRequire(import.meta.url)
const directories=readdirSync('node_modules/.pnpm').filter(name=>name.startsWith('braces@3.0.3'))
assert.ok(directories.length)
for(const directory of directories){
 const braces=require(`./node_modules/.pnpm/${directory}/node_modules/braces`)
 assert.deepEqual(braces.expand('file-{a,b}.ts'),['file-a.ts','file-b.ts'])
 const nested='{'.repeat(5000)+'a,b'+'}'.repeat(5000)
 for(const method of ['parse','compile','expand','stringify']) assert.throws(()=>braces[method](nested),SyntaxError)
 const cyclic={type:'root',nodes:[]};cyclic.nodes.push(cyclic)
 for(const method of ['compile','expand','stringify']) assert.throws(()=>braces[method](cyclic),SyntaxError)
}
const manifest=JSON.parse(readFileSync('build/chrome-mv3-prod/manifest.json','utf8'))
assert.equal(manifest.manifest_version,3)
assert.deepEqual(manifest.content_scripts[0].matches,['https://chatgpt.com/*'])
assert.equal(manifest.content_scripts[0].all_frames,false)
assert.deepEqual(manifest.host_permissions,['https://*/*'])
assert.ok(manifest.background?.service_worker)
for(const key of ['permissions','web_accessible_resources','options_ui']) assert.equal(manifest[key],undefined)
assert.equal(manifest.action?.default_popup,undefined)
console.log('PASS: patched dependency recursion, normal glob behavior, production manifest')
