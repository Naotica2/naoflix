/**
 * WebView-based HTML fetcher.
 *
 * Some sources (e.g. Luvyaa) are protected by Cloudflare, so a plain `fetch()`
 * always receives a 403 / "Just a moment..." challenge. A real WebView executes
 * JavaScript and can solve the challenge automatically (or reuse cookies that
 * the user already solved through the CFBypass modal), so we load the page
 * offscreen and read back `document.documentElement.outerHTML`.
 *
 * The actual <WebView> is rendered by `HeadlessWebViewHost`, which registers a
 * handler here on mount. Callers use `webViewFetchHtml(url)` regardless.
 */

type FetchHandler = (url: string, timeoutMs: number) => Promise<string>;

let handler: FetchHandler | null = null;
let hostMounted = false;

export function registerWebViewFetchHandler(fn: FetchHandler | null) {
  handler = fn;
}

export function setHeadlessHostMounted(mounted: boolean) {
  hostMounted = mounted;
}

export function isWebViewFetchAvailable(): boolean {
  return hostMounted && handler !== null;
}

/**
 * Load `url` inside an offscreen WebView and resolve with its final HTML.
 * Throws if the headless host is not mounted (e.g. very early startup) or the
 * page never finishes loading within `timeoutMs`.
 */
export function webViewFetchHtml(url: string, timeoutMs: number = 20000): Promise<string> {
  if (!handler) {
    return Promise.reject(new Error('WebView fetcher not ready'));
  }
  return handler(url, timeoutMs);
}
