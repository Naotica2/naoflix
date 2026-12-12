import { useCallback, useEffect, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { WebView, WebViewMessageEvent, WebViewNavigation } from 'react-native-webview';
import deviceUserAgent from '../../utils/deviceUserAgent';
import { registerWebViewFetchHandler, setHeadlessHostMounted } from '../../utils/webViewFetcher';

interface Job {
  id: number;
  url: string;
  timeoutMs: number;
  resolve: (html: string) => void;
  reject: (err: Error) => void;
}

const CHALLENGE_TITLES = [
  'just a moment',
  'tunggu sebentar',
  'attention required',
  'checking your browser',
];
const CAPTURE_SCRIPT = `(function(){try{window.ReactNativeWebView.postMessage(JSON.stringify({__naoHtml:true,html:document.documentElement.outerHTML}));}catch(e){window.ReactNativeWebView.postMessage(JSON.stringify({__naoHtml:true,error:String(e)}));}})();true;`;

function isChallengeTitle(title?: string | null): boolean {
  if (!title) return false;
  const t = title.toLowerCase();
  return CHALLENGE_TITLES.some(c => t.includes(c));
}

/**
 * Renders a single offscreen <WebView> that loads requested URLs (usually
 * Cloudflare-protected pages), waits for the challenge to clear, and returns
 * the rendered HTML to the caller via `webViewFetchHtml()`.
 */
export default function HeadlessWebViewHost() {
  const [currentJob, setCurrentJob] = useState<Job | null>(null);
  const queueRef = useRef<Job[]>([]);
  const currentRef = useRef<Job | null>(null);
  const jobSeqRef = useRef(0);
  const titleRef = useRef<string>('');
  const settledRef = useRef(false);
  const retryTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const deadlineTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const captureTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const webViewRef = useRef<WebView>(null);

  const clearTimers = useCallback(() => {
    if (retryTimerRef.current) {
      clearTimeout(retryTimerRef.current);
      retryTimerRef.current = null;
    }
    if (deadlineTimerRef.current) {
      clearTimeout(deadlineTimerRef.current);
      deadlineTimerRef.current = null;
    }
    if (captureTimerRef.current) {
      clearTimeout(captureTimerRef.current);
      captureTimerRef.current = null;
    }
  }, []);

  const pumpQueue = useCallback(() => {
    if (currentRef.current) return;
    const next = queueRef.current.shift();
    if (next) {
      currentRef.current = next;
      setCurrentJob(next);
    }
  }, []);

  const finishJob = useCallback(
    (job: Job, err: Error | null, html?: string) => {
      if (settledRef.current) return;
      settledRef.current = true;
      clearTimers();
      if (err) {
        job.reject(err);
      } else {
        job.resolve(html ?? '');
      }
      currentRef.current = null;
      setCurrentJob(null);
      setTimeout(pumpQueue, 0);
    },
    [clearTimers, pumpQueue],
  );

  // Register the handler that `webViewFetchHtml()` will call.
  useEffect(() => {
    setHeadlessHostMounted(true);
    registerWebViewFetchHandler(
      (url: string, timeoutMs: number) =>
        new Promise<string>((resolve, reject) => {
          const job: Job = { id: (jobSeqRef.current += 1), url, timeoutMs, resolve, reject };
          queueRef.current.push(job);
          pumpQueue();
        }),
    );
    return () => {
      setHeadlessHostMounted(false);
      registerWebViewFetchHandler(null);
      const pending = currentRef.current
        ? [currentRef.current, ...queueRef.current]
        : [...queueRef.current];
      queueRef.current = [];
      currentRef.current = null;
      pending.forEach(job => {
        try {
          job.reject(new Error('WebView host unmounted'));
        } catch {}
      });
    };
  }, [pumpQueue]);

  // Per-job deadline timer.
  useEffect(() => {
    if (!currentJob) return;
    settledRef.current = false;
    titleRef.current = '';
    deadlineTimerRef.current = setTimeout(() => {
      finishJob(currentJob, new Error('WebView fetch timeout'));
    }, currentJob.timeoutMs);
    return () => {
      clearTimers();
    };
  }, [currentJob, finishJob, clearTimers]);

  const requestCapture = useCallback(() => {
    const tryInject = (attempt: number) => {
      const wv = webViewRef.current;
      if (!wv) {
        if (attempt < 10) {
          captureTimerRef.current = setTimeout(() => tryInject(attempt + 1), 100);
        }
        return;
      }
      wv.injectJavaScript(CAPTURE_SCRIPT);
    };
    tryInject(0);
  }, []);

  const scheduleReload = useCallback((delay: number) => {
    if (retryTimerRef.current) clearTimeout(retryTimerRef.current);
    retryTimerRef.current = setTimeout(() => {
      webViewRef.current?.reload();
    }, delay);
  }, []);

  const handleLoadEnd = useCallback(() => {
    const job = currentRef.current;
    if (!job || settledRef.current) return;
    if (retryTimerRef.current) clearTimeout(retryTimerRef.current);
    retryTimerRef.current = setTimeout(() => {
      if (isChallengeTitle(titleRef.current)) {
        scheduleReload(1200);
      } else {
        requestCapture();
      }
    }, 600);
  }, [requestCapture, scheduleReload]);

  const handleNavigationStateChange = useCallback((nav: WebViewNavigation) => {
    if (nav.title) titleRef.current = nav.title;
  }, []);

  const handleMessage = useCallback(
    (event: WebViewMessageEvent) => {
      const job = currentRef.current;
      if (!job) return;
      let payload: any;
      try {
        payload = JSON.parse(event.nativeEvent.data);
      } catch {
        return;
      }
      if (!payload || payload.__naoHtml !== true) return;
      const html: string = typeof payload.html === 'string' ? payload.html : '';
      if (isChallengeTitle(titleRef.current) || html.includes('Just a moment...')) {
        scheduleReload(1500);
        return;
      }
      finishJob(job, null, html);
    },
    [finishJob, scheduleReload],
  );

  if (!currentJob) {
    return null;
  }

  return (
    <View style={styles.offscreen} pointerEvents="none">
      {/* @ts-ignore */}
      <WebView
        key={currentJob.id}
        ref={webViewRef}
        source={{
          uri: currentJob.url,
          headers: {
            'User-Agent': deviceUserAgent,
            'Accept-Language': 'id-ID,id;q=0.9,en-US;q=0.8,en;q=0.7',
          },
        }}
        userAgent={deviceUserAgent}
        sharedCookiesEnabled={true}
        thirdPartyCookiesEnabled={true}
        domStorageEnabled={true}
        javaScriptEnabled={true}
        setSupportMultipleWindows={false}
        onNavigationStateChange={handleNavigationStateChange}
        onLoadEnd={handleLoadEnd}
        onMessage={handleMessage}
        androidLayerType="software"
        style={styles.webview}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  // Kept technically on-screen (1x1, invisible, behind content) so the Android
  // WebView is guaranteed to instantiate and run JavaScript. Moving it fully
  // off-screen (e.g. top:-2000) can cause the WebView to never load on some
  // devices.
  offscreen: {
    position: 'absolute',
    width: 1,
    height: 1,
    opacity: 0,
    top: 0,
    left: 0,
    zIndex: -1,
  },
  webview: {
    width: 1,
    height: 1,
  },
});
