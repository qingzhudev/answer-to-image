import html2canvas from "html2canvas-pro"
import { MATH_FONTS } from './math-fonts'
import { translate } from './i18n'

export class ExportError extends Error {
  constructor(message: string) { super(ERROR_MESSAGES[message] ?? (/^[\u3400-\u9fff]/.test(message) ? 'The export could not be completed.' : message)) }
}
const ERROR_MESSAGES: Record<string,string> = {
  'Could not measure this answer. Refresh and try again.':'Could not measure this answer. Refresh and try again.',
  'The answer exceeds the safe size for one PNG. Split the answer and try again. No cropped image was generated.':'The answer exceeds the safe size for one PNG. Split the answer and try again. No cropped image was generated.',
  'An image has not loaded yet. Wait for it to load and try again.':'An image has not loaded yet. Wait for it to load and try again.',
  'An image exceeds the safe size limit.':'An image exceeds the safe size limit.',
  'An image is restricted by cross-origin rules. It cannot be exported safely. No proxy or upload is used.':'An image is restricted by cross-origin rules. It cannot be exported safely. No proxy or upload is used.',
  'The answer is too complex to export safely. Split the answer and try again.':'The answer is too complex to export safely. Split the answer and try again.',
  'This answer contains an unsupported interactive component and cannot be exported completely.':'This answer contains an unsupported interactive component and cannot be exported completely.',
  'A background image cannot be read safely. This answer cannot be exported completely.':'A background image cannot be read safely. This answer cannot be exported completely.',
  'This answer contains unsupported SVG graphics and cannot be exported completely.':'This answer contains unsupported SVG graphics and cannot be exported completely.',
  'This answer contains an unsupported component and cannot be exported completely.':'This answer contains an unsupported component and cannot be exported completely.',
  'This answer was replaced. Use the export button on the current answer.':'This answer was replaced. Use the export button on the current answer.',
  'Could not create a safe rendering environment. Try again.':'Could not create a safe rendering environment. Try again.',
  'Could not access the safe rendering environment.':'Could not access the safe rendering environment.',
  'This answer is empty and cannot be exported.':'This answer is empty and cannot be exported.',
  'Could not decode a local image. Try again.':'Could not decode a local image. Try again.',
  'The browser could not produce a complete canvas. Export stopped.':'The browser could not produce a complete canvas. Export stopped.',
  'PNG encoding failed. The browser may have reached its memory limit.':'PNG encoding failed. The browser may have reached its memory limit.',
  'Could not generate the image. Try again or refresh the page.':'Could not generate the image. Try again or refresh the page.',
  'Image generation timed out. Try again or split the answer.':'Image generation timed out. Try again or split the answer.',
  'PNG validation failed. No incomplete image was downloaded.':'PNG validation failed. No incomplete image was downloaded.',
  'The browser could not start the download. Check your download settings and try again.':'The browser could not start the download. Check your download settings and try again.'
}

const SAFE_TAGS = new Set('div span p h1 h2 h3 h4 h5 h6 ul ol li pre code blockquote table thead tbody tfoot tr th td caption colgroup col strong em b i s del u a br hr sub sup small mark details summary header footer section article main aside nav figure figcaption dl dt dd abbr time kbd samp var cite address label wbr q bdi bdo math mrow mi mn mo ms mtext mspace mfrac msqrt mroot msub msup msubsup munderover munder mover mtable mtr mtd semantics annotation'.split(' '))
const OMIT = 'button, input, textarea, select, script, style, link, meta, iframe, object, embed, form, noscript, [data-ati-button], [data-ati-status], .sr-only, .katex-mathml'
const UNSUPPORTED = 'canvas, video, audio, iframe, object, embed'
const PROPERTIES = ('display position box-sizing width min-width max-width height min-height max-height margin-top margin-right margin-bottom margin-left padding-top padding-right padding-bottom padding-left color background-color font-family font-size font-style font-weight font-variant font-stretch line-height letter-spacing word-spacing text-align text-decoration text-decoration-color text-decoration-line text-decoration-style text-transform text-indent white-space word-break overflow-wrap vertical-align direction unicode-bidi list-style-type list-style-position border-top-width border-right-width border-bottom-width border-left-width border-top-style border-right-style border-bottom-style border-left-style border-top-color border-right-color border-bottom-color border-left-color border-radius border-collapse border-spacing table-layout flex-direction flex-wrap align-items justify-content gap row-gap column-gap flex-grow flex-shrink flex-basis order grid-template-columns grid-template-rows grid-column grid-row align-self opacity transform transform-origin top right bottom left').split(' ')
const SVG_TAGS = new Set('svg g path rect circle ellipse line polyline polygon text tspan defs clippath symbol use'.split(' '))
const SVG_SKIP = new Set('title desc metadata'.split(' '))
const SVG_ATTRS = new Set('viewBox width height x y x1 x2 y1 y2 cx cy r rx ry d points fill stroke stroke-width stroke-linecap stroke-linejoin stroke-miterlimit stroke-dasharray stroke-dashoffset fill-rule clip-rule opacity fill-opacity stroke-opacity transform preserveAspectRatio text-anchor dominant-baseline font-size font-family font-weight xmlns'.split(' '))
const SVG_NS = 'http://www.w3.org/2000/svg'
class UnsupportedSvg extends Error {}
export const MAX_SIDE = 16384
export const MAX_PIXELS = 32_000_000

export function canvasGeometry(width: number, height: number) {
  if (!Number.isFinite(width) || !Number.isFinite(height) || width <= 0 || height <= 0) throw new ExportError('无法测量回答，请刷新页面后重试。')
  const scale = Math.min(2, MAX_SIDE / width, MAX_SIDE / height, Math.sqrt(MAX_PIXELS / (width * height)))
  if (scale < 1) throw new ExportError('回答超过单张 PNG 的安全尺寸限制，请拆分回答后重试；未生成裁切图片。')
  return {width: Math.ceil(width), height: Math.ceil(height), scale: Math.floor(scale * 1000) / 1000}
}

function copyStyle(source: Element, target: HTMLElement | SVGElement, pseudo?: string) {
  const computed = getComputedStyle(source, pseudo)
  for (const property of PROPERTIES) {
    const value = computed.getPropertyValue(property)
    if (value && !/url\s*\(|image-set\s*\(|expression\s*\(/i.test(value)) target.style.setProperty(property, value)
  }
  if (!pseudo) {
    target.style.setProperty('animation', 'none')
    target.style.setProperty('transition', 'none')
    target.style.setProperty('content-visibility', 'visible')
    target.style.setProperty('contain', 'none')
    if (source.matches('div, section, pre') && source.querySelector('pre, code')) {
      target.style.height = 'auto'
      target.style.maxHeight = 'none'
    }
    if (computed.position === 'fixed' || computed.position === 'sticky') target.style.position = 'static'
    if (computed.overflowX !== 'visible' || computed.overflowY !== 'visible') {
      target.style.overflow = 'visible'
      target.style.maxHeight = 'none'
      if (source.scrollHeight > source.clientHeight + 1 || source.scrollWidth > source.clientWidth + 1) target.style.height = 'auto'
    }
    if (computed.whiteSpace === 'pre' || computed.whiteSpace === 'pre-wrap') {
      target.style.whiteSpace = 'pre-wrap'
      target.style.overflowWrap = 'anywhere'
      target.style.height = 'auto'
      target.style.maxHeight = 'none'
    }
  }
}

function localImage(source: HTMLImageElement | HTMLCanvasElement, doc: Document, replacement?: string): HTMLElement {
  const width = source instanceof HTMLImageElement ? source.naturalWidth : source.width
  const height = source instanceof HTMLImageElement ? source.naturalHeight : source.height
  if (!width || !height || (source instanceof HTMLImageElement && !source.complete)) throw new ExportError('回答中有尚未加载的图片，请等待图片加载后重试。')
  if (width * height > MAX_PIXELS || width > MAX_SIDE || height > MAX_SIDE) throw new ExportError('回答中的图片超出安全尺寸限制。')
  if (replacement) {
    const image = doc.createElement('img')
    image.src = replacement
    image.alt = source instanceof HTMLImageElement ? source.alt : ''
    return image
  }
  const canvas = document.createElement('canvas')
  canvas.width = width; canvas.height = height
  try {
    const context = canvas.getContext('2d')
    if (!context) throw new Error('canvas')
    context.drawImage(source, 0, 0)
    const image = doc.createElement('img')
    image.src = canvas.toDataURL('image/png')
    image.alt = source instanceof HTMLImageElement ? source.alt : ''
    return image
  } catch {
    const placeholder = doc.createElement('span')
    placeholder.textContent = translate('［图片受跨域限制，未导出］','[Image omitted: cross-origin restriction]')
    placeholder.setAttribute('data-ati-image-placeholder','')
    const bounds=source.getBoundingClientRect()
    if(bounds.width<=40 && bounds.height<=40) placeholder.setAttribute('data-ati-image-icon','')
    return placeholder
  } finally { canvas.width = canvas.height = 0 }
}

function rebuild(source: Node, doc: Document, budget: {nodes: number}, replacements: ReadonlyMap<HTMLImageElement, string>): Node | null {
  if (++budget.nodes > 30000) throw new ExportError('回答结构过大，无法安全导出。请拆分回答后重试。')
  if (source.nodeType === Node.TEXT_NODE) return doc.createTextNode(source.textContent ?? '')
  if (!(source instanceof Element)) return null
  if (source.matches(UNSUPPORTED)) throw new ExportError('回答包含暂不支持的交互组件，无法完整导出这条回答。')
  if (source.matches(OMIT)) return null
  const style = getComputedStyle(source)
  if (style.display === 'none' || style.visibility === 'hidden') return null
  if (style.maskImage !== 'none' || (style.backgroundImage !== 'none' && !/^(?:(?:repeating-)?(?:linear|radial)-gradient\()/i.test(style.backgroundImage)) || /url\s*\(|image-set\s*\(/i.test(style.backgroundImage)) throw new ExportError('回答包含无法安全读取的背景图片，暂不能完整导出。')
  let target: HTMLElement | SVGElement
  if (source instanceof HTMLImageElement) target = localImage(source, doc, replacements.get(source))
  else if (source.namespaceURI === SVG_NS) {
    if (!(source.parentElement instanceof SVGElement)) return svgRoot(source as SVGElement, doc, budget)
    return rebuildSvg(source as SVGElement, doc, budget)
  } else {
    const tag = source.localName.toLowerCase()
    if (!SAFE_TAGS.has(tag)) throw new ExportError(translate(`回答包含暂不支持的标签 <${tag}>，无法完整导出。`,`This answer contains an unsupported <${tag}> element and cannot be exported completely.`))
    target = doc.createElement(tag === 'a' ? 'span' : tag)
    for (const name of ['colspan','rowspan','start','value','dir']) {
      const value = source.getAttribute(name)
      if (value && /^(?:-?\d+|ltr|rtl|auto)$/.test(value)) target.setAttribute(name,value)
    }
  }
  copyStyle(source,target)
  if(target.hasAttribute('data-ati-image-placeholder')) {
    if(target.hasAttribute('data-ati-image-icon')) {
      target.textContent='▧'
      target.style.cssText=`display:inline-block;position:static;width:14px;height:14px;flex:none;vertical-align:middle;color:${style.color};font:12px/14px system-ui,sans-serif;white-space:nowrap;`
    } else {
      target.style.cssText = `display:block;position:static;box-sizing:border-box;min-width:160px;max-width:100%;padding:10px 12px;margin:8px 0;border:1px dashed #999;border-radius:6px;color:${style.color};background:transparent;font:12px/1.5 system-ui,sans-serif;white-space:normal;overflow-wrap:anywhere;`
    }
  }
  if (style.backgroundImage !== 'none') target.style.backgroundImage = style.backgroundImage
  // Computed layout preserves math spans. No source attributes/events/HTML survive.
  for (const child of source.childNodes) {
    const rebuilt = rebuild(child,doc,budget,replacements)
    if (rebuilt) target.append(rebuilt)
  }
  return target
}

// Whole-graphic fallback: one unsupported SVG part must not abort the entire answer.
function svgRoot(source: SVGElement, doc: Document, budget: {nodes: number}): Node | null {
  try {
    return rebuildSvg(source, doc, budget)
  } catch (error) {
    if (!(error instanceof UnsupportedSvg)) throw error
    const bounds = source.getBoundingClientRect()
    const placeholder = doc.createElement('span')
    if (bounds.width <= 40 && bounds.height <= 40) {
      // Decorative icon: keep its footprint so surrounding text does not shift.
      placeholder.style.cssText = `display:inline-block;width:${Math.ceil(bounds.width)}px;height:${Math.ceil(bounds.height)}px;vertical-align:middle;`
    } else {
      placeholder.textContent = translate('［SVG 图形暂不支持，未导出］','[SVG graphic omitted: unsupported content]')
      placeholder.style.cssText = `display:block;box-sizing:border-box;min-width:160px;max-width:100%;padding:10px 12px;margin:8px 0;border:1px dashed #999;border-radius:6px;color:${getComputedStyle(source).color};font:12px/1.5 system-ui,sans-serif;white-space:normal;overflow-wrap:anywhere;`
    }
    return placeholder
  }
}

function rebuildSvg(source: SVGElement, doc: Document, budget: {nodes: number}, depth = 0, referenced = false): Node | null {
  if (depth > 8) throw new UnsupportedSvg()
  const tag = source.localName.toLowerCase()
  if (SVG_SKIP.has(tag)) return null
  if (!SVG_TAGS.has(tag)) throw new UnsupportedSvg()
  // Sprite definitions are usually inside a hidden <svg>; their own computed display is irrelevant.
  if (!referenced && getComputedStyle(source).display === 'none') return null
  let target: SVGElement
  if (tag === 'use') {
    // Only same-document references are inlined; external sprites cannot be read safely.
    const href = source.getAttribute('href') ?? source.getAttributeNS('http://www.w3.org/1999/xlink','href') ?? ''
    const referenced = /^#[\w:.-]+$/.test(href) ? source.ownerDocument.getElementById(href.slice(1)) : null
    if (!(referenced instanceof SVGElement) || referenced.contains(source)) throw new UnsupportedSvg()
    target = doc.createElementNS(SVG_NS, 'g') as SVGElement
    const x = Number(source.getAttribute('x') ?? 0), y = Number(source.getAttribute('y') ?? 0)
    const transform = [source.getAttribute('transform'), x || y ? `translate(${x || 0} ${y || 0})` : ''].filter(Boolean).join(' ')
    if (transform && !/url\s*\(/i.test(transform)) target.setAttribute('transform', transform)
    copySvgAttributes(source, target, ['opacity','fill-opacity','stroke-opacity','stroke-linecap','stroke-linejoin'])
    const computed = getComputedStyle(source)
    for (const property of ['color','fill','stroke','stroke-width']) {
      const value = computed.getPropertyValue(property)
      if (/url\s*\(/i.test(value)) throw new UnsupportedSvg()
      if (value) target.style.setProperty(property, value)
    }
    const inner = referenced.localName.toLowerCase() === 'symbol' ? doc.createElementNS(SVG_NS, 'svg') as SVGElement : null
    if (inner) {
      copySvgAttributes(referenced, inner, ['viewBox','preserveAspectRatio'])
      for (const name of ['width','height']) inner.setAttribute(name, source.getAttribute(name) ?? '100%')
      inner.setAttribute('overflow','visible')
      for (const child of referenced.childNodes) appendSvgChild(child, inner, doc, budget, depth + 1, true)
      target.append(inner)
    } else {
      const rebuilt = rebuildSvg(referenced, doc, budget, depth + 1, true)
      if (rebuilt) target.append(rebuilt)
    }
  } else {
    target = doc.createElementNS(SVG_NS, tag === 'symbol' ? 'symbol' : source.localName) as SVGElement
    copySvgAttributes(source, target)
    if (!referenced) {
      copyStyle(source, target)
      const computed = getComputedStyle(source)
      for (const property of ['fill','stroke','stroke-width']) {
        const value = computed.getPropertyValue(property)
        if (/url\s*\(/i.test(value)) throw new UnsupportedSvg()
        if (value) target.style.setProperty(property, value)
      }
    }
    for (const child of source.childNodes) appendSvgChild(child, target, doc, budget, depth, referenced)
  }
  return target
}

function appendSvgChild(child: Node, target: SVGElement, doc: Document, budget: {nodes: number}, depth: number, referenced = false) {
  if (++budget.nodes > 30000) throw new ExportError('回答结构过大，无法安全导出。请拆分回答后重试。')
  if (child.nodeType === Node.TEXT_NODE) target.append(doc.createTextNode(child.textContent ?? ''))
  else if (child instanceof SVGElement) {
    const rebuilt = rebuildSvg(child, doc, budget, depth, referenced)
    if (rebuilt) target.append(rebuilt)
  } else if (child instanceof Element) throw new UnsupportedSvg()
}

function copySvgAttributes(source: Element, target: SVGElement, only?: string[]) {
  for (const attribute of source.attributes) {
    if (only && !only.includes(attribute.name)) continue
    if (!SVG_ATTRS.has(attribute.name)) continue
    // Paint servers (gradients, patterns) are not reproduced; better a placeholder than wrong colors.
    if (/url\s*\(/i.test(attribute.value)) throw new UnsupportedSvg()
    if (/https?:|javascript:|data:/i.test(attribute.value)) continue
    target.setAttribute(attribute.name, attribute.value)
  }
}

function background(source: HTMLElement) {
  let element: HTMLElement | null = source
  while (element) {
    const color = getComputedStyle(element).backgroundColor
    if (color !== 'transparent' && color !== 'rgba(0, 0, 0, 0)') return color
    element = element.parentElement
  }
  return document.documentElement.classList.contains('dark') ? '#212121' : '#ffffff'
}

async function requestImage(url: string): Promise<string | undefined> {
  try {
    const response = await chrome.runtime.sendMessage({type: 'ati-fetch-image', url}) as {dataUrl?: unknown}
    return typeof response?.dataUrl === 'string' && response.dataUrl.startsWith('data:image/') ? response.dataUrl : undefined
  } catch { return undefined }
}

async function imageReplacements(source: HTMLElement, signal: AbortSignal) {
  const replacements = new Map<HTMLImageElement, string>()
  const images = [...source.querySelectorAll('img')].filter(image => {
    if (!image.complete || !image.naturalWidth || !image.naturalHeight) return false
    try {
      const url = new URL(image.currentSrc || image.src, location.href)
      return url.protocol === 'https:' && url.origin !== location.origin
    } catch { return false }
  })
  await Promise.all(images.map(async image => {
    if (signal.aborted) return
    const dataUrl = await requestImage(image.currentSrc || image.src)
    if (dataUrl && !signal.aborted) replacements.set(image, dataUrl)
  }))
  return replacements
}

export async function renderAnswer(source: HTMLElement,signal?: AbortSignal): Promise<Blob> {
  if (!source.isConnected) throw new ExportError('这条回答已被替换，请点击当前回答的图片按钮。')
  const sourceWidth = Math.max(320, Math.ceil(source.getBoundingClientRect().width))
  const frame = document.createElement('iframe')
  frame.setAttribute('data-ati-render','')
  frame.setAttribute('aria-hidden','true')
  frame.setAttribute('sandbox','allow-same-origin')
  frame.style.cssText = `position:fixed;left:-100000px;top:0;width:${sourceWidth + 64}px;height:800px;border:0;pointer-events:none;`
  // Static document, never interpolated with conversation content.
  frame.srcdoc = '<!doctype html><html><head><meta http-equiv="Content-Security-Policy" content="default-src \'none\'; script-src \'none\'; connect-src \'none\'; img-src data:; style-src \'unsafe-inline\'; font-src data:; frame-src about:"></head><body></body></html>'
  let canvas: HTMLCanvasElement | undefined
  let timeout: ReturnType<typeof setTimeout> | undefined
  const abort = new AbortController()
  const cancel = () => abort.abort()
  signal?.addEventListener('abort',cancel,{once:true})
  let rejectCancelled: (reason: Error) => void = ()=>{}
  const cancelled = new Promise<never>((_,reject)=>{rejectCancelled=reject})
  abort.signal.addEventListener('abort',()=>rejectCancelled(new ExportError('图片生成失败，请稍后重试或刷新页面。')),{once:true})
  try {
    const expired = new Promise<never>((_,reject)=>{timeout=setTimeout(()=>{reject(new ExportError('图片生成超时，请重试或拆分回答。'));abort.abort()},20000)})
    const result = await Promise.race([expired,cancelled,(async()=>{
    await new Promise<void>((resolve,reject) => {
      const timeout = setTimeout(()=>reject(new ExportError('无法建立安全渲染环境，请重试。')),5000)
      frame.onload = () => {clearTimeout(timeout);resolve()}
      document.body.append(frame)
    })
    const doc = frame.contentDocument
    if (!doc) throw new ExportError('无法访问安全渲染环境。')
    doc.body.style.cssText = 'margin:0;'
    if (source.querySelector('.katex, math') || source.textContent?.includes('∫')) {
      const fonts = doc.createElement('style')
      fonts.textContent = MATH_FONTS
      doc.head.append(fonts)
    }
    const surface = doc.createElement('div')
    const bg = background(source)
    surface.style.cssText = `box-sizing:border-box;padding:32px;width:${sourceWidth + 64}px;background:${bg};`
    const replacements = await imageReplacements(source,abort.signal)
    const rebuilt = rebuild(source,doc,{nodes:0},replacements) as HTMLElement | null
    if (!rebuilt || !rebuilt.textContent?.trim()) throw new ExportError('回答内容为空，无法导出。')
    rebuilt.style.width = `${sourceWidth}px`
    rebuilt.style.maxWidth = 'none'
    rebuilt.style.height = 'auto'
    rebuilt.style.maxHeight = 'none'
    rebuilt.style.margin = '0'
    rebuilt.style.position = 'relative'
    surface.append(rebuilt); doc.body.append(surface)
    await Promise.all([...surface.querySelectorAll('img')].map(img=>img.decode().catch(()=>{throw new ExportError('本地图片解码失败，请重试。')})))
    await doc.fonts.ready
    // Expand all widths rather than silently clipping wide tables or equations.
    const width = Math.ceil(Math.max(surface.scrollWidth + (surface.scrollWidth > surface.clientWidth ? 32 : 0),surface.getBoundingClientRect().width))
    surface.style.width = `${width}px`
    const height = Math.ceil(Math.max(surface.scrollHeight,surface.getBoundingClientRect().height))
    const geometry = canvasGeometry(width,height)
    if(abort.signal.aborted) throw new ExportError('图片生成超时，请重试或拆分回答。')
    canvas = await html2canvas(surface, {...geometry, signal:abort.signal, normalizeDom:false, backgroundColor:bg, logging:false, allowTaint:false, useCORS:false, foreignObjectRendering:false, removeContainer:true, imageTimeout:5000, windowWidth:width, windowHeight:height, scrollX:0, scrollY:0})
    if (abort.signal.aborted) {
      canvas.width = canvas.height = 0
      throw new ExportError('图片生成超时，请重试或拆分回答。')
    }
    if (canvas.width !== Math.floor(geometry.width * geometry.scale) || canvas.height !== Math.floor(geometry.height * geometry.scale)) throw new ExportError('浏览器无法生成完整画布，已停止导出。')
    const blob = await new Promise<Blob>((resolve,reject)=>canvas!.toBlob(blob=>blob && blob.size > 0 ? resolve(blob) : reject(new ExportError('PNG 编码失败，可能超出浏览器内存限制。')),'image/png'))
    const bitmap = await createImageBitmap(blob)
    try {
      if (bitmap.width !== canvas.width || bitmap.height !== canvas.height || !bitmap.width || !bitmap.height) throw new ExportError('PNG 校验失败，未下载不完整图片。')
    } finally {bitmap.close()}
    return blob
    })()])
    return result
  } catch (error) {
    if (error instanceof ExportError) throw error
    throw new ExportError('图片生成失败，请稍后重试或刷新页面。')
  } finally { signal?.removeEventListener('abort',cancel);if(timeout) clearTimeout(timeout);if (canvas) canvas.width = canvas.height = 0; frame.remove() }
}

export function downloadPng(blob: Blob) {
  const url = URL.createObjectURL(blob)
  const anchor = document.createElement('a')
  anchor.href = url
  const now = new Date()
  const pad = (value: number) => String(value).padStart(2,'0')
  anchor.download = `chatgpt-answer-${now.getFullYear()}${pad(now.getMonth()+1)}${pad(now.getDate())}-${pad(now.getHours())}${pad(now.getMinutes())}${pad(now.getSeconds())}.png`
  anchor.style.display = 'none'
  try {document.body.append(anchor);anchor.click()} catch {throw new ExportError('浏览器无法开始下载，请检查下载设置后重试。')} finally {anchor.remove();setTimeout(()=>URL.revokeObjectURL(url),1000)}
}
