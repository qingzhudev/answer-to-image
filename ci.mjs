import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {spawnSync} from 'node:child_process'
import {writeFileSync,readFileSync,mkdtempSync} from 'node:fs'
for(const args of [['typecheck'],['lint'],['build']]) {
 const result=spawnSync('npm',['run',...args],{stdio:'inherit'})
 if(result.status!==0) process.exit(result.status??1)
}
for(const [cmd,args] of [['node',['security-regression.mjs']],['npm',['test']]]){
 const result=spawnSync(cmd,args,{stdio:'inherit'})
 if(result.status!==0) process.exit(result.status??1)
}
const audit=spawnSync('pnpm',['audit','--json'],{encoding:'utf8'})
if(audit.error || !audit.stdout) throw audit.error ?? new Error('Dependency audit returned no evidence')
const result=JSON.parse(audit.stdout)
if(result.error) throw new Error('Dependency audit failed')
const auditPath=join(mkdtempSync(join(tmpdir(),'answer-to-image-audit-')),'audit-pnpm.json')
writeFileSync(auditPath,audit.stdout)
console.log(`Audit report: ${auditPath}`)
if(!readFileSync('pnpm-lock.yaml','utf8').includes('patch_hash=')) throw new Error('Security patch absent from lockfile')
const advisories=Object.values(result.advisories??{})
if(advisories.some(item=>['high','critical'].includes(item.severity)&&!(item.module_name==='braces' && item.url==='https://github.com/advisories/GHSA-vfj7-8cjw-p6xm'))) process.exit(1)
console.log('Audit: braces advisory is mitigated by the locked patch and security regression; retain raw scan.')
