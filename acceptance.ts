/// <reference types="node" />
import assert from 'node:assert/strict'
import {readFile, writeFile, mkdtemp, rm} from 'node:fs/promises'
import {createRequire} from 'node:module'
import {tmpdir} from 'node:os'
import path from 'node:path'
import {chromium, type Locator} from 'playwright'

// Loads the production extension in its isolated world. All conversations are synthetic.
async function main() {
const require = createRequire(path.join(process.cwd(),'acceptance.ts'))
const katex = require('katex') as {renderToString(value:string, options:object):string}
const root = process.cwd()
const artifacts = await mkdtemp(path.join(tmpdir(),'answer-to-image-artifacts-'))
console.log(`Test artifacts: ${artifacts}`)
const extension = path.join(root,'build/chrome-mv3-prod')
const manifest = JSON.parse(await readFile(path.join(extension,'manifest.json'),'utf8'))
assert.equal(manifest.manifest_version,3)
assert.deepEqual(manifest.permissions ?? [],[])
assert.deepEqual(manifest.host_permissions,['https://*/*'])
assert.ok(manifest.background?.service_worker)
assert.equal(manifest.action?.default_popup,undefined)
assert.deepEqual(manifest.web_accessible_resources ?? [],[])
assert.equal(manifest.content_scripts.length,1)
assert.deepEqual(manifest.content_scripts[0].matches,['https://chatgpt.com/*'])
assert.equal(manifest.content_scripts[0].all_frames,false)
const css = await readFile(require.resolve('katex/dist/katex.min.css'),'utf8')
const fixture = (await readFile(path.join(root,'fixture.html'),'utf8'))
  .replace('__KATEX_CSS__',css)
  .replace('__KATEX_FORMULA__',katex.renderToString(String.raw`\int_0^1 x^2\,dx=\frac{1}{3}`,{throwOnError:true}))
const executablePath = process.env.ACCEPTANCE_CHROME ?? chromium.executablePath()
const profile = await mkdtemp(path.join(tmpdir(),'answer-to-image-test-'))
const context = await chromium.launchPersistentContext(profile,{
  executablePath,channel:'chromium',headless:true,acceptDownloads:true,
  viewport:{width:1200,height:900},
  args:[`--disable-extensions-except=${extension}`,`--load-extension=${extension}`]
})
let monitoring = false
const requests:string[]=[]
const errors:string[]=[]
const policyErrors:string[]=[]
const tinyPng = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jMZkAAAAASUVORK5CYII=','base64')
context.on('request',request=>{if(monitoring && /^https?:/.test(request.url())) requests.push(request.url())})
await context.route('**/*',async route=>{
  const url=new URL(route.request().url())
  if(url.hostname==='chatgpt.com' && route.request().isNavigationRequest()) await route.fulfill({contentType:'text/html',body:fixture,headers:{'Content-Security-Policy':"base-uri 'none'; object-src 'none'"}})
  else if(url.hostname==='images.example.invalid') await route.fulfill({contentType:'image/png',body:tinyPng})
  else if(url.hostname==='chatgpt.com' && url.pathname.includes('/fonts/')) {
    const name=path.basename(url.pathname)
    try {await route.fulfill({body:await readFile(path.join(path.dirname(require.resolve('katex/dist/katex.min.css')),'fonts',name))})} catch {await route.abort()}
  } else if(url.hostname==='example.invalid' && route.request().isNavigationRequest()) await route.fulfill({contentType:'text/html',body:fixture,headers:{'Content-Security-Policy':"base-uri 'none'; object-src 'none'"}})
  else await route.abort()
})
const page=await context.newPage()
page.on('pageerror',error=>{errors.push(error.message);console.log('PAGE ERROR',error.message)})
page.on('console',message=>{if(/base URI|base-uri/.test(message.text())) policyErrors.push(message.text());console.log('BROWSER',message.type(),message.text())})
const button=()=>page.locator('#answer [data-ati-button]')
async function fresh(dark=false) {
  monitoring=false
  await page.goto('https://chatgpt.com/c/synthetic-acceptance')
  if(dark) await page.evaluate(()=>document.documentElement.classList.add('dark'))
  console.log('Loaded fixture',await page.title(), await page.locator('[data-markdown-text-style]').count());
  await page.waitForFunction(()=>document.querySelectorAll('[data-ati-button]').length===1)
  await page.evaluate(()=>document.fonts.ready)
  // Observe real blob anchors added by the extension, without patching its APIs.
  await page.evaluate(()=>{
    const state={urls:[] as string[],executions:0}
    Object.assign(window,{acceptanceState:state})
    new MutationObserver(records=>{
      for(const record of records) for(const node of record.addedNodes) {
        if(node instanceof HTMLAnchorElement && node.download && node.href.startsWith('blob:')) state.urls.push(node.href)
      }
    }).observe(document.body,{childList:true,subtree:true})
  })
  requests.length=0;monitoring=true
}
async function cleaned(expectedRequests: string[] = []) {
  await page.waitForFunction(()=>!document.querySelector('[data-ati-render], iframe.html2canvas-container'))
  await page.waitForTimeout(1200)
  assert.equal(await page.locator('a[download]').count(),0)
  const revoked=await page.evaluate(async()=>{
    const state=(window as unknown as {acceptanceState:{urls:string[]}}).acceptanceState
    return Promise.all(state.urls.map(async url=>{try {await fetch(url);return false} catch {return true}}))
  })
  assert.ok(revoked.every(Boolean),'download blob URLs must be revoked')
  assert.deepEqual(requests,expectedRequests,'export must only request the expected image resources')
  assert.deepEqual(policyErrors,[],'export must not attempt a forbidden base URI change')
}
async function save(name:string, target:Locator=button(), keyboard=false, expectedRequests: string[] = []) {
  const downloadPromise=page.waitForEvent('download',{timeout:30000})
  if(keyboard){await target.focus();await page.keyboard.press('Enter')}else await target.click()
  const download=await downloadPromise
  assert.match(download.suggestedFilename(),/^chatgpt-answer-.*\.png$/)
  assert.equal(await download.failure(),null)
  const output=path.join(artifacts,name)
  await download.saveAs(output)
  const bytes=await readFile(output)
  assert.equal(bytes.subarray(0,8).toString('hex'),'89504e470d0a1a0a')
  const width=bytes.readUInt32BE(16),height=bytes.readUInt32BE(20)
  assert.ok(width>300 && height>100 && width<=16384 && height<=16384 && width*height<=32000000)
  await cleaned(expectedRequests)
  console.log(`PASS ${name}: ${width} × ${height}`)
  return {width,height,bytes}
}
async function failure(expected:RegExp) {
  let downloads=0
  const listener=()=>downloads++
  page.on('download',listener)
  await button().click()
  await page.waitForFunction(()=>document.querySelector('[data-ati-status]')?.getAttribute('data-ati-error')==='true')
  assert.match(await page.locator('[data-ati-status]').innerText(),expected)
  await cleaned()
  page.off('download',listener)
  assert.equal(downloads,0,'failed capture must not download a partial image')
}
try {
  await fresh()
  assert.equal(await page.locator('#user [data-ati-button], #editor [data-ati-button]').count(),0)
  assert.equal(await page.locator('#answer .contents + [data-ati-button]').count(),1)
  await page.screenshot({path:path.join(artifacts,'button-light.png')})
  const light=await save('sample-light.png')
  await fresh(true)
  await page.screenshot({path:path.join(artifacts,'button-dark.png')})
  const dark=await save('sample-dark.png',button(),true)
  assert.notDeepEqual(light.bytes,dark.bytes,'themes must yield different rendered PNGs')

  await fresh()
  await page.evaluate(()=>{
    const answer=document.querySelector('#answer')!
    for(let i=0;i<5;i++) answer.append(document.createTextNode(' '))
    const copy=answer.cloneNode(true) as HTMLElement
    copy.id='dynamic';copy.querySelector('[data-ati-button]')?.remove();document.querySelector('main')!.append(copy)
  })
  await page.waitForFunction(()=>document.querySelectorAll('[data-ati-button]').length===2)
  await page.evaluate(()=>{
    const controls=document.querySelector('#dynamic .turn-action-controls')!
    controls.innerHTML='<span class="contents"><button aria-label="Copy" data-testid="copy-turn-action-button">Copy replacement</button></span>'
  })
  await page.waitForFunction(()=>document.querySelectorAll('#dynamic [data-ati-button]').length===1 && document.querySelectorAll('[data-ati-button]').length===2)
  await page.locator('#dynamic').evaluate(el=>el.remove())
  console.log('Loaded fixture',await page.title(), await page.locator('[data-markdown-text-style]').count());
  await page.waitForFunction(()=>document.querySelectorAll('[data-ati-button]').length===1)
  await page.locator('#answer').evaluate(el=>el.setAttribute('data-talvt-turn-state','streaming'))
  await button().click()
  await page.waitForFunction(()=>document.querySelector('[data-ati-status]')?.textContent?.includes('等待回答'))
  assert.equal(await page.locator('[data-ati-render]').count(),0)
  await page.locator('#answer').evaluate(el=>el.setAttribute('data-talvt-turn-state','complete'))
  await cleaned()
  console.log('PASS dynamic append/replacement/deduplication and streaming guard')

  await fresh()
  await page.evaluate(()=>{
    document.querySelector('pre code')!.textContent=Array.from({length:35},(_,i)=>`${i}: ${'long_token_'.repeat(20)}`).join('\n')+'\nEND_LONG_CODE'
    const table=document.querySelector('table') as HTMLElement
    table.style.width='1800px'
    table.querySelector('tr')!.insertAdjacentHTML('beforeend','<th>WIDE_TABLE_RIGHT_EDGE</th>')
  })
  const wide=await save('sample-wide.png')
  await fresh()
  await page.evaluate(()=>{
    const pre=document.querySelector('pre')!
    const outer=document.createElement('div');const inner=document.createElement('div')
    pre.before(outer);outer.append(inner);inner.append(pre)
    document.querySelector('pre code')!.textContent='SINGLE_LINE_START '+ 'long_token_'.repeat(200) +' SINGLE_LINE_END'
  })
  await save('sample-single-line.png')

  assert.ok(wide.width>=1800,'wide table must expand export')
  assert.ok(wide.height>light.height,'long code must not be clipped to scroll container')

  await fresh()
  await page.evaluate(()=>{
    const span=document.createElement('span');span.textContent='safe event-bearing text'
    span.setAttribute('onclick','window.acceptanceState.executions++');document.querySelector('.answer')!.append(span)
    // Fragment-parsed scripts are inert in the source fixture; the renderer must omit them.
    document.querySelector('.answer')!.insertAdjacentHTML('beforeend','<script>window.parent.acceptanceState.executions++</script>')
  })
  await save('sample-safe.png')
  assert.equal(await page.evaluate(()=>(window as unknown as {acceptanceState:{executions:number}}).acceptanceState.executions),0)

  await fresh()
  await page.evaluate(()=>{const image=document.createElement('img');image.alt='unloaded';document.querySelector('.answer')!.append(image)})
  await failure(/尚未加载|未加载/)
  await fresh()
  monitoring=false
  await page.evaluate(async()=>{
    const image=document.createElement('img');image.src='https://images.example.invalid/pixel.png';image.style.cssText='display:block;width:420px;height:220px';document.querySelector('.answer')!.append(image)
    await image.decode()
  })
  requests.length=0;monitoring=true
  const crossOrigin=await save('sample-cross-origin-image.png',button(),false,['https://images.example.invalid/pixel.png'])
  assert.ok(crossOrigin.height > light.height + 200,'cross-origin image must keep its rendered dimensions')

  await fresh()
  monitoring=false
  await page.evaluate(()=>{document.querySelector<HTMLElement>('.answer')!.style.backgroundImage='url("https://evil.example.invalid/tracker.png")'})
  await page.waitForTimeout(300)
  requests.length=0;monitoring=true
  await failure(/背景图片/)
  await fresh()
  await page.evaluate(()=>{const block=document.createElement('div');block.style.height='17000px';block.textContent='oversized';document.querySelector('.answer')!.append(block)})
  await failure(/安全尺寸限制|过大/)
  await fresh()
  await page.evaluate(()=>{
    const original=document.querySelector('#answer')!
    for(let i=1;i<10;i++){
      const copy=original.cloneNode(true) as HTMLElement
      copy.id=`answer-${i}`;copy.querySelector('[data-ati-button]')?.remove()
      copy.querySelector('.answer')!.textContent=`Unique answer ${i}. Independent body.`
      document.querySelector('main')!.append(copy)
    }
  })
  await page.waitForFunction(()=>document.querySelectorAll('[data-ati-button]').length===10)
  assert.equal(await page.locator('#user [data-ati-button]').count(),0)
  await save('sample-independent.png',page.locator('#answer-9 [data-ati-button]'))
  await fresh()
  await page.evaluate(()=>{
    const block=document.createElement('div');block.style.height='6000px'
    block.style.display='flex';block.style.flexDirection='column';block.style.justifyContent='space-between'
    const start=document.createElement('p');start.textContent='LONG_ANSWER_START'
    const end=document.createElement('p');end.textContent='LONG_ANSWER_END'
    block.append(start,end);document.querySelector('.answer')!.append(block)
  })
  const long=await save('sample-long.png');assert.ok(long.height>12000)
  await fresh()
  await page.setViewportSize({width:420,height:900})
  await page.evaluate(()=>{
    document.querySelector<HTMLElement>('main')!.style.width='calc(100% - 32px)'
    document.querySelector<HTMLElement>('.answer')!.style.width='100%'
    document.documentElement.style.zoom='1.25'
  })
  assert.ok(await button().isVisible())
  await save('sample-narrow.png')
  await page.setViewportSize({width:1200,height:900})
  await fresh()
  await page.evaluate(()=>{
    const p=document.createElement('p');p.textContent='qa@example.invalid sk-test-SYNTHETIC-PRIVATE'
    document.querySelector('.answer')!.append(p)
    const svg=document.createElementNS('http://www.w3.org/2000/svg','svg')
    svg.setAttribute('width','80');svg.setAttribute('height','40')
    const rect=document.createElementNS(svg.namespaceURI,'rect');rect.setAttribute('width','80');rect.setAttribute('height','40');rect.setAttribute('fill','#18794e');svg.append(rect)
    document.querySelector('.answer')!.append(svg)
  })
  await page.evaluate(()=>document.querySelector<HTMLElement>('.answer')!.style.backgroundImage='linear-gradient(135deg, #ffffff, #f2f6f4)')
  await save('sample-svg.png')
  await fresh()
  monitoring=false
  await page.evaluate(()=>{
    // ChatGPT-style icons: same-document sprite, external sprite, and an unsupported large graphic.
    document.querySelector('.answer')!.insertAdjacentHTML('beforeend',`
      <svg width="0" height="0" style="display:none"><symbol id="ati-test-icon" viewBox="0 0 24 24"><title>check</title><path d="M4 12l5 5L20 6" fill="none" stroke="currentColor" stroke-width="3"/></symbol></svg>
      <p style="color:#18794e">Inline sprite <svg width="24" height="24"><use href="#ati-test-icon"/></svg> external sprite <svg width="20" height="20"><use href="/cdn/sprites.svg#missing"/></svg> done</p>
      <svg width="120" height="60"><foreignObject width="120" height="60"></foreignObject></svg>`)
  })
  await page.waitForTimeout(500)
  requests.length=0;monitoring=true
  await save('sample-svg-sprites.png')
  assert.equal(await page.evaluate(()=>localStorage.length),0)
  assert.equal(await page.evaluate(()=>sessionStorage.length),0)
  await fresh()
  await page.evaluate(()=>{const iframe=document.createElement('iframe');document.querySelector('.answer')!.append(iframe)})
  await failure(/交互组件/)
  await page.goto('https://example.invalid/')
  await page.waitForTimeout(300)
  assert.equal(await page.locator('[data-ati-button]').count(),0)
  assert.deepEqual(errors,[],'fixture and extension must not raise uncaught page errors')
  console.log('PASS image/security/dimension errors, scoped image fetch, cleanup, manifest')
  await writeFile(path.join(artifacts,'acceptance-result.json'),JSON.stringify({passed:true,synthetic:true,extension:manifest.version,samples:['sample-light.png','sample-dark.png','sample-wide.png','sample-safe.png']},null,2)+'\n')
} finally {
  await context.close()
  await rm(profile,{recursive:true,force:true})
}
}
void main().catch(error=>{console.error(error);process.exitCode=1})
