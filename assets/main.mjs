const THUMBNAIL_SIZE = 144;

// 下载动作标记：站内所有「下载」按钮/链接统一走这个助手，给本地
// /raw/ 地址加 ?dl=1 并去掉预览标记（preview/play），服务端据此把
// 实际下载与预览/流式播放区分计数。挂载/Drive 代理地址原样返回。
export function downloadUrl(url) {
  if (!url || typeof url !== 'string' || !url.startsWith('/raw/')) {
    return url;
  }
  const q = url.indexOf('?');
  const path = q >= 0 ? url.slice(0, q) : url;
  const params = new URLSearchParams(q >= 0 ? url.slice(q + 1) : '');
  params.delete('preview');
  params.delete('play');
  params.set('dl', '1');
  return path + '?' + params.toString();
}

/**
 * @param {File} file
 */
export async function generateThumbnail(file) {
  const canvas = document.createElement('canvas');
  canvas.width = THUMBNAIL_SIZE;
  canvas.height = THUMBNAIL_SIZE;
  const ctx = canvas.getContext('2d');

  /** @type HTMLImageElement */
  if (file.type.startsWith('image/')) {
    const image = await new Promise((resolve) => {
      const image = new Image();
      image.onload = () => resolve(image);
      image.src = URL.createObjectURL(file);
    });
    ctx.drawImage(image, 0, 0, THUMBNAIL_SIZE, THUMBNAIL_SIZE);
  } else if (file.type === 'video/mp4') {
    // Generate thumbnail from video
    const video = await new Promise(async (resolve, reject) => {
      const video = document.createElement('video');
      video.muted = true;
      video.src = URL.createObjectURL(file);
      setTimeout(() => reject(new Error('Video load timeout')), 2000);
      await video.play();
      await video.pause();
      video.currentTime = 0;
      resolve(video);
    });
    ctx.drawImage(video, 0, 0, THUMBNAIL_SIZE, THUMBNAIL_SIZE);
  }

  /** @type Blob */
  const thumbnailBlob = await new Promise((resolve) =>
    canvas.toBlob((blob) => resolve(blob))
  );

  return thumbnailBlob;
}

/**
 * @param {Blob} blob
 */
export async function blobDigest(blob) {
  const digest = await crypto.subtle.digest('SHA-1', await blob.arrayBuffer());
  const digestArray = Array.from(new Uint8Array(digest));
  const digestHex = digestArray
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
  return digestHex;
}

export const SIZE_LIMIT = 100 * 1000 * 1000; // 100MB

// Minimal XHR helper replacing the old global axios dependency (which
// every visitor downloaded up front although only uploads used it).
// XHR is kept for upload progress events, which fetch cannot report.
// Resolves { status, headers, data } like the axios calls it replaces;
// rejects on HTTP >= 400 or network error.
function xhrRequest(method, url, body, headers, onUploadProgress) {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open(method, url);
    for (const [k, v] of Object.entries(headers || {})) {
      xhr.setRequestHeader(k, v);
    }
    if (onUploadProgress && xhr.upload) {
      xhr.upload.onprogress = (e) => onUploadProgress(e);
    }
    xhr.onload = () => {
      const responseHeaders = {};
      for (const line of xhr.getAllResponseHeaders().trim().split(/[\r\n]+/)) {
        const i = line.indexOf(':');
        if (i > 0) {
          responseHeaders[line.slice(0, i).trim().toLowerCase()] =
            line.slice(i + 1).trim();
        }
      }
      let data = xhr.responseText;
      try { data = JSON.parse(data); } catch (e) { /* keep text */ }
      if (xhr.status >= 400) {
        // Carry status + parsed body so callers can branch on the
        // server error code (e.g. already_exists duplicate-skip).
        const err = new Error('http_' + xhr.status);
        err.status = xhr.status;
        err.data = data;
        err.response = { status: xhr.status, data };
        reject(err);
      } else {
        resolve({ status: xhr.status, headers: responseHeaders, data });
      }
    };
    xhr.onerror = () => reject(new Error('network_error'));
    xhr.send(body);
  });
}

/**
 * @param {string} key
 * @param {File} file
 * @param {Record<string, any>} options
 */
export async function multipartUpload(key, file, options) {
  const headers = options?.headers || {};
  headers['content-type'] = file.type;
  // Declared total size: the server quota-checks the upload at create
  // time from this header (and still verifies the real size at
  // complete time, so a wrong value cannot persist an over-quota file).
  headers['fd-total-size'] = String(file.size);

  const uploadId = await xhrRequest(
    'POST', `/api/write/items/${key}?uploads`, '', headers)
    .then((res) => res.data.uploadId);
  // Chunk size is configurable so callers behind a stricter per-request
  // ceiling (e.g. Cloudflare's 100 MB edge limit) can stay under it;
  // the default keeps the existing frontend behavior unchanged.
  const chunkSize = options?.chunkSize || SIZE_LIMIT;
  const totalChunks = Math.ceil(file.size / chunkSize);

  const promiseGenerator = function* () {
    for (let i = 1; i <= totalChunks; i++) {
      const chunk = file.slice((i - 1) * chunkSize, i * chunkSize);
      const searchParams = new URLSearchParams({ partNumber: i, uploadId });
      yield xhrRequest(
        'PUT', `/api/write/items/${key}?${searchParams}`, chunk, null,
        (progressEvent) => {
          if (typeof options?.onUploadProgress !== 'function') return;
          options.onUploadProgress({
            loaded: (i - 1) * chunkSize + progressEvent.loaded,
            total: file.size,
          });
        })
        .then((res) => ({
          partNumber: i,
          etag: res.headers.etag,
        }));
    }
  };

  const uploadedParts = [];
  for (const part of promiseGenerator()) {
    const { partNumber, etag } = await part;
    uploadedParts[partNumber - 1] = { partNumber, etag };
  }
  const completeParams = new URLSearchParams({ uploadId });
  await xhrRequest('POST', `/api/write/items/${key}?${completeParams}`,
    JSON.stringify({ parts: uploadedParts }),
    { 'content-type': 'application/json' });
}

/**
 * Copy text to the clipboard, gesture-safe.
 *
 * Root cause of "tap copy, nothing happens, nothing copied" on iOS:
 * the old flow awaited fetch('/api/shorten') first and only then called
 * navigator.clipboard.writeText. By then the transient activation from
 * the tap is gone, so iOS Safari / in-app webviews reject writeText
 * with NotAllowedError; the execCommand fallback used an opacity:0
 * readonly textarea whose selection iOS often does not really copy,
 * yet execCommand can still return true (false success). The tiny
 * toast was easy to miss, so the whole thing read as "no reaction".
 *
 * Fix: beginClipboardCopy() must be called synchronously inside the
 * click handler. It immediately starts navigator.clipboard.write()
 * with a ClipboardItem whose text/plain value is a Promise<Blob> --
 * the async-copy pattern Safari supports -- so the write is anchored
 * to the gesture while the short-link request is still in flight.
 * complete(text) resolves that promise with the real link;
 * cancel() rejects it (e.g. 401 login) so nothing wrong is written.
 * Browsers without ClipboardItem fall back to writeText with the
 * known text, then to an iOS-reliable execCommand selection that is
 * verified against the intended text before success is reported.
 * When nothing can be confirmed the caller shows the manual-copy
 * dialog instead of claiming success.
 */

function execCommandCopy(text) {
  const selection = window.getSelection();
  const previousRanges = [];
  if (selection) {
    for (let i = 0; i < selection.rangeCount; i++) {
      previousRanges.push(selection.getRangeAt(i).cloneRange());
    }
  }
  const previouslyFocused = document.activeElement;
  const ta = document.createElement('textarea');
  ta.value = text;
  // iOS-reliable selection: contentEditable + readOnly=false is the
  // combination iOS actually selects/copies (readonly + opacity:0 is
  // the false-success recipe). font-size >= 16px prevents focus zoom.
  // The element stays in the layout at the viewport corner with
  // transparent paint -- never display:none / visibility:hidden /
  // opacity:0, which can make the selection fake.
  ta.contentEditable = 'true';
  ta.readOnly = false;
  ta.setAttribute('aria-hidden', 'true');
  ta.style.cssText = [
    'position:fixed', 'top:0', 'left:0', 'width:2px', 'height:2px',
    'padding:0', 'border:none', 'outline:none', 'box-shadow:none',
    'background:transparent', 'color:transparent',
    'caret-color:transparent', 'font-size:16px', 'z-index:-1',
  ].join(';');
  document.body.appendChild(ta);
  try {
    ta.focus({ preventScroll: true });
    const range = document.createRange();
    range.selectNodeContents(ta);
    if (selection) {
      selection.removeAllRanges();
      selection.addRange(range);
    }
    ta.setSelectionRange(0, text.length);
    // Never trust execCommand's return value alone: only report
    // success when the live selection really holds the full text.
    const selected = selection ? selection.toString() : '';
    if (selected !== text) return false;
    return document.execCommand('copy') === true;
  } catch (e) {
    return false;
  } finally {
    document.body.removeChild(ta);
    if (selection) {
      selection.removeAllRanges();
      previousRanges.forEach((r) => selection.addRange(r));
    }
    if (previouslyFocused && previouslyFocused.focus) {
      try { previouslyFocused.focus({ preventScroll: true }); } catch (e) {}
    }
  }
}

/**
 * Copy already-known text (call inside the click handler when possible).
 * @param {string} text
 * @return {Promise<boolean>} true only when the write is confirmed.
 */
export async function copyTextToClipboard(text) {
  if (typeof text !== 'string' || !text) return false;
  try {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch (e) {
    // Fall through to ClipboardItem / execCommand below.
  }
  try {
    if (navigator.clipboard && navigator.clipboard.write
        && typeof ClipboardItem !== 'undefined') {
      await navigator.clipboard.write([
        new ClipboardItem({
          'text/plain': new Blob([text], { type: 'text/plain' }),
        }),
      ]);
      return true;
    }
  } catch (e) {
    // Fall through to execCommand below.
  }
  return execCommandCopy(text);
}

/**
 * Start a clipboard write inside the click gesture for text that is
 * not known yet (e.g. the short link still being fetched).
 * @return {{complete: function(string): Promise<boolean>,
 *           cancel: function(): void}}
 */
export function beginClipboardCopy() {
  let resolveBlob;
  let rejectBlob;
  let settled = false;
  const blobPromise = new Promise((resolve, reject) => {
    resolveBlob = resolve;
    rejectBlob = reject;
  });
  // Mark handled so cancel() never surfaces as an unhandled rejection;
  // ClipboardItem still observes the same rejection.
  blobPromise.catch(() => {});
  let writePromise = null;
  try {
    if (navigator.clipboard && navigator.clipboard.write
        && typeof ClipboardItem !== 'undefined') {
      writePromise = navigator.clipboard.write([
        new ClipboardItem({ 'text/plain': blobPromise }),
      ]);
      // The rejection is handled in complete()/cancel(); this branch
      // only prevents an unhandled rejection if the caller abandons.
      writePromise.catch(() => {});
    }
  } catch (e) {
    writePromise = null;
  }
  return {
    async complete(text) {
      if (typeof text !== 'string' || !text) {
        this.cancel();
        return false;
      }
      if (writePromise && !settled) {
        settled = true;
        resolveBlob(new Blob([text], { type: 'text/plain' }));
        try {
          await writePromise;
          return true;
        } catch (e) {
          // Gesture-anchored write was refused; try the known-text
          // paths before giving up to the manual-copy dialog.
        }
      }
      return copyTextToClipboard(text);
    },
    cancel() {
      if (!settled) {
        settled = true;
        // Rejecting the blob promise makes the pending clipboard
        // write fail cleanly: the clipboard keeps its old content.
        try { rejectBlob(new Error('copy cancelled')); } catch (e) {}
      }
    },
  };
}

/**
 * Themed copy toast (shared by front page, admin and text preview).
 *
 * One pill, spring entrance. Desktop (>=768px): top centre below
 * the sticky search bar (top:92px), slides down and settles, leaves
 * upward. Mobile: bottom centre in thumb reach above the safe area
 * (raised clear of the audio player when it is open), slides up.
 * original skin: teal liquid glass (rgb(57,144,155)) with a drawn
 * check and a few rising sparkles. starship skin: deep-space glass,
 * cyan #00e5ff / violet glow, orbit ring around the icon, star dust.
 * Pending morphs into success/warning/error in place; every new
 * toast is a fresh node so repeated copies always replay.
 */
const PAN_TOAST_CSS = `
.pan-copy-toast{position:fixed;left:50%;bottom:calc(26px + env(safe-area-inset-bottom,0px));
transform:translateX(-50%);z-index:10002;display:flex;align-items:center;gap:12px;
max-width:calc(100vw - 32px);box-sizing:border-box;padding:12px 20px 12px 14px;
border-radius:999px;pointer-events:none;font-size:15px;line-height:1.35;
color:#173f45;background:linear-gradient(135deg,rgba(255,255,255,.88),rgba(205,238,236,.78));
-webkit-backdrop-filter:blur(18px) saturate(1.6);backdrop-filter:blur(18px) saturate(1.6);
border:1px solid rgba(57,144,155,.38);
box-shadow:0 14px 36px rgba(23,90,100,.28),inset 0 1px 0 rgba(255,255,255,.9),inset 0 -1px 0 rgba(57,144,155,.14);
animation:pan-toast-spring .55s cubic-bezier(.22,1.45,.36,1) both}
.pan-copy-toast.is-leaving{animation:pan-toast-leave .3s ease-in both}
@keyframes pan-toast-spring{0%{opacity:0;transform:translate(-50%,22px) scale(.82)}
55%{opacity:1;transform:translate(-50%,-5px) scale(1.04)}
78%{transform:translate(-50%,2px) scale(.99)}
100%{opacity:1;transform:translate(-50%,0) scale(1)}}
@keyframes pan-toast-leave{to{opacity:0;transform:translate(-50%,14px) scale(.92)}}
body:has(.audio-player) .pan-copy-toast{bottom:calc(140px + env(safe-area-inset-bottom,0px))}
@media (min-width:768px){
.pan-copy-toast{top:92px;bottom:auto;animation:pan-toast-spring-top .55s cubic-bezier(.22,1.45,.36,1) both}
body:has(.audio-player) .pan-copy-toast{bottom:auto}
.pan-copy-toast.is-leaving{animation:pan-toast-leave-top .3s ease-in both}}
@keyframes pan-toast-spring-top{0%{opacity:0;transform:translate(-50%,-22px) scale(.82)}
55%{opacity:1;transform:translate(-50%,5px) scale(1.04)}
78%{transform:translate(-50%,-2px) scale(.99)}
100%{opacity:1;transform:translate(-50%,0) scale(1)}}
@keyframes pan-toast-leave-top{to{opacity:0;transform:translate(-50%,-14px) scale(.92)}}
.pan-copy-toast-icon{position:relative;flex:0 0 auto;width:34px;height:34px;border-radius:50%;
display:flex;align-items:center;justify-content:center;color:#fff;
background:linear-gradient(145deg,#4db3ba,rgb(57,144,155) 55%,#2c7d86);
box-shadow:0 6px 16px rgba(57,144,155,.45),inset 0 1px 0 rgba(255,255,255,.55)}
.pan-copy-toast-icon svg{width:20px;height:20px;overflow:visible}
.pan-copy-toast-check{fill:none;stroke:#fff;stroke-width:3;stroke-linecap:round;stroke-linejoin:round;
stroke-dasharray:26;stroke-dashoffset:26;animation:pan-toast-draw .45s .12s cubic-bezier(.65,0,.35,1) forwards}
@keyframes pan-toast-draw{to{stroke-dashoffset:0}}
.pan-copy-toast-ring{fill:none;stroke:rgba(255,255,255,.95);stroke-width:2.6;stroke-linecap:round;
stroke-dasharray:20 42;transform-origin:center;animation:pan-toast-spin .8s linear infinite}
@keyframes pan-toast-spin{to{transform:rotate(360deg)}}
.pan-copy-toast-mark{font-size:19px;font-weight:700;line-height:1}
.pan-copy-toast.is-warning .pan-copy-toast-icon{background:linear-gradient(145deg,#f2b544,#dd8a1d);box-shadow:0 6px 16px rgba(221,138,29,.45),inset 0 1px 0 rgba(255,255,255,.55)}
.pan-copy-toast.is-error .pan-copy-toast-icon{background:linear-gradient(145deg,#e56b7a,#c63d4e);box-shadow:0 6px 16px rgba(198,61,78,.45),inset 0 1px 0 rgba(255,255,255,.55)}
.pan-copy-toast-text{min-width:0}
.pan-copy-toast-title{display:block;font-weight:650;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.pan-copy-toast-sub{display:block;font-size:12.5px;opacity:.72;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.pan-copy-toast-halo{position:absolute;inset:-7px;border-radius:50%;border:1.5px solid rgba(77,179,186,.65);
animation:pan-toast-halo .8s ease-out both;pointer-events:none}
@keyframes pan-toast-halo{0%{opacity:.9;transform:scale(.72)}100%{opacity:0;transform:scale(1.45)}}
.pan-copy-toast-spark{position:absolute;left:50%;top:50%;width:5px;height:5px;border-radius:50%;
background:#e9b949;opacity:0;pointer-events:none;animation:pan-toast-spark .85s ease-out both}
.pan-copy-toast-spark:nth-child(odd){background:#4db3ba}
@keyframes pan-toast-spark{0%{opacity:0;transform:translate(-50%,-50%) scale(.4)}
25%{opacity:1}100%{opacity:0;transform:translate(calc(-50% + var(--sx)),calc(-50% + var(--sy))) scale(1.15)}}
html[data-skin="starship"] .pan-copy-toast{color:#e8f6ff;
background:linear-gradient(135deg,rgba(16,10,48,.86),rgba(6,18,44,.82));
border:1px solid rgba(0,229,255,.45);
box-shadow:0 0 0 1px rgba(124,58,237,.28),0 14px 40px rgba(0,0,0,.55),0 0 28px rgba(0,229,255,.28),0 0 54px rgba(124,58,237,.22),inset 0 1px 0 rgba(255,255,255,.22)}
html[data-skin="starship"] .pan-copy-toast-icon{background:linear-gradient(145deg,#00e5ff,#2563eb 55%,#7c3aed);
box-shadow:0 0 18px rgba(0,229,255,.65),0 6px 18px rgba(124,58,237,.5),inset 0 1px 0 rgba(255,255,255,.6)}
html[data-skin="starship"] .pan-copy-toast-icon::after{content:"";position:absolute;inset:-6px;border-radius:50%;
border:1px dashed rgba(0,229,255,.55);animation:pan-toast-spin 7s linear infinite}
html[data-skin="starship"] .pan-copy-toast-halo{border-color:rgba(0,229,255,.75)}
html[data-skin="starship"] .pan-copy-toast-spark{background:#a5f3fc;box-shadow:0 0 7px rgba(0,229,255,.95)}
html[data-skin="starship"] .pan-copy-toast-spark:nth-child(odd){background:#c4b5fd;box-shadow:0 0 7px rgba(167,139,250,.95)}
html[data-skin="starship"] .pan-copy-toast.is-warning .pan-copy-toast-icon{background:linear-gradient(145deg,#fbbf24,#d97706)}
html[data-skin="starship"] .pan-copy-toast.is-error .pan-copy-toast-icon{background:linear-gradient(145deg,#fb7185,#be123c)}
@media (prefers-reduced-motion:reduce){
.pan-copy-toast,.pan-copy-toast.is-leaving,.pan-copy-toast-check,.pan-copy-toast-ring,
.pan-copy-toast-halo,.pan-copy-toast-spark,
html[data-skin="starship"] .pan-copy-toast-icon::after{animation:none}
.pan-copy-toast-check{stroke-dashoffset:0}.pan-copy-toast-spark,.pan-copy-toast-halo{display:none}}
`;

let panToastEl = null;
let panToastTimer = null;
let panToastSeq = 0;

function ensurePanToastStyle() {
  if (document.getElementById('pan-copy-toast-style')) return;
  const style = document.createElement('style');
  style.id = 'pan-copy-toast-style';
  style.textContent = PAN_TOAST_CSS;
  document.head.appendChild(style);
}

function panToastIconHtml(state) {
  if (state === 'pending') {
    return '<svg viewBox="0 0 24 24" aria-hidden="true">'
      + '<circle class="pan-copy-toast-ring" cx="12" cy="12" r="9"/></svg>';
  }
  if (state === 'warning' || state === 'error') {
    return '<span class="pan-copy-toast-mark" aria-hidden="true">!</span>';
  }
  return '<svg viewBox="0 0 24 24" aria-hidden="true">'
    + '<path class="pan-copy-toast-check" d="M4.5 12.5 L9.5 17.5 L19.5 6.5"/></svg>';
}

function renderPanToast(state, text, sub, morph) {
  ensurePanToastStyle();
  panToastSeq += 1;
  const seq = panToastSeq;
  if (!morph || !panToastEl || !panToastEl.isConnected) {
    if (panToastEl) panToastEl.remove();
    panToastEl = document.createElement('div');
    document.body.appendChild(panToastEl);
  }
  const el = panToastEl;
  el.className = 'pan-copy-toast is-' + state;
  el.setAttribute('role', 'status');
  el.setAttribute('aria-live', 'polite');
  el.dataset.seq = String(seq);
  const sparks = state === 'success'
    ? [[-30, -22], [-18, -32], [2, -36], [22, -30], [32, -14], [-34, -4]]
        .map(([x, y], i) =>
          `<span class="pan-copy-toast-spark" style="--sx:${x}px;--sy:${y}px;animation-delay:${i * 45}ms"></span>`)
        .join('')
    : '';
  el.innerHTML =
    '<span class="pan-copy-toast-icon">'
    + (state === 'success' ? '<span class="pan-copy-toast-halo"></span>' : '')
    + panToastIconHtml(state) + sparks + '</span>'
    + '<span class="pan-copy-toast-text">'
    + '<span class="pan-copy-toast-title"></span>'
    + (sub ? '<span class="pan-copy-toast-sub"></span>' : '')
    + '</span>';
  el.querySelector('.pan-copy-toast-title').textContent = text;
  if (sub) el.querySelector('.pan-copy-toast-sub').textContent = sub;
  // Restart the spring on morph so pending -> success visibly pops.
  el.style.animation = 'none';
  void el.offsetWidth;
  el.style.animation = '';
  if (panToastTimer) clearTimeout(panToastTimer);
  panToastTimer = null;
  if (state !== 'pending') {
    const hold = state === 'success' ? 2800 : state === 'warning' ? 3800 : 4500;
    panToastTimer = setTimeout(() => {
      if (panToastEl !== el || el.dataset.seq !== String(seq)) return;
      el.classList.add('is-leaving');
      setTimeout(() => {
        if (panToastEl === el) { el.remove(); panToastEl = null; }
      }, 320);
    }, hold);
  }
  return seq;
}

/**
 * Show a one-shot toast. variant: success | warning | error | info.
 * Omitting it infers error from failure wording, success otherwise.
 */
export function showPanToast(text, variant, sub) {
  let state = variant;
  if (!state) {
    state = /失败|错误|不对|被拒绝|已失效|无法/.test(text) ? 'error' : 'success';
  }
  if (state === 'info') state = 'success';
  renderPanToast(state, text, sub || '', false);
}

/**
 * Pending toast that morphs in place into its outcome.
 * @return {{success:function(string,string=):void,
 *           warning:function(string,string=):void,
 *           error:function(string,string=):void,
 *           dismiss:function():void}}
 */
export function showPanToastPending(text, sub) {
  renderPanToast('pending', text, sub || '', false);
  let done = false;
  const finish = (state) => (t, s) => {
    if (done) return;
    done = true;
    renderPanToast(state, t, s || '', true);
  };
  return {
    success: finish('success'),
    warning: finish('warning'),
    error: finish('error'),
    dismiss() {
      if (done) return;
      done = true;
      if (panToastTimer) clearTimeout(panToastTimer);
      if (panToastEl) { panToastEl.remove(); panToastEl = null; }
    },
  };
}

// ---- Album thumbnail tiers (2026-12-27 performance pass) ----
// Browser-generated 640w (grid; tile is ~285 CSS px desktop /
// ~185 mobile, so 640 covers retina without the 800w bytes) +
// 1920w (viewer/hero) WebP tiers,
// uploaded once and served immutably; originals stay untouched.
// Generation is best-effort: any failure leaves the original as the
// fallback, never blocks the upload itself.
export const ALBUM_THUMB_WIDTH = 640;
export const ALBUM_MED_WIDTH = 1920;
const ALBUM_IMAGE_EXT = ['jpg', 'jpeg', 'png', 'webp', 'gif', 'avif',
  'bmp'];
const ALBUM_VIDEO_EXT = ['mp4', 'webm', 'mov', 'm4v'];

export function albumThumbKind(name) {
  const ext = String(name || '').split('.').pop().toLowerCase();
  if (ALBUM_IMAGE_EXT.includes(ext)) return 'photo';
  if (ALBUM_VIDEO_EXT.includes(ext)) return 'video';
  return null;
}

async function decodeImageSource(blob) {
  if (typeof createImageBitmap === 'function') {
    try {
      return await createImageBitmap(blob,
        { imageOrientation: 'from-image' });
    } catch (e) { /* fall through to <img> */ }
  }
  const url = URL.createObjectURL(blob);
  try {
    const img = new Image();
    img.decoding = 'async';
    await new Promise((resolve, reject) => {
      img.onload = resolve;
      img.onerror = reject;
      img.src = url;
    });
    return img;
  } finally {
    // Revoke after decode; the bitmap/pixels are already realized.
    setTimeout(() => URL.revokeObjectURL(url), 0);
  }
}

async function resizeToBlob(source, srcW, srcH, maxW, quality) {
  const scale = Math.min(1, maxW / srcW);
  const w = Math.max(1, Math.round(srcW * scale));
  const h = Math.max(1, Math.round(srcH * scale));
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  ctx.drawImage(source, 0, 0, w, h);
  const blob = await new Promise((resolve) =>
    canvas.toBlob(resolve, 'image/webp', quality));
  if (blob && blob.type === 'image/webp') return blob;
  // Safari < 14 / no WebP encode: JPEG tier instead.
  return new Promise((resolve) =>
    canvas.toBlob(resolve, 'image/jpeg', quality));
}

// Minimal JPEG EXIF capture-date parser (DateTimeOriginal), reading
// only the file head. Returns epoch ms or 0. Full EXIF display
// parsing stays in AlbumView; this is for timeline grouping without
// a per-photo range request on first paint.
export async function jpegExifDate(blob) {
  try {
    if (!blob || blob.size < 4) return 0;
    const buf = await blob.slice(0, 262144).arrayBuffer();
    const v = new DataView(buf);
    if (v.getUint16(0) !== 0xffd8) return 0;
    let off = 2;
    while (off + 4 <= buf.byteLength) {
      const marker = v.getUint16(off);
      const len = v.getUint16(off + 2);
      if (marker === 0xffe1 && len > 8
          && v.getUint32(off + 4) === 0x45786966) {
        return exifDateFromTiff(v, off + 10);
      }
      if ((marker & 0xff00) !== 0xff00 || len < 2) break;
      off += 2 + len;
    }
  } catch (e) { /* no EXIF */ }
  return 0;
}

function exifDateFromTiff(v, base) {
  const little = v.getUint16(base) === 0x4949;
  const u16 = (o) => v.getUint16(base + o, little);
  const u32 = (o) => v.getUint32(base + o, little);
  const readAscii = (entry) => {
    const count = u32(entry + 4);
    const at = count <= 4 ? base + entry + 8 : base + u32(entry + 8);
    let s = '';
    for (let i = 0; i < count - 1 && at + i < v.byteLength; i++) {
      s += String.fromCharCode(v.getUint8(at + i));
    }
    return s.trim();
  };
  const parseDate = (s) => {
    const m = String(s || '').match(
      /(\d{4}):(\d{2}):(\d{2})[ ](\d{2}):(\d{2}):(\d{2})/);
    if (!m) return 0;
    const d = new Date(+m[1], +m[2] - 1, +m[3], +m[4], +m[5], +m[6]);
    return isNaN(d) ? 0 : d.getTime();
  };
  const scan = (ifdOff, wantExif) => {
    if (!ifdOff || base + ifdOff + 2 > v.byteLength) return 0;
    const n = u16(ifdOff);
    let exifPtr = 0;
    let date = 0;
    for (let i = 0; i < n; i++) {
      const entry = ifdOff + 2 + i * 12;
      if (base + entry + 12 > v.byteLength) break;
      const tag = u16(entry);
      if (tag === 0x8769) exifPtr = u32(entry + 8);
      else if (tag === 0x9003 || tag === 0x9004) {
        date = parseDate(readAscii(entry)) || date;
      } else if (tag === 0x0132 && !wantExif) {
        date = date || parseDate(readAscii(entry));
      }
    }
    if (!date && exifPtr) date = scan(exifPtr, true);
    return date;
  };
  return scan(u32(4), false);
}

// Generates tiers for a photo File/Blob. Returns
// { thumb, med, width, height, exifDate } or null when unsupported.
export async function generateAlbumThumbs(blob, name) {
  const kind = albumThumbKind(name);
  if (!kind || !blob || blob.size === 0) return null;
  if (kind === 'video') return generateVideoPoster(blob);
  let source;
  try {
    source = await decodeImageSource(blob);
  } catch (e) {
    return null;
  }
  const width = source.width || source.naturalWidth || 0;
  const height = source.height || source.naturalHeight || 0;
  if (!width || !height) return null;
  try {
    const thumb = width > ALBUM_THUMB_WIDTH
      ? await resizeToBlob(source, width, height,
          ALBUM_THUMB_WIDTH, 0.74)
      : null;
    const med = width > ALBUM_MED_WIDTH
      ? await resizeToBlob(source, width, height,
          ALBUM_MED_WIDTH, 0.82)
      : null;
    // Small originals need no tier: the original IS the small tier.
    if (!thumb && !med) {
      return { thumb: null, med: null, width, height,
        exifDate: await jpegExifDate(blob), small: true };
    }
    return { thumb, med, width, height,
      exifDate: await jpegExifDate(blob) };
  } finally {
    if (source && typeof source.close === 'function') source.close();
  }
}

async function generateVideoPoster(blob) {
  const url = URL.createObjectURL(blob);
  try {
    const video = document.createElement('video');
    video.muted = true;
    video.playsInline = true;
    video.preload = 'metadata';
    video.src = url;
    await new Promise((resolve, reject) => {
      const timer = setTimeout(
        () => reject(new Error('video_timeout')), 8000);
      video.onloadedmetadata = () => { clearTimeout(timer); resolve(); };
      video.onerror = () => { clearTimeout(timer); reject(new Error('video')); };
    });
    const width = video.videoWidth || 0;
    const height = video.videoHeight || 0;
    if (!width || !height) return null;
    await new Promise((resolve) => {
      const timer = setTimeout(resolve, 3000);
      video.onseeked = () => { clearTimeout(timer); resolve(); };
      try { video.currentTime = Math.min(0.1, (video.duration || 1) / 2); }
      catch (e) { clearTimeout(timer); resolve(); }
    });
    const thumb = await resizeToBlob(video, width, height,
      ALBUM_THUMB_WIDTH, 0.74);
    return { thumb, med: null, width, height, exifDate: 0 };
  } catch (e) {
    return null;
  } finally {
    URL.revokeObjectURL(url);
  }
}

// Generates + uploads tiers for an already-stored original.
// Best-effort: resolves the server response or null, never throws.
export async function uploadAlbumThumbs(key, size, blob, name) {
  try {
    const tiers = await generateAlbumThumbs(blob, name || key);
    if (!tiers || (!tiers.thumb && !tiers.med)) return null;
    const form = new FormData();
    form.append('key', key);
    form.append('size', String(size));
    if (tiers.width) form.append('width', String(tiers.width));
    if (tiers.height) form.append('height', String(tiers.height));
    if (tiers.exifDate) form.append('exifDate', String(tiers.exifDate));
    if (tiers.thumb) form.append('thumb', tiers.thumb, 'thumb');
    if (tiers.med) form.append('med', tiers.med, 'med');
    const res = await fetch('/api/admin/files/thumbnail', {
      method: 'POST', body: form,
    });
    if (!res.ok) return null;
    return await res.json().catch(() => null);
  } catch (e) {
    return null;
  }
}

// Batch duplicate precheck shared by admin + front upload queues.
// Returns Map key -> existingSize. Failures resolve empty: the
// upload endpoints still refuse overwrites server-side.
export async function checkExistingKeys(keys) {
  const out = new Map();
  const uniq = [...new Set(keys || [])];
  for (let i = 0; i < uniq.length; i += 500) {
    try {
      const res = await fetch('/api/admin/files/check-exists', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ keys: uniq.slice(i, i + 500) }),
      });
      if (!res.ok) continue;
      const data = await res.json().catch(() => ({}));
      for (const [k, v] of Object.entries(data.existing || {})) {
        out.set(k, v);
      }
    } catch (e) { /* server gate remains */ }
  }
  return out;
}

// Expands dropped items (files + folders via webkitGetAsEntry) into
// [{ file, relPath }] preserving folder structure. Falls back to the
// flat FileList when entries are unavailable.
export async function filesFromDataTransfer(dt) {
  const items = dt && dt.items ? Array.from(dt.items) : [];
  const entries = items
    .map((it) => (it.webkitGetAsEntry ? it.webkitGetAsEntry() : null))
    .filter(Boolean);
  if (!entries.length) {
    return Array.from((dt && dt.files) || [])
      .map((file) => ({ file, relPath: file.name }));
  }
  const out = [];
  const walk = async (entry, prefix) => {
    if (entry.isFile) {
      const file = await new Promise((resolve) =>
        entry.file(resolve, () => resolve(null)));
      if (file) out.push({ file, relPath: prefix + file.name });
    } else if (entry.isDirectory) {
      const reader = entry.createReader();
      for (;;) {
        const batch = await new Promise((resolve) =>
          reader.readEntries(resolve, () => resolve([])));
        if (!batch.length) break;
        for (const child of batch) {
          await walk(child, prefix + entry.name + '/');
        }
      }
    }
  };
  for (const entry of entries) await walk(entry, '');
  return out;
}
