/**
 * Cross-platform file export helper tailored for Desktop browsers AND iOS Firefox / iOS Safari WKWebView.
 */

export function isIOSUserAgent(env) {
  const ua = env.userAgent || '';
  const platform = env.platform || '';
  const touch = env.maxTouchPoints ?? 0;
  if (/iPad|iPhone|iPod/i.test(ua)) return true;
  if (/MacIntel/i.test(platform) && touch > 1) return true;
  if (/FxiOS/i.test(ua)) return true;
  return false;
}

export function isIOSFirefoxUserAgent(env) {
  return /FxiOS/i.test(env.userAgent || '');
}

export function chooseDownloadStrategy(env) {
  return isIOSUserAgent(env) ? 'ios_share_or_data_uri' : 'standard_blob';
}

export function uint8ArrayToBase64(bytes) {
  const chunkSize = 0x8000;
  const parts = [];
  for (let i = 0; i < bytes.length; i += chunkSize) {
    const slice = bytes.subarray(i, Math.min(i + chunkSize, bytes.length));
    parts.push(String.fromCharCode(...slice));
  }
  return btoa(parts.join(''));
}

export function buildDataUri(bytes, mimeType) {
  const b64 = uint8ArrayToBase64(bytes);
  return `data:${mimeType};base64,${b64}`;
}

function triggerAnchorDownload(href, filename, revokeAfterMs) {
  const a = document.createElement('a');
  a.href = href;
  a.download = filename;
  a.rel = 'noopener';
  a.style.display = 'none';
  document.body.appendChild(a);
  a.click();

  window.setTimeout(() => {
    if (a.parentNode) {
      a.parentNode.removeChild(a);
    }
    if (revokeAfterMs !== undefined && href.startsWith('blob:')) {
      URL.revokeObjectURL(href);
    }
  }, revokeAfterMs ?? 60_000);
}

export function downloadBytesAsFile(data, filename, mimeType = 'application/octet-stream') {
  const bytes = typeof data === 'string' ? new TextEncoder().encode(data) : data;
  const env = {
    userAgent: typeof navigator !== 'undefined' ? navigator.userAgent : '',
    platform: typeof navigator !== 'undefined' ? navigator.platform : '',
    maxTouchPoints: typeof navigator !== 'undefined' ? navigator.maxTouchPoints : 0
  };

  const strategy = chooseDownloadStrategy(env);

  if (strategy === 'ios_share_or_data_uri') {
    if (
      typeof navigator !== 'undefined' &&
      typeof File !== 'undefined' &&
      typeof navigator.share === 'function' &&
      typeof navigator.canShare === 'function'
    ) {
      try {
        const copyBuffer = new Uint8Array(bytes.byteLength);
        copyBuffer.set(bytes);
        const file = new File([copyBuffer.buffer], filename, { type: mimeType });
        if (navigator.canShare({ files: [file] })) {
          navigator
            .share({
              files: [file],
              title: filename
            })
            .catch((err) => {
              const name = err?.name;
              if (name !== 'AbortError') {
                const dataUri = buildDataUri(bytes, mimeType);
                triggerAnchorDownload(dataUri, filename, 10_000);
              }
            });
          return;
        }
      } catch {
        // Fall through to synchronous data URI download
      }
    }

    const dataUri = buildDataUri(bytes, mimeType);
    triggerAnchorDownload(dataUri, filename, 10_000);
    return;
  }

  const copyBuffer = new Uint8Array(bytes.byteLength);
  copyBuffer.set(bytes);
  const blob = new Blob([copyBuffer.buffer], { type: mimeType });
  const url = URL.createObjectURL(blob);
  triggerAnchorDownload(url, filename, 60_000);
}
