import type { PlasmoCSConfig } from 'plasmo'
import { BUTTON_ATTRIBUTE, findTargets, isStreaming, resolveAnswer } from './answer-dom'
import { downloadPng, ExportError, renderAnswer } from './render-answer'
import { translate } from './i18n'

export const config: PlasmoCSConfig = {matches:['https://chatgpt.com/*'],run_at:'document_idle',all_frames:false,css:['./content.css']}

const ICONS = {
  idle: '<rect x="3.5" y="3.5" width="17" height="17" rx="4"/><circle cx="8.5" cy="8.5" r="1.5"/><path d="m4 16 4.5-4.5 4 4L16 13l4 4"/>',
  loading: '<circle cx="12" cy="12" r="8" opacity=".2"/><path d="M12 4a8 8 0 0 1 8 8"/>',
  success: '<path d="m5 12 4.5 4.5L19 7"/>',
  error: '<path d="m12 3 10 17H2L12 3Z"/><path d="M12 9v4m0 3v.01"/>'
}
type State = keyof typeof ICONS
let busy = false
let scheduled = false
let activeExport: AbortController | null = null
const timers = new Set<ReturnType<typeof setTimeout>>()
function delay(callback:()=>void,ms:number) {
  const timer=setTimeout(()=>{timers.delete(timer);callback()},ms)
  timers.add(timer)
}
const idleLabel = () => translate('', 'Export answer as PNG')

function setState(button: HTMLButtonElement,state: State,label: string) {
  button.dataset.atiState = state
  button.setAttribute('aria-label',label)
  button.setAttribute('aria-busy',String(state==='loading'))
  button.title = label
  // Only fixed, locally authored icons are parsed. Answer markup never enters innerHTML.
  button.innerHTML = `<svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round">${ICONS[state]}</svg>`
}

function announce(message: string,error=false) {
  let status = document.querySelector<HTMLElement>('[data-ati-status]')
  if (!status) {status=document.createElement('div');status.setAttribute('data-ati-status','');document.body.append(status)}
  status.setAttribute('role',error?'alert':'status')
  status.dataset.atiError = String(error)
  status.textContent = message
  status.dataset.atiVisible = 'true'
  const current = status
  delay(()=>{if(current.textContent===message) current.dataset.atiVisible='false'},error?8000:3000)
}

async function exportClick(button: HTMLButtonElement,copy: HTMLButtonElement) {
  if (busy) {announce(translate('', 'Another answer is being exported. Please wait.'));return}
  const target = resolveAnswer(copy)
  if (!target) {announce(translate('', 'This answer is no longer available. Refresh and try again.'),true);return}
  if (isStreaming(target)) {announce(translate('', 'Wait for the answer to finish before exporting.'));return}
  busy = true
  activeExport = new AbortController()
  setState(button,'loading',translate('', 'Generating PNG…'))
  button.disabled = true
  try {
    const blob = await renderAnswer(target.content,activeExport.signal)
    if(!target.content.isConnected) throw new ExportError('This answer was replaced. Use the export button on the current answer.')
    downloadPng(blob)
    setState(button,'success',translate('', 'PNG generated. Download started.'))
    announce(translate('', 'PNG generated. Download started.'))
  } catch (error) {
    const message = error instanceof ExportError ? error.message : translate('', 'Could not generate the image. Try again.')
    if(button.isConnected){setState(button,'error',message);announce(message,true)}
  } finally {
    busy=false;activeExport=null;button.disabled=false
    if(button.isConnected) delay(()=>{if(button.isConnected && button.dataset.atiState!=='loading') setState(button,'idle',idleLabel())},3500)
  }
}

function reconcile() {
  scheduled=false
  const targets=findTargets()
  const valid=new Set(targets.map(t=>t.copy))
  for (const button of document.querySelectorAll<HTMLButtonElement>(`[${BUTTON_ATTRIBUTE}]`)) {
    const copy=button.previousElementSibling?.matches('button') ? button.previousElementSibling as HTMLButtonElement : button.previousElementSibling?.querySelector<HTMLButtonElement>('button')
    if (!copy || !valid.has(copy)) button.remove()
  }
  for (const target of targets) {
    const anchor = target.copy.parentElement?.classList.contains('contents') ? target.copy.parentElement : target.copy
    if (anchor.nextElementSibling?.hasAttribute(BUTTON_ATTRIBUTE)) continue
    const button=document.createElement('button')
    button.type='button'
    button.setAttribute(BUTTON_ATTRIBUTE,'')
    button.setAttribute('data-ati-build','2026-10-15.3')
    setState(button,'idle',idleLabel())
    button.addEventListener('click',()=>void exportClick(button,target.copy))
    anchor.after(button)
  }
}

function schedule() {if(!scheduled){scheduled=true;delay(reconcile,200)}}
if (location.origin==='https://chatgpt.com' && window.top===window) {
  const observer=new MutationObserver(records=>{
    if(records.some(record=>!(record.target instanceof Element && record.target.closest('[data-ati-button], [data-ati-status], [data-ati-render]')))) schedule()
  })
  observer.observe(document.body,{childList:true,subtree:true,attributes:true,attributeFilter:['data-talvt-turn-state','data-is-streaming','aria-label','disabled']})
  reconcile()
  window.addEventListener('pagehide',()=>{
    observer.disconnect();activeExport?.abort();scheduled=false
    for(const timer of timers) clearTimeout(timer)
    timers.clear()
    for(const element of document.querySelectorAll('[data-ati-button], [data-ati-status]')) element.remove()
  })
  window.addEventListener('pageshow',event=>{
    if(event.persisted){observer.observe(document.body,{childList:true,subtree:true,attributes:true,attributeFilter:['data-talvt-turn-state','data-is-streaming','aria-label','disabled']});reconcile()}
  })
}
