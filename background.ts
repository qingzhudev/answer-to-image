const MAX_IMAGE_BYTES = 16 * 1024 * 1024

type ImageRequest = {type: 'ati-fetch-image', url: string}
type ImageResponse = {dataUrl?: string, error?: string}

function isImageRequest(value: unknown): value is ImageRequest {
  return !!value && typeof value === 'object' && (value as ImageRequest).type === 'ati-fetch-image' && typeof (value as ImageRequest).url === 'string'
}

function base64(bytes: Uint8Array) {
  let result = ''
  const chunk = 0x8000
  for (let index = 0; index < bytes.length; index += chunk) result += String.fromCharCode(...bytes.subarray(index, index + chunk))
  return btoa(result)
}

async function fetchImage(url: string): Promise<ImageResponse> {
  let parsed: URL
  try { parsed = new URL(url) } catch { return {error: 'invalid-url'} }
  if (parsed.protocol !== 'https:') return {error: 'unsupported-url'}
  try {
    const response = await fetch(parsed.href, {credentials: 'omit', referrerPolicy: 'no-referrer'})
    const type = response.headers.get('content-type')?.split(';', 1)[0].toLowerCase() ?? ''
    const length = Number(response.headers.get('content-length') ?? 0)
    if (!response.ok || !/^image\/(?:avif|gif|jpeg|png|webp)$/.test(type) || (Number.isFinite(length) && length > MAX_IMAGE_BYTES)) return {error: 'unsupported-image'}
    const bytes = new Uint8Array(await response.arrayBuffer())
    if (bytes.byteLength > MAX_IMAGE_BYTES) return {error: 'image-too-large'}
    return {dataUrl: `data:${type};base64,${base64(bytes)}`}
  } catch { return {error: 'fetch-failed'} }
}

chrome.runtime.onMessage.addListener((message: unknown, _sender, sendResponse: (response: ImageResponse) => void) => {
  if (!isImageRequest(message)) return
  void fetchImage(message.url).then(sendResponse, () => sendResponse({error: 'fetch-failed'}))
  return true
})
