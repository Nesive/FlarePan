// Precompiled from assets/App.vue by tools/build-frontend.mjs. Do not edit.

import {
  beginClipboardCopy,
  blobDigest,
  copyTextToClipboard,
  downloadUrl,
  showPanToast,
  showPanToastPending,
  generateThumbnail,
  multipartUpload,
  SIZE_LIMIT,
} from '/assets/main.mjs?v=20261218-07';
import { defineAsyncComponent } from 'vue';
import Dialog from './Dialog.mjs';
import MimeIcon from './MimeIcon.mjs';
import Footer from './Footer.mjs';
// 预览器与播放器懒加载：首屏只下 App 本体，点开文件/播放时才拉
// 对应组件（预编译后是独立 .mjs，见 tools/build-frontend.mjs）。
const AudioPlayer = defineAsyncComponent(() => import('./AudioPlayer.mjs'));
const PdfPreview = defineAsyncComponent(() => import('./PdfPreview.mjs'));
const VideoPlayer = defineAsyncComponent(() => import('./VideoPlayer.mjs'));
const TextPreview = defineAsyncComponent(() => import('./TextPreview.mjs'));
const ImagePreview = defineAsyncComponent(() => import('./ImagePreview.mjs'));
const InfoPreview = defineAsyncComponent(() => import('./InfoPreview.mjs'));
import {
  DAV_MAX_UPLOAD_MB,
  clearActiveRef,
  connectionErrorText,
  davDelete,
  davErrorText,
  davFetch,
  davMkcol,
  davMove,
  davPut,
  davUploadXhr,
  flarepanQrPayload,
  loadActiveRef,
  loadMounts,
  mediaProxyUrl,
  normalizeMount,
  parseDavQr,
  parsePropfind,
  parsePropfindOne,
  plainUrlQrPayload,
  qrParseErrorText,
  saveActiveRef,
  saveMounts,
  testMountConnection,
} from '/assets/dav-mounts.mjs?v=20261218-07';
import {
  buildAuthUrl,
  clearAccessToken,
  clearDriveActiveRef,
  clearOAuthPending,
  driveExportMime,
  driveFileUrl,
  driveMediaUrl,
  exchangeCode,
  fetchDriveAbout,
  fetchDriveFiles as fetchDriveList,
  generateCodeChallenge,
  generateCodeVerifier,
  generateState,
  getAccessToken,
  getMountProviders,
  loadDriveActiveRef,
  loadDriveMounts,
  loadOAuthPending,
  normalizeDriveMount,
  revokeDriveToken,
  saveDriveActiveRef,
  saveDriveMounts,
  saveOAuthPending,
  setAccessToken,
} from '/assets/drive-mounts.mjs?v=20261218-07';

// 路径归一：去掉尾部多余斜杠。短链目标曾多带一个 "/"（见 shorten 归一化），
// 浏览器据此请求的列表地址以 "//" 结尾，Pages 路由不到函数而回静态 404，
// 前端便显示“加载失败”。根目录（"" 或全斜杠）归一为空串。
function normalizeCwd(p) {
  return (p || '').replace(/\/+$/, '');
}

// 文件夹缓存有效期：60 秒内 revisits 零请求、瞬时渲染；过期命中先
// 渲染旧数据、后台静默刷新（App 内没有任何写列表的操作，缓存不会
// 被本站写脏；后台页上传后由后台页自己刷新，前台 60 秒后自然更新）。
const FOLDER_CACHE_TTL_MS = 60 * 1000;

// 应用内下拉刷新：列表到顶下拉超过该距离松开即重载当前文件夹。
// 指示器高度上限（手指位移按 0.5 折算后封顶）。
const PTR_PULL_THRESHOLD = 60;
const PTR_MAX_PULL = 80;

// 版本戳：与 assets/version.json、index/admin.html __PAN_VERSION
// 同步 bump；不一致时前台挂载即循环 reload（2026-11-04 教训）。
const APP_VERSION = '20261218-07';

// 后台组件懒加载：前台访客不下载 Admin（预编译 .mjs + admin.css
// 只在 /admin 入口加载），进后台才拉取。
const AdminView = defineAsyncComponent(() => import('./Admin.mjs'));

const __sfc__ = {
  data: () => {
    // WebDAV 挂载恢复：localStorage 里的挂载列表 + sessionStorage 里
    // 的当前挂载（刷新后仍留在挂载内；挂载已被删时回我的网盘）。
    const davMounts = loadMounts();
    let activeMountId = '';
    let initialCwd = normalizeCwd(
      new URL(window.location).searchParams.get('p') || ''
    );
    try {
      const ref = loadActiveRef();
      if (ref && davMounts.some((m) => m.id === ref.mountId)) {
        activeMountId = ref.mountId;
        initialCwd = normalizeCwd(ref.cwd || '');
      }
    } catch (e) {}
    // Google Drive 挂载恢复：localStorage 里的挂载列表 + sessionStorage
    // 里的当前 Drive 位置（刷新后仍留在 Drive 内；挂载已被删时回我的网盘）。
    const driveMounts = loadDriveMounts();
    let activeDriveMountId = '';
    let driveFolderId = 'root';
    let driveCrumbs = [];
    try {
      const dref = loadDriveActiveRef();
      if (dref && driveMounts.some((m) => m.id === dref.mountId)) {
        activeDriveMountId = dref.mountId;
        driveFolderId = dref.folderId || 'root';
        driveCrumbs = Array.isArray(dref.crumbs) ? dref.crumbs : [];
      }
    } catch (e) {}
    return {
    cwd: initialCwd,
    files: [],
    folders: [],
    focusedItem: null,
    // 排序（IA：列表头即排序控件，每位置各自记忆，见 loadPlaceSort）。
    // sortKey: 'name' | 'size' | 'date'；sortDir: 'asc' | 'desc'。
    sortKey: 'name',
    sortDir: 'asc',
    search: '',
    showContextMenu: false,
    copiedItem: null,
    // 应用内下拉刷新状态：ptrTracking 只在 touchstart 时列表已到顶才
    // 建立；ptrHeight 是指示器当前高度（px），ptrState 为
    // 'idle' | 'pulling' | 'refreshing'。
    ptrTracking: false,
    ptrStartY: 0,
    ptrHeight: 0,
    ptrState: 'idle',
    // 文件夹缓存：cwd → { files, folders, at }（见 FOLDER_CACHE_TTL_MS）。
    // 命中直接渲染、零请求；过期命中先渲染旧数据、后台静默刷新。
    // 分享模式不用缓存（授权可能过期，始终请求）。
    folderCache: {},
    // 请求序号 guard：快速连点文件夹时，旧请求后到直接丢弃，不覆盖
    // 新文件夹内容。后台静默刷新同样占一个序号。
    fetchSeq: 0,
    // 导航加载态：有旧列表时保留旧列表、只在顶部显示细加载条；
    // 首次加载（无旧内容）才显示“加载中...”（loading）。
    navLoading: false,
    // 首次挂载的 immediate watcher 不回顶（页面本来就在顶部）。
    // 注意：data 里以下划线开头的键不会被代理到实例上，所以不用 _ 前缀。
    cwdFirstRun: true,
    // 复制反馈走 main.mjs 共享 toast；这里只留手动复制兜底框状态。
    // 自定义状态提示（替代原生 title）：桌面悬停、手机长按 600ms 显示，
    // 内容就是 mountTooltip 的两行文案（标题“显示名 · 状态”+ 说明行）。
    // 原生 title 手机长按不触发，所以另做这一套。
    mountTip: { show: false, title: '', detail: '', dotClass: '', left: 0, top: 0 },
    mountTipTimer: null,
    mountTipLongPress: false,
    showManualCopy: false,
    manualCopyTitle: '',
    manualCopyText: '',
    loadError: '',
    // 分享模式：/s/<slug> 或 ?s=<slug> 进入；未验码前不拉任何文件列表。
    shareSlug: (() => {
      const m = window.location.pathname.match(/^\/s\/([^/]+)$/);
      if (m) return m[1];
      return new URL(window.location).searchParams.get('s') || '';
    })(),
    shareState: '',
    shareCode: '',
    shareError: '',
    shareBusy: false,
    shareRoot: '',
    // 前端版本戳：每次部署同步 bump（见 assets/version.json）。
    // 手机浏览器常把标签页留存数日不刷新，旧代码会让视频继续走新标签页；
    // 已加载的旧页在切回可见时发现版本不一致就自动重载，之后不再有旧代码。
    appVersion: APP_VERSION,
    // 播放器挂在 App 根节点，文件夹切换、前进后退、PDF 浮层都不卸载它。
    playerQueue: [],
    playerStartIndex: 0,
    pendingAudio: null,
    showAudioPrompt: false,
    // 站内管理员登录弹窗：权限不够时替代浏览器原生 Basic Auth 框。
    // loginPending：登录成功后继续的操作；loginNext：直接打开受保护
    // 文件被带回站内时的回跳地址（二者有其一，loginNext 优先）。
    showLogin: false,
    loginUser: '',
    loginPass: '',
    loginError: '',
    loginBusy: false,
    loginPending: null,
    loginNext: '',
    // 站内视频播放：默认居中大窗，可切右下角小窗；不压历史，不碰音频条以外的状态。
    videoUrl: '',
    videoName: '',
    // 短链总开关：公开配置 /api/site-config 的 shortlink_enabled 决定；
    // 取不到时默认开启（与旧行为一致），开关关闭时全部短链入口隐藏。
    siteShortlinkEnabled: true,
    // Theme skin: server site-config wins; localStorage only paints
    // the first paint before the fetch returns.
    skin: (() => {
      try {
        const cached = localStorage.getItem('pan-skin');
        return cached === 'starship' || cached === 'original'
            ? cached : 'original';
      } catch (e) {
        return 'original';
      }
    })(),
    // 背景图响应式两档（原图 2560px/390KB，桌面 1600/117KB、手机
    // 900/44KB）；URL 与 index.html 预加载完全一致，避免重复下载。
    backgroundImageUrl: (typeof window !== 'undefined'
        && window.innerWidth <= 768)
      ? '/assets/bg-light-900.webp?v=20261218-07'
      : '/assets/bg-light-1600.webp?v=20261218-07',
    // 转码用源文件 key（VideoPlayer 播错时凭它请求 /transcode/）。
    videoKey: '',
    // 站内 PDF 预览：浮层，不走新标签页，不碰播放器。
    // 渲染分窄屏/桌面两路：窄屏用 pdf.js 画布（贴合页宽由我们自己算，
    // 手机浏览器内嵌查看器在 iframe 里不保证贴合，见 PdfPreview），
    // 桌面用浏览器自带查看器。
    pdfUrl: '',
    pdfName: '',
    pdfRenderer: 'iframe',
    // 站内文本 / Markdown 查看器（见 TextPreview）。
    textUrl: '',
    textName: '',
    textIsMarkdown: false,
    textSize: 0,
    // 站内图片灯箱：同一文件夹的图片可切换。
    imageList: [],
    imageIndex: 0,
    // 兜底卡片：无专属查看器的格式点开落到这里，站内给下载。
    infoFile: null,
    // ---- WebDAV 挂载（v1 只读）----
    // 配置只存 localStorage（davMounts）；当前挂载只存 sessionStorage。
    davMounts,
    activeMountId,
    // 不记住密码的挂载：本次会话内输入的密码只放内存，不落盘。
    mountSessionPasswords: {},
    mountStatus: '', // '' | 'ok' | 'fail'：当前挂载的连接状态（状态芯片用）
    mountLoadError: '', // '' | 'auth' | 'failed'：挂载列表加载失败原因
    // 挂载管理抽屉。
    showMountManager: false,
    mountTestResults: {},
    mountDeleteArmed: '',
    // 添加 / 编辑挂载。
    showAddMount: false,
    editingMountId: '',
    addTab: 'scan',
    addName: '',
    addUrl: '',
    addUser: '',
    addPass: '',
    addShowPass: false,
    addRemember: true,
    addMode: 'proxy',
    addBusy: false,
    addError: '',
    addTestResult: '',
    // 扫码。
    scanState: '', // '' | 'scanning' | 'parsed' | 'error'
    scanError: '',
    scanPaste: '',
    parsedMount: null,
    parsedSource: '',
    // 未记密码的挂载：进入时弹密码框。
    showMountPassword: false,
    mountPasswordTarget: null,
    mountPasswordInput: '',
    mountPasswordError: '',
    // 分享二维码。
    showShareQr: false,
    shareQrMount: null,
    shareQrKind: 'json',
    shareQrCleared: {},
    shareQrText: '',
    shareQrError: '',
    // ---- WebDAV 挂载二阶段（上传 / 新建 / 重命名 / 删除 / 文本编辑）----
    // 上传队列：每项 { id, name, file, relPath, status, loaded, total,
    //   error, controller }；status: queued|uploading|done|failed|cancelled。
    // 一次只传一个（顺序），整批结束才刷新一次列表。
    mountUploads: [],
    uploadQueueRunning: false,
    // 同名冲突的批量选择：'' | 'overwrite' | 'rename' | 'cancel'。
    uploadBatchChoice: '',
    // 待用户决定的同名冲突：{ item, applyToAll } + 挂起的 resolve。
    uploadConflict: null,
    uploadConflictResolve: null,
    // 拖拽悬停：计数（进出子元素会反复触发，用计数防闪烁）。
    dragDepth: 0,
    dragOver: false,
    dragFileCount: 0,
    // 新建文件夹 / 重命名 / 删除三个 Dialog。
    showMkdirDialog: false,
    mkdirName: '',
    mkdirError: '',
    mkdirBusy: false,
    showRenameDialog: false,
    renameTarget: null, // 文件对象或文件夹路径串
    renameName: '',
    renameError: '',
    renameBusy: false,
    showDeleteDialog: false,
    deleteTarget: null,
    deleteText: '',
    deleteBusy: false,
    // 挂载内新建菜单（列表头右端玻璃「＋ 新建」钮的下拉菜单）。
    showCreateMenu: false,
    // 文本编辑基线：打开文本文件时记下的 ETag / 大小 / 修改时间，
    // 保存时先 PROPFIND 比对，变了就弹冲突框（默认以服务器为准）。
    textKey: 0,
    textSaving: false,
    textEditFile: null,
    textEditEtag: '',
    textEditSize: 0,
    textEditUploaded: '',
    // 待用户决定的文本冲突：{ detail, overwriteLabel, discardLabel,
    //   pendingText } + 挂起的 resolve。
    textConflict: null,
    textConflictResolve: null,
    // ---- Google Drive 挂载（v1 只读）----
    // 配置只存 localStorage（driveMounts）；access_token 只放内存
    // （drive-mounts.mjs 的 tokenStore + 下面的 driveAccessToken 字段，
    // 页面刷新即丢）；当前 Drive 位置只存 sessionStorage。
    driveMounts,
    activeDriveMountId,
    driveFolderId,
    driveCrumbs,
    // 当前 Drive 挂载的 access_token（内存，供媒体元素 ?t= 用；
    // openFile 里先确保新鲜再打开，过期由 driveFetch 静默刷新）。
    driveAccessToken: '',
    driveNextPageToken: '',
    driveLoadMoreBusy: false,
    driveTestResults: {},
    driveDeleteArmed: '',
    // 添加 Google Drive（第三个 Tab）：显示名。Client ID 与重定向 URI
    // 由服务端配置（管理后台「挂载」页），前端不再让用户填。
    addDriveName: '',
    addDriveBusy: false,
    addDriveError: '',
    // 管理员已配置且已启用的挂载提供商（GET /api/mounts/providers，
    // 公开值，不含 Secret）；Drive 页签只在含 google-drive 时出现。
    mountProviders: [],
    mountProvidersLoaded: false,
    mountProvidersBusy: false,
    // 重新授权中的 Drive 挂载（重新授权 = 走一遍 §4.2，拿新 token）。
    driveReauthMount: null,
    driveReauthBusy: false,
    };
  },

  computed: {
    // 下拉刷新指示器文案：刷新中固定，拉过阈值提示松开，否则提示下拉。
    ptrLabel() {
      if (this.ptrState === 'refreshing') return '正在刷新…';
      return this.ptrHeight >= PTR_PULL_THRESHOLD ? '松开刷新' : '下拉刷新';
    },

    isAdminPage() {
      const p = window.location.pathname;
      return p === '/admin' || p.startsWith('/admin/');
    },

    isStarship() {
      return this.skin === 'starship';
    },

    shareMode() {
      return !!this.shareSlug;
    },

    // 当前挂载（null = 我的网盘）。
    activeMount() {
      if (!this.activeMountId) return null;
      return this.davMounts.find((m) => m.id === this.activeMountId) || null;
    },

    activeMountName() {
      return this.activeMount ? this.activeMount.name : '';
    },

    // 当前 Drive 挂载（null = 不在 Drive 内）。与 activeMount 平行，
    // 同一时刻最多一个有值（switchLocation 保证互斥）。
    activeDriveMount() {
      if (!this.activeDriveMountId) return null;
      return this.driveMounts.find((m) => m.id === this.activeDriveMountId) || null;
    },

    activeDriveMountName() {
      return this.activeDriveMount ? this.activeDriveMount.name : '';
    },

    // 当前位置（DAV / Drive / 本地）——位置栏标签与状态芯片用。
    activeLocationMount() {
      return this.activeMount || this.activeDriveMount;
    },

    activeLocationName() {
      return this.activeLocationMount ? this.activeLocationMount.name : '';
    },

    // 扫码解析来源文案。
    parsedSourceText() {
      const map = {
        owlfiles: '猫头鹰文件二维码',
        flarepan: 'FlarePan 二维码',
        url: '通用 URL 二维码',
        dav: '通用 URL 二维码',
      };
      return map[this.parsedSource] || '二维码';
    },

    // 空态文案（IA）：无挂载、无文件时给一句有用的提示，而不是
    // 干巴巴的“没有文件”；在挂载内或有挂载时只说文件夹是空的。
    emptyStateText() {
      if (this.search) return '没有找到匹配的文件';
      if (!this.davMounts.length && !this.driveMounts.length
          && !this.activeLocationMount && !this.cwd) {
        return '这里是空的，点上方 ＋ 添加一个挂载';
      }
      return '这个文件夹是空的';
    },

    // 空态插画种类：search = 放大镜变体，nomount = 空文件夹 +
    // 小加号徽标（提示去添加挂载），folder = 空文件夹。
    // 插画主体共用（敞开的文件夹 + 漂浮的星点 + 虚线轨道）。
    emptyStateSub() {
      if (this.search) return '换个关键词试试，或清空搜索查看全部文件';
      if (!this.davMounts.length && !this.driveMounts.length
          && !this.activeLocationMount && !this.cwd) {
        return '添加挂载后，这里会显示你的文件';
      }
      return '把文件拖到这里，或点上方 ＋ 上传';
    },

    emptyStateKind() {
      if (this.search) return 'search';
      if (!this.davMounts.length && !this.driveMounts.length
          && !this.activeLocationMount && !this.cwd) return 'nomount';
      return 'folder';
    },

    // 状态芯片：只显示位置名，不再写“已连接/连接失败”文字（IA 决定：
    // 悬停提示已经给了状态，文字是重复的；状态只看标签上的点）。
    shipLabel() {
      if (this.activeLocationMount) {
        return this.activeLocationMount.name;
      }
      return '舰体在线';
    },

    shipDotClass() {
      if (!this.activeLocationMount) return '';
      return this.mountStatus === 'fail' ? 'dot-bad' : 'dot-ok';
    },

    // 舰体芯片的悬停提示（当前挂载的状态说明；本地时无）。
    shipTooltip() {
      if (!this.activeLocationMount) return '';
      return this.mountTooltip(this.activeLocationMount);
    },

    filteredFiles() {
      // 文件夹标记（"_$folder$"）是存储层内部对象，绝不是用户
      // 文件：服务端各列表已过滤，这里再兜底一道，防服务端回归
      // 或缓存的旧响应把它当文件行渲染出来。
      // Drive 文件的 key 是文件 id（不是路径），显示名走 file.name。
      let files = this.files.filter((file) => {
        const name = file.name || (file.key || '').split('/').pop() || '';
        return !name.includes('_$folder$') && !(file.key || '').split('/').includes('_$folder$');
      });
      if (this.search) {
        files = files.filter((file) => {
          const name = file.name || (file.key || '').split('/').pop() || '';
          return name.includes(this.search);
        });
      }
      return files;
    },

    filteredFolders() {
      // Drive 文件夹是 { id, name } 对象（没有路径字符串），
      // WebDAV / 本地文件夹是路径字符串：两边各走各的判定。
      const nameOf = (folder) =>
        folder && typeof folder === 'object' ? folder.name || '' : String(folder || '');
      // 显示名：Drive 取 name，WebDAV / 本地取路径末段。
      const displayNameOf = (folder) => {
        if (folder && typeof folder === 'object') return folder.name || '';
        const s = String(folder || '').replace(/\/+$/, '');
        return s.split('/').pop() || s;
      };
      let folders = this.folders.filter((folder) => {
        const name = nameOf(folder);
        if (name.includes('_$folder$')) return false;
        if (typeof folder === 'string' && folder.split('/').includes('_$folder$')) return false;
        return true;
      });
      if (this.search) {
        folders = folders.filter((folder) => nameOf(folder).includes(this.search));
      }
      // 文件夹按显示名自然排序（数字按数值比：第2课 < 第10课）；
      // 服务端返回是字典序，带数字的文件夹不排会 10 跑到 2 前面。
      // “返回上级目录”行不在 folders 里，不受影响。
      folders.sort((a, b) =>
        this.naturalCompare(displayNameOf(a), displayNameOf(b)));
      return folders;
    },

    // 星图路径：由 cwd 生成；分享模式以 shareRoot 为根，绝不越出授权前缀。
    // Drive 挂载不用 cwd，改用 driveCrumbs 栈（[{ id, name }]，根级为挂载名）。
    crumbs() {
      if (this.activeDriveMount) {
        const out = [{
          label: this.activeDriveMount.name,
          path: '',
          driveId: 'root',
          driveIndex: -1,
        }];
        this.driveCrumbs.forEach((c, i) => {
          out.push({ label: c.name, path: '', driveId: c.id, driveIndex: i });
        });
        return out;
      }
      const norm = (p) => (p || '').replace(/\/+$/, '');
      const base = this.shareMode ? (this.shareRoot || '') : '';
      const rel = norm(this.cwd).slice(norm(base).length).replace(/^\/+/, '');
      const segs = rel ? rel.split('/') : [];
      const out = [{
        label: this.activeMount ? this.activeMount.name : '⌖ 根星域',
        path: base,
      }];
      let acc = base;
      segs.forEach((s) => {
        acc = acc ? acc + s + '/' : s + '/';
        out.push({ label: s, path: acc });
      });
      return out;
    },

    // 右键菜单标题：文件用显示名（Drive 文件的 key 是 id，不是路径），
    // 文件夹用路径 basename 或 Drive 文件夹名。
    focusedItemName() {
      const item = this.focusedItem;
      if (!item) return '';
      if (typeof item === 'string') return item.match(/.*?([^/]*)\/?$/)[1] || item;
      if (item.name) return item.name;
      if (item.key) return (item.key || '').split('/').pop() || item.key;
      return '';
    },

    // Drive 断连文案（DESIGN.md §8.2 分层）。
    driveLoadErrorText() {
      if (this.mountLoadError === 'auth') return '授权已失效：请点“重新授权”重新登录 Google';
      if (this.mountLoadError === 'rate') return '请求太频繁，稍后重试';
      if (this.mountLoadError === 'forbidden') return 'Google 拒绝了访问：请确认 Drive API 已启用、账号有权限';
      return '无法连接 Google，请检查网络';
    },

    // 管理员配置的 Google Drive 提供商（未配置时为 null，Drive 页签隐藏）。
    driveProvider() {
      return (this.mountProviders || []).find((p) => p && p.id === 'google-drive') || null;
    },

    // 文本编辑按钮的出现条件（挂载内 + 文本文件 + ≤500KB；全文是否
    // 加载成功由 TextPreview 内部再判断——超过 500KB 拉到的不是全文，
    // 编辑会丢内容，宁可不给编）。
    textEditable() {
      return !!(
        this.activeMount &&
        !this.shareMode &&
        this.textEditFile &&
        this.isTextFile(this.textEditFile) &&
        (this.textEditFile.size || 0) <= 500 * 1024
      );
    },

    // 上传队列汇总文案（复用 Admin.vue 的批量进度形态）。
    mountUploadSummary() {
      const total = this.mountUploads.length;
      const done = this.mountUploads.filter((u) => u.status === 'done').length;
      const failed = this.mountUploads.filter((u) => u.status === 'failed').length;
      const active = this.mountUploads.find((u) => u.status === 'uploading');
      const loaded = this.mountUploads.reduce((s, u) => s + (u.loaded || 0), 0);
      const all = this.mountUploads.reduce((s, u) => s + (u.total || 0), 0);
      const pct = all > 0 ? Math.round((loaded / all) * 100) : 0;
      let s = '正在上传 ' + done + '/' + total + ' · ' + pct + '% · ' +
        this.formatSize(loaded) + '/' + this.formatSize(all);
      if (failed) s += ' · ' + failed + ' 个失败';
      if (active) s += ' · ' + active.name;
      return s;
    },
  },

  methods: {
    // 一键换装：dataset + localStorage + favicon 一次写完，当前页立即
    // 生效、不刷新。优先走 <head> 里的共享助手，未加载时本地兜底。
    applySkin(skin) {
      if (skin !== 'starship' && skin !== 'original') return;
      if (window.__panSkin) {
        window.__panSkin.applySkin(skin);
        return;
      }
      document.documentElement.dataset.skin = skin;
      try { localStorage.setItem('pan-skin', skin); }
      catch (e) {}
      const links = document.querySelectorAll('link[rel="icon"]');
      links.forEach((l) => l.parentNode && l.parentNode.removeChild(l));
      const link = document.createElement('link');
      link.rel = 'icon';
      link.type = 'image/png';
      link.href = skin === 'starship'
          ? '/assets/planet-favicon.png?v=2' : '/favicon.ico';
      document.head.appendChild(link);
    },

    // 复制成功后的行内 ✓ 标记：2 秒后清除（与 toast 互补）。
    markCopied(itemKey) {
      if (!itemKey) return;
      this.copiedItem = itemKey;
      setTimeout(() => {
        if (this.copiedItem === itemKey) this.copiedItem = null;
      }, 2000);
    },

    // 底部 toast：任何复制结果都必须有可见反馈，不能静默。
    // 样式与动画在 main.mjs（双皮肤液态玻璃/星舰辉光、弹簧入场、
    // 对勾描边+星尘、安全区、reduced-motion），前台/后台/文本预览共用。
    showToast(text, variant, sub) {
      showPanToast(text, variant, sub);
    },

    // 手动复制兜底框：剪贴板两种写法都失败时用（替代 window.prompt，
    // prompt 在微信等内置浏览器里常被屏蔽、点完无反应）。
    openManualCopy(title, text) {
      this.manualCopyTitle = title;
      this.manualCopyText = text;
      this.showManualCopy = true;
      this.$nextTick(() => {
        const el = this.$refs.manualCopyInput;
        if (el) {
          el.focus();
          el.select();
          try {
            el.setSelectionRange(0, text.length);
          } catch (e) {}
        }
      });
    },

    closeManualCopy() {
      this.showManualCopy = false;
      this.manualCopyTitle = '';
      this.manualCopyText = '';
    },

    // 复制链接（菜单唯一入口）：短链优先，长链兜底。
    // 手势保活：点击同步阶段就 beginClipboardCopy() 启动剪贴板写入
    // （ClipboardItem + Promise<Blob>），短链请求在途期间手势不失效，
    // iOS Safari/内置浏览器不再因 await 后写剪贴板被拒而静默失败。
    // 点下立刻出 pending 提示，成功后同一提示变形为成功态；短链降级/
    // 接口失败回落长链并以 warning 说清复制的是长链；401 干净取消
    // 剪贴板写入（不写错误内容）并弹登录框，登录后重试本次复制。
    async copyLink(link, itemKey) {
      this.showContextMenu = false;
      const key = itemKey || (typeof this.focusedItem === 'string'
        ? 'folder:' + this.focusedItem
        : (this.focusedItem && this.focusedItem.key
          ? 'file:' + this.focusedItem.key : null));
      const longUrl = new URL(link, window.location.origin).toString();
      if (!this.siteShortlinkEnabled) {
        const ok = await copyTextToClipboard(longUrl);
        if (ok) {
          this.markCopied(key);
          this.showToast('长链已复制', 'success', '粘贴即可分享');
        } else {
          this.showToast('自动复制没成功', 'error', '请手动复制下面的地址');
          this.openManualCopy('链接地址（请手动复制）：', longUrl);
        }
        return;
      }
      const gesture = beginClipboardCopy();
      const toast = showPanToastPending('正在生成短链…', '马上就好');
      let data = null;
      try {
        const res = await fetch('/api/shorten', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ target: link }),
        });
        data = await res.json().catch(() => ({}));
        if (res.status === 401) {
          gesture.cancel();
          toast.dismiss();
          this.openLoginModal(() => this.copyLink(link, itemKey));
          return;
        }
        if (!(res.ok && data.shortLink)) data = null;
      } catch (e) {
        data = null;
      }
      if (data) {
        const ok = await gesture.complete(data.shortLink);
        if (ok) {
          this.markCopied(key);
          if (data.degraded) {
            toast.warning(
              data.warning || '短链服务暂不可用，已复制长链', '粘贴即可分享');
          } else {
            toast.success('短链已复制', '粘贴即可分享');
          }
        } else {
          toast.error('自动复制没成功', '请手动复制下面的地址');
          this.openManualCopy(data.degraded
            ? '长链地址（短链服务暂不可用，请手动复制）：'
            : '短链地址（请手动复制）：', data.shortLink);
        }
        return;
      }
      // 短链接口失败/无短链：仍用手势锚定的写入回落长链。
      const ok = await gesture.complete(longUrl);
      if (ok) {
        this.markCopied(key);
        toast.warning('短链生成失败，已复制长链', '粘贴即可分享');
      } else {
        toast.error('自动复制没成功', '请手动复制下面的地址');
        this.openManualCopy('链接地址（请手动复制）：', longUrl);
      }
    },

    // 站内管理员登录：替代浏览器原生 Basic Auth 框。pending 是登录
    // 成功后继续的回调；直接打开受保护文件被带回站内时（?login=1）
    // 用 loginNext 回跳原文件，优先于 pending。
    openLoginModal(pending) {
      this.loginPending = typeof pending === 'function' ? pending : null;
      this.loginError = '';
      this.showLogin = true;
      this.$nextTick(() => {
        const el = this.$refs.loginUserInput;
        if (el) el.focus();
      });
    },

    onLoginDialogToggle(v) {
      if (!v) this.closeLogin();
      else this.showLogin = true;
    },

    closeLogin() {
      this.showLogin = false;
      this.loginPending = null;
      this.loginNext = '';
      this.loginError = '';
      this.loginBusy = false;
      // 登录跳转参数只用一次：取消后从地址栏去掉，刷新不再自动弹框。
      const url = new URL(window.location);
      if (url.searchParams.has('login')) {
        url.searchParams.delete('login');
        url.searchParams.delete('next');
        window.history.replaceState(null, '', url.toString());
      }
    },

    async submitLogin() {
      if (this.loginBusy) return;
      if (!this.loginUser || !this.loginPass) {
        this.loginError = '请输入账号和密码';
        return;
      }
      this.loginBusy = true;
      this.loginError = '';
      try {
        const res = await fetch('/api/auth/login', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            username: this.loginUser,
            password: this.loginPass,
          }),
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) {
          // 服务端原话（如“账号或密码错误”），可重试。
          this.loginError = (data && data.error) || '登录失败，请重试';
          return;
        }
        this.loginPass = '';
        const pending = this.loginPending;
        const next = this.loginNext;
        this.closeLogin();
        if (next) {
          window.location.href = next;
          return;
        }
        if (pending) pending();
      } catch (e) {
        this.loginError = '登录失败，请重试';
      } finally {
        this.loginBusy = false;
      }
    },

    // 打开预览 / 下载前预检：HEAD /raw/<key>，401 才弹登录框；其他
    // 状态按原流程继续（403 等由预览组件自己报错，与今天一致）。
    async precheckRaw(key) {
      try {
        const url = '/raw/' + key.split('/').map(encodeURIComponent).join('/');
        const res = await fetch(url, { method: 'HEAD' });
        return res.status;
      } catch (e) {
        return 0;
      }
    },

    async downloadFile(item) {
      // 右键菜单下载：先预检，401 弹登录框、登录成功后继续下载；
      // 已登录或公开文件直接触发浏览器下载（保留 download 行为，
      // 不加 target="_blank"：iOS 会忽略 download 并新标签页打开）。
      this.showContextMenu = false;
      const key = item && typeof item === 'object' ? item.key : null;
      if (!key) return;
      // Drive 内文件走 drive-proxy 下载（?t=accessToken；原生文档
      // 按导出格式下载，表单等无导出格式的无法下载）。
      if (this.activeDriveMount) {
        await this.downloadDriveFile(item);
        return;
      }
      // 挂载内文件走代理下载。
      if (this.activeMount) {
        await this.downloadMountFile(item);
        return;
      }
      const st = await this.precheckRaw(key);
      if (st === 401) {
        this.openLoginModal(() => this.downloadFile(item));
        return;
      }
      const a = document.createElement('a');
      a.href = downloadUrl('/raw/' + key.split('/').map(encodeURIComponent).join('/'));
      a.download = '';
      document.body.appendChild(a);
      a.click();
      a.remove();
    },



    // 分享：先问公开信息接口（只回 valid/expired，不泄露前缀），
    // 有效才显示输码框；验码通过后服务端 Set-Cookie 授权，之后
    // 的列表与下载都凭该 Cookie。已验过码的浏览器在会话期内
    // 可直接用 sessionStorage 里的前缀续访，Cookie 失效时自动
    // 回落到输码框（服务端仍是最终判定）。
    async shareLoad() {
      if (!this.shareMode) return;
      this.shareState = 'loading';
      this.shareError = '';
      const saved = sessionStorage.getItem('share:' + this.shareSlug);
      if (saved && document.cookie.includes('fd_share_grant=')) {
        this.shareRoot = saved;
        this.shareState = 'ready';
        if (this.cwd !== saved) this.cwd = saved;
        else this.fetchFiles();
        return;
      }
      try {
        const res = await fetch(`/api/share/${encodeURIComponent(this.shareSlug)}`);
        const data = await res.json().catch(() => ({}));
        if (!res.ok || !data.valid) {
          this.shareState = data.expired ? 'expired' : 'invalid';
          return;
        }
        this.shareState = 'code';
        // 带码链接：URL 带 ?code= 时用同一 verify 接口自动提交一次；
        // 成功按正常流程进 ready，失败落回输码框并显示错误，绝不循环重试。
        // ?code= 保留在地址栏（这就是该链接的用途）。已验过码的浏览器
        // 走上面的 sessionStorage 快捷路径，不会重复提交。
        const urlCode = new URL(window.location).searchParams.get('code');
        if (urlCode) {
          this.shareCode = urlCode;
          await this.submitShareCode();
        }
      } catch (e) {
        this.shareState = 'invalid';
      }
    },

    async submitShareCode() {
      if (!this.shareCode) {
        this.shareError = '请输入提取码';
        return;
      }
      if (this.shareBusy) return;
      this.shareBusy = true;
      this.shareError = '';
      try {
        const res = await fetch('/api/share/verify', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ slug: this.shareSlug, code: this.shareCode }),
        });
        const data = await res.json().catch(() => ({}));
        if (res.status === 401) {
          this.shareError = '提取码不正确';
          return;
        }
        if (res.status === 403) {
          this.shareError = '该分享已被锁定，请 15 分钟后再试';
          return;
        }
        if (res.status === 404) {
          this.shareState = 'invalid';
          return;
        }
        if (res.status === 429) {
          this.shareError = '请求过于频繁，请稍后再试';
          return;
        }
        if (!res.ok || !data.prefix) {
          this.shareError = '验证失败，请重试';
          return;
        }
        this.shareRoot = data.prefix;
        sessionStorage.setItem('share:' + this.shareSlug, data.prefix);
        this.shareCode = '';
        this.shareState = 'ready';
        if (this.cwd !== data.prefix) this.cwd = data.prefix;
        else this.fetchFiles();
      } catch (e) {
        this.shareError = '验证失败，请重试';
      } finally {
        this.shareBusy = false;
      }
    },

    // 列表切换淡入：class 去掉 → 强制 reflow → 加回，动画重播一次。
    // 只在文件夹导航渲染后调用（搜索/排序不走 fetchFiles，不误触发）。
    animateList() {
      this.$nextTick(() => {
        const el = this.$refs.listWrap;
        if (!el) return;
        el.classList.remove('list-in');
        void el.offsetWidth;
        el.classList.add('list-in');
      });
    },

    fetchFiles() {
      if (this.isAdminPage) return;
      // 分享模式未验码前绝不拉列表（首屏 immediate watcher 也一样）。
      if (this.shareMode && this.shareState !== 'ready') return;
      // 挂载内走 PROPFIND 分支，不走本地 /api/children 与 folderCache。
      if (this.activeMount) {
        this.fetchMountFiles();
        return;
      }
      // Drive 挂载内走 files.list 分支（§10.2 第 4 点），同样不走本地。
      if (this.activeDriveMount) {
        this.fetchDriveFiles(false);
        return;
      }
      const cwd = normalizeCwd(this.cwd);
      // 命中缓存：直接渲染，零请求、零闪白；过期命中先渲染旧数据、
      // 后台静默刷新（刷新到的数据仍以请求序号 guard 为准）。
      if (!this.shareMode) {
        const hit = this.folderCache[cwd];
        if (hit) {
          this.files = hit.files.slice();
          this.folders = hit.folders.slice();
          // 缓存里存的是上次的排序，切走再回来排序可能已换，重排一次。
          this.sortCurrentFiles();
          this.loading = false;
          this.loadError = '';
          this.navLoading = false;
          this.animateList();
          if (Date.now() - hit.at < FOLDER_CACHE_TTL_MS) return;
          this.refreshFolderInBackground(cwd);
          return;
        }
      }
      // 无缓存：有旧列表时保留旧列表 + 顶部细加载条，不闪白；
      // 首次加载（无旧内容）才显示“加载中...”。
      const hasOld = this.files.length > 0 || this.folders.length > 0;
      this.loading = !hasOld;
      this.navLoading = hasOld;
      this.loadError = '';
      const seq = ++this.fetchSeq;
      fetch(`/api/children/${cwd}`)
        .then(async (res) => {
          // 旧请求后到：连 401/错误态也不碰，避免污染新文件夹。
          if (seq !== this.fetchSeq) return null;
          if (res.status === 401) {
            // 分享授权失效：回输码框，不显示“无权访问”。
            if (this.shareMode) {
              this.shareState = 'code';
              this.shareRoot = '';
              sessionStorage.removeItem('share:' + this.shareSlug);
              this.loadError = '';
              this.loading = false;
              this.navLoading = false;
              return null;
            }
            this.loadError = 'forbidden';
            this.loading = false;
            this.navLoading = false;
            return null;
          }
          if (!res.ok) {
            throw new Error('http_' + res.status);
          }
          let data;
          try {
            data = await res.json();
          } catch (e) {
            throw new Error('bad_json');
          }
          return data;
        })
        .then((files) => {
          if (seq !== this.fetchSeq || !files) return;
          // 文件夹已改名：旧链接落到空列表时按别名跳到新位置。
          if (files.aliasPrefix && files.aliasPrefix !== cwd
              && !this.shareMode) {
            this.cwd = files.aliasPrefix;
            return;
          }
          this.files = files.value || [];
          this.sortCurrentFiles();
          this.folders = files.folders || [];
          if (!this.shareMode) {
            // 存一份拷贝：排序等原地操作只动当前视图，不动缓存。
            this.folderCache[cwd] = {
              files: this.files.slice(),
              folders: this.folders.slice(),
              at: Date.now(),
            };
          }
          this.loading = false;
          this.navLoading = false;
          this.animateList();
        })
        .catch(() => {
          if (seq !== this.fetchSeq) return;
          this.files = [];
          this.folders = [];
          this.loadError = 'failed';
          this.loading = false;
          this.navLoading = false;
        });
    },

    // 后台静默刷新：只更新缓存与当前仍在看的这个文件夹，不闪、不报错。
    refreshFolderInBackground(cwd) {
      const seq = ++this.fetchSeq;
      fetch(`/api/children/${cwd}`)
        .then((res) => (res.ok ? res.json() : null))
        .then((data) => {
          if (seq !== this.fetchSeq || !data) return;
          const files = (data.value || []).filter((file) =>
            !file.key.split('/').includes('_$folder$'));
          const folders = data.folders || [];
          this.folderCache[cwd] = { files, folders, at: Date.now() };
          if (normalizeCwd(this.cwd) === cwd) {
            this.files = files;
            this.folders = folders;
            this.sortCurrentFiles();
          }
        })
        .catch(() => {});
    },

    // 应用内下拉刷新（touch 驱动）：只在列表已到顶时建立追踪；下拉
    // 距离按 0.5 折算成指示器高度（封顶 PTR_MAX_PULL）。overscroll
    // 仍为 none，原生下拉刷新不会触发；下拉时 preventDefault 阻止
    // 容器本身的回弹滚动，指示器跟手。松开时拉过阈值即重载当前
    // 文件夹（删缓存强制走网络），否则指示器收回。
    onPtrTouchStart(e) {
      if (this.ptrState === 'refreshing') return;
      const el = this.$refs.mainScroll;
      if (!el || el.scrollTop > 0) {
        this.ptrTracking = false;
        return;
      }
      const t = e.touches && e.touches[0];
      if (!t) return;
      this.ptrTracking = true;
      this.ptrStartY = t.clientY;
      this.ptrHeight = 0;
    },

    onPtrTouchMove(e) {
      if (!this.ptrTracking || this.ptrState === 'refreshing') return;
      const el = this.$refs.mainScroll;
      const t = e.touches && e.touches[0];
      if (!t || !el) return;
      if (el.scrollTop > 0) {
        this.ptrTracking = false;
        this.ptrHeight = 0;
        return;
      }
      const dy = t.clientY - this.ptrStartY;
      if (dy <= 0) {
        this.ptrHeight = 0;
        return;
      }
      e.preventDefault();
      this.ptrState = 'pulling';
      this.ptrHeight = Math.min(dy * 0.5, PTR_MAX_PULL);
    },

    onPtrTouchEnd() {
      if (!this.ptrTracking) return;
      this.ptrTracking = false;
      if (this.ptrState === 'pulling' && this.ptrHeight >= PTR_PULL_THRESHOLD) {
        this.doPullRefresh();
      } else {
        this.ptrState = 'idle';
        this.ptrHeight = 0;
      }
    },

    doPullRefresh() {
      if (this.ptrState === 'refreshing') return;
      this.ptrState = 'refreshing';
      this.ptrHeight = 48;
      // 删缓存强制走网络：否则缓存新鲜时 fetchFiles 直接返回、不刷新。
      delete this.folderCache[normalizeCwd(this.cwd)];
      this.fetchFiles();
      // 加载落定（loading 与 navLoading 都收起）即收起指示器；6 秒
      // 上限兜底，请求挂住时指示器也不会一直卡着。
      const t0 = Date.now();
      const settle = () => {
        if ((!this.loading && !this.navLoading) || Date.now() - t0 > 6000) {
          this.ptrState = 'idle';
          this.ptrHeight = 0;
        } else {
          setTimeout(settle, 120);
        }
      };
      setTimeout(settle, 300);
    },

    formatSize(size) {
      const units = ['B', 'KB', 'MB', 'GB', 'TB'];
      let i = 0;
      while (size >= 1024) {
        size /= 1024;
        i++;
      }
      return `${size.toFixed(1)} ${units[i]}`;
    },


    // ---- 排序与位置记忆（IA）----
    // 位置键：主盘 'local'，挂载 'dav:<id>' / 'drive:<id>'，分享 'share:<slug>'。
    placeSortKey() {
      if (this.activeMountId) return 'dav:' + this.activeMountId;
      if (this.activeDriveMountId) return 'drive:' + this.activeDriveMountId;
      if (this.shareMode) return 'share:' + (this.shareSlug || '');
      return 'local';
    },

    // 读当前位置的排序偏好：localStorage 键 pan-sort:<place>；
    // 默认值：主盘按名称↑，挂载按修改时间↓（最新在前）。
    loadPlaceSort() {
      let pref = null;
      try {
        pref = JSON.parse(
          localStorage.getItem('pan-sort:' + this.placeSortKey()) || 'null');
      } catch (e) {}
      if (pref && (pref.key === 'name' || pref.key === 'size' || pref.key === 'date')
          && (pref.dir === 'asc' || pref.dir === 'desc')) {
        this.sortKey = pref.key;
        this.sortDir = pref.dir;
      } else if (this.activeLocationMount) {
        this.sortKey = 'date';
        this.sortDir = 'desc';
      } else {
        this.sortKey = 'name';
        this.sortDir = 'asc';
      }
    },

    savePlaceSort() {
      try {
        localStorage.setItem('pan-sort:' + this.placeSortKey(),
          JSON.stringify({ key: this.sortKey, dir: this.sortDir }));
      } catch (e) {}
    },

    // 列表头点按：同列反向，不同列按该列默认方向
    //（修改时间默认↓最新在前，名称/大小默认↑）。
    onSortHeader(key) {
      if (this.sortKey === key) {
        this.sortDir = this.sortDir === 'asc' ? 'desc' : 'asc';
      } else {
        this.sortKey = key;
        this.sortDir = key === 'date' ? 'desc' : 'asc';
      }
      this.savePlaceSort();
      this.sortCurrentFiles();
    },

    sortArrow(key) {
      if (this.sortKey !== key) return '';
      return this.sortDir === 'asc' ? '▲' : '▼';
    },

    // 自然排序比较：数字按数值比（第2讲 < 第10讲），不是字典序
    //（第10讲 < 第2讲）。中文按拼音、数字按数值；播放顺序
    // 与文件列表顺序一致，都走这一套。
    naturalCompare(a, b) {
      return String(a).localeCompare(String(b), 'zh', { numeric: true });
    },

    // 与本地列表同一排序规则（fetchFiles / fetchMountFiles /
    // fetchDriveFiles 拉完都调它；缓存命中与后台刷新也调）。
    sortCurrentFiles() {
      const key = this.sortKey;
      const m = this.sortDir === 'asc' ? 1 : -1;
      this.files.sort((a, b) => {
        if (key === 'size') {
          return ((a.size || 0) - (b.size || 0)) * m;
        }
        if (key === 'date') {
          // uploaded 可能是毫秒戳或 ISO 串，统一按时间排；
          // 无大小的原生文档（Drive）按 0 算、无时间按 0 算。
          const ta = new Date(a.uploaded || 0).getTime() || 0;
          const tb = new Date(b.uploaded || 0).getTime() || 0;
          return (ta - tb) * m;
        }
        // 按显示名排：Drive 文件的 key 是文件 id（不是名字），
        // 按 key 排会把顺序打乱。自然排序：数字按数值比，
        // 第2讲 < 第10讲（字典序会排成 第10讲 < 第2讲）。
        return this.naturalCompare(
          this.fileDisplayName(a), this.fileDisplayName(b)) * m;
      });
    },

    // ---- 位置文件夹记忆（IA）----
    // 每位置各自记住所在文件夹：localStorage 键 pan-cwd:<place>；
    // DAV/本地存 cwd 字符串，Drive 存 { folderId, crumbs }。
    // 导航时持续保存（cwd watcher 与 Drive 进出文件夹处调），
    // 切换位置时不再另存——退出保存会与清理顺序打架。
    savePlaceFolder() {
      if (this.shareMode) return;
      try {
        const key = this.placeSortKey();
        if (this.activeDriveMount) {
          localStorage.setItem('pan-cwd:' + key, JSON.stringify({
            folderId: this.driveFolderId,
            crumbs: this.driveCrumbs,
          }));
        } else {
          localStorage.setItem('pan-cwd:' + key, this.cwd || '');
        }
      } catch (e) {}
    },

    readPlaceFolder(placeKey) {
      try {
        const raw = localStorage.getItem('pan-cwd:' + placeKey);
        if (!raw) return '';
        if (placeKey.startsWith('drive:')) {
          const obj = JSON.parse(raw);
          if (obj && typeof obj.folderId === 'string') return obj;
          return '';
        }
        return raw;
      } catch (e) {
        return '';
      }
    },

    // 位置标签栏右缘渐隐（IA §2b）：标签多到横向溢出且未滑到底时
    // 右缘 32px 渐隐，提示后面还有；滑到底后渐隐消失。
    // 调用点：mounted / updated（每次渲染后）/ 横向滚动 / resize。
    updatePlacesFade() {
      const el = this.$refs.placesScroll;
      if (!el) return;
      const more = el.scrollWidth > el.clientWidth + 4
        && el.scrollLeft + el.clientWidth < el.scrollWidth - 4;
      el.classList.toggle('has-more', more);
    },

    // ---- WebDAV 挂载（v1 只读）----
    // 动态脚本加载（html5-qrcode 扫码、qrcodejs 生成分享码均按需加载，
    // 首屏不引入）。
    loadScript(src) {
      return new Promise((resolve, reject) => {
        if (document.querySelector('script[src="' + src + '"]')) {
          resolve();
          return;
        }
        const s = document.createElement('script');
        s.src = src;
        s.onload = () => resolve();
        s.onerror = () => reject(new Error('load_failed'));
        setTimeout(() => reject(new Error('load_timeout')), 15000);
        document.head.appendChild(s);
      });
    },

    // 挂载状态点：ok 绿 / fail 红 / 未测试灰。
    mountDotClass(m) {
      if (!m) return 'loc-dot-idle';
      if (m.lastStatus === 'ok') return 'loc-dot-ok';
      if (m.lastStatus === 'fail') return 'loc-dot-bad';
      return 'loc-dot-idle';
    },

    // 悬停提示（IA 决定）：标题行“显示名 · 状态”，说明行按状态给。
    // 用自定义浮层显示（见 showMountTip），不再挂原生 title 属性
    //（原生 title 手机长按不触发）；两行用 \n 分隔。
    // 具体失败原因只记在当前挂载的 mountLoadError 里，非当前挂载
    // 只给通用失败文案、点进挂载看原因。
    mountTooltip(m) {
      if (!m) return '';
      const isDrive = this.driveMounts.some((d) => d.id === m.id);
      const at = m.lastCheckedAt
        ? new Date(m.lastCheckedAt).toLocaleString('zh-CN', { hour12: false })
        : '';
      const timePart = at ? ' · 上次检查 ' + at : '';
      if (m.lastStatus === 'ok') {
        if (isDrive) {
          const acc = m.accountEmail ? ' · 账号 ' + m.accountEmail : '';
          return m.name + ' · 已连接\n已连接' + timePart + acc;
        }
        return m.name + ' · 已连接\n已连接' + timePart;
      }
      if (m.lastStatus === 'fail') {
        const isActive = isDrive
          ? m.id === this.activeDriveMountId
          : m.id === this.activeMountId;
        if (isDrive && isActive) {
          if (this.mountLoadError === 'auth') {
            return m.name + ' · 授权已失效\n授权已失效：请点"重新授权"重新登录 Google';
          }
          if (this.mountLoadError === 'rate') {
            return m.name + ' · 请求太频繁\n请求太频繁，稍后重试';
          }
          if (this.mountLoadError === 'forbidden') {
            return m.name + ' · 无法访问\nGoogle 拒绝了访问：请确认 Drive API 已启用、账号有权限';
          }
          if (this.mountLoadError === 'failed') {
            return m.name + ' · 无法连接\n无法连接 Google：请检查网络（accounts.google.com / googleapis.com 是否可达）';
          }
        }
        return m.name + ' · 连接失败\n连接失败' + timePart + '，点进挂载查看原因';
      }
      return m.name + ' · 未测试\n点"测试"检查连接';
    },

    mountStatusLine(m) {
      const at = m.lastCheckedAt
        ? new Date(m.lastCheckedAt).toLocaleString('zh-CN', { hour12: false })
        : '';
      if (m.lastStatus === 'ok') return '已连接' + (at ? ' · 上次检查 ' + at : '');
      if (m.lastStatus === 'fail') {
        return '连接失败' + (at ? ' · 上次检查 ' + at : '');
      }
      return '未测试';
    },

    // ---- 自定义状态提示（替代原生 title）----
    // 内容就是 mountTooltip 的两行文案（标题“显示名 · 状态”+
    // 说明行）；桌面鼠标悬停显示、移开消失；手机长按 600ms 显示、
    // 点别处关闭。原生 title 手机长按不触发，所以另做这一套。
    // 位置：贴在锚点下方，靠近右缘时向左对齐、不出屏幕；
    // 底部放不下时改放锚点上方。
    showMountTip(mount, anchor) {
      const text = this.mountTooltip(mount);
      if (!text || !anchor || !anchor.getBoundingClientRect) return;
      const parts = text.split('\n');
      this.mountTip = {
        show: true,
        title: parts[0] || '',
        detail: parts.slice(1).join('\n') || '',
        dotClass: this.mountDotClass(mount),
        left: 0,
        top: 0,
      };
      this.$nextTick(() => {
        const el = this.$refs.mountTip;
        if (!el) return;
        const r = anchor.getBoundingClientRect();
        const tw = el.offsetWidth;
        const th = el.offsetHeight;
        let left = Math.max(8, Math.min(r.left, window.innerWidth - tw - 8));
        let top = r.bottom + 8;
        if (top + th > window.innerHeight - 8) {
          top = Math.max(8, r.top - th - 8);
        }
        this.mountTip.left = left;
        this.mountTip.top = top;
      });
    },

    hideMountTip() {
      if (this.mountTip.show) this.mountTip.show = false;
    },

    onMountTipTouchStart(mount, e) {
      // 长按 600ms 显示提示；600ms 内松手/取消则不显示。
      // 注意：touchstart 里不能 preventDefault，否则点按会失效。
      this.clearMountTipTimer();
      const anchor = e.currentTarget;
      this.mountTipTimer = setTimeout(() => {
        this.mountTipTimer = null;
        this.mountTipLongPress = true;
        this.showMountTip(mount, anchor);
      }, 600);
    },

    onMountTipTouchEnd() {
      this.clearMountTipTimer();
    },

    clearMountTipTimer() {
      if (this.mountTipTimer) {
        clearTimeout(this.mountTipTimer);
        this.mountTipTimer = null;
      }
    },

    // 当前挂载的有效密码：记密码用存的；不记密码用本次会话内输入的。
    mountPasswordFor(mount) {
      if (!mount) return '';
      if (mount.rememberPassword) return mount.password || '';
      return this.mountSessionPasswords[mount.id] || '';
    },

    // 挂载内文件地址：经代理，带 a 参数（各查看器均为 URL 加载，
    // 无法带请求头；见 dav-mounts.mjs mediaProxyUrl）。
    mountFileUrl(relPath) {
      const mount = this.activeMount;
      if (!mount) return '';
      return mediaProxyUrl(mount, relPath, this.mountPasswordFor(mount));
    },

    // 点 Logo 回网盘首页：我的网盘根目录（不清各位置的文件夹记忆，
    // 位置标签切换时仍恢复上次文件夹）。分享页里整页跳回首页。
    goHome() {
      if (this.shareMode) {
        window.location.href = '/';
        return;
      }
      const hadMount = !!(this.activeMountId || this.activeDriveMountId);
      this.exitMount();
      this.exitDriveMount();
      this.search = '';
      if (this.cwd !== '') this.cwd = '';
      else if (!hadMount) this.fetchFiles();
      const scroller = this.$refs.mainScroll;
      if (scroller) scroller.scrollTo({ top: 0 });
    },

    exitMount() {
      if (!this.activeMountId) return;
      const wasRoot = this.cwd === '';
      this.clearDavMountState();
      // cwd 已在根目录时 watcher 不触发，这里显式拉一次本地列表。
      if (wasRoot) this.fetchFiles();
    },

    // 清 DAV 挂载状态（不拉列表）：位置切换时用，避免先拉本地列表
    // 再拉挂载列表、两个异步返回互相覆盖。
    clearDavMountState() {
      this.activeMountId = '';
      this.mountStatus = '';
      this.mountLoadError = '';
      clearActiveRef();
      this.cwd = '';
    },

    // 回我的网盘（Drive 侧）：清 Drive 位置与内存里的 access_token，
    // 再拉本地列表。清内存 token = 刷新后 token 即失效，符合 §7.1。
    exitDriveMount() {
      if (!this.activeDriveMountId) return;
      this.clearDriveMountState();
      this.fetchFiles();
    },

    // 清 Drive 挂载状态（不拉列表）：位置切换时用（见 clearDavMountState）。
    clearDriveMountState() {
      this.activeDriveMountId = '';
      this.driveFolderId = 'root';
      this.driveCrumbs = [];
      this.driveNextPageToken = '';
      this.driveAccessToken = '';
      this.mountStatus = '';
      this.mountLoadError = '';
      clearDriveActiveRef();
    },

    switchLocation(id, kind) {
      // 长按只看状态，不切换位置：长按松手后浏览器会补发一次 click，
      // 这里把它拦下来（只清标记、不切换，提示保留、点别处关闭）。
      if (this.mountTipLongPress) {
        this.mountTipLongPress = false;
        return;
      }
      // 正常切换时关掉可能还挂着的悬停提示。
      this.hideMountTip();
      // id 空 = 回我的网盘：两边都清，再拉本地列表。
      if (!id) {
        if (this.activeMountId) this.exitMount();
        else if (this.activeDriveMountId) this.exitDriveMount();
        else this.fetchFiles();
        return;
      }
      if (kind === 'drive') {
        if (id === this.activeDriveMountId) return;
        const mount = this.driveMounts.find((m) => m.id === id);
        if (!mount) return;
        this.clearDavMountState();
        this.enterDriveMount(mount);
        return;
      }
      if (id === this.activeMountId) return;
      const mount = this.davMounts.find((m) => m.id === id);
      if (!mount) return;
      this.clearDriveMountState();
      this.enterMount(mount);
    },

    enterMount(mount) {
      if (this.shareMode) {
        this.showToast('分享查看中不能切换挂载');
        return;
      }
      this.showMountManager = false;
      if (!mount.rememberPassword && !this.mountSessionPasswords[mount.id]) {
        this.openMountPassword(mount);
        return;
      }
      this.activeMountId = mount.id;
      this.mountStatus = '';
      this.mountLoadError = '';
      // 恢复该挂载上次离开时所在的文件夹（pan-cwd:dav:<id>）；
      // 没记过或已被删时回根目录。cwd 已是目标值时 watcher 不触发，
      // 显式拉一次挂载列表。
      const savedCwd = this.readPlaceFolder('dav:' + mount.id);
      const targetCwd = typeof savedCwd === 'string' ? savedCwd : '';
      saveActiveRef(mount.id, targetCwd);
      if (this.cwd !== targetCwd) this.cwd = targetCwd;
      else this.fetchFiles();
    },

    // 记住的文件夹已被删（DAV 侧，PROPFIND 明确 404/410）：
    // 提示并回根目录重拉。只在当前不是根目录时调用；
    // 网络失败、401/403 仍走失败态，不误回落。
    // cwd watcher 会触发 fetchFiles → fetchMountFiles（根）。
    fallbackMountFolderToRoot(mount) {
      try {
        localStorage.removeItem('pan-cwd:dav:' + mount.id);
      } catch (e) {}
      this.showToast('上次的文件夹已被删除，已回到根目录');
      saveActiveRef(mount.id, '');
      this.cwd = '';
    },

    openMountPassword(mount) {
      this.mountPasswordTarget = mount;
      this.mountPasswordInput = '';
      this.mountPasswordError = '';
      this.showMountPassword = true;
      this.$nextTick(() => {
        const el = this.$refs.mountPasswordInput;
        if (el) el.focus();
      });
    },

    async submitMountPassword() {
      const mount = this.mountPasswordTarget;
      if (!mount) return;
      if (!this.mountPasswordInput) {
        this.mountPasswordError = '请输入密码';
        return;
      }
      // 先测一把：密码不对直接报错、不进入。
      const result = await testMountConnection(
        mount, this.mountPasswordInput);
      if (!result.ok) {
        this.mountPasswordError = connectionErrorText(result.error);
        return;
      }
      this.mountSessionPasswords[mount.id] = this.mountPasswordInput;
      this.mountPasswordInput = '';
      this.showMountPassword = false;
      this.mountPasswordTarget = null;
      this.enterMount(mount);
    },

    // 挂载列表拉取：PROPFIND Depth 1 → 解析成 /api/children 同款形状
    // 后复用同一列表渲染。不走 folderCache（挂载可能在别处被改）。
    fetchMountFiles() {
      const mount = this.activeMount;
      if (!mount) {
        this.fetchFiles();
        return;
      }
      if (!mount.rememberPassword && !this.mountSessionPasswords[mount.id]) {
        this.openMountPassword(mount);
        this.loading = false;
        this.navLoading = false;
        return;
      }
      const password = this.mountPasswordFor(mount);
      const relPath = normalizeCwd(this.cwd);
      const hasOld = this.files.length > 0 || this.folders.length > 0;
      this.loading = !hasOld;
      this.navLoading = hasOld;
      this.mountLoadError = '';
      const seq = ++this.fetchSeq;
      davFetch(mount, relPath, { method: 'PROPFIND', depth: 1, password })
        .then(async ({ res, fellBack }) => {
          if (seq !== this.fetchSeq) return;
          if (fellBack) this.showToast('直连被拦，已自动切到中转');
          if (res.status === 401 || res.status === 403) {
            this.mountLoadError = 'auth';
            this.mountStatus = 'fail';
            this.files = [];
            this.folders = [];
            this.loading = false;
            this.navLoading = false;
            if (!mount.rememberPassword) {
              delete this.mountSessionPasswords[mount.id];
              this.openMountPassword(mount);
            }
            return;
          }
          if (res.status === 404 || res.status === 410) {
            // 记住的文件夹已被删（PROPFIND 明确 404/410）：
            // 只有非根路径才回落根目录；根路径 404 = 挂载根本身
            // 没了，走失败态，不误回落。
            if (relPath) {
              this.fallbackMountFolderToRoot(mount);
              return;
            }
            throw new Error('http_' + res.status);
          }
          if (res.status !== 207 && res.status !== 200) {
            throw new Error('http_' + res.status);
          }
          const text = await res.text();
          let rootPrefix = '';
          try {
            rootPrefix = new URL(mount.url).pathname;
          } catch (e) {}
          const data = parsePropfind(text, rootPrefix, relPath);
          this.files = data.value || [];
          this.folders = data.folders || [];
          this.sortCurrentFiles();
          this.mountStatus = 'ok';
          this.mountLoadError = '';
          mount.lastStatus = 'ok';
          mount.lastCheckedAt = Date.now();
          saveMounts(this.davMounts);
          this.loading = false;
          this.navLoading = false;
          this.animateList();
        })
        .catch(() => {
          if (seq !== this.fetchSeq) return;
          this.files = [];
          this.folders = [];
          this.mountLoadError = 'failed';
          this.mountStatus = 'fail';
          this.loading = false;
          this.navLoading = false;
        });
    },

    // ---- Google Drive 挂载（v1 只读）----
    // 拉取当前 Drive 文件夹（§10.2 第 4 点）：files.list 分支，不走
    // 本地 /api/children 与 folderCache。401 已在 driveFetch 里静默
    // 刷新一次、重试后仍 401 才到这里（刷新失败 = 授权失效）。
    async fetchDriveFiles(append) {
      const mount = this.activeDriveMount;
      if (!mount) {
        this.fetchFiles();
        return;
      }
      const hasOld = this.files.length > 0 || this.folders.length > 0;
      this.loading = !hasOld && !append;
      this.navLoading = hasOld && !append;
      this.driveLoadMoreBusy = !!append;
      this.mountLoadError = '';
      const seq = ++this.fetchSeq;
      let pageToken = append ? this.driveNextPageToken : '';
      try {
        const data = await fetchDriveList(mount, this.driveFolderId, pageToken);
        if (seq !== this.fetchSeq) return;
        // 续页时追加（Drive 返回 orderBy folder,name，全量再取会重复），
        // 换文件夹时整页替换。文件/文件夹按 name 再排一次序（续页
        // 与 mock 桩的顺序不保证与 orderBy 一致）。
        if (append) {
          this.files = this.files.concat(data.value || []);
          this.folders = this.folders.concat(data.folders || []);
        } else {
          this.files = data.value || [];
          this.folders = data.folders || [];
        }
        this.driveNextPageToken = data.nextPageToken || '';
        this.sortCurrentFiles();
        this.mountStatus = 'ok';
        this.mountLoadError = '';
        mount.lastStatus = 'ok';
        mount.lastCheckedAt = Date.now();
        saveDriveMounts(this.driveMounts);
        saveDriveActiveRef(mount.id, this.driveFolderId, this.driveCrumbs);
      } catch (e) {
        if (seq !== this.fetchSeq) return;
        const status = e && e.status;
        // 记住的文件夹已被删（files.list 明确 404）：只有非根文件夹
        // 才回落根目录；401/403/429/网络失败仍走失败态，不误回落。
        if (status === 404 && !append && this.driveFolderId !== 'root') {
          try {
            localStorage.removeItem('pan-cwd:drive:' + mount.id);
          } catch (e2) {}
          this.showToast('上次的文件夹已被删除，已回到根目录');
          this.driveFolderId = 'root';
          this.driveCrumbs = [];
          this.driveNextPageToken = '';
          saveDriveActiveRef(mount.id, 'root', []);
          // 递归拉根目录：旧列表先留着（不清空），根拉到之前
          // 只显示顶部加载条，不闪白；新拉取自带序号 guard。
          this.fetchDriveFiles(false);
          return;
        }
        if (!append) {
          this.files = [];
          this.folders = [];
        }
        // §8.2 分层：401 = 授权失效（重新授权）、403 = Drive API 未启
        // 用或无权、429 = 限流、其余 = 网络/上游失败。
        if (status === 401) this.mountLoadError = 'auth';
        else if (status === 403) this.mountLoadError = 'forbidden';
        else if (status === 429) this.mountLoadError = 'rate';
        else this.mountLoadError = 'failed';
        this.mountStatus = 'fail';
        mount.lastStatus = 'fail';
        mount.lastCheckedAt = Date.now();
        saveDriveMounts(this.driveMounts);
      }
      this.loading = false;
      this.navLoading = false;
      this.driveLoadMoreBusy = false;
      if (!append) this.animateList();
    },

    // Drive 续页（列表底部“加载更多”，pageSize=100）。
    loadMoreDriveFiles() {
      if (!this.driveNextPageToken || this.driveLoadMoreBusy) return;
      this.fetchDriveFiles(true);
    },

    // Drive 文件夹内进：push crumbs 栈、换 folderId、拉新列表。
    goInDrive(folderId, folderName) {
      this.driveCrumbs.push({ id: folderId, name: folderName });
      this.driveFolderId = folderId;
      this.driveNextPageToken = '';
      document.title = folderName + ' - FlarePan文件库';
      this.savePlaceFolder();
      this.fetchDriveFiles(false);
    },

    // Drive 返回上级：pop 一层 crumbs，根级时 folderId 回 'root'。
    goUpDrive() {
      if (!this.driveCrumbs.length) return;
      this.driveCrumbs.pop();
      this.driveFolderId =
        this.driveCrumbs.length > 0
          ? this.driveCrumbs[this.driveCrumbs.length - 1].id
          : 'root';
      this.driveNextPageToken = '';
      document.title =
        (this.driveCrumbs.length > 0
          ? this.driveCrumbs[this.driveCrumbs.length - 1].name
          : (this.activeDriveMount && this.activeDriveMount.name) || 'FlarePan文件库') +
        ' - FlarePan文件库';
      this.savePlaceFolder();
      this.fetchDriveFiles(false);
    },

    // Drive 面包屑跳转：点第 i 层 → 截断到该层（-1 = 根目录）。
    goDriveCrumb(index) {
      if (index < 0) {
        this.driveCrumbs = [];
        this.driveFolderId = 'root';
      } else {
        this.driveCrumbs = this.driveCrumbs.slice(0, index + 1);
        this.driveFolderId = this.driveCrumbs[index].id;
      }
      this.driveNextPageToken = '';
      document.title =
        (index >= 0
          ? this.driveCrumbs[index].name
          : (this.activeDriveMount && this.activeDriveMount.name) || 'FlarePan文件库') +
        ' - FlarePan文件库';
      this.savePlaceFolder();
      this.fetchDriveFiles(false);
    },

    // 面包屑点击：Drive 走 driveCrumbs，本地/DAV 走 cwd。
    crumbClick(c) {
      if (this.activeDriveMount) {
        this.goDriveCrumb(c.driveIndex);
        return;
      }
      this.cwd = c.path;
    },

    // 返回上级行：Drive 走 goUpDrive，本地/DAV 走 cwd 去一层。
    onUpRowClick() {
      if (this.activeDriveMount) {
        this.goUpDrive();
        return;
      }
      this.cwd = this.cwd.replace(/[^\/]+\/?$/, '');
    },

    // 文件夹行点击：Drive 文件夹是对象（进子文件夹），本地/DAV
    // 是路径字符串（改 cwd）。
    onFolderClick(folder) {
      if (this.isDriveFolderObj(folder)) {
        this.goInDrive(folder.id, folder.name);
        return;
      }
      this.cwd = folder;
    },

    // 文件夹行右键：Drive v1 只读、无重命名/删除，不开菜单。
    onFolderContextMenu(folder) {
      if (this.isDriveFolderObj(folder)) return;
      this.showContextMenu = true;
      this.focusedItem = folder;
    },

    // Drive 文件夹对象判定：{ id, name } 且当前在 Drive 内。
    isDriveFolderObj(folder) {
      return (
        !!this.activeDriveMount &&
        !!folder &&
        typeof folder === 'object' &&
        typeof folder.id === 'string'
      );
    },

    folderKey(folder) {
      if (folder && typeof folder === 'object') return folder.id || folder.name;
      return folder;
    },

    folderDisplayName(folder) {
      if (folder && typeof folder === 'object') return folder.name || '';
      return String(folder || '').match(/.*?([^/]*)\/?$/)[1] || String(folder || '');
    },

    // 文件行显示名：Drive 文件的 key 是文件 id，显示名走 file.name；
    // 本地/DAV 走 key 的 basename。
    fileDisplayName(file) {
      if (file && file.name) return file.name;
      return (file && file.key ? file.key.split('/').pop() : '') || '';
    },

    // 文件行大小：原生 Google 文档与快捷方式无 size，显示“—”
    // 而不是 0 B；本地/DAV 文件正常格式化。
    fileSizeText(file) {
      if (!file || file.size === undefined || file.size === null) return '—';
      return this.formatSize(file.size);
    },

    // Drive 内容 URL（§10.2 第 9 点）：<img>/<video>/<audio>/
    // <iframe> 与 TextPreview 的 fetch 都带不了 Authorization 头，
    // 所以走 /api/drive-proxy?f=<id>&t=<accessToken>（token 只放
    // URL 查询串、不放 localStorage；refresh_token 绝不进 URL）。
    driveFileUrlFor(file) {
      if (!file) return '';
      return driveFileUrl(file.key, driveExportMime(this.fileContentType(file)));
    },

    // Drive 媒体 URL = 内容 URL + ?t=<accessToken>（打开前先确保
    // token 新鲜，见 openFile 的 Drive 分支）。
    driveMediaUrlFor(file) {
      const base = this.driveFileUrlFor(file);
      if (!base) return '';
      return driveMediaUrl(file.key, this.driveAccessToken, driveExportMime(this.fileContentType(file)));
    },

    // ---- Google Drive 挂载：OAuth 与管理 ----

    // 拉管理员已配置的挂载提供商（GET /api/mounts/providers，公开值）。
    // 失败返回空列表（Drive 页签隐藏，不挡路）；只查一次，打开添加
    // 挂载时再刷新一次。
    async loadMountProviders() {
      if (this.mountProvidersBusy) return;
      this.mountProvidersBusy = true;
      try {
        this.mountProviders = await getMountProviders();
        this.mountProvidersLoaded = true;
      } catch (e) {
        this.mountProviders = [];
      }
      this.mountProvidersBusy = false;
    },

    // 打开添加 Drive 弹窗（Google Drive Tab）：先拉提供商配置。
    openAddDriveMount() {
      this.showMountManager = false;
      this.editingMountId = '';
      this.addDriveName = '';
      this.addDriveError = '';
      this.addDriveBusy = false;
      this.addTab = 'drive';
      this.showAddMount = true;
      this.loadMountProviders();
    },

    // 开始授权（§4.2 第 1–3 步）：生成 PKCE + state，存 pending，
    // 跳 Google 授权页。Client ID 与重定向 URI 取服务端配置
    // （管理后台「挂载」页），前端不再让用户填。
    async startDriveAuth() {
      const provider = this.driveProvider;
      if (!provider) {
        this.addDriveError = '管理员尚未配置 Google Drive，请稍后再试';
        return;
      }
      this.addDriveError = '';
      this.addDriveBusy = true;
      try {
        const verifier = generateCodeVerifier();
        const challenge = await generateCodeChallenge(verifier);
        const state = generateState();
        const redirectUri = provider.redirect_uri || (window.location.origin + '/');
        saveOAuthPending({
          state,
          codeVerifier: verifier,
          redirectUri,
          name: String(this.addDriveName || '').trim(),
          reauthMountId: this.driveReauthMount ? this.driveReauthMount.id : '',
        });
        const url = buildAuthUrl({ clientId: provider.client_id, redirectUri, codeChallenge: challenge, state });
        window.location.href = url;
      } catch (e) {
        this.addDriveError = '无法发起授权：' + (e && e.message ? e.message : '未知错误');
        this.addDriveBusy = false;
      }
    },

    // 授权回调接应（§4.2 第 4–5 步）：Google 跳回 ?code=…&state=…。
    // state 对不上 → 拒绝（防 CSRF）；对上 → Worker 换 token，
    // 建挂载（或给旧挂载换 token），进挂载，URL 参数清掉。
    async handleDriveCallback() {
      const url = new URL(window.location);
      const code = url.searchParams.get('code');
      const state = url.searchParams.get('state');
      const error = url.searchParams.get('error');
      if (!code && !error) return;
      // 只有正在走 Drive OAuth 授权时 ?code= 才是授权回调。没有待处理
      // 的授权流程时（例如分享页的 ?code= 提取码），不要碰 URL 参数，
      // 留给分享页自动解锁用；也不要弹 state 不匹配的提示。
      const pending = loadOAuthPending();
      if (!pending) return;
      const errorDesc = url.searchParams.get('error_description') || '';
      // 不管成功失败都先清掉 URL 参数（code 只能用一次，留在地址
      // 栏里刷新会重放）。
      url.searchParams.delete('code');
      url.searchParams.delete('state');
      url.searchParams.delete('error');
      url.searchParams.delete('error_description');
      window.history.replaceState(null, '', url.toString());
      if (error) {
        this.showToast('Google 授权被拒绝：' + (errorDesc || error));
        return;
      }
      if (pending.state !== state) {
        this.showToast('授权回调校验失败（state 不匹配），请重新授权');
        return;
      }
      clearOAuthPending();
      try {
        const token = await exchangeCode({
          code,
          codeVerifier: pending.codeVerifier,
          redirectUri: pending.redirectUri,
        });
        if (pending.reauthMountId) {
          // 重新授权：只换 token（Google 有 prompt=consent，每次都
          // 给新 refresh_token；万一没给就沿用旧的），不改名。
          const mount = this.driveMounts.find((m) => m.id === pending.reauthMountId);
          if (mount) {
            mount.refreshToken = token.refreshToken || mount.refreshToken;
            saveDriveMounts(this.driveMounts);
            if (token.accessToken) {
              setAccessToken(mount.id, token.accessToken, token.expiresIn || 3600);
            }
            this.driveReauthMount = null;
            this.showToast('重新授权成功');
            this.enterDriveMount(mount);
            return;
          }
        }
        // 新挂载：先建挂载（id 固定），再用它调 about 拿账号名/邮箱
        // 当默认名（about 的 token 存在该挂载名下，不浪费一次刷新）。
        const mount = normalizeDriveMount({
          name: pending.name || 'Google Drive',
          refreshToken: token.refreshToken,
        });
        if (token.accessToken) {
          setAccessToken(mount.id, token.accessToken, token.expiresIn || 3600);
        }
        this.driveMounts.push(mount);
        saveDriveMounts(this.driveMounts);
        try {
          const about = await fetchDriveAbout(mount);
          mount.accountName = about.accountName || '';
          mount.accountEmail = about.accountEmail || '';
          mount.accountPhoto = about.accountPhoto || '';
          if (!pending.name && about.accountName) mount.name = about.accountName;
          saveDriveMounts(this.driveMounts);
        } catch (e) {}
        this.showToast('Google Drive 已连接');
        this.enterDriveMount(mount);
      } catch (e) {
        this.showToast('授权失败：' + (e && e.message ? e.message : '未知错误'));
      }
    },

    // 进入 Drive 挂载：无 refresh_token 时走重新授权；有则进根目录拉列表。
    enterDriveMount(mount) {
      if (this.shareMode) {
        this.showToast('分享查看中不能切换挂载');
        return;
      }
      this.showMountManager = false;
      if (!mount.refreshToken) {
        this.driveReauthMount = mount;
        this.showToast('该挂载未授权，请重新授权');
        this.openAddDriveMount();
        return;
      }
      this.activeDriveMountId = mount.id;
      this.mountStatus = '';
      this.mountLoadError = '';
      // 恢复该挂载上次离开时所在的文件夹（pan-cwd:drive:<id>）；
      // 没记过时回根目录。
      const savedDrive = this.readPlaceFolder('drive:' + mount.id);
      if (savedDrive && savedDrive.folderId) {
        this.driveFolderId = savedDrive.folderId;
        this.driveCrumbs = Array.isArray(savedDrive.crumbs)
          ? savedDrive.crumbs : [];
      } else {
        this.driveFolderId = 'root';
        this.driveCrumbs = [];
      }
      this.driveNextPageToken = '';
      document.title = mount.name + ' - FlarePan文件库';
      saveDriveActiveRef(mount.id, this.driveFolderId, this.driveCrumbs);
      this.fetchDriveFiles(false);
    },

    // 测试 Drive 挂载：调 about（§9.2），成功显示账号名/邮箱。
    async testDriveMount(mount) {
      this.driveTestResults = {
        ...this.driveTestResults,
        [mount.id]: '测试中…',
      };
      try {
        const about = await fetchDriveAbout(mount);
        mount.accountName = about.accountName || '';
        mount.accountEmail = about.accountEmail || '';
        mount.accountPhoto = about.accountPhoto || '';
        mount.lastStatus = 'ok';
        mount.lastCheckedAt = Date.now();
        saveDriveMounts(this.driveMounts);
        this.driveTestResults = {
          ...this.driveTestResults,
          [mount.id]: '测试成功：' + (about.accountName || about.accountEmail || '已连接'),
        };
      } catch (e) {
        mount.lastStatus = 'fail';
        mount.lastCheckedAt = Date.now();
        saveDriveMounts(this.driveMounts);
        const status = e && e.status;
        this.driveTestResults = {
          ...this.driveTestResults,
          [mount.id]: status === 401
            ? '测试失败：授权已失效，请重新授权'
            : status === 403
              ? '测试失败：Google 拒绝了访问（Drive API 未启用或无权限）'
              : status === 429
                ? '测试失败：请求太频繁，稍后重试'
                : '测试失败：无法连接 Google，请检查网络',
        };
      }
    },

    // 重新授权（§9.3）：走一遍 §4.2，拿新 token；旧 refresh_token
    // 在新 token 到手后才换（见 handleDriveCallback）。
    reauthDriveMount(mount) {
      if (!mount) return;
      this.driveReauthMount = mount;
      this.addDriveName = mount.name || '';
      this.addDriveError = '';
      this.showMountManager = false;
      this.addTab = 'drive';
      this.showAddMount = true;
      this.loadMountProviders();
    },

    // 删除 Drive 挂载：先吊销 refresh_token（revoke 不需要 secret，
    // 浏览器直发；失败不阻塞），再清内存 token 与本地记录。
    async deleteDriveMount(mount) {
      if (!mount) return;
      this.driveDeleteArmed = '';
      try {
        await revokeDriveToken(mount.refreshToken);
      } catch (e) {}
      clearAccessToken(mount.id);
      this.driveMounts = this.driveMounts.filter((m) => m.id !== mount.id);
      saveDriveMounts(this.driveMounts);
      if (this.activeDriveMountId === mount.id) {
        this.clearDriveMountState();
        this.fetchFiles();
      }
      this.showToast('已删除挂载');
    },

    openMountManager() {
      this.showMountManager = true;
      this.mountDeleteArmed = '';
      this.driveDeleteArmed = '';
    },

    // ---- WebDAV 挂载二阶段（上传 / 新建 / 重命名 / 删除 / 文本编辑）----
    // 文件名校验（前端先拦，不发请求）：去首尾空白；拒绝空、.、..；
    // 拒绝 / \ 与控制字符。其它字符（空格、中文、括号等）放行。
    validMountName(name) {
      const n = String(name || '').trim();
      if (!n) return '名称不能为空';
      if (n === '.' || n === '..') return '名称不能是 . 或 ..';
      if (/[/\\]/.test(n)) return '名称不能包含 / 或 \\';
      // eslint-disable-next-line no-control-regex
      if (/[\x00-\x1f\x7f]/.test(n)) return '名称不能包含控制字符';
      return '';
    },

    // 挂载内某路径是否存在（PROPFIND Depth 0；200/207 = 存在）。
    async mountPathExists(relPath) {
      const mount = this.activeMount;
      if (!mount) return false;
      try {
        const { res } = await davFetch(mount, relPath, {
          method: 'PROPFIND',
          depth: 0,
          password: this.mountPasswordFor(mount),
        });
        return res.status === 200 || res.status === 207;
      } catch (e) {
        return false;
      }
    },

    // 同名时自动改名：name.ext → name (1).ext → name (2).ext…直到不重名。
    async findFreeMountName(relPath) {
      const slash = relPath.lastIndexOf('/');
      const dir = slash >= 0 ? relPath.slice(0, slash + 1) : '';
      const base = slash >= 0 ? relPath.slice(slash + 1) : relPath;
      const dot = base.lastIndexOf('.');
      const stem = dot > 0 ? base.slice(0, dot) : base;
      const ext = dot > 0 ? base.slice(dot) : '';
      for (let i = 1; i <= 100; i++) {
        const candidate = dir + stem + ' (' + i + ')' + ext;
        if (!(await this.mountPathExists(candidate))) return candidate;
      }
      return null;
    },

    // ---------------- 新建菜单（列表头右端玻璃「＋ 新建」钮） ----------------
    toggleCreateMenu() {
      if (!this.activeMount || this.shareMode) return;
      this.showCreateMenu = !this.showCreateMenu;
    },
    pickCreate(kind) {
      this.showCreateMenu = false;
      if (kind === 'upload') this.triggerMountUpload();
      else if (kind === 'mkdir') this.openMkdirDialog();
    },

    // ---------------- 上传 ----------------
    triggerMountUpload() {
      if (!this.activeMount || this.shareMode) return;
      const el = this.$refs.mountFileInput;
      if (el) {
        el.value = '';
        el.click();
      }
    },

    onMountFilePicked(e) {
      const files = e && e.target && e.target.files
        ? Array.from(e.target.files)
        : [];
      if (files.length) this.enqueueMountUploads(files);
    },

    enqueueMountUploads(fileList) {
      if (!this.activeMount || this.shareMode) return;
      const cwd = normalizeCwd(this.cwd);
      for (const file of fileList) {
        this.mountUploads.push({
          id: 'u-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 8),
          name: file.name,
          file,
          relPath: cwd ? cwd + '/' + file.name : file.name,
          status: 'queued',
          loaded: 0,
          total: file.size || 0,
          error: '',
          controller: null,
        });
      }
      if (!this.uploadQueueRunning) this.processUploadQueue();
    },

    // 顺序上传，一次一个；整批结束才刷新一次列表（不逐文件刷，防闪烁）。
    async processUploadQueue() {
      if (this.uploadQueueRunning) return;
      this.uploadQueueRunning = true;
      try {
        for (;;) {
          const item = this.mountUploads.find((u) => u.status === 'queued');
          if (!item) break;
          await this.uploadOneMountFile(item);
        }
      } finally {
        this.uploadQueueRunning = false;
        const done = this.mountUploads.filter((u) => u.status === 'done').length;
        if (done) {
          this.fetchMountFiles();
          this.showToast('已上传 ' + done + ' 个文件');
        }
      }
    },

    async uploadOneMountFile(item) {
      const mount = this.activeMount;
      if (!mount) {
        item.status = 'failed';
        item.error = '未在挂载内';
        return;
      }
      // 1. 先拦超大（不发请求）。
      if (item.file.size > DAV_MAX_UPLOAD_MB * 1024 * 1024) {
        item.status = 'failed';
        item.error = '「' + item.name + '」为 ' + this.formatSize(item.file.size) +
          '，超过单文件 ' + DAV_MAX_UPLOAD_MB + 'MB 上限，无法经中转上传。';
        return;
      }
      // 2. 查同名（PROPFIND Depth 0）。存在时按批量选择或弹 Dialog。
      if (await this.mountPathExists(item.relPath)) {
        let choice = this.uploadBatchChoice;
        if (!choice) choice = await this.waitUploadConflict(item);
        if (choice === 'cancel') {
          item.status = 'cancelled';
          return;
        }
        if (choice === 'rename') {
          const free = await this.findFreeMountName(item.relPath);
          if (!free) {
            item.status = 'failed';
            item.error = '找不到不重名的文件名';
            return;
          }
          item.relPath = free;
          item.name = free.split('/').pop();
        }
        // overwrite：直接 PUT 覆盖（PUT 是幂等的）。
      }
      // 3. PUT 上传（XHR 做进度）。
      item.status = 'uploading';
      item.loaded = 0;
      item.error = '';
      const controller = new AbortController();
      item.controller = controller;
      try {
        const { status, fellBack } = await davUploadXhr(mount, item.relPath, item.file, {
          password: this.mountPasswordFor(mount),
          signal: controller.signal,
          onProgress: (loaded, total) => {
            item.loaded = loaded;
            if (total) item.total = total;
          },
        });
        if (fellBack) this.showToast('直连被拦，已自动切到中转');
        if (status === 200 || status === 201 || status === 204) {
          item.status = 'done';
          item.loaded = item.total;
        } else if (status === 413) {
          item.status = 'failed';
          item.error = '文件超过单文件 ' + DAV_MAX_UPLOAD_MB + 'MB 上限，无法经中转上传';
        } else {
          item.status = 'failed';
          item.error = davErrorText(status, 'PUT');
        }
      } catch (e) {
        if (e && e.name === 'AbortError') {
          item.status = 'cancelled';
          item.error = '已取消，服务器上可能留有不完整的文件，重新上传会覆盖它';
        } else {
          item.status = 'failed';
          item.error = '服务器无响应，请稍后重试';
        }
      } finally {
        item.controller = null;
      }
    },

    // 同名冲突：弹 Dialog，等用户选（覆盖 / 改名上传 / 取消）。
    waitUploadConflict(item) {
      return new Promise((resolve) => {
        this.uploadConflict = { item, applyToAll: false };
        this.uploadConflictResolve = resolve;
      });
    },

    resolveUploadConflict(choice) {
      if (!this.uploadConflict) return;
      if (this.uploadConflict.applyToAll) this.uploadBatchChoice = choice;
      const resolve = this.uploadConflictResolve;
      this.uploadConflict = null;
      this.uploadConflictResolve = null;
      if (resolve) resolve(choice);
    },

    retryMountUpload(item) {
      // 重试就是重新 PUT 同一路径（PUT 幂等，覆盖上次的半文件即修复）。
      item.status = 'queued';
      item.loaded = 0;
      item.error = '';
      if (!this.uploadQueueRunning) this.processUploadQueue();
    },

    cancelMountUpload(item) {
      if (item.controller) {
        item.controller.abort();
        return;
      }
      if (item.status === 'queued') item.status = 'cancelled';
    },

    clearFinishedUploads() {
      this.mountUploads = this.mountUploads.filter(
        (u) => u.status === 'queued' || u.status === 'uploading' || u.status === 'failed');
    },

    uploadPercent(u) {
      if (!u.total) return u.status === 'done' ? 100 : 0;
      return Math.min(100, Math.round(((u.loaded || 0) / u.total) * 100));
    },

    uploadStateText(u) {
      if (u.status === 'done') return '已完成';
      if (u.status === 'failed') return '失败：' + (u.error || '上传失败');
      if (u.status === 'cancelled') return '已取消';
      if (u.status === 'uploading') return this.uploadPercent(u) + '%';
      return '等待中';
    },

    // ---------------- 拖拽上传 ----------------
    onMountDragEnter(e) {
      if (!this.activeMount || this.shareMode) return;
      const items = e.dataTransfer && e.dataTransfer.items;
      let hasFile = false;
      if (items) {
        for (let i = 0; i < items.length; i++) {
          if (items[i].kind === 'file') { hasFile = true; break; }
        }
      } else if (e.dataTransfer && e.dataTransfer.types) {
        hasFile = Array.from(e.dataTransfer.types).includes('Files');
      }
      if (!hasFile) return;
      this.dragDepth += 1;
      this.dragOver = true;
      const files = e.dataTransfer.files;
      if (files && files.length) this.dragFileCount = files.length;
    },

    onMountDragLeave() {
      if (this.dragDepth > 0) this.dragDepth -= 1;
      if (this.dragDepth <= 0) {
        this.dragDepth = 0;
        this.dragOver = false;
        this.dragFileCount = 0;
      }
    },

    onMountDrop(e) {
      if (!this.activeMount || this.shareMode) return;
      e.preventDefault();
      this.dragDepth = 0;
      this.dragOver = false;
      this.dragFileCount = 0;
      const files = e.dataTransfer && e.dataTransfer.files
        ? Array.from(e.dataTransfer.files)
        : [];
      // 第一期只取其中的文件平铺上传到当前目录（目录结构不保留；
      // 目录递归上传列为后续优化）。
      if (files.length) this.enqueueMountUploads(files);
    },

    // ---------------- 新建文件夹 ----------------
    openMkdirDialog() {
      if (!this.activeMount || this.shareMode) return;
      this.mkdirName = '';
      this.mkdirError = '';
      this.mkdirBusy = false;
      this.showMkdirDialog = true;
      this.$nextTick(() => {
        const el = this.$refs.mkdirInput;
        if (el) el.focus();
      });
    },

    async submitMkdir() {
      const mount = this.activeMount;
      if (!mount || this.mkdirBusy) return;
      const err = this.validMountName(this.mkdirName);
      if (err) {
        this.mkdirError = err;
        return;
      }
      const name = this.mkdirName.trim();
      const cwd = normalizeCwd(this.cwd);
      const relPath = cwd ? cwd + '/' + name : name;
      this.mkdirBusy = true;
      this.mkdirError = '';
      const result = await davMkcol(mount, relPath, {
        password: this.mountPasswordFor(mount),
      });
      this.mkdirBusy = false;
      if (result.ok) {
        this.showMkdirDialog = false;
        this.fetchMountFiles();
        // 建文件夹通常就是为了马上往里放东西：直接进入新建的文件夹。
        // cwd 保持文件夹键的形态（带尾斜杠），否则「返回上级目录」的
        // 正则 /[^/]+\/$/ 匹配不到、点按无反应。
        this.cwd = relPath + '/';
        this.showToast('已新建文件夹「' + name + '」');
      } else if (result.status === 405) {
        this.mkdirError = '已存在同名文件夹或文件';
      } else {
        this.mkdirError = davErrorText(result.status, 'MKCOL');
      }
    },

    // ---------------- 重命名（MOVE，同目录内，永不覆盖）----------------
    openRenameDialog(item) {
      if (!this.activeMount || this.shareMode) return;
      this.showContextMenu = false;
      this.renameTarget = item;
      this.renameError = '';
      this.renameBusy = false;
      const isFolder = typeof item === 'string';
      const rel = isFolder ? item.replace(/\/+$/, '') : item.key;
      const base = rel.split('/').pop();
      this.renameName = base;
      this.showRenameDialog = true;
      this.$nextTick(() => {
        const el = this.$refs.renameInput;
        if (!el) return;
        el.focus();
        // 光标选中除扩展名外的部分（改错扩展名是常见失误；用户仍可全选改掉）。
        const dot = base.lastIndexOf('.');
        const stemLen = !isFolder && dot > 0 ? dot : base.length;
        try {
          el.setSelectionRange(0, stemLen);
        } catch (e) {}
      });
    },

    async submitRename() {
      const mount = this.activeMount;
      if (!mount || this.renameBusy || !this.renameTarget) return;
      const isFolder = typeof this.renameTarget === 'string';
      const oldRel = (isFolder
        ? this.renameTarget.replace(/\/+$/, '')
        : this.renameTarget.key);
      const err = this.validMountName(this.renameName);
      if (err) {
        this.renameError = err;
        return;
      }
      const newName = this.renameName.trim();
      if (newName === oldRel.split('/').pop()) {
        this.showRenameDialog = false;
        return;
      }
      const slash = oldRel.lastIndexOf('/');
      const newRel = slash >= 0
        ? oldRel.slice(0, slash + 1) + newName
        : newName;
      this.renameBusy = true;
      this.renameError = '';
      const result = await davMove(mount, oldRel, newRel, 'F', {
        password: this.mountPasswordFor(mount),
      });
      this.renameBusy = false;
      if (result.ok) {
        this.showRenameDialog = false;
        this.fetchMountFiles();
        this.showToast('已重命名为「' + newName + '」');
      } else if (result.status === 412) {
        this.renameError = '已存在同名文件，换个名字';
      } else {
        this.renameError = davErrorText(result.status, 'MOVE');
      }
    },

    // ---------------- 删除（DELETE，二次确认，不可恢复）----------------
    async openDeleteDialog(item) {
      if (!this.activeMount || this.shareMode) return;
      this.showContextMenu = false;
      this.deleteTarget = item;
      this.deleteBusy = false;
      const isFolder = typeof item === 'string';
      const name = isFolder
        ? item.replace(/\/+$/, '').split('/').pop()
        : item.key.split('/').pop();
      if (!isFolder) {
        this.deleteText = '确定删除「' + name + '」吗？删除后无法恢复。';
        this.showDeleteDialog = true;
        return;
      }
      // 文件夹：先取子项数，写进确认文案；取不到时不写数字，只写“全部内容”。
      let countText = '';
      try {
        const { res } = await davFetch(this.activeMount, item.replace(/\/+$/, ''), {
          method: 'PROPFIND',
          depth: 1,
          password: this.mountPasswordFor(this.activeMount),
        });
        if (res.status === 207 || res.status === 200) {
          const text = await res.text();
          const rootPrefix = (() => {
            try { return new URL(this.activeMount.url).pathname; } catch (e) { return ''; }
          })();
          const data = parsePropfind(text, rootPrefix, item.replace(/\/+$/, ''));
          const n = (data.value || []).length + (data.folders || []).length;
          if (n > 0) countText = '（共 ' + n + ' 项）';
        }
      } catch (e) {}
      this.deleteText = '确定删除文件夹「' + name + '」吗？文件夹内的全部内容' +
        countText + '将一并删除，删除后无法恢复。';
      this.showDeleteDialog = true;
    },

    async submitDelete() {
      const mount = this.activeMount;
      if (!mount || this.deleteBusy || !this.deleteTarget) return;
      const isFolder = typeof this.deleteTarget === 'string';
      const rel = isFolder
        ? this.deleteTarget.replace(/\/+$/, '')
        : this.deleteTarget.key;
      const name = rel.split('/').pop();
      this.deleteBusy = true;
      const result = await davDelete(mount, rel, {
        password: this.mountPasswordFor(mount),
      });
      this.deleteBusy = false;
      if (result.ok) {
        this.showDeleteDialog = false;
        // 删的是正在播放/预览的文件时，顺带清掉播放队列与各预览器。
        this.clearDeletedFromPlayers(rel);
        this.fetchMountFiles();
        this.showToast('已删除「' + name + '」');
      } else {
        this.showDeleteDialog = false;
        this.showToast(davErrorText(result.status, 'DELETE'));
      }
    },

    // 删掉的文件若正在播放/预览，清掉它（否则播放器下一首会 404）。
    clearDeletedFromPlayers(rel) {
      const key = this.activeMountId + ':' + rel;
      this.playerQueue = this.playerQueue.filter((q) => q.key !== key);
      if (this.videoUrl && this.videoName === rel.split('/').pop()) {
        this.closeVideo();
      }
      if (this.textUrl && this.textEditFile && this.textEditFile.key === rel) {
        this.closeText();
      }
      if (this.pdfUrl && this.pdfName === rel.split('/').pop()) {
        this.closePdf();
      }
      if (this.imageList.length) {
        this.imageList = this.imageList.filter((im) => im.key !== rel);
        if (!this.imageList.length) this.closeImage();
      }
      if (this.infoFile && this.infoFile.key === rel) this.closeInfo();
    },

    // ---------------- 文本内容编辑（TextPreview + PUT 覆盖）----------------
    async saveMountText(newText) {
      const mount = this.activeMount;
      const file = this.textEditFile;
      if (!mount || !file || this.textSaving) return;
      this.textSaving = true;
      try {
        // 1. 冲突检测：PROPFIND Depth 0 取当前 ETag/大小/修改时间，
        //    与编辑开始时比对。变了就弹冲突框（默认以服务器为准）。
        let current = null;
        let propfindFailed = false;
        try {
          const { res } = await davFetch(mount, file.key, {
            method: 'PROPFIND',
            depth: 0,
            password: this.mountPasswordFor(mount),
          });
          if (res.status === 404) {
            current = 'gone';
          } else if (res.status === 200 || res.status === 207) {
            current = parsePropfindOne(await res.text());
          } else {
            propfindFailed = true;
          }
        } catch (e) {
          propfindFailed = true;
        }
        if (current === 'gone') {
          const ok = await this.waitTextConflict({
            detail: '「' + file.key.split('/').pop() + '」已被删除。重新创建它，还是放弃？',
            overwriteLabel: '重新创建',
            discardLabel: '放弃，不创建',
            pendingText: newText,
          });
          if (!ok) return;
        } else if (!propfindFailed && current) {
          const etagChanged = this.textEditEtag && current.etag &&
            current.etag !== this.textEditEtag;
          const sizeChanged = current.size !== this.textEditSize;
          const mtimeChanged = this.textEditUploaded && current.uploaded &&
            current.uploaded !== this.textEditUploaded;
          if (etagChanged || sizeChanged || mtimeChanged) {
            const ok = await this.waitTextConflict({
              detail: '「' + file.key.split('/').pop() +
                '」已被改过（另一台设备或他人），以服务器上的版本为准。',
              overwriteLabel: '用我的版本覆盖',
              discardLabel: '放弃我的修改，重新加载',
              pendingText: newText,
            });
            if (!ok) {
              // 放弃：丢弃编辑，重新拉取并回到查看态。
              this.closeText();
              this.$nextTick(() => this.openFile(file));
              return;
            }
          }
        }
        // 2. PUT 覆盖原路径（带 If-Match：上游支持条件写时会回 412，
        //    与 PROPFIND 比对互相印证；以 PROPFIND 比对为准）。
        const body = newText;
        const bytes = new TextEncoder().encode(body).length;
        const headers = {};
        if (this.textEditEtag) headers['If-Match'] = this.textEditEtag;
        const result = await davPut(mount, file.key, body, {
          contentType: /\.md$/i.test(file.key)
            ? 'text/markdown; charset=utf-8'
            : 'text/plain; charset=utf-8',
          contentLength: bytes,
          password: this.mountPasswordFor(mount),
          headers,
        });
        if (result.ok) {
          this.fetchMountFiles();
          this.showToast('已保存');
          // 重新加载查看态（:key 强制 TextPreview 重新拉取全文）。
          this.textKey += 1;
          // 基线更新为刚保存的内容：大小 = 新文本字节数；ETag 与修改时间
          // 未知，置空表示下次比对时跳过这两项（只比大小）。
          this.textEditSize = bytes;
          this.textEditEtag = '';
          this.textEditUploaded = '';
        } else if (result.status === 412) {
          const ok = await this.waitTextConflict({
            detail: '「' + file.key.split('/').pop() +
              '」已被改过（另一台设备或他人），以服务器上的版本为准。',
            overwriteLabel: '用我的版本覆盖',
            discardLabel: '放弃我的修改，重新加载',
            pendingText: newText,
          });
          if (ok) {
            // 覆盖：这次不带 If-Match 再 PUT 一次。
            const retry = await davPut(mount, file.key, body, {
              contentType: /\.md$/i.test(file.key)
                ? 'text/markdown; charset=utf-8'
                : 'text/plain; charset=utf-8',
              contentLength: bytes,
              password: this.mountPasswordFor(mount),
            });
            if (retry.ok) {
              this.fetchMountFiles();
              this.showToast('已保存');
              this.textKey += 1;
              this.textEditSize = bytes;
              this.textEditEtag = '';
              this.textEditUploaded = '';
            } else {
              this.showToast(davErrorText(retry.status, 'PUT'));
            }
          } else {
            this.closeText();
            this.$nextTick(() => this.openFile(file));
          }
        } else {
          this.showToast(davErrorText(result.status, 'PUT'));
        }
      } finally {
        this.textSaving = false;
      }
    },

    // 文本冲突框：等用户选（true = 用我的版本覆盖，false = 放弃）。
    waitTextConflict(info) {
      return new Promise((resolve) => {
        this.textConflict = info;
        this.textConflictResolve = resolve;
      });
    },

    resolveTextConflict(overwrite) {
      if (!this.textConflict) return;
      const resolve = this.textConflictResolve;
      this.textConflict = null;
      this.textConflictResolve = null;
      if (resolve) resolve(overwrite);
    },

    openAddMount() {
      this.editingMountId = '';
      this.resetAddForm();
      this.showMountManager = false;
      this.showAddMount = true;
      // 打开添加挂载时拉一次提供商配置，决定 Drive 页签显不显示。
      this.loadMountProviders();
    },

    openEditMount(mount) {
      this.editingMountId = mount.id;
      this.addTab = 'manual';
      this.addName = mount.name;
      this.addUrl = mount.url;
      this.addUser = mount.username;
      this.addPass = mount.password;
      this.addShowPass = false;
      this.addRemember = mount.rememberPassword;
      this.addMode = mount.mode;
      this.addError = '';
      this.addTestResult = '';
      this.showAddMount = true;
    },

    resetAddForm() {
      this.addTab = 'scan';
      this.addName = '';
      this.addUrl = '';
      this.addUser = '';
      this.addPass = '';
      this.addShowPass = false;
      this.addRemember = true;
      this.addMode = 'proxy';
      this.addBusy = false;
      this.addError = '';
      this.addTestResult = '';
      this.resetScan();
    },

    onAddMountToggle(v) {
      if (!v) {
        this.stopScan();
        this.showAddMount = false;
      } else {
        this.showAddMount = true;
      }
    },

    switchAddTab(tab) {
      if (tab !== 'scan') this.stopScan();
      this.addTab = tab;
      // 切到 Drive Tab 时拉一次提供商配置（只拉一次，之后靠
      // addDriveError 反馈）；未配置时该页签根本不渲染。
      if (tab === 'drive') this.loadMountProviders();
    },

    resetScan() {
      this.stopScan();
      this.scanState = '';
      this.scanError = '';
      this.scanPaste = '';
      this.parsedMount = null;
      this.parsedSource = '';
    },

    async startScan() {
      this.scanError = '';
      let ok = false;
      try {
        await this.loadScript(
          'https://cdn.jsdelivr.net/npm/html5-qrcode@2.3.8/html5-qrcode.min.js'
        );
        ok = !!window.Html5Qrcode;
      } catch (e) {
        ok = false;
      }
      if (!ok) {
        this.scanError = '扫码组件加载失败，请改用相册或粘贴';
        return;
      }
      this.scanState = 'scanning';
      await this.$nextTick();
      try {
        const reader = new window.Html5Qrcode('dav-scan-reader');
        this._scanReader = reader;
        await reader.start(
          { facingMode: 'environment' },
          { fps: 10, qrbox: 250 },
          (text) => {
            this.handleScannedText(text);
          },
          () => {}
        );
      } catch (e) {
        this.scanState = 'error';
        this.scanError = '无法打开相机，请检查权限，或改用相册 / 粘贴';
        this._scanReader = null;
      }
    },

    async stopScan() {
      const reader = this._scanReader;
      this._scanReader = null;
      if (!reader) return;
      try {
        await reader.stop();
      } catch (e) {}
      try {
        reader.clear();
      } catch (e) {}
      if (this.scanState === 'scanning') this.scanState = '';
    },

    async onScanFile(e) {
      const file = e.target && e.target.files && e.target.files[0];
      if (e.target) e.target.value = '';
      if (!file) return;
      // 优先用 jsQR（纯解码、不依赖 DOM 元素、轻量）；
      // 失败再走 Html5Qrcode 实例的 scanFile 兜底。
      // 注意：html5-qrcode 2.3.8 的 scanFile 是实例方法，不是静态方法
      // （2026-11-14 实测：Html5Qrcode.scanFile 直接调会报 not a function）。
      let text = '';
      try {
        text = await this.decodeQrFileWithJsQr(file);
      } catch (err) {
        text = '';
      }
      if (!text) {
        try {
          await this.loadScript(
            'https://cdn.jsdelivr.net/npm/html5-qrcode@2.3.8/html5-qrcode.min.js'
          );
          if (window.Html5Qrcode) {
            const reader = new window.Html5Qrcode('dav-scan-reader');
            try {
              text = await reader.scanFile(file, false);
            } finally {
              try {
                await reader.clear();
              } catch (err2) {}
            }
          }
        } catch (err) {
          text = '';
        }
      }
      if (text) {
        this.handleScannedText(text);
      } else {
        this.scanError = '图片中没有识别出二维码，请改用粘贴';
      }
    },

    // 用 jsQR 解相册图片里的二维码：图片画到 canvas 取像素再解码。
    async decodeQrFileWithJsQr(file) {
      await this.loadScript(
        'https://cdn.jsdelivr.net/npm/jsqr@1.4.0/dist/jsQR.js'
      );
      if (!window.jsQR) throw new Error('jsQR not loaded');
      const url = URL.createObjectURL(file);
      try {
        const img = await new Promise((resolve, reject) => {
          const im = new Image();
          im.onload = () => resolve(im);
          im.onerror = () => reject(new Error('image load failed'));
          im.src = url;
        });
        const canvas = document.createElement('canvas');
        canvas.width = img.naturalWidth;
        canvas.height = img.naturalHeight;
        const ctx = canvas.getContext('2d', { willReadFrequently: true });
        ctx.drawImage(img, 0, 0);
        const data = ctx.getImageData(0, 0, canvas.width, canvas.height);
        const code = window.jsQR(data.data, data.width, data.height);
        return code && code.data ? code.data : '';
      } finally {
        URL.revokeObjectURL(url);
      }
    },

    handleScannedText(text) {
      this.stopScan();
      const result = parseDavQr(text);
      if (!result.ok) {
        this.scanState = 'error';
        this.scanError = qrParseErrorText(result.error);
        return;
      }
      this.parsedMount = result.mount;
      this.parsedSource = result.source;
      this.scanState = 'parsed';
      this.scanError = '';
    },

    parsePastedQr() {
      this.handleScannedText(this.scanPaste);
    },

    // 猫头鹰二维码 → 手动添加：地址与用户名已解析出，直接填进
    // 手动表单（密码留空，用户自己填 Cloudreve 设置里的 WebDAV 密码），
    // 切到手动 Tab。解析出的加密密码绝不带过去。
    goManualFromOwl() {
      if (this.parsedMount) {
        this.addName = this.parsedMount.name || '';
        this.addUrl = this.parsedMount.url || '';
        this.addUser = this.parsedMount.username || '';
        this.addPass = '';
      }
      this.addError = '';
      this.addTestResult = '';
      this.resetScan();
      this.switchAddTab('manual');
    },

    saveParsedMount() {
      if (!this.parsedMount) return;
      const mount = normalizeMount({
        ...this.parsedMount,
        rememberPassword: this.addRemember,
        mode: this.addMode,
      });
      this.davMounts.push(mount);
      saveMounts(this.davMounts);
      this.showAddMount = false;
      this.resetScan();
      this.showToast('已保存挂载');
      this.enterMount(mount);
    },

    // 粘贴含 user:pass@ 的地址时自动拆出用户名密码。
    splitManualUrl() {
      const raw = (this.addUrl || '').trim();
      if (!raw) return;
      let url;
      try {
        url = new URL(raw);
      } catch (e) {
        return;
      }
      if (!url.username && !url.password) return;
      if (!this.addUser) {
        try {
          this.addUser = decodeURIComponent(url.username);
        } catch (e) {
          this.addUser = url.username;
        }
      }
      if (!this.addPass) {
        try {
          this.addPass = decodeURIComponent(url.password);
        } catch (e) {
          this.addPass = url.password;
        }
      }
      this.addUrl = url.origin + url.pathname.replace(/\/+$/, '');
    },

    buildManualMount() {
      const url = (this.addUrl || '').trim().replace(/\/+$/, '');
      if (!url) {
        this.addError = '请填写服务器地址';
        return null;
      }
      try {
        new URL(url);
      } catch (e) {
        this.addError = '服务器地址格式不正确';
        return null;
      }
      return normalizeMount({
        id: this.editingMountId || undefined,
        name: (this.addName || '').trim(),
        url,
        username: (this.addUser || '').trim(),
        password: this.addPass || '',
        rememberPassword: this.addRemember,
        mode: this.addMode,
      });
    },

    async testAddMount() {
      const mount = this.buildManualMount();
      if (!mount) return;
      this.addBusy = true;
      this.addError = '';
      this.addTestResult = '';
      const result = await testMountConnection(mount, mount.password);
      this.addBusy = false;
      if (result.ok) {
        this.addTestResult = '连接成功 · 根目录 ' + result.count + ' 项';
      } else {
        this.addError = connectionErrorText(result.error);
      }
    },

    saveManualMount() {
      const mount = this.buildManualMount();
      if (!mount) return;
      const isEdit = !!this.editingMountId;
      if (isEdit) {
        const idx = this.davMounts.findIndex((m) => m.id === this.editingMountId);
        if (idx >= 0) {
          const prev = this.davMounts[idx];
          this.davMounts.splice(idx, 1, {
            ...prev,
            ...mount,
            createdAt: prev.createdAt,
            lastCheckedAt: prev.lastCheckedAt,
            lastStatus: prev.lastStatus,
          });
        }
        // 密码可能改了：会话内密码作废；正在该挂载内则先退出。
        delete this.mountSessionPasswords[mount.id];
        if (this.activeMountId === mount.id) this.exitMount();
      } else {
        this.davMounts.push(mount);
      }
      saveMounts(this.davMounts);
      this.showAddMount = false;
      this.editingMountId = '';
      this.showToast('已保存挂载');
      if (!isEdit) this.enterMount(mount);
    },

    async testMount(mount) {
      const password = this.mountPasswordFor(mount);
      if (!mount.rememberPassword && !password) {
        this.openMountPassword(mount);
        return;
      }
      this.mountTestResults = {
        ...this.mountTestResults,
        [mount.id]: '测试中…',
      };
      const result = await testMountConnection(mount, password);
      const text = result.ok
        ? '连接成功 · 根目录 ' + result.count + ' 项'
        : connectionErrorText(result.error);
      this.mountTestResults = {
        ...this.mountTestResults,
        [mount.id]: text,
      };
      const idx = this.davMounts.findIndex((m) => m.id === mount.id);
      if (idx >= 0) {
        this.davMounts[idx].lastStatus = result.ok ? 'ok' : 'fail';
        this.davMounts[idx].lastCheckedAt = Date.now();
        saveMounts(this.davMounts);
      }
    },

    deleteMount(mount) {
      this.davMounts = this.davMounts.filter((m) => m.id !== mount.id);
      saveMounts(this.davMounts);
      this.mountDeleteArmed = '';
      delete this.mountSessionPasswords[mount.id];
      if (this.activeMountId === mount.id) {
        this.activeMountId = '';
        this.mountStatus = '';
        this.mountLoadError = '';
        clearActiveRef();
        this.fetchFiles();
      }
      this.showToast('已删除挂载');
    },

    // 只复制挂载内路径，不含凭据与代理地址（设计 §6）；不走短链。
    async copyMountPath(item) {
      this.showContextMenu = false;
      const mount = this.activeMount;
      if (!mount) return;
      const rel = typeof item === 'string' ? item : (item && item.key) || '';
      const text = mount.name + ':/' + rel;
      const ok = await copyTextToClipboard(text);
      if (ok) this.showToast('挂载内路径已复制', 'success', '粘贴即可使用');
      else {
        this.showToast('自动复制没成功', 'error', '请手动复制下面的路径');
        this.openManualCopy('挂载内路径（请手动复制）：', text);
      }
    },

    // 挂载内文件下载：经代理取回后触发浏览器下载（blob 方式；
    // 大文件会先完整进内存，v1 已知取舍，见 REPORT）。
    async downloadMountFile(item) {
      const mount = this.activeMount;
      if (!mount) return;
      const password = this.mountPasswordFor(mount);
      try {
        const { res } = await davFetch(mount, item.key, {
          method: 'GET',
          password,
        });
        if (res.status === 401 || res.status === 403) {
          this.showToast('用户名或密码错误');
          return;
        }
        if (!res.ok) {
          this.showToast('下载失败，请稍后重试');
          return;
        }
        const blob = await res.blob();
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = item.key.split('/').pop();
        document.body.appendChild(a);
        a.click();
        a.remove();
        setTimeout(() => URL.revokeObjectURL(url), 5000);
      } catch (e) {
        this.showToast('下载失败，请稍后重试');
      }
    },

    // Drive 内文件下载：经 /api/drive-proxy（?t=accessToken），
    // 原生文档按导出格式（PDF/PNG）下载；表单等无导出格式的
    // 无法直接下载，提示去 Google 打开。
    async downloadDriveFile(item) {
      const mount = this.activeDriveMount;
      if (!mount) return;
      const ct = this.fileContentType(item);
      const isNative = ct.startsWith('application/vnd.google-apps.');
      if (isNative && !driveExportMime(ct)) {
        this.showToast('该文件无法直接下载，请在 Google Drive 中打开');
        return;
      }
      try {
        if (!this.driveAccessToken) {
          this.driveAccessToken = await getAccessToken(mount);
        }
        const url = this.driveMediaUrlFor(item);
        const res = await fetch(url);
        if (res.status === 401 || res.status === 403) {
          this.showToast('授权已失效，请重新授权');
          return;
        }
        if (!res.ok) {
          this.showToast('下载失败，请稍后重试');
          return;
        }
        const blob = await res.blob();
        const blobUrl = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = blobUrl;
        a.download = this.fileDisplayName(item);
        document.body.appendChild(a);
        a.click();
        a.remove();
        setTimeout(() => URL.revokeObjectURL(blobUrl), 5000);
      } catch (e) {
        this.showToast('下载失败，请稍后重试');
      }
    },

    openShareQr(mount) {
      this.shareQrMount = mount;
      this.shareQrKind = 'json';
      this.shareQrText = '';
      this.showShareQr = true;
      this.showMountManager = false;
      this.$nextTick(() => this.renderShareQr());
    },

    setShareQrKind(kind) {
      this.shareQrKind = kind;
      this.renderShareQr();
    },

    shareQrPayload() {
      const m = this.shareQrMount;
      if (!m) return '';
      return this.shareQrKind === 'json'
        ? flarepanQrPayload(m)
        : plainUrlQrPayload(m);
    },

    async renderShareQr() {
      const box = this.$refs.shareQrBox;
      if (!box || !this.shareQrMount) return;
      const text = this.shareQrPayload();
      this.shareQrText = text;
      this.shareQrError = '';
      box.innerHTML = '';
      try {
        await this.loadScript(
          'https://cdnjs.cloudflare.com/ajax/libs/qrcodejs/1.0.0/qrcode.min.js'
        );
      } catch (e) {}
      if (!window.QRCode) {
        this.shareQrError = '二维码组件加载失败，请用“复制二维码内容”';
        return;
      }
      try {
        // CorrectLevel L：容量最大，留足余量（M 级下中文名载荷会溢出，
        // 见 flarepanQrPayload 注释；2026-11-14 实测）。
        new window.QRCode(box, {
          text,
          width: 180,
          height: 180,
          correctLevel: window.QRCode.CorrectLevel.L,
        });
      } catch (e) {
        // 生成失败不要静默留白框：明说并引导用复制兜底。
        this.shareQrError = '二维码内容过长，生成失败，请用“复制二维码内容”';
      }
    },

    async copyShareQrText() {
      if (!this.shareQrText) return;
      const ok = await copyTextToClipboard(this.shareQrText);
      if (ok) this.showToast('二维码内容已复制', 'success', '粘贴即可使用');
      else {
        this.showToast('自动复制没成功', 'error', '请手动复制下面的内容');
        this.openManualCopy('二维码内容（请手动复制）：', this.shareQrText);
      }
    },

    clearShareQr() {
      if (!this.shareQrMount) return;
      this.shareQrCleared = {
        ...this.shareQrCleared,
        [this.shareQrMount.id]: true,
      };
      this.showShareQr = false;
    },

    reshowShareQr() {
      if (!this.shareQrMount) return;
      const cleared = { ...this.shareQrCleared };
      delete cleared[this.shareQrMount.id];
      this.shareQrCleared = cleared;
      this.$nextTick(() => this.renderShareQr());
    },

    closeShareQr() {
      this.showShareQr = false;
    },


    // 旧标签页自救：只在创建与切回可见时查一次，不轮询；
    // 取不到 version.json（老部署）时什么都不做，绝不循环重载。
    checkAppVersion() {
      fetch('/assets/version.json', { cache: 'no-store' })
        .then((r) => (r.ok ? r.json() : null))
        .then((j) => {
          if (j && j.version && j.version !== this.appVersion) {
            window.location.reload();
          }
        })
        .catch(() => {});
    },

    // 文件点开分流：视频走站内小窗，音频走站内播放器，PDF 走站内浮层，
    // 图片走站内灯箱，文本 / Markdown 走站内阅读器，其余走站内兜底卡片；
    // 任何格式都不再新标签页打开。
    // 文件的内容类型：Drive 文件走 file.contentType（files.list 归一
    // 化时填），本地/DAV 走 httpMetadata.contentType。
    fileContentType(file) {
      if (!file) return '';
      return (
        file.contentType ||
        (file.httpMetadata && file.httpMetadata.contentType) ||
        ''
      );
    },

    // 音频队列的去重键：挂载内文件用 挂载id:key（同名文件跨挂载
    // 不串队），本地用 key。
    audioItemKey(f) {
      if (this.activeDriveMount) return this.activeDriveMountId + ':' + f.key;
      if (this.activeMount) return this.activeMountId + ':' + f.key;
      return f.key;
    },

    // 查看器用的内容 URL：DAV 走代理（带 a 参数），Drive 走 drive-proxy
    // （带 ?t=accessToken），本地走 /raw/。
    fileViewUrl(file) {
      if (this.activeDriveMount) return this.driveMediaUrlFor(file);
      if (this.activeMount) return this.mountFileUrl(file.key);
      return '/raw/' + file.key;
    },

    isVideoFile(file) {
      const ct = this.fileContentType(file);
      if (ct.startsWith('video/')) return true;
      // 注意 .ogg 仍归音频（既有行为），视频用 .ogv 区分。
      // 格式尽量放宽：只要是视频文件一律站内打开，绝不因未识别
      // 而 fallback 到新标签页；浏览器解不了的格式由播放器内报错 + 下载。
      return /\.(mp4|m4v|webm|ogv|mov|mkv|avi|wmv|flv|f4v|rm|rmvb|3gp|3g2|3gpp|asf|ts|mts|m2ts|vob|mpg|mpeg|mpe|divx|m3u8|wmx|wvx|asx|mpv|m2v|mp2v|mk3d|ogm|qt|amv|drc|fli|flc|viv|vivo|nsv|roq|smk|bik|avs|gvi|tod|wm)$/i.test(this.fileDisplayName(file));
    },

    isAudioFile(file) {
      const ct = this.fileContentType(file);
      if (ct.startsWith('audio/')) return true;
      return /\.(mp3|wav|ogg|oga|m4a|flac|aac|opus|weba)$/i.test(this.fileDisplayName(file));
    },

    isPdfFile(file) {
      const ct = this.fileContentType(file);
      if (ct === 'application/pdf') return true;
      return /\.pdf$/i.test(this.fileDisplayName(file));
    },

    isImageFile(file) {
      const ct = this.fileContentType(file);
      if (ct.startsWith('image/')) return true;
      return /\.(png|jpe?g|gif|webp|svg|bmp|avif|ico|tiff?)$/i.test(this.fileDisplayName(file));
    },

    isMarkdownFile(file) {
      return /\.(md|markdown)$/i.test(this.fileDisplayName(file));
    },

    isTextFile(file) {
      // .html 也走文本源查看：绝不 iframe 渲染用户 HTML（站内脚本注入风险）。
      return /\.(txt|md|markdown|json|json5|csv|tsv|log|xml|html|htm|css|js|mjs|cjs|ts|jsx|tsx|py|rb|go|rs|java|c|h|cpp|hpp|cc|cs|php|sh|bash|zsh|yml|yaml|toml|ini|conf|cfg|env|sql|diff|patch|tex|rst|adoc|text|srt|vtt)$/i.test(this.fileDisplayName(file));
    },

    async openFile(file) {
      if (this.activeDriveMount) {
        // Drive：先确保 access_token 新鲜（过期时 getAccessToken
        // 内部已静默刷新一次；这里拿不到 token = 刷新失败 → 重新授权）。
        // 原生 Google 文档没有可直接下载的二进制：按 §5.2.2 导出后打开。
        const mount = this.activeDriveMount;
        try {
          this.driveAccessToken = await getAccessToken(mount);
        } catch (e) {
          this.showToast('授权已失效，请重新授权');
          return;
        }
        const exportMime = driveExportMime(this.fileContentType(file));
        if (exportMime) {
          // 原生文档导出：文档/表格/演示文稿 → PDF，绘图 → PNG，
          // 表单/其它原生类型无导出 → 信息页（可点开原网页）。
          if (exportMime === 'application/pdf') {
            this.openPdf(file);
            return;
          }
          if (exportMime === 'image/png') {
            this.openImage(file);
            return;
          }
          this.openInfo(file);
          return;
        }
        // 非原生文件走常规类型分流（不做 DAV 那种 GET 预检：
        // token 已新鲜，查看器加载失败时自己报错）。
      } else if (this.activeMount) {
        // 挂载内文件：GET + Range 只取 1 字节预检；401 不弹 FlarePan 登录框。
        // 不用 HEAD：Cloudreve 等服务会把文件下载 301 到 GET 签名的对象存储
        // 地址，HEAD 跟过去会被拒 403（签名只认 GET），误判成密码错误。
        // GET + Range 走同一条下载链路，401/403 仍能检出。
        const mount = this.activeMount;
        const password = this.mountPasswordFor(mount);
        try {
          const { res } = await davFetch(mount, file.key, {
            method: 'GET',
            password,
            headers: { Range: 'bytes=0-0' },
          });
          if (res.status === 401 || res.status === 403) {
            if (!mount.rememberPassword) {
              delete this.mountSessionPasswords[mount.id];
              this.openMountPassword(mount);
            } else {
              this.showToast('用户名或密码错误');
            }
            return;
          }
          // 文本编辑的冲突基线：记下预检响应里的 ETag（保存时再比对）。
          const etag = res.headers.get('ETag');
          if (etag) file._etag = etag;
        } catch (e) {
          // 预检失败不拦截：让各查看器自己报错。
        }
      } else {
        const st = await this.precheckRaw(file.key);
        if (st === 401) {
          // 分享授权失效：回输码框（与列表页 401 同款处理），不弹账号登录框。
          if (this.shareMode) {
            this.shareState = 'code';
            this.shareRoot = '';
            sessionStorage.removeItem('share:' + this.shareSlug);
            return;
          }
          this.openLoginModal(() => this.openFile(file));
          return;
        }
      }
      if (this.isVideoFile(file)) {
        this.openVideo(file);
        return;
      }
      if (this.isAudioFile(file)) {
        this.pendingAudio = file;
        this.showAudioPrompt = true;
        return;
      }
      if (this.isPdfFile(file)) {
        this.openPdf(file);
        return;
      }
      if (this.isImageFile(file)) {
        this.openImage(file);
        return;
      }
      if (this.isTextFile(file)) {
        this.openText(file);
        return;
      }
      this.openInfo(file);
    },

    openText(file) {
      this.closeVideo();
      this.closeImage();
      this.closeInfo();
      this.textName = this.fileDisplayName(file);
      this.textIsMarkdown = this.isMarkdownFile(file);
      this.textSize = file.size || 0;
      this.textUrl = this.fileViewUrl(file);
      // 文本编辑基线（只在挂载内记）：ETag + 大小 + 修改时间，
      // 保存时先 PROPFIND 比对，变了就弹冲突框（默认以服务器为准）。
      if (this.activeMount) {
        this.textEditFile = file;
        this.textEditEtag = file._etag || '';
        this.textEditSize = file.size || 0;
        this.textEditUploaded = file.uploaded || '';
      } else {
        this.textEditFile = null;
        this.textEditEtag = '';
        this.textEditSize = 0;
        this.textEditUploaded = '';
      }
    },

    closeText() {
      this.textUrl = '';
      this.textName = '';
      this.textIsMarkdown = false;
      this.textSize = 0;
      this.textEditFile = null;
      this.textEditEtag = '';
      this.textEditSize = 0;
      this.textEditUploaded = '';
    },

    openImage(file) {
      this.closeVideo();
      this.closeText();
      this.closeInfo();
      const images = this.files.filter((f) => this.isImageFile(f)).map((f) => ({
        key: f.key,
        name: this.fileDisplayName(f),
        url: this.fileViewUrl(f),
      }));
      let idx = images.findIndex((im) => im.key === file.key);
      if (idx < 0) {
        images.unshift({
          key: file.key,
          name: this.fileDisplayName(file),
          url: this.fileViewUrl(file),
        });
        idx = 0;
      }
      this.imageList = images;
      this.imageIndex = idx;
    },

    closeImage() {
      this.imageList = [];
      this.imageIndex = 0;
    },

    openInfo(file) {
      this.closeVideo();
      this.closeText();
      this.closeImage();
      // 原生 Google 文档（表单等无导出格式）：站内无法下载，改给
      // webViewLink 跳 Google 打开（InfoPreview 里渲染）。
      const exportMime = this.activeDriveMount
        ? driveExportMime(this.fileContentType(file))
        : '';
      const isNative = this.fileContentType(file).startsWith('application/vnd.google-apps.');
      this.infoFile = {
        key: file.key,
        name: this.fileDisplayName(file),
        sizeText: this.fileSizeText(file),
        type: this.fileContentType(file),
        url: this.fileViewUrl(file),
        webViewLink: (file.customMetadata && file.customMetadata.webViewLink) || '',
        noDownload: !!(this.activeDriveMount && isNative && !exportMime),
      };
    },

    closeInfo() {
      this.infoFile = null;
    },

    openVideo(file) {
      this.closeText();
      this.closeImage();
      this.closeInfo();
      this.videoName = this.fileDisplayName(file);
      // 挂载文件禁用转码（videoKey 传空串，见 VideoPlayer onError）；
      // 代理 URL 自带查询串，不再拼 ?play=1。
      this.videoKey = this.activeMount || this.activeDriveMount ? '' : file.key;
      this.videoUrl = this.activeDriveMount
        ? this.driveMediaUrlFor(file)
        : this.activeMount
          ? this.mountFileUrl(file.key)
          : `/raw/${file.key}?play=1`;
      // 同一时间只播一种媒体：开视频即停音频条。
      this.playerQueue = [];
      // 刻意不压历史：前进/后退只换文件夹，绝不中断视频。
    },

    closeVideo() {
      this.videoUrl = '';
      this.videoName = '';
      this.videoKey = '';
    },

    confirmAudioPlay(playAll) {
      this.showAudioPrompt = false;
      const picked = this.pendingAudio;
      this.pendingAudio = null;
      if (!picked) return;
      const toItem = (f) => ({
        key: this.audioItemKey(f),
        name: this.fileDisplayName(f),
        url: this.fileViewUrl(f),
      });
      let list;
      if (playAll) {
        // 当前文件夹（不过滤搜索词）的全部音频，按列表顺序排队。
        list = this.files.filter((f) => this.isAudioFile(f)).map(toItem);
        if (!list.length) list = [toItem(picked)];
      } else {
        list = [toItem(picked)];
      }
      let start = list.findIndex((t) => t.key === this.audioItemKey(picked));
      if (start < 0) start = 0;
      this.playerQueue = list;
      this.playerStartIndex = start;
      // 同一时间只播一种媒体：开音频即关视频小窗。
      this.videoUrl = '';
      this.videoName = '';
      this.videoKey = '';
    },

    openPdf(file) {
      this.pdfName = this.fileDisplayName(file);
      // 预览 URL 带 ?preview=1：换一个缓存键，绕过浏览器里已有的
      // 旧 octet-stream 缓存条目（2026-11-04 续案实测：只改响应头
      // 不够，旧缓存会让重试继续弹下载框；响应头侧同时加了 no-cache
      // 防以后再形成过期缓存）。
      // 窄屏（≤480px，与站内窄屏断点一致）不用 iframe，改走画布渲染：
      // 手机浏览器内嵌查看器在 iframe 里不贴合页宽（站内不行、
      // 新标签页却可以，2026-11-04 案），画布宽度由组件自己按容器算，
      // 在任何手机浏览器上都贴合；桌面继续用浏览器自带查看器。
      this.pdfRenderer = window.innerWidth <= 480 ? 'canvas' : 'iframe';
      // 挂载分支走代理 URL（自带查询串，不再拼 ?preview=1）。
      this.pdfUrl = this.activeDriveMount
        ? this.driveMediaUrlFor(file)
        : this.activeMount
          ? this.mountFileUrl(file.key)
          : `/raw/${file.key}?preview=1`;
      // 压一条只带状态的历史：后退先关浮层，不动播放器；前进可再打开。
      window.history.pushState(
        { pdf: this.pdfUrl, name: this.pdfName }, '', window.location.href);
    },

    closePdf() {
      // 浮层是自己压的历史才用后退关；否则直接关（例如开浮层后又切了目录）。
      if (window.history.state && window.history.state.pdf) {
        window.history.back();
      } else {
        this.pdfUrl = '';
        this.pdfName = '';
      }
    },






    // 新增：递归获取目录下所有文件和子目录

  },

  watch: {
    // 切位置时换排序偏好（IA）：每位置各自记忆，回来看还是上次的排序。
    activeLocationMount() {
      this.loadPlaceSort();
      this.sortCurrentFiles();
    },

    cwd: {
      handler() {
        if (this.isAdminPage) return;
        this.fetchFiles();
        // 文件夹记忆（IA）：导航即保存，切换位置时不再另存。
        this.savePlaceFolder();
        // 进文件夹后回到顶部（首次挂载除外）；后退/前进同样回顶。
        if (!this.cwdFirstRun) {
          const scroller = this.$refs.mainScroll;
          if (scroller) scroller.scrollTo({ top: 0 });
        }
        this.cwdFirstRun = false;
        // 挂载内不写 ?p=（与分享模式同理）；当前挂载记 sessionStorage，
        // 刷新后恢复；标题显示挂载名或当前目录。
        if (this.activeMount) {
          saveActiveRef(this.activeMountId, this.cwd);
          document.title = `${this.cwd.replace(/.*\/(?!$)|\//g, '').replace(/^\/$/, '') || this.activeMount.name} - FlarePan文件库`;
          return;
        }
        // Drive 挂载内同样不写 ?p=：标题显示当前文件夹或挂载名。
        if (this.activeDriveMount) {
          const cur = this.driveCrumbs.length > 0
            ? this.driveCrumbs[this.driveCrumbs.length - 1].name
            : this.activeDriveMount.name;
          document.title = (cur || 'FlarePan文件库') + ' - FlarePan文件库';
          return;
        }
        // 分享模式不写 ?p=：地址栏保持 /s/<slug>，前缀不进 URL。
        if (this.shareMode) return;
        const url = new URL(window.location);
        if ((url.searchParams.get('p') || '') !== this.cwd) {
          this.cwd
            ? url.searchParams.set('p', this.cwd)
            : url.searchParams.delete('p');
          window.history.pushState(null, '', url.toString());
        }
        const leaf = this.cwd.replace(/.*\/(?!$)|\//g, '');
        document.title = (!leaf || leaf === '/')
            ? 'FlarePan文件库'
            : `${leaf} - FlarePan文件库`;
      },
      immediate: true,
    },
  },

  created() {
    // 排序记忆（IA）：按初始位置（本地或刷新恢复的挂载）读偏好；
    // immediate 的 cwd watcher 可能已用默认排序渲染了缓存列表，
    // 这里读完偏好再重排一次。切位置时由 activeLocationMount
    // watcher 负责换偏好。
    this.loadPlaceSort();
    this.sortCurrentFiles();
    if (this.shareMode) this.shareLoad();
    // Google Drive 授权回调接应（§4.2）：Google 跳回 ?code=…&state=…
    // 时换 token、建挂载、进挂载；无回调参数时立即返回。
    this.handleDriveCallback();
    // 短链总开关：开关关闭时全部短链入口隐藏（见 siteShortlinkEnabled）。
    this.applySkin(this.skin);
    fetch('/api/site-config')
      .then((res) => res.json())
      .then((data) => {
        if (data && typeof data.shortlink_enabled === 'boolean') {
          this.siteShortlinkEnabled = data.shortlink_enabled;
        }
        if (data && (data.skin === 'starship'
            || data.skin === 'original')) {
          this.skin = data.skin;
          this.applySkin(data.skin);
        } else {
          this.applySkin(this.skin);
        }
      })
      .catch(() => {});
    // 跨页签联动：管理页换肤写 localStorage 后，其他已打开的页收到
    // storage 事件即时跟换，不刷新。
    this._onSkinStorage = (e) => {
      if (e.key === 'pan-skin' && (e.newValue === 'starship'
          || e.newValue === 'original')) {
        this.skin = e.newValue;
        this.applySkin(e.newValue);
      }
    };
    window.addEventListener('storage', this._onSkinStorage);
    // 版本自救：见 checkAppVersion（旧标签页切回可见时自动刷新到新代码）。
    this.checkAppVersion();
    this._onVisibilityChange = () => {
      if (!document.hidden) this.checkAppVersion();
    };
    document.addEventListener('visibilitychange', this._onVisibilityChange);
    window.addEventListener('popstate', (ev) => {
      if (this.shareMode) return;
      // PDF 浮层与历史联动：后退到无 pdf 状态关浮层，前进回到 pdf 状态再打开。
      // 注意：这段必须在挂载 early-return 之前，否则挂载内点 PDF 的 ×
      // 会触发 history.back() 却关不掉浮层（2026-11-14 实测踩坑）。
      const st = (ev.state || {});
      if (this.pdfUrl && !st.pdf) {
        this.pdfUrl = '';
        this.pdfName = '';
      } else if (!this.pdfUrl && st.pdf) {
        this.pdfUrl = st.pdf;
        this.pdfName = st.name || '';
        // 前进恢复时按当前宽度重算渲染路（横竖屏可能已变）。
        this.pdfRenderer = window.innerWidth <= 480 ? 'canvas' : 'iframe';
      }
      // 挂载内不用 ?p=，后退/前进不碰挂载路径。
      if (this.activeMount) return;
      const searchParams = new URL(window.location).searchParams;
      if (searchParams.get('p') !== this.cwd)
        this.cwd = normalizeCwd(searchParams.get('p') || '');
    });
  },

  mounted() {
    // 位置标签栏右缘渐隐（IA §2b）：挂 resize；每次渲染后重算
    //（见 updated）；初次挂载后也算一次。
    this._onPlacesResize = () => this.updatePlacesFade();
    window.addEventListener('resize', this._onPlacesResize);
    this.$nextTick(() => this.updatePlacesFade());
    // 挂载提供商（管理后台配置）：提前拉一次，添加挂载对话框里的
    // Google Drive 页签按此显隐；打开对话框时还会再拉一次。
    this.loadMountProviders();
    // 长按提示：点锚点（标签/挂载行/舰体芯片）以外的地方关闭。
    // 提示是 pointer-events:none，点按会穿透到下面元素，所以用
    // document 级 click 兜底；锚点自身的 click 由 switchLocation
    // 的长按标记处理，这里不重复拦。
    this._onDocClickHideTip = (e) => {
      if (!this.mountTip.show) return;
      if (e.target.closest('.chip, .dav-mount-row, .ship, .mount-tip')) return;
      this.hideMountTip();
      this.mountTipLongPress = false;
    };
    document.addEventListener('click', this._onDocClickHideTip);
    // 新建菜单：点菜单以外的地方关闭；Esc 也关闭。
    this._onDocClickHideCreateMenu = (e) => {
      if (!this.showCreateMenu) return;
      if (e.target.closest('.create-wrap')) return;
      this.showCreateMenu = false;
    };
    document.addEventListener('click', this._onDocClickHideCreateMenu);
    this._onEscHideCreateMenu = (e) => {
      if (e.key === 'Escape') this.showCreateMenu = false;
    };
    document.addEventListener('keydown', this._onEscHideCreateMenu);
    // 直接打开受保护文件被带回站内时（?login=1&next=/raw/...）：
    // 弹登录框，登录成功后跳回原文件；取消则去掉参数、不再自动弹。
    // next 只接受站内相对路径（防跳到外站）。
    if (this.shareMode) return;
    const params = new URL(window.location).searchParams;
    if (params.get('login') !== '1') return;
    const next = params.get('next') || '';
    if (next.startsWith('/') && !next.startsWith('//')) {
      this.loginNext = next;
    }
    this.openLoginModal(null);
  },

  updated() {
    // 每次渲染后重算位置标签栏右缘渐隐（挂载增减、切换位置、
    // 皮肤切换都会走到这里；只做 DOM 读与 class 切换，不触发重渲染）。
    this.$nextTick(() => this.updatePlacesFade());
  },

  unmounted() {
    if (this._onPlacesResize) {
      window.removeEventListener('resize', this._onPlacesResize);
    }
    if (this._onDocClickHideTip) {
      document.removeEventListener('click', this._onDocClickHideTip);
    }
    if (this._onDocClickHideCreateMenu) {
      document.removeEventListener('click', this._onDocClickHideCreateMenu);
    }
    if (this._onEscHideCreateMenu) {
      document.removeEventListener('keydown', this._onEscHideCreateMenu);
    }
    if (this._onVisibilityChange) {
      document.removeEventListener('visibilitychange', this._onVisibilityChange);
    }
  },

  components: {
    AdminView,
    Dialog,
    MimeIcon,
    Footer,
    AudioPlayer,
    PdfPreview,
    VideoPlayer,
    TextPreview,
    ImagePreview,
    InfoPreview,
  },
};

import { resolveComponent as _resolveComponent, openBlock as _openBlock, createBlock as _createBlock, createCommentVNode as _createCommentVNode, createElementBlock as _createElementBlock, toDisplayString as _toDisplayString, createElementVNode as _createElementVNode, normalizeClass as _normalizeClass, normalizeStyle as _normalizeStyle, withModifiers as _withModifiers, vModelText as _vModelText, withDirectives as _withDirectives, Fragment as _Fragment, renderList as _renderList, withKeys as _withKeys, createTextVNode as _createTextVNode, createVNode as _createVNode, withCtx as _withCtx, vModelCheckbox as _vModelCheckbox, vShow as _vShow, vModelDynamic as _vModelDynamic, vModelRadio as _vModelRadio, createStaticVNode as _createStaticVNode } from "vue"

const _hoisted_1 = {
  key: 0,
  class: "ptr-spinner"
}
const _hoisted_2 = { class: "ptr-text" }
const _hoisted_3 = { class: "app-bar" }
const _hoisted_4 = { class: "hero" }
const _hoisted_5 = /*#__PURE__*/_createStaticVNode("<svg class=\"hero-svg\" viewBox=\"0 0 1200 300\" preserveAspectRatio=\"xMidYMid slice\" aria-hidden=\"true\"><defs><radialGradient id=\"heroNebP\" cx=\"50%\" cy=\"50%\" r=\"50%\"><stop offset=\"0%\" stop-color=\"#7c3aed\" stop-opacity=\"0.55\"></stop><stop offset=\"100%\" stop-color=\"#7c3aed\" stop-opacity=\"0\"></stop></radialGradient><radialGradient id=\"heroNebC\" cx=\"50%\" cy=\"50%\" r=\"50%\"><stop offset=\"0%\" stop-color=\"#00e5ff\" stop-opacity=\"0.40\"></stop><stop offset=\"100%\" stop-color=\"#00e5ff\" stop-opacity=\"0\"></stop></radialGradient><radialGradient id=\"heroNebM\" cx=\"50%\" cy=\"50%\" r=\"50%\"><stop offset=\"0%\" stop-color=\"#ec4899\" stop-opacity=\"0.28\"></stop><stop offset=\"100%\" stop-color=\"#ec4899\" stop-opacity=\"0\"></stop></radialGradient><radialGradient id=\"heroPlanet\" cx=\"38%\" cy=\"35%\" r=\"75%\"><stop offset=\"0%\" stop-color=\"#a8c6ff\"></stop><stop offset=\"45%\" stop-color=\"#3b5bd6\"></stop><stop offset=\"100%\" stop-color=\"#141040\"></stop></radialGradient><linearGradient id=\"heroRing\" x1=\"0\" y1=\"0\" x2=\"1\" y2=\"0\"><stop offset=\"0%\" stop-color=\"#00e5ff\" stop-opacity=\"0.15\"></stop><stop offset=\"50%\" stop-color=\"#00e5ff\" stop-opacity=\"0.95\"></stop><stop offset=\"100%\" stop-color=\"#a78bfa\" stop-opacity=\"0.25\"></stop></linearGradient><linearGradient id=\"heroShoot\" x1=\"0\" y1=\"0\" x2=\"1\" y2=\"0\"><stop offset=\"0%\" stop-color=\"#ffffff\" stop-opacity=\"0\"></stop><stop offset=\"100%\" stop-color=\"#ffffff\"></stop></linearGradient><filter id=\"heroBlur40\" x=\"-40%\" y=\"-40%\" width=\"180%\" height=\"180%\"><feGaussianBlur stdDeviation=\"40\"></feGaussianBlur></filter><clipPath id=\"heroPlanetClip\"><circle cx=\"920\" cy=\"150\" r=\"62\"></circle></clipPath></defs><ellipse cx=\"250\" cy=\"90\" rx=\"280\" ry=\"130\" fill=\"url(#heroNebP)\" filter=\"url(#heroBlur40)\"></ellipse><ellipse cx=\"1000\" cy=\"230\" rx=\"300\" ry=\"140\" fill=\"url(#heroNebC)\" filter=\"url(#heroBlur40)\"></ellipse><ellipse cx=\"600\" cy=\"40\" rx=\"220\" ry=\"90\" fill=\"url(#heroNebM)\" filter=\"url(#heroBlur40)\"></ellipse><g fill=\"#ffffff\"><circle cx=\"120\" cy=\"40\" r=\"2\" style=\"animation:twinkle 2.9s ease-in-out 0.6s infinite;\"></circle><circle cx=\"300\" cy=\"90\" r=\"1.4\" style=\"animation:twinkle 3.2s ease-in-out 1.4s infinite;\"></circle><circle cx=\"470\" cy=\"50\" r=\"2\" style=\"animation:twinkle 3.7s ease-in-out 1s infinite;\"></circle><circle cx=\"640\" cy=\"110\" r=\"1.2\" style=\"animation:twinkle 2.8s ease-in-out 2s infinite;\"></circle><circle cx=\"780\" cy=\"60\" r=\"1.7\" style=\"animation:twinkle 4.5s ease-in-out 0.5s infinite;\"></circle><circle cx=\"180\" cy=\"200\" r=\"1.6\" style=\"animation:twinkle 3.3s ease-in-out 2.5s infinite;\"></circle><circle cx=\"420\" cy=\"230\" r=\"2\" style=\"animation:twinkle 2.5s ease-in-out 1.2s infinite;\"></circle><circle cx=\"560\" cy=\"180\" r=\"1.3\" style=\"animation:twinkle 3.8s ease-in-out 0.8s infinite;\"></circle><circle cx=\"700\" cy=\"250\" r=\"1.5\" style=\"animation:twinkle 3s ease-in-out 1.8s infinite;\"></circle><circle cx=\"1080\" cy=\"70\" r=\"1.8\" style=\"animation:twinkle 4s ease-in-out 2.2s infinite;\"></circle><circle cx=\"1150\" cy=\"200\" r=\"1.4\" style=\"animation:twinkle 2.6s ease-in-out 0.4s infinite;\"></circle><circle cx=\"60\" cy=\"140\" r=\"1.8\" style=\"animation:twinkle 4.4s ease-in-out 1.6s infinite;\"></circle></g><circle cx=\"920\" cy=\"150\" r=\"118\" fill=\"none\" stroke=\"#ffffff\" stroke-opacity=\"0.15\" stroke-dasharray=\"4 9\"></circle><ellipse cx=\"920\" cy=\"150\" rx=\"112\" ry=\"26\" fill=\"none\" stroke=\"url(#heroRing)\" stroke-width=\"10\" opacity=\"0.55\" transform=\"rotate(-18 920 150)\"></ellipse><circle cx=\"920\" cy=\"150\" r=\"62\" fill=\"url(#heroPlanet)\"></circle><g clip-path=\"url(#heroPlanetClip)\"><rect x=\"920\" y=\"88\" width=\"62\" height=\"124\" fill=\"#000000\" opacity=\"0.35\"></rect><ellipse cx=\"900\" cy=\"130\" rx=\"32\" ry=\"11\" fill=\"#7dd3fc\" opacity=\"0.25\" transform=\"rotate(-18 900 130)\"></ellipse></g><path d=\"M 1025.5 114.5 A 112 26 -18 0 0 814.5 185.5\" fill=\"none\" stroke=\"url(#heroRing)\" stroke-width=\"10\" opacity=\"0.9\"></path><g transform=\"translate(1038 150)\"><rect x=\"-13\" y=\"-2.5\" width=\"10\" height=\"5\" fill=\"#38bdf8\"></rect><rect x=\"3\" y=\"-2.5\" width=\"10\" height=\"5\" fill=\"#38bdf8\"></rect><rect x=\"-3.5\" y=\"-4\" width=\"7\" height=\"8\" rx=\"2\" fill=\"#e6edf3\"></rect><circle cx=\"0\" cy=\"0\" r=\"2\" fill=\"#f472b6\"></circle></g><g><line x1=\"180\" y1=\"60\" x2=\"260\" y2=\"90\" stroke=\"url(#heroShoot)\" stroke-width=\"2.5\" stroke-linecap=\"round\"></line><circle cx=\"260\" cy=\"90\" r=\"2.5\" fill=\"#ffffff\"></circle></g></svg>", 1)
const _hoisted_6 = { class: "brand" }
const _hoisted_7 = /*#__PURE__*/_createElementVNode("b", null, "FLAREPAN", -1 /* HOISTED */)
const _hoisted_8 = [
  _hoisted_7
]
const _hoisted_9 = /*#__PURE__*/_createElementVNode("div", { class: "sub" }, "INTERSTELLAR · 星际航行者", -1 /* HOISTED */)
const _hoisted_10 = /*#__PURE__*/_createElementVNode("div", { class: "tag" }, "自托管 · 开源 · 深空航行中", -1 /* HOISTED */)
const _hoisted_11 = { class: "ctrl" }
const _hoisted_12 = { class: "ctrl-search" }
const _hoisted_13 = /*#__PURE__*/_createElementVNode("svg", {
  width: "17",
  height: "17",
  viewBox: "0 0 24 24",
  fill: "none",
  stroke: "#8b949e",
  "stroke-width": "2"
}, [
  /*#__PURE__*/_createElementVNode("circle", {
    cx: "11",
    cy: "11",
    r: "7"
  }),
  /*#__PURE__*/_createElementVNode("path", { d: "M20 20l-3.5-3.5" })
], -1 /* HOISTED */)
const _hoisted_14 = {
  key: 1,
  class: "app-bar"
}
const _hoisted_15 = /*#__PURE__*/_createElementVNode("img", {
  src: "/assets/homescreen.png",
  alt: "FlarePan",
  style: {"height":"24px"}
}, null, -1 /* HOISTED */)
const _hoisted_16 = /*#__PURE__*/_createElementVNode("h1", {
  class: "app-title",
  style: {"font-size":"20px","margin":"0 25px 0 8px","user-select":"none"}
}, "FlarePan", -1 /* HOISTED */)
const _hoisted_17 = [
  _hoisted_15,
  _hoisted_16
]
const _hoisted_18 = {
  key: 2,
  class: "chart"
}
const _hoisted_19 = { class: "crumbs" }
const _hoisted_20 = { class: "here" }
const _hoisted_21 = {
  key: 0,
  class: "chev"
}
const _hoisted_22 = ["onClick"]
const _hoisted_23 = {
  key: 1,
  class: "cur"
}
const _hoisted_24 = {
  key: 2,
  class: "chev"
}
const _hoisted_25 = { class: "lbl" }
const _hoisted_26 = { class: "num" }
const _hoisted_27 = {
  key: 3,
  style: {"margin":"20px 0","text-align":"center"}
}
const _hoisted_28 = /*#__PURE__*/_createElementVNode("span", { style: {"font-size":"20px"} }, "加载中...", -1 /* HOISTED */)
const _hoisted_29 = [
  _hoisted_28
]
const _hoisted_30 = {
  key: 4,
  style: {"margin":"20px 0","text-align":"center"}
}
const _hoisted_31 = /*#__PURE__*/_createElementVNode("span", { style: {"font-size":"20px"} }, "分享不存在或已被撤销", -1 /* HOISTED */)
const _hoisted_32 = [
  _hoisted_31
]
const _hoisted_33 = {
  key: 5,
  style: {"margin":"20px 0","text-align":"center"}
}
const _hoisted_34 = /*#__PURE__*/_createElementVNode("span", { style: {"font-size":"20px"} }, "分享已过期", -1 /* HOISTED */)
const _hoisted_35 = [
  _hoisted_34
]
const _hoisted_36 = {
  key: 6,
  class: "share-gate"
}
const _hoisted_37 = {
  class: "share-gate-icon",
  viewBox: "0 0 24 24",
  width: "56",
  height: "56",
  fill: "none",
  "aria-hidden": "true"
}
const _hoisted_38 = ["fill", "stroke"]
const _hoisted_39 = /*#__PURE__*/_createElementVNode("div", { class: "share-gate-title" }, "受保护文件夹分享", -1 /* HOISTED */)
const _hoisted_40 = /*#__PURE__*/_createElementVNode("div", { class: "share-gate-sub" }, "请输入提取码查看分享内容", -1 /* HOISTED */)
const _hoisted_41 = {
  key: 0,
  class: "share-gate-wait"
}
const _hoisted_42 = /*#__PURE__*/_createElementVNode("span", { class: "share-spinner" }, null, -1 /* HOISTED */)
const _hoisted_43 = /*#__PURE__*/_createElementVNode("span", null, "正在验证提取码…", -1 /* HOISTED */)
const _hoisted_44 = [
  _hoisted_42,
  _hoisted_43
]
const _hoisted_45 = { key: 1 }
const _hoisted_46 = {
  key: 0,
  class: "share-gate-error"
}
const _hoisted_47 = {
  key: 0,
  class: "places"
}
const _hoisted_48 = ["onMouseenter", "onTouchstart", "onClick"]
const _hoisted_49 = ["onMouseenter", "onTouchstart", "onClick"]
const _hoisted_50 = { class: "listhead" }
const _hoisted_51 = /*#__PURE__*/_createTextVNode("名称 ")
const _hoisted_52 = { class: "arr" }
const _hoisted_53 = /*#__PURE__*/_createTextVNode("大小 ")
const _hoisted_54 = { class: "arr" }
const _hoisted_55 = /*#__PURE__*/_createTextVNode("修改时间 ")
const _hoisted_56 = { class: "arr" }
const _hoisted_57 = {
  key: 0,
  class: "create-wrap"
}
const _hoisted_58 = ["aria-expanded"]
const _hoisted_59 = /*#__PURE__*/_createElementVNode("span", { class: "plus" }, [
  /*#__PURE__*/_createElementVNode("svg", {
    viewBox: "0 0 24 24",
    width: "15",
    height: "15",
    fill: "none",
    stroke: "currentColor",
    "stroke-width": "2.5",
    "stroke-linecap": "round"
  }, [
    /*#__PURE__*/_createElementVNode("path", { d: "M12 5v14M5 12h14" })
  ])
], -1 /* HOISTED */)
const _hoisted_60 = /*#__PURE__*/_createElementVNode("span", { class: "lbl" }, "新建", -1 /* HOISTED */)
const _hoisted_61 = [
  _hoisted_59,
  _hoisted_60
]
const _hoisted_62 = /*#__PURE__*/_createStaticVNode("<svg viewBox=\"0 0 24 24\" width=\"17\" height=\"17\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"2\" stroke-linecap=\"round\" stroke-linejoin=\"round\"><path d=\"M12 16V4m0 0L7 9m5-5l5 5\"></path><path d=\"M4 16v3a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-3\"></path></svg><span class=\"mi-text\"><span class=\"mi-label\">上传文件</span><span class=\"hint\">传到当前文件夹</span></span>", 2)
const _hoisted_64 = [
  _hoisted_62
]
const _hoisted_65 = /*#__PURE__*/_createStaticVNode("<svg viewBox=\"0 0 24 24\" width=\"17\" height=\"17\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"2\" stroke-linecap=\"round\" stroke-linejoin=\"round\"><path d=\"M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7z\"></path><path d=\"M12 11v6M9 14h6\"></path></svg><span class=\"mi-text\"><span class=\"mi-label\">新建文件夹</span><span class=\"hint\">在当前文件夹内创建</span></span>", 2)
const _hoisted_67 = [
  _hoisted_65
]
const _hoisted_68 = {
  key: 1,
  class: "mount-drop-mask"
}
const _hoisted_69 = /*#__PURE__*/_createTextVNode(" 松手上传到当前文件夹")
const _hoisted_70 = { key: 0 }
const _hoisted_71 = {
  key: 2,
  class: "list-loading-bar"
}
const _hoisted_72 = { class: "file-list" }
const _hoisted_73 = { key: 0 }
const _hoisted_74 = /*#__PURE__*/_createStaticVNode("<div class=\"file-icon tile-up\"><svg viewBox=\"0 0 576 512\" xmlns=\"http://www.w3.org/2000/svg\" width=\"36\" height=\"36\"><path d=\"M384 480l48 0c11.4 0 21.9-6 27.6-15.9l112-192c5.8-9.9 5.8-22.1 .1-32.1S555.5 224 544 224l-400 0c-11.4 0-21.9 6-27.6 15.9L48 357.1 48 96c0-8.8 7.2-16 16-16l117.5 0c4.2 0 8.3 1.7 11.3 4.7l26.5 26.5c21 21 49.5 32.8 79.2 32.8L416 144c8.8 0 16 7.2 16 16l0 32 48 0 0-32c0-35.3-28.7-64-64-64L298.5 96c-17 0-33.3-6.7-45.3-18.7L226.7 50.7c-12-12-28.3-18.7-45.3-18.7L64 32C28.7 32 0 60.7 0 96L0 416c0 35.3 28.7 64 64 64l23.7 0L384 480z\"></path></svg></div><div class=\"file-info-container\"><span class=\"file-name\">返回上级目录</span></div>", 2)
const _hoisted_76 = [
  _hoisted_74
]
const _hoisted_77 = ["onClick", "onContextmenu"]
const _hoisted_78 = /*#__PURE__*/_createElementVNode("div", { class: "file-icon tile-folder" }, [
  /*#__PURE__*/_createElementVNode("svg", {
    viewBox: "0 0 576 512",
    xmlns: "http://www.w3.org/2000/svg",
    width: "36",
    height: "36"
  }, [
    /*#__PURE__*/_createElementVNode("path", { d: "M384 480l48 0c11.4 0 21.9-6 27.6-15.9l112-192c5.8-9.9 5.8-22.1 .1-32.1S555.5 224 544 224l-400 0c-11.4 0-21.9 6-27.6 15.9L48 357.1 48 96c0-8.8 7.2-16 16-16l117.5 0c4.2 0 8.3 1.7 11.3 4.7l26.5 26.5c21 21 49.5 32.8 79.2 32.8L416 144c8.8 0 16 7.2 16 16l0 32 48 0 0-32c0-35.3-28.7-64-64-64L298.5 96c-17 0-33.3-6.7-45.3-18.7L226.7 50.7c-12-12-28.3-18.7-45.3-18.7L64 32C28.7 32 0 60.7 0 96L0 416c0 35.3 28.7 64 64 64l23.7 0L384 480z" })
  ])
], -1 /* HOISTED */)
const _hoisted_79 = { class: "file-info-container" }
const _hoisted_80 = ["textContent"]
const _hoisted_81 = {
  key: 0,
  class: "dav-badge"
}
const _hoisted_82 = {
  key: 1,
  class: "dav-badge"
}
const _hoisted_83 = ["onClick"]
const _hoisted_84 = {
  t: "1741761103305",
  class: "icon",
  viewBox: "0 0 1024 1024",
  version: "1.1",
  xmlns: "http://www.w3.org/2000/svg",
  "p-id": "6484",
  width: "30",
  height: "30"
}
const _hoisted_85 = ["fill"]
const _hoisted_86 = ["onClick", "onContextmenu"]
const _hoisted_87 = { class: "file-info-container" }
const _hoisted_88 = ["textContent"]
const _hoisted_89 = { class: "file-attr" }
const _hoisted_90 = {
  key: 0,
  class: "dav-badge"
}
const _hoisted_91 = {
  key: 1,
  class: "dav-badge"
}
const _hoisted_92 = ["textContent"]
const _hoisted_93 = ["textContent"]
const _hoisted_94 = ["onClick"]
const _hoisted_95 = {
  t: "1741761103305",
  class: "icon",
  viewBox: "0 0 1024 1024",
  version: "1.1",
  xmlns: "http://www.w3.org/2000/svg",
  "p-id": "6484",
  width: "30",
  height: "30"
}
const _hoisted_96 = ["fill"]
const _hoisted_97 = {
  key: 3,
  style: {"margin":"16px 0","text-align":"center"}
}
const _hoisted_98 = ["disabled"]
const _hoisted_99 = {
  key: 8,
  class: "voyager-state",
  style: {"margin":"20px 0","text-align":"center"}
}
const _hoisted_100 = /*#__PURE__*/_createElementVNode("span", { style: {"font-size":"20px"} }, "加载中...", -1 /* HOISTED */)
const _hoisted_101 = [
  _hoisted_100
]
const _hoisted_102 = {
  key: 9,
  class: "voyager-state",
  style: {"margin":"20px 0","text-align":"center"}
}
const _hoisted_103 = /*#__PURE__*/_createElementVNode("span", { style: {"font-size":"20px"} }, "该文件夹无权访问", -1 /* HOISTED */)
const _hoisted_104 = { style: {"margin-top":"10px"} }
const _hoisted_105 = {
  key: 10,
  class: "voyager-state",
  style: {"margin":"20px 0","text-align":"center"}
}
const _hoisted_106 = /*#__PURE__*/_createElementVNode("span", { style: {"font-size":"20px"} }, "加载失败，请稍后重试", -1 /* HOISTED */)
const _hoisted_107 = { style: {"margin-top":"10px"} }
const _hoisted_108 = {
  key: 11,
  class: "voyager-state",
  style: {"margin":"20px 0","text-align":"center"}
}
const _hoisted_109 = { style: {"font-size":"20px"} }
const _hoisted_110 = { style: {"margin-top":"10px"} }
const _hoisted_111 = {
  key: 12,
  class: "voyager-state",
  style: {"margin":"20px 0","text-align":"center"}
}
const _hoisted_112 = { style: {"font-size":"20px"} }
const _hoisted_113 = { style: {"margin-top":"10px"} }
const _hoisted_114 = {
  key: 13,
  class: "voyager-state",
  style: {"margin":"20px 0","text-align":"center"}
}
const _hoisted_115 = {
  class: "empty-state-art",
  viewBox: "0 0 160 120",
  "aria-hidden": "true"
}
const _hoisted_116 = /*#__PURE__*/_createElementVNode("circle", {
  cx: "48",
  cy: "30",
  r: "1.6",
  fill: "currentColor",
  opacity: "0.55"
}, null, -1 /* HOISTED */)
const _hoisted_117 = /*#__PURE__*/_createElementVNode("circle", {
  cx: "120",
  cy: "26",
  r: "1.4",
  fill: "currentColor",
  opacity: "0.5"
}, null, -1 /* HOISTED */)
const _hoisted_118 = { key: 0 }
const _hoisted_119 = /*#__PURE__*/_createStaticVNode("<ellipse cx=\"80\" cy=\"68\" rx=\"70\" ry=\"28\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1\" stroke-dasharray=\"2 6\" opacity=\"0.4\"></ellipse><path d=\"M38 64 a6 6 0 0 1 6-6 h16 l8 8 h48 a6 6 0 0 1 6 6 v32 a6 6 0 0 1-6 6 H44 a6 6 0 0 1-6-6 Z\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"2\" stroke-linejoin=\"round\"></path><path d=\"M62 30 l1.8 5 5 1.8 -5 1.8 -1.8 5 -1.8-5 -5-1.8 5-1.8 Z\" fill=\"currentColor\"></path><path d=\"M86 18 l1.4 3.8 3.8 1.4 -3.8 1.4 -1.4 3.8 -1.4-3.8 -3.8-1.4 3.8-1.4 Z\" fill=\"currentColor\" opacity=\"0.8\"></path><path d=\"M104 34 l1.3 3.4 3.4 1.3 -3.4 1.3 -1.3 3.4 -1.3-3.4 -3.4-1.3 3.4-1.3 Z\" fill=\"currentColor\" opacity=\"0.7\"></path>", 5)
const _hoisted_124 = {
  key: 0,
  fill: "none",
  stroke: "currentColor",
  "stroke-width": "2",
  "stroke-linecap": "round"
}
const _hoisted_125 = /*#__PURE__*/_createElementVNode("circle", {
  cx: "118",
  cy: "104",
  r: "10"
}, null, -1 /* HOISTED */)
const _hoisted_126 = /*#__PURE__*/_createElementVNode("path", { d: "M118 99.5 v9 M113.5 104 h9" }, null, -1 /* HOISTED */)
const _hoisted_127 = [
  _hoisted_125,
  _hoisted_126
]
const _hoisted_128 = { key: 1 }
const _hoisted_129 = /*#__PURE__*/_createElementVNode("circle", {
  cx: "70",
  cy: "60",
  r: "24",
  fill: "none",
  stroke: "currentColor",
  "stroke-width": "2"
}, null, -1 /* HOISTED */)
const _hoisted_130 = /*#__PURE__*/_createElementVNode("line", {
  x1: "88",
  y1: "78",
  x2: "106",
  y2: "96",
  stroke: "currentColor",
  "stroke-width": "2",
  "stroke-linecap": "round"
}, null, -1 /* HOISTED */)
const _hoisted_131 = /*#__PURE__*/_createElementVNode("path", {
  d: "M70 52 l1.6 4.4 4.4 1.6 -4.4 1.6 -1.6 4.4 -1.6-4.4 -4.4-1.6 4.4-1.6 Z",
  fill: "currentColor"
}, null, -1 /* HOISTED */)
const _hoisted_132 = /*#__PURE__*/_createElementVNode("path", {
  d: "M96 30 l1.3 3.4 3.4 1.3 -3.4 1.3 -1.3 3.4 -1.3-3.4 -3.4-1.3 3.4-1.3 Z",
  fill: "currentColor",
  opacity: "0.7"
}, null, -1 /* HOISTED */)
const _hoisted_133 = [
  _hoisted_129,
  _hoisted_130,
  _hoisted_131,
  _hoisted_132
]
const _hoisted_134 = { class: "empty-state-text" }
const _hoisted_135 = { class: "empty-state-sub" }
const _hoisted_136 = { class: "contextmenu-head" }
const _hoisted_137 = ["textContent"]
const _hoisted_138 = {
  key: 0,
  class: "contextmenu-list"
}
const _hoisted_139 = { key: 0 }
const _hoisted_140 = /*#__PURE__*/_createElementVNode("span", null, "复制挂载内路径", -1 /* HOISTED */)
const _hoisted_141 = [
  _hoisted_140
]
const _hoisted_142 = { key: 1 }
const _hoisted_143 = /*#__PURE__*/_createElementVNode("span", null, "重命名", -1 /* HOISTED */)
const _hoisted_144 = [
  _hoisted_143
]
const _hoisted_145 = { key: 2 }
const _hoisted_146 = /*#__PURE__*/_createElementVNode("span", null, "删除", -1 /* HOISTED */)
const _hoisted_147 = [
  _hoisted_146
]
const _hoisted_148 = { key: 3 }
const _hoisted_149 = /*#__PURE__*/_createElementVNode("span", null, "复制链接", -1 /* HOISTED */)
const _hoisted_150 = [
  _hoisted_149
]
const _hoisted_151 = {
  key: 1,
  class: "contextmenu-list"
}
const _hoisted_152 = /*#__PURE__*/_createElementVNode("span", null, "下载", -1 /* HOISTED */)
const _hoisted_153 = [
  _hoisted_152
]
const _hoisted_154 = { key: 0 }
const _hoisted_155 = /*#__PURE__*/_createElementVNode("span", null, "复制挂载内路径", -1 /* HOISTED */)
const _hoisted_156 = [
  _hoisted_155
]
const _hoisted_157 = { key: 1 }
const _hoisted_158 = /*#__PURE__*/_createElementVNode("span", null, "重命名", -1 /* HOISTED */)
const _hoisted_159 = [
  _hoisted_158
]
const _hoisted_160 = { key: 2 }
const _hoisted_161 = /*#__PURE__*/_createElementVNode("span", null, "删除", -1 /* HOISTED */)
const _hoisted_162 = [
  _hoisted_161
]
const _hoisted_163 = { key: 3 }
const _hoisted_164 = /*#__PURE__*/_createElementVNode("span", null, "复制链接", -1 /* HOISTED */)
const _hoisted_165 = [
  _hoisted_164
]
const _hoisted_166 = { class: "dav-write-dialog" }
const _hoisted_167 = /*#__PURE__*/_createElementVNode("div", { class: "dav-modal-title" }, "新建文件夹", -1 /* HOISTED */)
const _hoisted_168 = { class: "login-field" }
const _hoisted_169 = /*#__PURE__*/_createElementVNode("span", null, "文件夹名称", -1 /* HOISTED */)
const _hoisted_170 = {
  key: 0,
  class: "login-modal-error"
}
const _hoisted_171 = { class: "dav-form-btns" }
const _hoisted_172 = ["disabled"]
const _hoisted_173 = { class: "dav-write-dialog" }
const _hoisted_174 = /*#__PURE__*/_createElementVNode("div", { class: "dav-modal-title" }, "重命名", -1 /* HOISTED */)
const _hoisted_175 = { class: "login-field" }
const _hoisted_176 = /*#__PURE__*/_createElementVNode("span", null, "新名称", -1 /* HOISTED */)
const _hoisted_177 = {
  key: 0,
  class: "login-modal-error"
}
const _hoisted_178 = { class: "dav-form-btns" }
const _hoisted_179 = ["disabled"]
const _hoisted_180 = { class: "dav-write-dialog" }
const _hoisted_181 = /*#__PURE__*/_createElementVNode("div", { class: "dav-modal-title" }, "删除", -1 /* HOISTED */)
const _hoisted_182 = { class: "dav-delete-text" }
const _hoisted_183 = { class: "dav-form-btns" }
const _hoisted_184 = ["disabled"]
const _hoisted_185 = {
  key: 0,
  class: "dav-write-dialog"
}
const _hoisted_186 = /*#__PURE__*/_createElementVNode("div", { class: "dav-modal-title" }, "已存在同名文件", -1 /* HOISTED */)
const _hoisted_187 = { class: "dav-delete-text" }
const _hoisted_188 = { class: "dav-check" }
const _hoisted_189 = /*#__PURE__*/_createTextVNode(" 本次批量都这样处理")
const _hoisted_190 = { class: "dav-form-btns" }
const _hoisted_191 = {
  key: 0,
  class: "dav-write-dialog"
}
const _hoisted_192 = /*#__PURE__*/_createElementVNode("div", { class: "dav-modal-title" }, "文件已被改过", -1 /* HOISTED */)
const _hoisted_193 = { class: "dav-delete-text" }
const _hoisted_194 = { class: "dav-form-btns" }
const _hoisted_195 = { class: "mount-upload-head" }
const _hoisted_196 = { class: "mount-upload-list" }
const _hoisted_197 = ["title"]
const _hoisted_198 = { class: "mount-upload-bar" }
const _hoisted_199 = { class: "mount-upload-state" }
const _hoisted_200 = ["onClick"]
const _hoisted_201 = ["onClick"]
const _hoisted_202 = { class: "mount-tip-title" }
const _hoisted_203 = { class: "mount-tip-detail" }
const _hoisted_204 = { style: {"padding":"6px 4px 2px","font-size":"15px","font-weight":"600"} }
const _hoisted_205 = ["value"]
const _hoisted_206 = { style: {"margin-top":"12px","text-align":"right"} }
const _hoisted_207 = /*#__PURE__*/_createElementVNode("div", { class: "manual-copy-hint" }, " 长按 / 右键可手动复制上面整段地址。 ", -1 /* HOISTED */)
const _hoisted_208 = /*#__PURE__*/_createElementVNode("div", { style: {"flex":"1"} }, null, -1 /* HOISTED */)
const _hoisted_209 = {
  key: 16,
  class: "orbit"
}
const _hoisted_210 = /*#__PURE__*/_createStaticVNode("<div class=\"line l\"></div><svg class=\"planet\" width=\"34\" height=\"34\" viewBox=\"0 0 80 80\" aria-hidden=\"true\"><circle cx=\"40\" cy=\"40\" r=\"11\" fill=\"none\" stroke=\"#00e5ff\" stroke-width=\"2\"></circle><ellipse cx=\"40\" cy=\"40\" rx=\"26\" ry=\"10\" fill=\"none\" stroke=\"#a78bfa\" stroke-width=\"2\" transform=\"rotate(-20 40 40)\"></ellipse><circle cx=\"40\" cy=\"40\" r=\"5\" fill=\"#a78bfa\"></circle></svg><div class=\"line r\"></div>", 3)
const _hoisted_213 = [
  _hoisted_210
]
const _hoisted_214 = { class: "audio-prompt" }
const _hoisted_215 = /*#__PURE__*/_createElementVNode("div", { class: "audio-prompt-title" }, "播放音频", -1 /* HOISTED */)
const _hoisted_216 = { class: "audio-prompt-name" }
const _hoisted_217 = /*#__PURE__*/_createElementVNode("div", { class: "audio-prompt-text" }, "是否播放当前文件夹中的所有音频？", -1 /* HOISTED */)
const _hoisted_218 = { class: "audio-prompt-btns" }
const _hoisted_219 = /*#__PURE__*/_createElementVNode("div", { class: "login-modal-title" }, "管理员登录", -1 /* HOISTED */)
const _hoisted_220 = /*#__PURE__*/_createElementVNode("div", { class: "login-modal-sub" }, "该内容需要登录后查看", -1 /* HOISTED */)
const _hoisted_221 = { class: "login-field" }
const _hoisted_222 = /*#__PURE__*/_createElementVNode("span", null, "账号", -1 /* HOISTED */)
const _hoisted_223 = ["disabled"]
const _hoisted_224 = { class: "login-field" }
const _hoisted_225 = /*#__PURE__*/_createElementVNode("span", null, "密码", -1 /* HOISTED */)
const _hoisted_226 = ["disabled"]
const _hoisted_227 = {
  key: 0,
  class: "login-modal-error"
}
const _hoisted_228 = ["disabled"]
const _hoisted_229 = ["disabled"]
const _hoisted_230 = /*#__PURE__*/_createElementVNode("div", { class: "login-modal-hint" }, "没有账号？请使用分享链接并输入提取码进入。", -1 /* HOISTED */)
const _hoisted_231 = { class: "dav-manager" }
const _hoisted_232 = /*#__PURE__*/_createElementVNode("div", { class: "dav-modal-title" }, "挂载管理", -1 /* HOISTED */)
const _hoisted_233 = {
  key: 0,
  class: "dav-empty"
}
const _hoisted_234 = /*#__PURE__*/_createElementVNode("div", null, "还没有挂载任何 WebDAV 服务", -1 /* HOISTED */)
const _hoisted_235 = /*#__PURE__*/_createElementVNode("div", { class: "dav-empty-sub" }, "挂载只存在本机浏览器，不会上传到 FlarePan 服务器。", -1 /* HOISTED */)
const _hoisted_236 = {
  key: 1,
  class: "dav-mount-list"
}
const _hoisted_237 = ["onMouseenter"]
const _hoisted_238 = ["onTouchstart"]
const _hoisted_239 = { class: "dav-mount-name" }
const _hoisted_240 = { class: "dav-mount-url" }
const _hoisted_241 = { class: "dav-mount-status" }
const _hoisted_242 = {
  key: 0,
  class: "dav-mount-test"
}
const _hoisted_243 = { class: "dav-mount-actions" }
const _hoisted_244 = ["onClick"]
const _hoisted_245 = ["onClick"]
const _hoisted_246 = ["onClick"]
const _hoisted_247 = ["onClick"]
const _hoisted_248 = ["onClick"]
const _hoisted_249 = ["onClick"]
const _hoisted_250 = ["onMouseenter"]
const _hoisted_251 = ["onTouchstart"]
const _hoisted_252 = { class: "dav-mount-name" }
const _hoisted_253 = { class: "dav-mount-url" }
const _hoisted_254 = { class: "dav-mount-status" }
const _hoisted_255 = {
  key: 0,
  class: "dav-mount-test"
}
const _hoisted_256 = { class: "dav-mount-actions" }
const _hoisted_257 = ["onClick"]
const _hoisted_258 = ["onClick"]
const _hoisted_259 = ["onClick"]
const _hoisted_260 = ["onClick"]
const _hoisted_261 = ["onClick"]
const _hoisted_262 = /*#__PURE__*/_createElementVNode("div", { class: "dav-privacy" }, "配置与密码只保存在本机浏览器，不会上传到 FlarePan 服务器。换设备或清除浏览器数据后需重新添加。Google 授权信息与 refresh_token 同样只保存在本机浏览器；你也可以随时在 Google 账号 → 第三方访问权限里移除 FlarePan 的授权，移除后本机挂载立即失效。", -1 /* HOISTED */)
const _hoisted_263 = { class: "dav-add" }
const _hoisted_264 = { class: "dav-modal-title" }
const _hoisted_265 = {
  key: 0,
  class: "dav-tabs"
}
const _hoisted_266 = {
  key: 1,
  class: "dav-scan"
}
const _hoisted_267 = /*#__PURE__*/_createElementVNode("div", { class: "dav-scan-hint" }, "支持通用 URL 二维码与 FlarePan 二维码。猫头鹰文件分享二维码里的密码是加密的、不能直接登录，请改手动添加（密码用 Cloudreve 设置里的 WebDAV 密码）。", -1 /* HOISTED */)
const _hoisted_268 = {
  key: 0,
  class: "dav-scan-btns"
}
const _hoisted_269 = { class: "dav-scan-box" }
const _hoisted_270 = /*#__PURE__*/_createElementVNode("div", { id: "dav-scan-reader" }, null, -1 /* HOISTED */)
const _hoisted_271 = { class: "login-field" }
const _hoisted_272 = /*#__PURE__*/_createElementVNode("span", null, "或粘贴二维码内容", -1 /* HOISTED */)
const _hoisted_273 = { style: {"margin-bottom":"12px"} }
const _hoisted_274 = {
  key: 1,
  class: "login-modal-error"
}
const _hoisted_275 = {
  key: 2,
  class: "dav-parsed"
}
const _hoisted_276 = { key: 0 }
const _hoisted_277 = /*#__PURE__*/_createElementVNode("div", { class: "dav-parsed-ok" }, "⚠ 已识别：猫头鹰文件二维码", -1 /* HOISTED */)
const _hoisted_278 = /*#__PURE__*/_createElementVNode("div", { class: "dav-owl-warn-text" }, "这个二维码里的密码是加密的、无法直接登录（实测扫码登录不上）。请改手动添加：密码用 Cloudreve 设置里的 WebDAV 密码，地址和用户名已帮你填好。", -1 /* HOISTED */)
const _hoisted_279 = { class: "dav-parsed-row" }
const _hoisted_280 = /*#__PURE__*/_createElementVNode("span", null, "地址", -1 /* HOISTED */)
const _hoisted_281 = { class: "dav-parsed-row" }
const _hoisted_282 = /*#__PURE__*/_createElementVNode("span", null, "用户名", -1 /* HOISTED */)
const _hoisted_283 = { key: 1 }
const _hoisted_284 = { class: "dav-parsed-ok" }
const _hoisted_285 = /*#__PURE__*/_createTextVNode("✓ 已识别 ")
const _hoisted_286 = { class: "dav-parsed-src" }
const _hoisted_287 = { class: "login-field" }
const _hoisted_288 = /*#__PURE__*/_createElementVNode("span", null, "名称", -1 /* HOISTED */)
const _hoisted_289 = { class: "dav-parsed-row" }
const _hoisted_290 = /*#__PURE__*/_createElementVNode("span", null, "地址", -1 /* HOISTED */)
const _hoisted_291 = { class: "dav-parsed-row" }
const _hoisted_292 = /*#__PURE__*/_createElementVNode("span", null, "用户名", -1 /* HOISTED */)
const _hoisted_293 = { class: "dav-parsed-row" }
const _hoisted_294 = /*#__PURE__*/_createElementVNode("span", null, "密码", -1 /* HOISTED */)
const _hoisted_295 = { class: "dav-check" }
const _hoisted_296 = /*#__PURE__*/_createTextVNode(" 记住密码")
const _hoisted_297 = { class: "dav-check" }
const _hoisted_298 = ["checked"]
const _hoisted_299 = /*#__PURE__*/_createTextVNode(" 直连（需服务器支持 CORS，默认走中转）")
const _hoisted_300 = {
  key: 2,
  class: "dav-manual"
}
const _hoisted_301 = { class: "login-field" }
const _hoisted_302 = /*#__PURE__*/_createElementVNode("span", null, "显示名", -1 /* HOISTED */)
const _hoisted_303 = { class: "login-field" }
const _hoisted_304 = /*#__PURE__*/_createElementVNode("span", null, "服务器地址", -1 /* HOISTED */)
const _hoisted_305 = { class: "login-field" }
const _hoisted_306 = /*#__PURE__*/_createElementVNode("span", null, "用户名", -1 /* HOISTED */)
const _hoisted_307 = { class: "login-field" }
const _hoisted_308 = /*#__PURE__*/_createElementVNode("span", null, "密码", -1 /* HOISTED */)
const _hoisted_309 = { class: "dav-pass-wrap" }
const _hoisted_310 = ["type"]
const _hoisted_311 = { class: "dav-check" }
const _hoisted_312 = /*#__PURE__*/_createTextVNode(" 记住密码（关掉则每次进入时输入）")
const _hoisted_313 = { class: "dav-mode" }
const _hoisted_314 = /*#__PURE__*/_createElementVNode("span", null, "连接方式：", -1 /* HOISTED */)
const _hoisted_315 = /*#__PURE__*/_createTextVNode(" 经 FlarePan 中转（推荐）")
const _hoisted_316 = /*#__PURE__*/_createTextVNode(" 直连（需服务器支持 CORS）")
const _hoisted_317 = {
  key: 0,
  class: "login-modal-error"
}
const _hoisted_318 = {
  key: 1,
  class: "dav-test-ok"
}
const _hoisted_319 = { class: "dav-form-btns" }
const _hoisted_320 = ["disabled"]
const _hoisted_321 = {
  key: 3,
  class: "dav-manual"
}
const _hoisted_322 = /*#__PURE__*/_createElementVNode("div", { class: "dav-scan-hint" }, "用管理员配置的 Google 账号连接。首次授权会跳到 Google 登录页，同意后自动跳回。", -1 /* HOISTED */)
const _hoisted_323 = { class: "login-field" }
const _hoisted_324 = /*#__PURE__*/_createElementVNode("span", null, "显示名（可空，默认取 Google 账号名）", -1 /* HOISTED */)
const _hoisted_325 = {
  key: 0,
  class: "login-modal-error"
}
const _hoisted_326 = { class: "dav-form-btns" }
const _hoisted_327 = ["disabled"]
const _hoisted_328 = /*#__PURE__*/_createElementVNode("div", { class: "dav-privacy" }, "Google 授权信息与 refresh_token 只保存在本机浏览器，不会上传到 FlarePan 服务器。换设备或清除浏览器数据后需重新授权。你也可以随时在 Google 账号 → 第三方访问权限里移除 FlarePan 的授权。", -1 /* HOISTED */)
const _hoisted_329 = /*#__PURE__*/_createElementVNode("div", { class: "dav-privacy" }, "配置与密码只保存在本机浏览器，不会上传到 FlarePan 服务器。换设备或清除浏览器数据后需重新添加。", -1 /* HOISTED */)
const _hoisted_330 = /*#__PURE__*/_createElementVNode("div", { class: "login-modal-title" }, "输入挂载密码", -1 /* HOISTED */)
const _hoisted_331 = { class: "login-modal-sub" }
const _hoisted_332 = { class: "login-field" }
const _hoisted_333 = /*#__PURE__*/_createElementVNode("span", null, "密码", -1 /* HOISTED */)
const _hoisted_334 = {
  key: 0,
  class: "login-modal-error"
}
const _hoisted_335 = /*#__PURE__*/_createElementVNode("button", {
  type: "submit",
  class: "login-modal-primary"
}, "进入", -1 /* HOISTED */)
const _hoisted_336 = { class: "dav-share" }
const _hoisted_337 = /*#__PURE__*/_createElementVNode("div", { class: "dav-modal-title" }, "分享挂载二维码", -1 /* HOISTED */)
const _hoisted_338 = {
  key: 0,
  class: "dav-share-name"
}
const _hoisted_339 = { class: "dav-tabs" }
const _hoisted_340 = {
  key: 1,
  class: "dav-share-cleared"
}
const _hoisted_341 = /*#__PURE__*/_createTextVNode(" 该二维码已清除。如需再次显示，请点“再次显示”。 ")
const _hoisted_342 = { style: {"margin-top":"12px"} }
const _hoisted_343 = { key: 2 }
const _hoisted_344 = {
  ref: "shareQrBox",
  class: "dav-qr-box"
}
const _hoisted_345 = {
  key: 0,
  class: "dav-share-err"
}
const _hoisted_346 = /*#__PURE__*/_createElementVNode("div", { class: "dav-share-warn" }, "含密码的二维码拍照即泄露：不要截图外发；对方扫完请点“清除”。", -1 /* HOISTED */)
const _hoisted_347 = { class: "dav-form-btns" }

function render(_ctx, _cache) {
  const _component_AdminView = _resolveComponent("AdminView")
  const _component_MimeIcon = _resolveComponent("MimeIcon")
  const _component_Dialog = _resolveComponent("Dialog")
  const _component_Footer = _resolveComponent("Footer")
  const _component_AudioPlayer = _resolveComponent("AudioPlayer")
  const _component_VideoPlayer = _resolveComponent("VideoPlayer")
  const _component_PdfPreview = _resolveComponent("PdfPreview")
  const _component_TextPreview = _resolveComponent("TextPreview")
  const _component_ImagePreview = _resolveComponent("ImagePreview")
  const _component_InfoPreview = _resolveComponent("InfoPreview")

  return (_ctx.isAdminPage)
    ? (_openBlock(), _createBlock(_component_AdminView, { key: 0 }))
    : (_openBlock(), _createElementBlock("div", {
        key: 1,
        class: "main",
        ref: "mainScroll",
        onDragenter: _cache[138] || (_cache[138] = _withModifiers(() => {}, ["prevent"])),
        onDragover: _cache[139] || (_cache[139] = _withModifiers(() => {}, ["prevent"])),
        onTouchstart: _cache[140] || (_cache[140] = (...args) => (_ctx.onPtrTouchStart && _ctx.onPtrTouchStart(...args))),
        onTouchmove: _cache[141] || (_cache[141] = (...args) => (_ctx.onPtrTouchMove && _ctx.onPtrTouchMove(...args))),
        onTouchend: _cache[142] || (_cache[142] = (...args) => (_ctx.onPtrTouchEnd && _ctx.onPtrTouchEnd(...args))),
        onTouchcancel: _cache[143] || (_cache[143] = (...args) => (_ctx.onPtrTouchEnd && _ctx.onPtrTouchEnd(...args))),
        style: _normalizeStyle({ backgroundImage: _ctx.isStarship ? undefined : `url('${_ctx.backgroundImageUrl}')`, paddingBottom: _ctx.playerQueue.length ? 'var(--ap-reserve, 76px)' : '' })
      }, [
        _createElementVNode("div", {
          class: _normalizeClass(["ptr-indicator", { 'ptr-pulling': _ctx.ptrState === 'pulling' }]),
          style: _normalizeStyle({ height: _ctx.ptrHeight + 'px' }),
          "aria-hidden": "true"
        }, [
          (_ctx.ptrState === 'refreshing')
            ? (_openBlock(), _createElementBlock("span", _hoisted_1))
            : _createCommentVNode("v-if", true),
          _createElementVNode("span", _hoisted_2, _toDisplayString(_ctx.ptrLabel), 1 /* TEXT */)
        ], 6 /* CLASS, STYLE */),
        (_ctx.isStarship)
          ? (_openBlock(), _createElementBlock(_Fragment, { key: 0 }, [
              _createElementVNode("div", _hoisted_3, [
                _createElementVNode("div", _hoisted_4, [
                  _hoisted_5,
                  _createElementVNode("div", _hoisted_6, [
                    _createElementVNode("a", {
                      class: "brand-home",
                      href: "/",
                      title: "回到网盘首页",
                      "aria-label": "回到网盘首页",
                      onClick: _cache[0] || (_cache[0] = _withModifiers((...args) => (_ctx.goHome && _ctx.goHome(...args)), ["prevent"]))
                    }, _hoisted_8),
                    _hoisted_9,
                    _hoisted_10
                  ])
                ])
              ]),
              _createElementVNode("div", _hoisted_11, [
                _createElementVNode("a", {
                  class: "logo-chip",
                  href: "/",
                  title: "回到网盘首页",
                  "aria-label": "回到网盘首页",
                  onClick: _cache[1] || (_cache[1] = _withModifiers((...args) => (_ctx.goHome && _ctx.goHome(...args)), ["prevent"]))
                }, "⌖"),
                _createElementVNode("label", _hoisted_12, [
                  _hoisted_13,
                  _withDirectives(_createElementVNode("input", {
                    type: "search",
                    "onUpdate:modelValue": _cache[2] || (_cache[2] = $event => ((_ctx.search) = $event)),
                    "aria-label": "Search",
                    placeholder: "在星图中检索文件…"
                  }, null, 512 /* NEED_PATCH */), [
                    [_vModelText, _ctx.search]
                  ])
                ])
              ])
            ], 64 /* STABLE_FRAGMENT */))
          : (_openBlock(), _createElementBlock("div", _hoisted_14, [
              _createElementVNode("a", {
                class: "app-title-container",
                style: {"display":"flex","align-items":"center"},
                href: "/",
                title: "回到网盘首页",
                "aria-label": "回到网盘首页",
                onClick: _cache[3] || (_cache[3] = _withModifiers((...args) => (_ctx.goHome && _ctx.goHome(...args)), ["prevent"]))
              }, _hoisted_17),
              _withDirectives(_createElementVNode("input", {
                type: "search",
                "onUpdate:modelValue": _cache[4] || (_cache[4] = $event => ((_ctx.search) = $event)),
                "aria-label": "Search",
                placeholder: "🍿 输入以全局搜索文件"
              }, null, 512 /* NEED_PATCH */), [
                [_vModelText, _ctx.search]
              ])
            ])),
        (_ctx.isStarship && (!_ctx.shareMode || _ctx.shareState === 'ready'))
          ? (_openBlock(), _createElementBlock("div", _hoisted_18, [
              _createElementVNode("nav", _hoisted_19, [
                _createCommentVNode(" 根级是当前地名纯文本（IA：位置切换已移到位置标签栏，\n             面包屑只剩文件夹路径，不再是下拉）。 "),
                _createElementVNode("span", _hoisted_20, _toDisplayString(_ctx.crumbs[0].label), 1 /* TEXT */),
                (_ctx.crumbs.length > 1)
                  ? (_openBlock(), _createElementBlock("span", _hoisted_21, "▸"))
                  : _createCommentVNode("v-if", true),
                (_openBlock(true), _createElementBlock(_Fragment, null, _renderList(_ctx.crumbs.slice(1), (c, i) => {
                  return (_openBlock(), _createElementBlock(_Fragment, {
                    key: _ctx.activeDriveMount ? 'drive-' + c.driveId : c.path
                  }, [
                    (i < _ctx.crumbs.length - 2)
                      ? (_openBlock(), _createElementBlock("a", {
                          key: 0,
                          href: "#",
                          onClick: _withModifiers($event => (_ctx.crumbClick(c)), ["prevent"])
                        }, _toDisplayString(c.label), 9 /* TEXT, PROPS */, _hoisted_22))
                      : (_openBlock(), _createElementBlock("span", _hoisted_23, _toDisplayString(c.label), 1 /* TEXT */)),
                    (i < _ctx.crumbs.length - 2)
                      ? (_openBlock(), _createElementBlock("span", _hoisted_24, "▸"))
                      : _createCommentVNode("v-if", true)
                  ], 64 /* STABLE_FRAGMENT */))
                }), 128 /* KEYED_FRAGMENT */))
              ]),
              _createElementVNode("div", {
                class: "ship",
                onMouseenter: _cache[5] || (_cache[5] = $event => (_ctx.showMountTip(_ctx.activeLocationMount, $event.currentTarget))),
                onMouseleave: _cache[6] || (_cache[6] = (...args) => (_ctx.hideMountTip && _ctx.hideMountTip(...args))),
                onTouchstart: _cache[7] || (_cache[7] = $event => (_ctx.onMountTipTouchStart(_ctx.activeLocationMount, $event))),
                onTouchend: _cache[8] || (_cache[8] = (...args) => (_ctx.onMountTipTouchEnd && _ctx.onMountTipTouchEnd(...args))),
                onTouchcancel: _cache[9] || (_cache[9] = (...args) => (_ctx.onMountTipTouchEnd && _ctx.onMountTipTouchEnd(...args)))
              }, [
                _createElementVNode("span", {
                  class: _normalizeClass(["dot", _ctx.shipDotClass])
                }, null, 2 /* CLASS */),
                _createElementVNode("span", _hoisted_25, _toDisplayString(_ctx.shipLabel), 1 /* TEXT */),
                _createElementVNode("span", _hoisted_26, "v" + _toDisplayString(_ctx.appVersion), 1 /* TEXT */)
              ], 32 /* HYDRATE_EVENTS */)
            ]))
          : _createCommentVNode("v-if", true),
        (_ctx.shareMode && _ctx.shareState === 'loading')
          ? (_openBlock(), _createElementBlock("div", _hoisted_27, _hoisted_29))
          : (_ctx.shareMode && _ctx.shareState === 'invalid')
            ? (_openBlock(), _createElementBlock("div", _hoisted_30, _hoisted_32))
            : (_ctx.shareMode && _ctx.shareState === 'expired')
              ? (_openBlock(), _createElementBlock("div", _hoisted_33, _hoisted_35))
              : (_ctx.shareMode && _ctx.shareState === 'code')
                ? (_openBlock(), _createElementBlock("div", _hoisted_36, [
                    (_openBlock(), _createElementBlock("svg", _hoisted_37, [
                      _createElementVNode("path", {
                        d: "M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7z",
                        fill: _ctx.isStarship ? 'rgba(0, 229, 255, 0.15)' : 'rgba(57, 144, 155, 0.15)',
                        stroke: _ctx.isStarship ? '#00e5ff' : 'rgb(57, 144, 155)',
                        "stroke-width": "1.5",
                        "stroke-linejoin": "round"
                      }, null, 8 /* PROPS */, _hoisted_38)
                    ])),
                    _hoisted_39,
                    _hoisted_40,
                    (_ctx.shareBusy)
                      ? (_openBlock(), _createElementBlock("div", _hoisted_41, _hoisted_44))
                      : (_openBlock(), _createElementBlock("div", _hoisted_45, [
                          _withDirectives(_createElementVNode("input", {
                            "onUpdate:modelValue": _cache[10] || (_cache[10] = $event => ((_ctx.shareCode) = $event)),
                            maxlength: "8",
                            placeholder: "提取码",
                            onKeyup: _cache[11] || (_cache[11] = _withKeys((...args) => (_ctx.submitShareCode && _ctx.submitShareCode(...args)), ["enter"])),
                            class: "share-code-input"
                          }, null, 544 /* HYDRATE_EVENTS, NEED_PATCH */), [
                            [_vModelText, _ctx.shareCode]
                          ]),
                          _createElementVNode("div", null, [
                            _createElementVNode("button", {
                              onClick: _cache[12] || (_cache[12] = (...args) => (_ctx.submitShareCode && _ctx.submitShareCode(...args))),
                              class: "share-enter-btn"
                            }, "进入")
                          ]),
                          (_ctx.shareError)
                            ? (_openBlock(), _createElementBlock("div", _hoisted_46, _toDisplayString(_ctx.shareError), 1 /* TEXT */))
                            : _createCommentVNode("v-if", true)
                        ]))
                  ]))
                : _createCommentVNode("v-if", true),
        (!_ctx.shareMode || _ctx.shareState === 'ready')
          ? (_openBlock(), _createElementBlock("div", {
              key: 7,
              class: "file-list-container",
              ref: "listWrap",
              onDragenter: _cache[33] || (_cache[33] = (...args) => (_ctx.onMountDragEnter && _ctx.onMountDragEnter(...args))),
              onDragleave: _cache[34] || (_cache[34] = (...args) => (_ctx.onMountDragLeave && _ctx.onMountDragLeave(...args))),
              onDragover: _cache[35] || (_cache[35] = _withModifiers(() => {}, ["prevent"])),
              onDrop: _cache[36] || (_cache[36] = (...args) => (_ctx.onMountDrop && _ctx.onMountDrop(...args)))
            }, [
              _createCommentVNode(" 位置标签栏（IA）：[我的网盘] [挂载…] [+] [管理]，常驻渲染\n           （零挂载时也显示“我的网盘”与“＋”，页面不显空）；\n           点一下即切换位置（复用 switchLocation）。状态点复用\n           已落地的那套（绿点自身闪烁、断连灰点不闪、悬停说明）。\n           位置：面板顶部，两套皮肤共用（原皮肤没有面包屑行，\n           星际皮肤的面包屑在 .chart 行里另有去处，见上）。 "),
              (!_ctx.shareMode)
                ? (_openBlock(), _createElementBlock("div", _hoisted_47, [
                    _createElementVNode("div", {
                      class: "places-scroll",
                      ref: "placesScroll",
                      onScroll: _cache[21] || (_cache[21] = (...args) => (_ctx.updatePlacesFade && _ctx.updatePlacesFade(...args)))
                    }, [
                      _createElementVNode("button", {
                        class: _normalizeClass(["chip", { on: !_ctx.activeLocationMount }]),
                        onClick: _cache[13] || (_cache[13] = $event => (_ctx.switchLocation('', '')))
                      }, "我的网盘", 2 /* CLASS */),
                      (_openBlock(true), _createElementBlock(_Fragment, null, _renderList(_ctx.davMounts, (m) => {
                        return (_openBlock(), _createElementBlock("button", {
                          key: 'dav-' + m.id,
                          class: _normalizeClass(["chip", { on: _ctx.activeMountId === m.id }]),
                          onMouseenter: $event => (_ctx.showMountTip(m, $event.currentTarget)),
                          onMouseleave: _cache[14] || (_cache[14] = (...args) => (_ctx.hideMountTip && _ctx.hideMountTip(...args))),
                          onTouchstart: $event => (_ctx.onMountTipTouchStart(m, $event)),
                          onTouchend: _cache[15] || (_cache[15] = (...args) => (_ctx.onMountTipTouchEnd && _ctx.onMountTipTouchEnd(...args))),
                          onTouchcancel: _cache[16] || (_cache[16] = (...args) => (_ctx.onMountTipTouchEnd && _ctx.onMountTipTouchEnd(...args))),
                          onClick: $event => (_ctx.switchLocation(m.id, 'dav'))
                        }, [
                          _createElementVNode("span", {
                            class: _normalizeClass(["loc-dot", _ctx.mountDotClass(m)])
                          }, null, 2 /* CLASS */),
                          _createTextVNode(_toDisplayString(m.name), 1 /* TEXT */)
                        ], 42 /* CLASS, PROPS, HYDRATE_EVENTS */, _hoisted_48))
                      }), 128 /* KEYED_FRAGMENT */)),
                      (_openBlock(true), _createElementBlock(_Fragment, null, _renderList(_ctx.driveMounts, (m) => {
                        return (_openBlock(), _createElementBlock("button", {
                          key: 'drive-' + m.id,
                          class: _normalizeClass(["chip", { on: _ctx.activeDriveMountId === m.id }]),
                          onMouseenter: $event => (_ctx.showMountTip(m, $event.currentTarget)),
                          onMouseleave: _cache[17] || (_cache[17] = (...args) => (_ctx.hideMountTip && _ctx.hideMountTip(...args))),
                          onTouchstart: $event => (_ctx.onMountTipTouchStart(m, $event)),
                          onTouchend: _cache[18] || (_cache[18] = (...args) => (_ctx.onMountTipTouchEnd && _ctx.onMountTipTouchEnd(...args))),
                          onTouchcancel: _cache[19] || (_cache[19] = (...args) => (_ctx.onMountTipTouchEnd && _ctx.onMountTipTouchEnd(...args))),
                          onClick: $event => (_ctx.switchLocation(m.id, 'drive'))
                        }, [
                          _createElementVNode("span", {
                            class: _normalizeClass(["loc-dot", _ctx.mountDotClass(m)])
                          }, null, 2 /* CLASS */),
                          _createTextVNode(_toDisplayString(m.name), 1 /* TEXT */)
                        ], 42 /* CLASS, PROPS, HYDRATE_EVENTS */, _hoisted_49))
                      }), 128 /* KEYED_FRAGMENT */)),
                      _createElementVNode("button", {
                        class: "chip add",
                        title: "添加挂载",
                        onClick: _cache[20] || (_cache[20] = (...args) => (_ctx.openAddMount && _ctx.openAddMount(...args)))
                      }, "＋")
                    ], 544 /* HYDRATE_EVENTS, NEED_PATCH */),
                    (_ctx.davMounts.length || _ctx.driveMounts.length)
                      ? (_openBlock(), _createElementBlock("button", {
                          key: 0,
                          class: "chip manage",
                          onClick: _cache[22] || (_cache[22] = (...args) => (_ctx.openMountManager && _ctx.openMountManager(...args)))
                        }, "管理"))
                      : _createCommentVNode("v-if", true)
                  ]))
                : _createCommentVNode("v-if", true),
              _createCommentVNode(" 列表头就是排序控件（IA）：点一列按该列排，再点反向；\n           当前列带箭头。每位置的排序各自记忆（pan-sort:<place>）。 "),
              _createElementVNode("div", _hoisted_50, [
                _createElementVNode("button", {
                  class: _normalizeClass(["lh-name", { on: _ctx.sortKey === 'name' }]),
                  onClick: _cache[23] || (_cache[23] = $event => (_ctx.onSortHeader('name')))
                }, [
                  _hoisted_51,
                  _createElementVNode("span", _hoisted_52, _toDisplayString(_ctx.sortArrow('name')), 1 /* TEXT */)
                ], 2 /* CLASS */),
                _createElementVNode("button", {
                  class: _normalizeClass(["lh-size", { on: _ctx.sortKey === 'size' }]),
                  onClick: _cache[24] || (_cache[24] = $event => (_ctx.onSortHeader('size')))
                }, [
                  _hoisted_53,
                  _createElementVNode("span", _hoisted_54, _toDisplayString(_ctx.sortArrow('size')), 1 /* TEXT */)
                ], 2 /* CLASS */),
                _createElementVNode("button", {
                  class: _normalizeClass(["lh-date", { on: _ctx.sortKey === 'date' }]),
                  onClick: _cache[25] || (_cache[25] = $event => (_ctx.onSortHeader('date')))
                }, [
                  _hoisted_55,
                  _createElementVNode("span", _hoisted_56, _toDisplayString(_ctx.sortArrow('date')), 1 /* TEXT */)
                ], 2 /* CLASS */),
                _createCommentVNode(" 挂载内新建入口（二阶段）：列表头右端液态玻璃「＋ 新建」钮，\n             点开是玻璃下拉菜单（上传文件 / 新建文件夹）。只在挂载内渲染；\n             桌面与手机同一套交互（手机上只剩 ＋ 圆钮）。 "),
                (_ctx.activeMount && !_ctx.shareMode)
                  ? (_openBlock(), _createElementBlock("div", _hoisted_57, [
                      _createElementVNode("button", {
                        class: _normalizeClass(["create-btn", { open: _ctx.showCreateMenu }]),
                        onClick: _cache[26] || (_cache[26] = _withModifiers((...args) => (_ctx.toggleCreateMenu && _ctx.toggleCreateMenu(...args)), ["stop"])),
                        "aria-haspopup": "true",
                        "aria-expanded": _ctx.showCreateMenu ? 'true' : 'false'
                      }, _hoisted_61, 10 /* CLASS, PROPS */, _hoisted_58),
                      _createElementVNode("div", {
                        class: _normalizeClass(["create-menu", { open: _ctx.showCreateMenu }]),
                        role: "menu"
                      }, [
                        _createElementVNode("button", {
                          role: "menuitem",
                          onClick: _cache[27] || (_cache[27] = $event => (_ctx.pickCreate('upload')))
                        }, _hoisted_64),
                        _createElementVNode("button", {
                          role: "menuitem",
                          onClick: _cache[28] || (_cache[28] = $event => (_ctx.pickCreate('mkdir')))
                        }, _hoisted_67)
                      ], 2 /* CLASS */),
                      _createElementVNode("input", {
                        ref: "mountFileInput",
                        type: "file",
                        multiple: "",
                        style: {"display":"none"},
                        onChange: _cache[29] || (_cache[29] = (...args) => (_ctx.onMountFilePicked && _ctx.onMountFilePicked(...args)))
                      }, null, 544 /* HYDRATE_EVENTS, NEED_PATCH */)
                    ]))
                  : _createCommentVNode("v-if", true)
              ]),
              (_ctx.dragOver && _ctx.activeMount && !_ctx.shareMode)
                ? (_openBlock(), _createElementBlock("div", _hoisted_68, [
                    _hoisted_69,
                    (_ctx.dragFileCount)
                      ? (_openBlock(), _createElementBlock("span", _hoisted_70, " · " + _toDisplayString(_ctx.dragFileCount) + " 个文件", 1 /* TEXT */))
                      : _createCommentVNode("v-if", true)
                  ]))
                : _createCommentVNode("v-if", true),
              (_ctx.navLoading)
                ? (_openBlock(), _createElementBlock("div", _hoisted_71))
                : _createCommentVNode("v-if", true),
              _createElementVNode("ul", _hoisted_72, [
                ((_ctx.cwd !== '' || (_ctx.activeDriveMount && _ctx.driveFolderId !== 'root')) && (!_ctx.shareMode || _ctx.cwd !== _ctx.shareRoot))
                  ? (_openBlock(), _createElementBlock("li", _hoisted_73, [
                      _createElementVNode("div", {
                        tabindex: "0",
                        class: "file-item",
                        onClick: _cache[30] || (_cache[30] = (...args) => (_ctx.onUpRowClick && _ctx.onUpRowClick(...args))),
                        onContextmenu: _cache[31] || (_cache[31] = _withModifiers(() => {}, ["prevent"]))
                      }, _hoisted_76, 32 /* HYDRATE_EVENTS */)
                    ]))
                  : _createCommentVNode("v-if", true),
                (_openBlock(true), _createElementBlock(_Fragment, null, _renderList(_ctx.filteredFolders, (folder) => {
                  return (_openBlock(), _createElementBlock("li", {
                    key: _ctx.folderKey(folder)
                  }, [
                    _createElementVNode("div", {
                      tabindex: "0",
                      class: "file-item",
                      onClick: $event => (_ctx.onFolderClick(folder)),
                      onContextmenu: _withModifiers($event => (_ctx.onFolderContextMenu(folder)), ["prevent"])
                    }, [
                      _hoisted_78,
                      _createElementVNode("div", _hoisted_79, [
                        _createElementVNode("span", {
                          class: "file-name",
                          textContent: _toDisplayString(_ctx.folderDisplayName(folder))
                        }, null, 8 /* PROPS */, _hoisted_80),
                        (_ctx.activeMount)
                          ? (_openBlock(), _createElementBlock("span", _hoisted_81, _toDisplayString(_ctx.activeMountName), 1 /* TEXT */))
                          : _createCommentVNode("v-if", true),
                        (_ctx.activeDriveMount)
                          ? (_openBlock(), _createElementBlock("span", _hoisted_82, "Google Drive"))
                          : _createCommentVNode("v-if", true)
                      ]),
                      (!_ctx.shareMode && !_ctx.isDriveFolderObj(folder))
                        ? (_openBlock(), _createElementBlock("div", {
                            key: 0,
                            style: {"margin-right":"10px"},
                            class: "iconbtn",
                            onClick: _withModifiers($event => {
              _ctx.showContextMenu = true;
            _ctx.focusedItem = folder;
            }, ["stop"])
                          }, [
                            (_openBlock(), _createElementBlock("svg", _hoisted_84, [
                              _createElementVNode("path", {
                                d: "M341.333333 533.333333a128 128 0 0 1 128 128v149.333334a128 128 0 0 1-128 128H192a128 128 0 0 1-128-128v-149.333334a128 128 0 0 1 128-128h149.333333z m469.333334 0a128 128 0 0 1 128 128v149.333334a128 128 0 0 1-128 128h-149.333334a128 128 0 0 1-128-128v-149.333334a128 128 0 0 1 128-128h149.333334z m-469.333334 64H192a64 64 0 0 0-63.893333 60.245334L128 661.333333v149.333334a64 64 0 0 0 60.245333 63.893333L192 874.666667h149.333333a64 64 0 0 0 63.893334-60.245334L405.333333 810.666667v-149.333334a64 64 0 0 0-60.245333-63.893333L341.333333 597.333333z m469.333334 0h-149.333334a64 64 0 0 0-63.893333 60.245334L597.333333 661.333333v149.333334a64 64 0 0 0 60.245334 63.893333L661.333333 874.666667h149.333334a64 64 0 0 0 63.893333-60.245334L874.666667 810.666667v-149.333334a64 64 0 0 0-60.245334-63.893333L810.666667 597.333333zM341.333333 64a128 128 0 0 1 128 128v149.333333a128 128 0 0 1-128 128H192a128 128 0 0 1-128-128V192a128 128 0 0 1 128-128h149.333333z m469.333334 0a128 128 0 0 1 128 128v149.333333a128 128 0 0 1-128 128h-149.333334a128 128 0 0 1-128-128V192a128 128 0 0 1 128-128h149.333334zM341.333333 128H192a64 64 0 0 0-63.893333 60.245333L128 192v149.333333a64 64 0 0 0 60.245333 63.893334L192 405.333333h149.333333a64 64 0 0 0 63.893334-60.245333L405.333333 341.333333V192a64 64 0 0 0-60.245333-63.893333L341.333333 128z m469.333334 0h-149.333334a64 64 0 0 0-63.893333 60.245333L597.333333 192v149.333333a64 64 0 0 0 60.245334 63.893334L661.333333 405.333333h149.333334a64 64 0 0 0 63.893333-60.245333L874.666667 341.333333V192a64 64 0 0 0-60.245334-63.893333L810.666667 128z",
                                fill: _ctx.isStarship ? '#c9d1d9' : '#2c2c2c',
                                "p-id": "6485"
                              }, null, 8 /* PROPS */, _hoisted_85)
                            ]))
                          ], 8 /* PROPS */, _hoisted_83))
                        : _createCommentVNode("v-if", true)
                    ], 40 /* PROPS, HYDRATE_EVENTS */, _hoisted_77)
                  ]))
                }), 128 /* KEYED_FRAGMENT */)),
                (_openBlock(true), _createElementBlock(_Fragment, null, _renderList(_ctx.filteredFiles, (file) => {
                  return (_openBlock(), _createElementBlock("li", {
                    key: file.key
                  }, [
                    _createElementVNode("div", {
                      onClick: $event => (_ctx.openFile(file)),
                      onContextmenu: _withModifiers($event => {
            _ctx.showContextMenu = true;
          _ctx.focusedItem = file;}, ["prevent"]),
                      class: "file-item",
                      style: {"position":"relative"}
                    }, [
                      _createVNode(_component_MimeIcon, {
                        "content-type": _ctx.fileContentType(file),
                        thumbnail: file.customMetadata && file.customMetadata.thumbnail
              ? `/raw/_$flaredrive$/thumbnails/${file.customMetadata.thumbnail}.png`
              : null
              
                      }, null, 8 /* PROPS */, ["content-type", "thumbnail"]),
                      _createElementVNode("div", _hoisted_87, [
                        _createElementVNode("div", {
                          class: "file-name",
                          textContent: _toDisplayString(_ctx.fileDisplayName(file))
                        }, null, 8 /* PROPS */, _hoisted_88),
                        _createElementVNode("div", _hoisted_89, [
                          (_ctx.activeMount)
                            ? (_openBlock(), _createElementBlock("span", _hoisted_90, _toDisplayString(_ctx.activeMountName), 1 /* TEXT */))
                            : _createCommentVNode("v-if", true),
                          (_ctx.activeDriveMount)
                            ? (_openBlock(), _createElementBlock("span", _hoisted_91, "Google Drive"))
                            : _createCommentVNode("v-if", true),
                          _createElementVNode("span", {
                            textContent: _toDisplayString(new Date(file.uploaded).toLocaleString('zh-CN', { hour12: false }))
                          }, null, 8 /* PROPS */, _hoisted_92),
                          _createElementVNode("span", {
                            textContent: _toDisplayString(_ctx.fileSizeText(file))
                          }, null, 8 /* PROPS */, _hoisted_93)
                        ])
                      ]),
                      (!_ctx.shareMode)
                        ? (_openBlock(), _createElementBlock("div", {
                            key: 0,
                            style: {"margin-right":"10px"},
                            class: "iconbtn",
                            onClick: _withModifiers($event => {
              _ctx.showContextMenu = true;
            _ctx.focusedItem = file;
            }, ["stop"])
                          }, [
                            (_openBlock(), _createElementBlock("svg", _hoisted_95, [
                              _createElementVNode("path", {
                                d: "M341.333333 533.333333a128 128 0 0 1 128 128v149.333334a128 128 0 0 1-128 128H192a128 128 0 0 1-128-128v-149.333334a128 128 0 0 1 128-128h149.333333z m469.333334 0a128 128 0 0 1 128 128v149.333334a128 128 0 0 1-128 128h-149.333334a128 128 0 0 1-128-128v-149.333334a128 128 0 0 1 128-128h149.333334z m-469.333334 64H192a64 64 0 0 0-63.893333 60.245334L128 661.333333v149.333334a64 64 0 0 0 60.245333 63.893333L192 874.666667h149.333333a64 64 0 0 0 63.893334-60.245334L405.333333 810.666667v-149.333334a64 64 0 0 0-60.245333-63.893333L341.333333 597.333333z m469.333334 0h-149.333334a64 64 0 0 0-63.893333 60.245334L597.333333 661.333333v149.333334a64 64 0 0 0 60.245334 63.893333L661.333333 874.666667h149.333334a64 64 0 0 0 63.893333-60.245334L874.666667 810.666667v-149.333334a64 64 0 0 0-60.245334-63.893333L810.666667 597.333333zM341.333333 64a128 128 0 0 1 128 128v149.333333a128 128 0 0 1-128 128H192a128 128 0 0 1-128-128V192a128 128 0 0 1 128-128h149.333333z m469.333334 0a128 128 0 0 1 128 128v149.333333a128 128 0 0 1-128 128h-149.333334a128 128 0 0 1-128-128V192a128 128 0 0 1 128-128h149.333334zM341.333333 128H192a64 64 0 0 0-63.893333 60.245333L128 192v149.333333a64 64 0 0 0 60.245333 63.893334L192 405.333333h149.333333a64 64 0 0 0 63.893334-60.245333L405.333333 341.333333V192a64 64 0 0 0-60.245333-63.893333L341.333333 128z m469.333334 0h-149.333334a64 64 0 0 0-63.893333 60.245333L597.333333 192v149.333333a64 64 0 0 0 60.245334 63.893334L661.333333 405.333333h149.333334a64 64 0 0 0 63.893333-60.245333L874.666667 341.333333V192a64 64 0 0 0-60.245334-63.893333L810.666667 128z",
                                fill: _ctx.isStarship ? '#c9d1d9' : '#2c2c2c',
                                "p-id": "6485"
                              }, null, 8 /* PROPS */, _hoisted_96)
                            ]))
                          ], 8 /* PROPS */, _hoisted_94))
                        : _createCommentVNode("v-if", true)
                    ], 40 /* PROPS, HYDRATE_EVENTS */, _hoisted_86)
                  ]))
                }), 128 /* KEYED_FRAGMENT */))
              ]),
              (_ctx.activeDriveMount && _ctx.driveNextPageToken)
                ? (_openBlock(), _createElementBlock("div", _hoisted_97, [
                    _createElementVNode("button", {
                      onClick: _cache[32] || (_cache[32] = (...args) => (_ctx.loadMoreDriveFiles && _ctx.loadMoreDriveFiles(...args))),
                      disabled: _ctx.driveLoadMoreBusy,
                      class: "voyager-retry",
                      style: {"padding":"8px 20px"}
                    }, _toDisplayString(_ctx.driveLoadMoreBusy ? '加载中…' : '加载更多'), 9 /* TEXT, PROPS */, _hoisted_98)
                  ]))
                : _createCommentVNode("v-if", true)
            ], 544 /* HYDRATE_EVENTS, NEED_PATCH */))
          : _createCommentVNode("v-if", true),
        (_ctx.loading && (!_ctx.shareMode || _ctx.shareState === 'ready'))
          ? (_openBlock(), _createElementBlock("div", _hoisted_99, _hoisted_101))
          : (_ctx.loadError === 'forbidden' && (!_ctx.shareMode || _ctx.shareState === 'ready'))
            ? (_openBlock(), _createElementBlock("div", _hoisted_102, [
                _hoisted_103,
                _createElementVNode("div", _hoisted_104, [
                  _createElementVNode("button", {
                    onClick: _cache[37] || (_cache[37] = $event => (_ctx.openLoginModal(() => _ctx.fetchFiles()))),
                    class: "voyager-retry",
                    style: {"padding":"8px 20px"}
                  }, "登录后查看")
                ])
              ]))
            : (_ctx.loadError && (!_ctx.shareMode || _ctx.shareState === 'ready'))
              ? (_openBlock(), _createElementBlock("div", _hoisted_105, [
                  _hoisted_106,
                  _createElementVNode("div", _hoisted_107, [
                    _createElementVNode("button", {
                      onClick: _cache[38] || (_cache[38] = (...args) => (_ctx.fetchFiles && _ctx.fetchFiles(...args))),
                      class: "voyager-retry",
                      style: {"padding":"8px 20px"}
                    }, "重试")
                  ])
                ]))
              : (_ctx.activeMount && _ctx.mountLoadError && (!_ctx.shareMode || _ctx.shareState === 'ready'))
                ? (_openBlock(), _createElementBlock("div", _hoisted_108, [
                    _createElementVNode("span", _hoisted_109, _toDisplayString(_ctx.mountLoadError === 'auth' ? '用户名或密码错误' : '挂载加载失败，请稍后重试'), 1 /* TEXT */),
                    _createElementVNode("div", _hoisted_110, [
                      (_ctx.activeMount && !_ctx.activeMount.rememberPassword)
                        ? (_openBlock(), _createElementBlock("button", {
                            key: 0,
                            onClick: _cache[39] || (_cache[39] = $event => (_ctx.openMountPassword(_ctx.activeMount))),
                            class: "voyager-retry",
                            style: {"padding":"8px 20px"}
                          }, "重新输入密码"))
                        : _createCommentVNode("v-if", true),
                      _createElementVNode("button", {
                        onClick: _cache[40] || (_cache[40] = (...args) => (_ctx.fetchFiles && _ctx.fetchFiles(...args))),
                        class: "voyager-retry",
                        style: {"padding":"8px 20px"}
                      }, "重试")
                    ])
                  ]))
                : (_ctx.activeDriveMount && _ctx.mountLoadError && (!_ctx.shareMode || _ctx.shareState === 'ready'))
                  ? (_openBlock(), _createElementBlock("div", _hoisted_111, [
                      _createElementVNode("span", _hoisted_112, _toDisplayString(_ctx.driveLoadErrorText), 1 /* TEXT */),
                      _createElementVNode("div", _hoisted_113, [
                        (_ctx.mountLoadError === 'auth')
                          ? (_openBlock(), _createElementBlock("button", {
                              key: 0,
                              onClick: _cache[41] || (_cache[41] = $event => (_ctx.reauthDriveMount(_ctx.activeDriveMount))),
                              class: "voyager-retry",
                              style: {"padding":"8px 20px"}
                            }, "重新授权"))
                          : _createCommentVNode("v-if", true),
                        _createElementVNode("button", {
                          onClick: _cache[42] || (_cache[42] = (...args) => (_ctx.fetchFiles && _ctx.fetchFiles(...args))),
                          class: "voyager-retry",
                          style: {"padding":"8px 20px"}
                        }, "重试")
                      ])
                    ]))
                  : ((!_ctx.shareMode || _ctx.shareState === 'ready') && !_ctx.filteredFiles.length && !_ctx.filteredFolders.length)
                    ? (_openBlock(), _createElementBlock("div", _hoisted_114, [
                        _createCommentVNode(" 空态插画（内联 SVG，自包含不引外部图片）：敞开的文件夹 +\n           漂浮的星点 + 虚线轨道，贴合星际主题；颜色走 currentColor，\n           原始皮肤青色、星际皮肤荧光绿（见 skin-starship.css）。\n           搜索无结果是放大镜变体；无挂载时文件夹右下角多个小加号。 "),
                        (_openBlock(), _createElementBlock("svg", _hoisted_115, [
                          _hoisted_116,
                          _hoisted_117,
                          (_ctx.emptyStateKind !== 'search')
                            ? (_openBlock(), _createElementBlock("g", _hoisted_118, [
                                _hoisted_119,
                                (_ctx.emptyStateKind === 'nomount')
                                  ? (_openBlock(), _createElementBlock("g", _hoisted_124, _hoisted_127))
                                  : _createCommentVNode("v-if", true)
                              ]))
                            : _createCommentVNode("v-if", true),
                          (_ctx.emptyStateKind === 'search')
                            ? (_openBlock(), _createElementBlock("g", _hoisted_128, _hoisted_133))
                            : _createCommentVNode("v-if", true)
                        ])),
                        _createElementVNode("div", _hoisted_134, _toDisplayString(_ctx.emptyStateText), 1 /* TEXT */),
                        _createElementVNode("div", _hoisted_135, _toDisplayString(_ctx.emptyStateSub), 1 /* TEXT */)
                      ]))
                    : _createCommentVNode("v-if", true),
        _createVNode(_component_Dialog, {
          modelValue: _ctx.showContextMenu,
          "onUpdate:modelValue": _cache[53] || (_cache[53] = $event => ((_ctx.showContextMenu) = $event))
        }, {
          default: _withCtx(() => [
            _createElementVNode("div", _hoisted_136, [
              _createElementVNode("div", {
                textContent: _toDisplayString(_ctx.focusedItemName),
                class: "contextmenu-filename",
                onClick: _cache[43] || (_cache[43] = _withModifiers(() => {}, ["stop","prevent"])),
                style: {"height":"20px","width":"100%","max-width":"100%","white-space":"nowrap","overflow":"hidden","text-overflow":"ellipsis"}
              }, null, 8 /* PROPS */, _hoisted_137)
            ]),
            (typeof _ctx.focusedItem === 'string')
              ? (_openBlock(), _createElementBlock("ul", _hoisted_138, [
                  (_ctx.activeMount)
                    ? (_openBlock(), _createElementBlock("li", _hoisted_139, [
                        _createElementVNode("button", {
                          onClick: _cache[44] || (_cache[44] = $event => (_ctx.copyMountPath(_ctx.focusedItem)))
                        }, _hoisted_141)
                      ]))
                    : _createCommentVNode("v-if", true),
                  (_ctx.activeMount)
                    ? (_openBlock(), _createElementBlock("li", _hoisted_142, [
                        _createElementVNode("button", {
                          onClick: _cache[45] || (_cache[45] = $event => (_ctx.openRenameDialog(_ctx.focusedItem)))
                        }, _hoisted_144)
                      ]))
                    : _createCommentVNode("v-if", true),
                  (_ctx.activeMount)
                    ? (_openBlock(), _createElementBlock("li", _hoisted_145, [
                        _createElementVNode("button", {
                          onClick: _cache[46] || (_cache[46] = $event => (_ctx.openDeleteDialog(_ctx.focusedItem))),
                          class: "dav-danger-text"
                        }, _hoisted_147)
                      ]))
                    : (_openBlock(), _createElementBlock("li", _hoisted_148, [
                        _createElementVNode("button", {
                          onClick: _cache[47] || (_cache[47] = $event => (_ctx.copyLink(`/?p=${encodeURIComponent(_ctx.focusedItem)}`, 'folder:' + _ctx.focusedItem)))
                        }, _hoisted_150)
                      ]))
                ]))
              : (_openBlock(), _createElementBlock("ul", _hoisted_151, [
                  _createElementVNode("li", null, [
                    _createCommentVNode(" 预检后再下载：受保护文件未登录时弹站内登录框，而不是浏览器原生框。 "),
                    _createElementVNode("button", {
                      onClick: _cache[48] || (_cache[48] = $event => (_ctx.downloadFile(_ctx.focusedItem)))
                    }, _hoisted_153)
                  ]),
                  (_ctx.activeMount)
                    ? (_openBlock(), _createElementBlock("li", _hoisted_154, [
                        _createElementVNode("button", {
                          onClick: _cache[49] || (_cache[49] = $event => (_ctx.copyMountPath(_ctx.focusedItem)))
                        }, _hoisted_156)
                      ]))
                    : _createCommentVNode("v-if", true),
                  (_ctx.activeMount)
                    ? (_openBlock(), _createElementBlock("li", _hoisted_157, [
                        _createElementVNode("button", {
                          onClick: _cache[50] || (_cache[50] = $event => (_ctx.openRenameDialog(_ctx.focusedItem)))
                        }, _hoisted_159)
                      ]))
                    : _createCommentVNode("v-if", true),
                  (_ctx.activeMount)
                    ? (_openBlock(), _createElementBlock("li", _hoisted_160, [
                        _createElementVNode("button", {
                          onClick: _cache[51] || (_cache[51] = $event => (_ctx.openDeleteDialog(_ctx.focusedItem))),
                          class: "dav-danger-text"
                        }, _hoisted_162)
                      ]))
                    : (_openBlock(), _createElementBlock("li", _hoisted_163, [
                        _createElementVNode("button", {
                          onClick: _cache[52] || (_cache[52] = $event => (_ctx.copyLink('/raw/' + _ctx.focusedItem.key.split('/').map(encodeURIComponent).join('/'), 'file:' + _ctx.focusedItem.key)))
                        }, _hoisted_165)
                      ]))
                ]))
          ]),
          _: 1 /* STABLE */
        }, 8 /* PROPS */, ["modelValue"]),
        _createCommentVNode(" 挂载内写操作（二阶段） "),
        _createVNode(_component_Dialog, {
          "model-value": _ctx.showMkdirDialog,
          "onUpdate:modelValue": _cache[58] || (_cache[58] = ($event) => { if (!$event) _ctx.showMkdirDialog = false; })
        }, {
          default: _withCtx(() => [
            _createElementVNode("div", _hoisted_166, [
              _hoisted_167,
              _createElementVNode("label", _hoisted_168, [
                _hoisted_169,
                _withDirectives(_createElementVNode("input", {
                  ref: "mkdirInput",
                  "onUpdate:modelValue": _cache[54] || (_cache[54] = $event => ((_ctx.mkdirName) = $event)),
                  type: "text",
                  placeholder: "文件夹名称",
                  onKeyup: _cache[55] || (_cache[55] = _withKeys((...args) => (_ctx.submitMkdir && _ctx.submitMkdir(...args)), ["enter"]))
                }, null, 544 /* HYDRATE_EVENTS, NEED_PATCH */), [
                  [_vModelText, _ctx.mkdirName]
                ])
              ]),
              (_ctx.mkdirError)
                ? (_openBlock(), _createElementBlock("div", _hoisted_170, _toDisplayString(_ctx.mkdirError), 1 /* TEXT */))
                : _createCommentVNode("v-if", true),
              _createElementVNode("div", _hoisted_171, [
                _createElementVNode("button", {
                  class: "login-modal-cancel",
                  onClick: _cache[56] || (_cache[56] = $event => (_ctx.showMkdirDialog = false))
                }, "取消"),
                _createElementVNode("button", {
                  class: "login-modal-primary",
                  onClick: _cache[57] || (_cache[57] = (...args) => (_ctx.submitMkdir && _ctx.submitMkdir(...args))),
                  disabled: _ctx.mkdirBusy
                }, _toDisplayString(_ctx.mkdirBusy ? '创建中…' : '创建'), 9 /* TEXT, PROPS */, _hoisted_172)
              ])
            ])
          ]),
          _: 1 /* STABLE */
        }, 8 /* PROPS */, ["model-value"]),
        _createVNode(_component_Dialog, {
          "model-value": _ctx.showRenameDialog,
          "onUpdate:modelValue": _cache[63] || (_cache[63] = ($event) => { if (!$event) _ctx.showRenameDialog = false; })
        }, {
          default: _withCtx(() => [
            _createElementVNode("div", _hoisted_173, [
              _hoisted_174,
              _createElementVNode("label", _hoisted_175, [
                _hoisted_176,
                _withDirectives(_createElementVNode("input", {
                  ref: "renameInput",
                  "onUpdate:modelValue": _cache[59] || (_cache[59] = $event => ((_ctx.renameName) = $event)),
                  type: "text",
                  onKeyup: _cache[60] || (_cache[60] = _withKeys((...args) => (_ctx.submitRename && _ctx.submitRename(...args)), ["enter"]))
                }, null, 544 /* HYDRATE_EVENTS, NEED_PATCH */), [
                  [_vModelText, _ctx.renameName]
                ])
              ]),
              (_ctx.renameError)
                ? (_openBlock(), _createElementBlock("div", _hoisted_177, _toDisplayString(_ctx.renameError), 1 /* TEXT */))
                : _createCommentVNode("v-if", true),
              _createElementVNode("div", _hoisted_178, [
                _createElementVNode("button", {
                  class: "login-modal-cancel",
                  onClick: _cache[61] || (_cache[61] = $event => (_ctx.showRenameDialog = false))
                }, "取消"),
                _createElementVNode("button", {
                  class: "login-modal-primary",
                  onClick: _cache[62] || (_cache[62] = (...args) => (_ctx.submitRename && _ctx.submitRename(...args))),
                  disabled: _ctx.renameBusy
                }, _toDisplayString(_ctx.renameBusy ? '重命名中…' : '重命名'), 9 /* TEXT, PROPS */, _hoisted_179)
              ])
            ])
          ]),
          _: 1 /* STABLE */
        }, 8 /* PROPS */, ["model-value"]),
        _createVNode(_component_Dialog, {
          "model-value": _ctx.showDeleteDialog,
          "onUpdate:modelValue": _cache[66] || (_cache[66] = ($event) => { if (!$event) _ctx.showDeleteDialog = false; })
        }, {
          default: _withCtx(() => [
            _createElementVNode("div", _hoisted_180, [
              _hoisted_181,
              _createElementVNode("div", _hoisted_182, _toDisplayString(_ctx.deleteText), 1 /* TEXT */),
              _createElementVNode("div", _hoisted_183, [
                _createElementVNode("button", {
                  class: "login-modal-cancel",
                  onClick: _cache[64] || (_cache[64] = $event => (_ctx.showDeleteDialog = false))
                }, "取消"),
                _createElementVNode("button", {
                  class: "login-modal-primary dav-danger-btn",
                  onClick: _cache[65] || (_cache[65] = (...args) => (_ctx.submitDelete && _ctx.submitDelete(...args))),
                  disabled: _ctx.deleteBusy
                }, _toDisplayString(_ctx.deleteBusy ? '删除中…' : '删除'), 9 /* TEXT, PROPS */, _hoisted_184)
              ])
            ])
          ]),
          _: 1 /* STABLE */
        }, 8 /* PROPS */, ["model-value"]),
        _createVNode(_component_Dialog, {
          "model-value": !!_ctx.uploadConflict,
          "onUpdate:modelValue": _cache[71] || (_cache[71] = ($event) => { if (!$event) _ctx.resolveUploadConflict('cancel'); })
        }, {
          default: _withCtx(() => [
            (_ctx.uploadConflict)
              ? (_openBlock(), _createElementBlock("div", _hoisted_185, [
                  _hoisted_186,
                  _createElementVNode("div", _hoisted_187, "「" + _toDisplayString(_ctx.uploadConflict.item.name) + "」已存在，要怎么处理？", 1 /* TEXT */),
                  _createElementVNode("label", _hoisted_188, [
                    _withDirectives(_createElementVNode("input", {
                      type: "checkbox",
                      "onUpdate:modelValue": _cache[67] || (_cache[67] = $event => ((_ctx.uploadConflict.applyToAll) = $event))
                    }, null, 512 /* NEED_PATCH */), [
                      [_vModelCheckbox, _ctx.uploadConflict.applyToAll]
                    ]),
                    _hoisted_189
                  ]),
                  _createElementVNode("div", _hoisted_190, [
                    _createElementVNode("button", {
                      class: "login-modal-cancel",
                      onClick: _cache[68] || (_cache[68] = $event => (_ctx.resolveUploadConflict('cancel')))
                    }, "取消"),
                    _createElementVNode("button", {
                      class: "login-modal-cancel",
                      onClick: _cache[69] || (_cache[69] = $event => (_ctx.resolveUploadConflict('rename')))
                    }, "改名上传"),
                    _createElementVNode("button", {
                      class: "login-modal-primary",
                      onClick: _cache[70] || (_cache[70] = $event => (_ctx.resolveUploadConflict('overwrite')))
                    }, "覆盖")
                  ])
                ]))
              : _createCommentVNode("v-if", true)
          ]),
          _: 1 /* STABLE */
        }, 8 /* PROPS */, ["model-value"]),
        _createVNode(_component_Dialog, {
          "model-value": !!_ctx.textConflict,
          "onUpdate:modelValue": _cache[74] || (_cache[74] = ($event) => { if (!$event) _ctx.resolveTextConflict(false); })
        }, {
          default: _withCtx(() => [
            (_ctx.textConflict)
              ? (_openBlock(), _createElementBlock("div", _hoisted_191, [
                  _hoisted_192,
                  _createElementVNode("div", _hoisted_193, _toDisplayString(_ctx.textConflict.detail), 1 /* TEXT */),
                  _createElementVNode("div", _hoisted_194, [
                    _createElementVNode("button", {
                      class: "login-modal-cancel",
                      onClick: _cache[72] || (_cache[72] = $event => (_ctx.resolveTextConflict(false)))
                    }, _toDisplayString(_ctx.textConflict.discardLabel || '放弃我的修改，重新加载'), 1 /* TEXT */),
                    _createElementVNode("button", {
                      class: "login-modal-primary",
                      onClick: _cache[73] || (_cache[73] = $event => (_ctx.resolveTextConflict(true)))
                    }, _toDisplayString(_ctx.textConflict.overwriteLabel || '用我的版本覆盖'), 1 /* TEXT */)
                  ])
                ]))
              : _createCommentVNode("v-if", true)
          ]),
          _: 1 /* STABLE */
        }, 8 /* PROPS */, ["model-value"]),
        _createCommentVNode(" 上传队列面板（二阶段）：固定底部，音频播放条上方。 "),
        (_ctx.mountUploads.length)
          ? (_openBlock(), _createElementBlock("div", {
              key: 14,
              class: "mount-upload-panel",
              style: _normalizeStyle({ bottom: _ctx.playerQueue.length ? 'var(--ap-reserve, 76px)' : '0' })
            }, [
              _createElementVNode("div", _hoisted_195, [
                _createElementVNode("span", null, _toDisplayString(_ctx.mountUploadSummary), 1 /* TEXT */),
                _createElementVNode("button", {
                  class: "mount-upload-hide",
                  onClick: _cache[75] || (_cache[75] = (...args) => (_ctx.clearFinishedUploads && _ctx.clearFinishedUploads(...args))),
                  title: "清除已完成/已取消的行"
                }, "清除已完成")
              ]),
              _createElementVNode("ul", _hoisted_196, [
                (_openBlock(true), _createElementBlock(_Fragment, null, _renderList(_ctx.mountUploads, (u) => {
                  return (_openBlock(), _createElementBlock("li", {
                    key: u.id,
                    class: "mount-upload-row"
                  }, [
                    _createElementVNode("span", {
                      class: "mount-upload-name",
                      title: u.name
                    }, _toDisplayString(u.name), 9 /* TEXT, PROPS */, _hoisted_197),
                    _createElementVNode("span", _hoisted_198, [
                      _createElementVNode("span", {
                        style: _normalizeStyle({ width: _ctx.uploadPercent(u) + '%' })
                      }, null, 4 /* STYLE */)
                    ]),
                    _createElementVNode("span", _hoisted_199, _toDisplayString(_ctx.uploadStateText(u)), 1 /* TEXT */),
                    (u.status === 'failed')
                      ? (_openBlock(), _createElementBlock("button", {
                          key: 0,
                          class: "mount-upload-retry",
                          onClick: $event => (_ctx.retryMountUpload(u))
                        }, "重试", 8 /* PROPS */, _hoisted_200))
                      : _createCommentVNode("v-if", true),
                    (u.status === 'uploading' || u.status === 'queued')
                      ? (_openBlock(), _createElementBlock("button", {
                          key: 1,
                          class: "mount-upload-cancel",
                          onClick: $event => (_ctx.cancelMountUpload(u))
                        }, "取消", 8 /* PROPS */, _hoisted_201))
                      : _createCommentVNode("v-if", true)
                  ]))
                }), 128 /* KEYED_FRAGMENT */))
              ])
            ], 4 /* STYLE */))
          : _createCommentVNode("v-if", true),
        _createCommentVNode(" 复制提示由 main.mjs 的 showPanToast 统一渲染（双皮肤、弹簧入场、\n         安全区适配），不在模板里留第二套 toast。 "),
        _createCommentVNode(" 自定义状态提示（替代原生 title）：fixed 浮层，标题“显示名 · 状态”\n         + 说明行；桌面悬停、手机长按 600ms 显示，点别处关闭。\n         pointer-events:none，不挡住下面的点击。 "),
        (_ctx.mountTip.show)
          ? (_openBlock(), _createElementBlock("div", {
              key: 15,
              ref: "mountTip",
              class: "mount-tip",
              style: _normalizeStyle({ left: _ctx.mountTip.left + 'px', top: _ctx.mountTip.top + 'px' })
            }, [
              _createElementVNode("div", _hoisted_202, [
                _createElementVNode("span", {
                  class: _normalizeClass(["loc-dot", _ctx.mountTip.dotClass])
                }, null, 2 /* CLASS */),
                _createTextVNode(_toDisplayString(_ctx.mountTip.title), 1 /* TEXT */)
              ]),
              _createElementVNode("div", _hoisted_203, _toDisplayString(_ctx.mountTip.detail), 1 /* TEXT */)
            ], 4 /* STYLE */))
          : _createCommentVNode("v-if", true),
        _createVNode(_component_Dialog, {
          "model-value": _ctx.showManualCopy,
          "onUpdate:modelValue": _cache[79] || (_cache[79] = ($event) => { if (!$event) _ctx.closeManualCopy(); })
        }, {
          default: _withCtx(() => [
            _createElementVNode("div", _hoisted_204, _toDisplayString(_ctx.manualCopyTitle), 1 /* TEXT */),
            _createElementVNode("input", {
              ref: "manualCopyInput",
              value: _ctx.manualCopyText,
              readonly: "",
              class: "manual-copy-input",
              onFocus: _cache[76] || (_cache[76] = $event => ($event.target.select())),
              onClick: _cache[77] || (_cache[77] = $event => ($event.target.select()))
            }, null, 40 /* PROPS, HYDRATE_EVENTS */, _hoisted_205),
            _createElementVNode("div", _hoisted_206, [
              _createElementVNode("button", {
                onClick: _cache[78] || (_cache[78] = (...args) => (_ctx.closeManualCopy && _ctx.closeManualCopy(...args))),
                class: "voyager-retry",
                style: {"padding":"8px 20px"}
              }, "关闭")
            ]),
            _hoisted_207
          ]),
          _: 1 /* STABLE */
        }, 8 /* PROPS */, ["model-value"]),
        _hoisted_208,
        (_ctx.isStarship)
          ? (_openBlock(), _createElementBlock("div", _hoisted_209, _hoisted_213))
          : _createCommentVNode("v-if", true),
        _createVNode(_component_Footer),
        (_ctx.playerQueue.length)
          ? (_openBlock(), _createBlock(_component_AudioPlayer, {
              key: 17,
              queue: _ctx.playerQueue,
              skin: _ctx.skin,
              "start-index": _ctx.playerStartIndex,
              onEnded: _cache[80] || (_cache[80] = $event => (_ctx.playerQueue = [])),
              onClose: _cache[81] || (_cache[81] = $event => (_ctx.playerQueue = []))
            }, null, 8 /* PROPS */, ["queue", "skin", "start-index"]))
          : _createCommentVNode("v-if", true),
        (_ctx.videoUrl)
          ? (_openBlock(), _createBlock(_component_VideoPlayer, {
              key: 18,
              src: _ctx.videoUrl,
              name: _ctx.videoName,
              "source-key": _ctx.videoKey,
              onClose: _ctx.closeVideo
            }, null, 8 /* PROPS */, ["src", "name", "source-key", "onClose"]))
          : _createCommentVNode("v-if", true),
        (_ctx.pdfUrl)
          ? (_openBlock(), _createBlock(_component_PdfPreview, {
              key: 19,
              url: _ctx.pdfUrl,
              name: _ctx.pdfName,
              renderer: _ctx.pdfRenderer,
              "player-visible": !!_ctx.playerQueue.length,
              onClose: _ctx.closePdf
            }, null, 8 /* PROPS */, ["url", "name", "renderer", "player-visible", "onClose"]))
          : _createCommentVNode("v-if", true),
        (_ctx.textUrl)
          ? (_openBlock(), _createBlock(_component_TextPreview, {
              key: _ctx.textKey,
              url: _ctx.textUrl,
              name: _ctx.textName,
              "is-markdown": _ctx.textIsMarkdown,
              size: _ctx.textSize,
              editable: _ctx.textEditable,
              saving: _ctx.textSaving,
              "player-visible": !!_ctx.playerQueue.length,
              onSave: _ctx.saveMountText,
              onClose: _ctx.closeText
            }, null, 8 /* PROPS */, ["url", "name", "is-markdown", "size", "editable", "saving", "player-visible", "onSave", "onClose"]))
          : _createCommentVNode("v-if", true),
        (_ctx.imageList.length)
          ? (_openBlock(), _createBlock(_component_ImagePreview, {
              key: 21,
              images: _ctx.imageList,
              index: _ctx.imageIndex,
              onClose: _ctx.closeImage
            }, null, 8 /* PROPS */, ["images", "index", "onClose"]))
          : _createCommentVNode("v-if", true),
        (_ctx.infoFile)
          ? (_openBlock(), _createBlock(_component_InfoPreview, {
              key: 22,
              file: _ctx.infoFile,
              onClose: _ctx.closeInfo
            }, null, 8 /* PROPS */, ["file", "onClose"]))
          : _createCommentVNode("v-if", true),
        _createVNode(_component_Dialog, {
          modelValue: _ctx.showAudioPrompt,
          "onUpdate:modelValue": _cache[85] || (_cache[85] = $event => ((_ctx.showAudioPrompt) = $event))
        }, {
          default: _withCtx(() => [
            _createElementVNode("div", _hoisted_214, [
              _hoisted_215,
              _createElementVNode("div", _hoisted_216, _toDisplayString(_ctx.pendingAudio ? _ctx.pendingAudio.key.split('/').pop() : ''), 1 /* TEXT */),
              _hoisted_217,
              _createElementVNode("div", _hoisted_218, [
                _createElementVNode("button", {
                  class: "audio-prompt-primary",
                  onClick: _cache[82] || (_cache[82] = $event => (_ctx.confirmAudioPlay(true)))
                }, "播放全部"),
                _createElementVNode("button", {
                  onClick: _cache[83] || (_cache[83] = $event => (_ctx.confirmAudioPlay(false)))
                }, "只播放这一首"),
                _createElementVNode("button", {
                  onClick: _cache[84] || (_cache[84] = $event => (_ctx.showAudioPrompt = false))
                }, "取消")
              ])
            ])
          ]),
          _: 1 /* STABLE */
        }, 8 /* PROPS */, ["modelValue"]),
        _createVNode(_component_Dialog, {
          "model-value": _ctx.showLogin,
          "onUpdate:modelValue": _ctx.onLoginDialogToggle,
          class: "login-dialog"
        }, {
          default: _withCtx(() => [
            _createElementVNode("form", {
              class: "login-modal",
              onSubmit: _cache[89] || (_cache[89] = _withModifiers((...args) => (_ctx.submitLogin && _ctx.submitLogin(...args)), ["prevent"]))
            }, [
              _hoisted_219,
              _hoisted_220,
              _createElementVNode("label", _hoisted_221, [
                _hoisted_222,
                _withDirectives(_createElementVNode("input", {
                  ref: "loginUserInput",
                  "onUpdate:modelValue": _cache[86] || (_cache[86] = $event => ((_ctx.loginUser) = $event)),
                  type: "text",
                  placeholder: "请输入管理员账号",
                  autocomplete: "username",
                  disabled: _ctx.loginBusy
                }, null, 8 /* PROPS */, _hoisted_223), [
                  [_vModelText, _ctx.loginUser]
                ])
              ]),
              _createElementVNode("label", _hoisted_224, [
                _hoisted_225,
                _withDirectives(_createElementVNode("input", {
                  "onUpdate:modelValue": _cache[87] || (_cache[87] = $event => ((_ctx.loginPass) = $event)),
                  type: "password",
                  placeholder: "请输入密码",
                  autocomplete: "current-password",
                  disabled: _ctx.loginBusy
                }, null, 8 /* PROPS */, _hoisted_226), [
                  [_vModelText, _ctx.loginPass]
                ])
              ]),
              (_ctx.loginError)
                ? (_openBlock(), _createElementBlock("div", _hoisted_227, _toDisplayString(_ctx.loginError), 1 /* TEXT */))
                : _createCommentVNode("v-if", true),
              _createElementVNode("button", {
                type: "submit",
                class: "login-modal-primary",
                disabled: _ctx.loginBusy
              }, _toDisplayString(_ctx.loginBusy ? '登录中…' : '登录'), 9 /* TEXT, PROPS */, _hoisted_228),
              _createElementVNode("button", {
                type: "button",
                class: "login-modal-cancel",
                onClick: _cache[88] || (_cache[88] = (...args) => (_ctx.closeLogin && _ctx.closeLogin(...args))),
                disabled: _ctx.loginBusy
              }, "取消", 8 /* PROPS */, _hoisted_229),
              _hoisted_230
            ], 32 /* HYDRATE_EVENTS */)
          ]),
          _: 1 /* STABLE */
        }, 8 /* PROPS */, ["model-value", "onUpdate:modelValue"]),
        _createVNode(_component_Dialog, {
          "model-value": _ctx.showMountManager,
          "onUpdate:modelValue": _cache[98] || (_cache[98] = ($event) => { if (!$event) _ctx.showMountManager = false; })
        }, {
          default: _withCtx(() => [
            _createElementVNode("div", _hoisted_231, [
              _hoisted_232,
              (!_ctx.davMounts.length && !_ctx.driveMounts.length)
                ? (_openBlock(), _createElementBlock("div", _hoisted_233, [
                    _hoisted_234,
                    _hoisted_235,
                    _createElementVNode("button", {
                      class: "login-modal-primary",
                      onClick: _cache[90] || (_cache[90] = (...args) => (_ctx.openAddMount && _ctx.openAddMount(...args)))
                    }, "添加第一个挂载")
                  ]))
                : _createCommentVNode("v-if", true),
              (_ctx.davMounts.length || _ctx.driveMounts.length)
                ? (_openBlock(), _createElementBlock("ul", _hoisted_236, [
                    (_openBlock(true), _createElementBlock(_Fragment, null, _renderList(_ctx.davMounts, (m) => {
                      return (_openBlock(), _createElementBlock("li", {
                        key: m.id,
                        class: "dav-mount-row",
                        onMouseenter: $event => (_ctx.showMountTip(m, $event.currentTarget)),
                        onMouseleave: _cache[93] || (_cache[93] = (...args) => (_ctx.hideMountTip && _ctx.hideMountTip(...args)))
                      }, [
                        _createElementVNode("span", {
                          class: _normalizeClass(["loc-dot", _ctx.mountDotClass(m)])
                        }, null, 2 /* CLASS */),
                        _createElementVNode("div", {
                          class: "dav-mount-info",
                          onTouchstart: $event => (_ctx.onMountTipTouchStart(m, $event)),
                          onTouchend: _cache[91] || (_cache[91] = (...args) => (_ctx.onMountTipTouchEnd && _ctx.onMountTipTouchEnd(...args))),
                          onTouchcancel: _cache[92] || (_cache[92] = (...args) => (_ctx.onMountTipTouchEnd && _ctx.onMountTipTouchEnd(...args)))
                        }, [
                          _createElementVNode("div", _hoisted_239, _toDisplayString(m.name), 1 /* TEXT */),
                          _createElementVNode("div", _hoisted_240, _toDisplayString(m.url), 1 /* TEXT */),
                          _createElementVNode("div", _hoisted_241, _toDisplayString(_ctx.mountStatusLine(m)), 1 /* TEXT */),
                          (_ctx.mountTestResults[m.id])
                            ? (_openBlock(), _createElementBlock("div", _hoisted_242, _toDisplayString(_ctx.mountTestResults[m.id]), 1 /* TEXT */))
                            : _createCommentVNode("v-if", true)
                        ], 40 /* PROPS, HYDRATE_EVENTS */, _hoisted_238),
                        _createElementVNode("div", _hoisted_243, [
                          _createElementVNode("button", {
                            onClick: $event => (_ctx.enterMount(m))
                          }, "进入", 8 /* PROPS */, _hoisted_244),
                          _createElementVNode("button", {
                            onClick: $event => (_ctx.testMount(m))
                          }, "测试", 8 /* PROPS */, _hoisted_245),
                          _createElementVNode("button", {
                            onClick: $event => (_ctx.openEditMount(m))
                          }, "编辑", 8 /* PROPS */, _hoisted_246),
                          _createElementVNode("button", {
                            onClick: $event => (_ctx.openShareQr(m))
                          }, "分享二维码", 8 /* PROPS */, _hoisted_247),
                          (_ctx.mountDeleteArmed !== m.id)
                            ? (_openBlock(), _createElementBlock("button", {
                                key: 0,
                                onClick: $event => (_ctx.mountDeleteArmed = m.id),
                                class: "dav-danger"
                              }, "删除", 8 /* PROPS */, _hoisted_248))
                            : (_openBlock(), _createElementBlock("button", {
                                key: 1,
                                onClick: $event => (_ctx.deleteMount(m)),
                                class: "dav-danger"
                              }, "确认删除？", 8 /* PROPS */, _hoisted_249))
                        ])
                      ], 40 /* PROPS, HYDRATE_EVENTS */, _hoisted_237))
                    }), 128 /* KEYED_FRAGMENT */)),
                    (_openBlock(true), _createElementBlock(_Fragment, null, _renderList(_ctx.driveMounts, (m) => {
                      return (_openBlock(), _createElementBlock("li", {
                        key: m.id,
                        class: "dav-mount-row",
                        onMouseenter: $event => (_ctx.showMountTip(m, $event.currentTarget)),
                        onMouseleave: _cache[96] || (_cache[96] = (...args) => (_ctx.hideMountTip && _ctx.hideMountTip(...args)))
                      }, [
                        _createElementVNode("span", {
                          class: _normalizeClass(["loc-dot", _ctx.mountDotClass(m)])
                        }, null, 2 /* CLASS */),
                        _createElementVNode("div", {
                          class: "dav-mount-info",
                          onTouchstart: $event => (_ctx.onMountTipTouchStart(m, $event)),
                          onTouchend: _cache[94] || (_cache[94] = (...args) => (_ctx.onMountTipTouchEnd && _ctx.onMountTipTouchEnd(...args))),
                          onTouchcancel: _cache[95] || (_cache[95] = (...args) => (_ctx.onMountTipTouchEnd && _ctx.onMountTipTouchEnd(...args)))
                        }, [
                          _createElementVNode("div", _hoisted_252, _toDisplayString(m.name), 1 /* TEXT */),
                          _createElementVNode("div", _hoisted_253, _toDisplayString(m.accountEmail || 'Google Drive'), 1 /* TEXT */),
                          _createElementVNode("div", _hoisted_254, _toDisplayString(_ctx.mountStatusLine(m)), 1 /* TEXT */),
                          (_ctx.driveTestResults[m.id])
                            ? (_openBlock(), _createElementBlock("div", _hoisted_255, _toDisplayString(_ctx.driveTestResults[m.id]), 1 /* TEXT */))
                            : _createCommentVNode("v-if", true)
                        ], 40 /* PROPS, HYDRATE_EVENTS */, _hoisted_251),
                        _createElementVNode("div", _hoisted_256, [
                          _createElementVNode("button", {
                            onClick: $event => (_ctx.enterDriveMount(m))
                          }, "进入", 8 /* PROPS */, _hoisted_257),
                          _createElementVNode("button", {
                            onClick: $event => (_ctx.testDriveMount(m))
                          }, "测试", 8 /* PROPS */, _hoisted_258),
                          _createElementVNode("button", {
                            onClick: $event => (_ctx.reauthDriveMount(m))
                          }, "重新授权", 8 /* PROPS */, _hoisted_259),
                          (_ctx.driveDeleteArmed !== m.id)
                            ? (_openBlock(), _createElementBlock("button", {
                                key: 0,
                                onClick: $event => (_ctx.driveDeleteArmed = m.id),
                                class: "dav-danger"
                              }, "删除", 8 /* PROPS */, _hoisted_260))
                            : (_openBlock(), _createElementBlock("button", {
                                key: 1,
                                onClick: $event => (_ctx.deleteDriveMount(m)),
                                class: "dav-danger"
                              }, "确认删除？", 8 /* PROPS */, _hoisted_261))
                        ])
                      ], 40 /* PROPS, HYDRATE_EVENTS */, _hoisted_250))
                    }), 128 /* KEYED_FRAGMENT */))
                  ]))
                : _createCommentVNode("v-if", true),
              (_ctx.davMounts.length || _ctx.driveMounts.length)
                ? (_openBlock(), _createElementBlock("button", {
                    key: 2,
                    class: "login-modal-primary",
                    onClick: _cache[97] || (_cache[97] = (...args) => (_ctx.openAddMount && _ctx.openAddMount(...args)))
                  }, "+ 添加挂载"))
                : _createCommentVNode("v-if", true),
              _hoisted_262
            ])
          ]),
          _: 1 /* STABLE */
        }, 8 /* PROPS */, ["model-value"]),
        _createVNode(_component_Dialog, {
          "model-value": _ctx.showAddMount,
          "onUpdate:modelValue": _ctx.onAddMountToggle
        }, {
          default: _withCtx(() => [
            _createElementVNode("div", _hoisted_263, [
              _createElementVNode("div", _hoisted_264, _toDisplayString(_ctx.editingMountId ? '编辑挂载' : '添加挂载'), 1 /* TEXT */),
              (!_ctx.editingMountId)
                ? (_openBlock(), _createElementBlock("div", _hoisted_265, [
                    _createElementVNode("button", {
                      class: _normalizeClass({ on: _ctx.addTab === 'scan' }),
                      onClick: _cache[99] || (_cache[99] = $event => (_ctx.switchAddTab('scan')))
                    }, "扫码添加", 2 /* CLASS */),
                    _createElementVNode("button", {
                      class: _normalizeClass({ on: _ctx.addTab === 'manual' }),
                      onClick: _cache[100] || (_cache[100] = $event => (_ctx.switchAddTab('manual')))
                    }, "手动添加", 2 /* CLASS */),
                    (_ctx.driveProvider)
                      ? (_openBlock(), _createElementBlock("button", {
                          key: 0,
                          class: _normalizeClass({ on: _ctx.addTab === 'drive' }),
                          onClick: _cache[101] || (_cache[101] = $event => (_ctx.switchAddTab('drive')))
                        }, "Google Drive", 2 /* CLASS */))
                      : _createCommentVNode("v-if", true)
                  ]))
                : _createCommentVNode("v-if", true),
              (_ctx.addTab === 'scan' && !_ctx.editingMountId)
                ? (_openBlock(), _createElementBlock("div", _hoisted_266, [
                    _hoisted_267,
                    (_ctx.scanState !== 'scanning')
                      ? (_openBlock(), _createElementBlock("div", _hoisted_268, [
                          _createElementVNode("button", {
                            class: "login-modal-primary",
                            onClick: _cache[102] || (_cache[102] = (...args) => (_ctx.startScan && _ctx.startScan(...args)))
                          }, "打开相机扫码"),
                          _createElementVNode("button", {
                            class: "login-modal-cancel",
                            onClick: _cache[103] || (_cache[103] = $event => (_ctx.$refs.scanFileInput.click()))
                          }, "从相册选择"),
                          _createElementVNode("input", {
                            ref: "scanFileInput",
                            type: "file",
                            accept: "image/*",
                            style: {"display":"none"},
                            onChange: _cache[104] || (_cache[104] = (...args) => (_ctx.onScanFile && _ctx.onScanFile(...args)))
                          }, null, 544 /* HYDRATE_EVENTS, NEED_PATCH */)
                        ]))
                      : _createCommentVNode("v-if", true),
                    _withDirectives(_createElementVNode("div", _hoisted_269, [
                      _hoisted_270,
                      _createElementVNode("button", {
                        class: "login-modal-cancel",
                        onClick: _cache[105] || (_cache[105] = (...args) => (_ctx.stopScan && _ctx.stopScan(...args)))
                      }, "停止扫码")
                    ], 512 /* NEED_PATCH */), [
                      [_vShow, _ctx.scanState === 'scanning']
                    ]),
                    _createElementVNode("label", _hoisted_271, [
                      _hoisted_272,
                      _withDirectives(_createElementVNode("textarea", {
                        "onUpdate:modelValue": _cache[106] || (_cache[106] = $event => ((_ctx.scanPaste) = $event)),
                        class: "dav-paste",
                        placeholder: "把二维码里的文字贴到这里，也能解析"
                      }, null, 512 /* NEED_PATCH */), [
                        [_vModelText, _ctx.scanPaste]
                      ])
                    ]),
                    _createElementVNode("div", _hoisted_273, [
                      _createElementVNode("button", {
                        class: "login-modal-primary",
                        onClick: _cache[107] || (_cache[107] = (...args) => (_ctx.parsePastedQr && _ctx.parsePastedQr(...args)))
                      }, "解析")
                    ]),
                    (_ctx.scanError)
                      ? (_openBlock(), _createElementBlock("div", _hoisted_274, _toDisplayString(_ctx.scanError), 1 /* TEXT */))
                      : _createCommentVNode("v-if", true),
                    (_ctx.scanState === 'parsed' && _ctx.parsedMount)
                      ? (_openBlock(), _createElementBlock("div", _hoisted_275, [
                          _createCommentVNode(" 猫头鹰文件二维码：码里密码是加密串、登不上（2026-11-14\n                 用户实测），不给“保存挂载并进入”——存了也是个坏挂载；\n                 只展示解析出的地址与用户名，引导去手动添加。 "),
                          (_ctx.parsedSource === 'owlfiles')
                            ? (_openBlock(), _createElementBlock("div", _hoisted_276, [
                                _hoisted_277,
                                _hoisted_278,
                                _createElementVNode("div", _hoisted_279, [
                                  _hoisted_280,
                                  _createElementVNode("b", null, _toDisplayString(_ctx.parsedMount.url), 1 /* TEXT */)
                                ]),
                                _createElementVNode("div", _hoisted_281, [
                                  _hoisted_282,
                                  _createElementVNode("b", null, _toDisplayString(_ctx.parsedMount.username || '（空）'), 1 /* TEXT */)
                                ]),
                                _createElementVNode("button", {
                                  class: "login-modal-primary",
                                  onClick: _cache[108] || (_cache[108] = (...args) => (_ctx.goManualFromOwl && _ctx.goManualFromOwl(...args)))
                                }, "去手动添加"),
                                _createElementVNode("button", {
                                  class: "login-modal-cancel",
                                  onClick: _cache[109] || (_cache[109] = (...args) => (_ctx.resetScan && _ctx.resetScan(...args)))
                                }, "重新扫码")
                              ]))
                            : (_openBlock(), _createElementBlock("div", _hoisted_283, [
                                _createElementVNode("div", _hoisted_284, [
                                  _hoisted_285,
                                  _createElementVNode("span", _hoisted_286, "来源：" + _toDisplayString(_ctx.parsedSourceText), 1 /* TEXT */)
                                ]),
                                _createElementVNode("label", _hoisted_287, [
                                  _hoisted_288,
                                  _withDirectives(_createElementVNode("input", {
                                    "onUpdate:modelValue": _cache[110] || (_cache[110] = $event => ((_ctx.parsedMount.name) = $event)),
                                    type: "text"
                                  }, null, 512 /* NEED_PATCH */), [
                                    [_vModelText, _ctx.parsedMount.name]
                                  ])
                                ]),
                                _createElementVNode("div", _hoisted_289, [
                                  _hoisted_290,
                                  _createElementVNode("b", null, _toDisplayString(_ctx.parsedMount.url), 1 /* TEXT */)
                                ]),
                                _createElementVNode("div", _hoisted_291, [
                                  _hoisted_292,
                                  _createElementVNode("b", null, _toDisplayString(_ctx.parsedMount.username || '（空）'), 1 /* TEXT */)
                                ]),
                                _createElementVNode("div", _hoisted_293, [
                                  _hoisted_294,
                                  _createElementVNode("b", null, _toDisplayString(_ctx.parsedMount.password ? '••••••••（已掩码）' : '（空）'), 1 /* TEXT */)
                                ]),
                                _createElementVNode("label", _hoisted_295, [
                                  _withDirectives(_createElementVNode("input", {
                                    type: "checkbox",
                                    "onUpdate:modelValue": _cache[111] || (_cache[111] = $event => ((_ctx.addRemember) = $event))
                                  }, null, 512 /* NEED_PATCH */), [
                                    [_vModelCheckbox, _ctx.addRemember]
                                  ]),
                                  _hoisted_296
                                ]),
                                _createElementVNode("label", _hoisted_297, [
                                  _createElementVNode("input", {
                                    type: "checkbox",
                                    checked: _ctx.addMode === 'direct',
                                    onChange: _cache[112] || (_cache[112] = $event => (_ctx.addMode = $event.target.checked ? 'direct' : 'proxy'))
                                  }, null, 40 /* PROPS, HYDRATE_EVENTS */, _hoisted_298),
                                  _hoisted_299
                                ]),
                                _createElementVNode("button", {
                                  class: "login-modal-primary",
                                  onClick: _cache[113] || (_cache[113] = (...args) => (_ctx.saveParsedMount && _ctx.saveParsedMount(...args)))
                                }, "保存挂载并进入"),
                                _createElementVNode("button", {
                                  class: "login-modal-cancel",
                                  onClick: _cache[114] || (_cache[114] = (...args) => (_ctx.resetScan && _ctx.resetScan(...args)))
                                }, "重新扫码")
                              ]))
                        ]))
                      : _createCommentVNode("v-if", true)
                  ]))
                : _createCommentVNode("v-if", true),
              (_ctx.addTab === 'manual' || _ctx.editingMountId)
                ? (_openBlock(), _createElementBlock("div", _hoisted_300, [
                    _createElementVNode("label", _hoisted_301, [
                      _hoisted_302,
                      _withDirectives(_createElementVNode("input", {
                        "onUpdate:modelValue": _cache[115] || (_cache[115] = $event => ((_ctx.addName) = $event)),
                        type: "text",
                        placeholder: "例如：家里 NAS"
                      }, null, 512 /* NEED_PATCH */), [
                        [_vModelText, _ctx.addName]
                      ])
                    ]),
                    _createElementVNode("label", _hoisted_303, [
                      _hoisted_304,
                      _withDirectives(_createElementVNode("input", {
                        "onUpdate:modelValue": _cache[116] || (_cache[116] = $event => ((_ctx.addUrl) = $event)),
                        type: "text",
                        inputmode: "url",
                        placeholder: "https://host:port/path",
                        onBlur: _cache[117] || (_cache[117] = (...args) => (_ctx.splitManualUrl && _ctx.splitManualUrl(...args)))
                      }, null, 544 /* HYDRATE_EVENTS, NEED_PATCH */), [
                        [_vModelText, _ctx.addUrl]
                      ])
                    ]),
                    _createElementVNode("label", _hoisted_305, [
                      _hoisted_306,
                      _withDirectives(_createElementVNode("input", {
                        "onUpdate:modelValue": _cache[118] || (_cache[118] = $event => ((_ctx.addUser) = $event)),
                        type: "text",
                        autocomplete: "username"
                      }, null, 512 /* NEED_PATCH */), [
                        [_vModelText, _ctx.addUser]
                      ])
                    ]),
                    _createElementVNode("label", _hoisted_307, [
                      _hoisted_308,
                      _createElementVNode("span", _hoisted_309, [
                        _withDirectives(_createElementVNode("input", {
                          "onUpdate:modelValue": _cache[119] || (_cache[119] = $event => ((_ctx.addPass) = $event)),
                          type: _ctx.addShowPass ? 'text' : 'password',
                          autocomplete: "current-password"
                        }, null, 8 /* PROPS */, _hoisted_310), [
                          [_vModelDynamic, _ctx.addPass]
                        ]),
                        _createElementVNode("button", {
                          type: "button",
                          class: "dav-eye",
                          onClick: _cache[120] || (_cache[120] = $event => (_ctx.addShowPass = !_ctx.addShowPass))
                        }, _toDisplayString(_ctx.addShowPass ? '隐藏' : '显示'), 1 /* TEXT */)
                      ])
                    ]),
                    _createElementVNode("label", _hoisted_311, [
                      _withDirectives(_createElementVNode("input", {
                        type: "checkbox",
                        "onUpdate:modelValue": _cache[121] || (_cache[121] = $event => ((_ctx.addRemember) = $event))
                      }, null, 512 /* NEED_PATCH */), [
                        [_vModelCheckbox, _ctx.addRemember]
                      ]),
                      _hoisted_312
                    ]),
                    _createElementVNode("div", _hoisted_313, [
                      _hoisted_314,
                      _createElementVNode("label", null, [
                        _withDirectives(_createElementVNode("input", {
                          type: "radio",
                          value: "proxy",
                          "onUpdate:modelValue": _cache[122] || (_cache[122] = $event => ((_ctx.addMode) = $event))
                        }, null, 512 /* NEED_PATCH */), [
                          [_vModelRadio, _ctx.addMode]
                        ]),
                        _hoisted_315
                      ]),
                      _createElementVNode("label", null, [
                        _withDirectives(_createElementVNode("input", {
                          type: "radio",
                          value: "direct",
                          "onUpdate:modelValue": _cache[123] || (_cache[123] = $event => ((_ctx.addMode) = $event))
                        }, null, 512 /* NEED_PATCH */), [
                          [_vModelRadio, _ctx.addMode]
                        ]),
                        _hoisted_316
                      ])
                    ]),
                    (_ctx.addError)
                      ? (_openBlock(), _createElementBlock("div", _hoisted_317, _toDisplayString(_ctx.addError), 1 /* TEXT */))
                      : _createCommentVNode("v-if", true),
                    (_ctx.addTestResult)
                      ? (_openBlock(), _createElementBlock("div", _hoisted_318, _toDisplayString(_ctx.addTestResult), 1 /* TEXT */))
                      : _createCommentVNode("v-if", true),
                    _createElementVNode("div", _hoisted_319, [
                      _createElementVNode("button", {
                        class: "login-modal-cancel",
                        onClick: _cache[124] || (_cache[124] = (...args) => (_ctx.testAddMount && _ctx.testAddMount(...args))),
                        disabled: _ctx.addBusy
                      }, _toDisplayString(_ctx.addBusy ? '测试中…' : '测试连接'), 9 /* TEXT, PROPS */, _hoisted_320),
                      _createElementVNode("button", {
                        class: "login-modal-primary",
                        onClick: _cache[125] || (_cache[125] = (...args) => (_ctx.saveManualMount && _ctx.saveManualMount(...args)))
                      }, "保存挂载")
                    ])
                  ]))
                : _createCommentVNode("v-if", true),
              (_ctx.addTab === 'drive' && !_ctx.editingMountId)
                ? (_openBlock(), _createElementBlock("div", _hoisted_321, [
                    _hoisted_322,
                    _createElementVNode("label", _hoisted_323, [
                      _hoisted_324,
                      _withDirectives(_createElementVNode("input", {
                        "onUpdate:modelValue": _cache[126] || (_cache[126] = $event => ((_ctx.addDriveName) = $event)),
                        type: "text",
                        placeholder: "例如：我的 Google Drive"
                      }, null, 512 /* NEED_PATCH */), [
                        [_vModelText, _ctx.addDriveName]
                      ])
                    ]),
                    (_ctx.addDriveError)
                      ? (_openBlock(), _createElementBlock("div", _hoisted_325, _toDisplayString(_ctx.addDriveError), 1 /* TEXT */))
                      : _createCommentVNode("v-if", true),
                    _createElementVNode("div", _hoisted_326, [
                      _createElementVNode("button", {
                        class: "login-modal-primary",
                        onClick: _cache[127] || (_cache[127] = (...args) => (_ctx.startDriveAuth && _ctx.startDriveAuth(...args))),
                        disabled: _ctx.addDriveBusy
                      }, _toDisplayString(_ctx.addDriveBusy ? '跳转中…' : '连接 Google Drive'), 9 /* TEXT, PROPS */, _hoisted_327)
                    ]),
                    _hoisted_328
                  ]))
                : _createCommentVNode("v-if", true),
              _hoisted_329
            ])
          ]),
          _: 1 /* STABLE */
        }, 8 /* PROPS */, ["model-value", "onUpdate:modelValue"]),
        _createVNode(_component_Dialog, {
          "model-value": _ctx.showMountPassword,
          "onUpdate:modelValue": _cache[131] || (_cache[131] = ($event) => { if (!$event) _ctx.showMountPassword = false; })
        }, {
          default: _withCtx(() => [
            _createElementVNode("form", {
              class: "login-modal",
              onSubmit: _cache[130] || (_cache[130] = _withModifiers((...args) => (_ctx.submitMountPassword && _ctx.submitMountPassword(...args)), ["prevent"]))
            }, [
              _hoisted_330,
              _createElementVNode("div", _hoisted_331, _toDisplayString(_ctx.mountPasswordTarget ? _ctx.mountPasswordTarget.name : '') + " 未记住密码，请输入密码进入（只保存在本次会话内存中）", 1 /* TEXT */),
              _createElementVNode("label", _hoisted_332, [
                _hoisted_333,
                _withDirectives(_createElementVNode("input", {
                  ref: "mountPasswordInput",
                  "onUpdate:modelValue": _cache[128] || (_cache[128] = $event => ((_ctx.mountPasswordInput) = $event)),
                  type: "password",
                  autocomplete: "current-password"
                }, null, 512 /* NEED_PATCH */), [
                  [_vModelText, _ctx.mountPasswordInput]
                ])
              ]),
              (_ctx.mountPasswordError)
                ? (_openBlock(), _createElementBlock("div", _hoisted_334, _toDisplayString(_ctx.mountPasswordError), 1 /* TEXT */))
                : _createCommentVNode("v-if", true),
              _hoisted_335,
              _createElementVNode("button", {
                type: "button",
                class: "login-modal-cancel",
                onClick: _cache[129] || (_cache[129] = $event => (_ctx.showMountPassword = false))
              }, "取消")
            ], 32 /* HYDRATE_EVENTS */)
          ]),
          _: 1 /* STABLE */
        }, 8 /* PROPS */, ["model-value"]),
        _createVNode(_component_Dialog, {
          "model-value": _ctx.showShareQr,
          "onUpdate:modelValue": _cache[137] || (_cache[137] = ($event) => { if (!$event) _ctx.closeShareQr(); })
        }, {
          default: _withCtx(() => [
            _createElementVNode("div", _hoisted_336, [
              _hoisted_337,
              (_ctx.shareQrMount)
                ? (_openBlock(), _createElementBlock("div", _hoisted_338, _toDisplayString(_ctx.shareQrMount.name) + " · " + _toDisplayString(_ctx.shareQrMount.url), 1 /* TEXT */))
                : _createCommentVNode("v-if", true),
              _createElementVNode("div", _hoisted_339, [
                _createElementVNode("button", {
                  class: _normalizeClass({ on: _ctx.shareQrKind === 'json' }),
                  onClick: _cache[132] || (_cache[132] = $event => (_ctx.setShareQrKind('json')))
                }, "FlarePan 二维码（含密码）", 2 /* CLASS */),
                _createElementVNode("button", {
                  class: _normalizeClass({ on: _ctx.shareQrKind === 'url' }),
                  onClick: _cache[133] || (_cache[133] = $event => (_ctx.setShareQrKind('url')))
                }, "纯 URL 二维码（不含密码）", 2 /* CLASS */)
              ]),
              (_ctx.shareQrMount && _ctx.shareQrCleared[_ctx.shareQrMount.id])
                ? (_openBlock(), _createElementBlock("div", _hoisted_340, [
                    _hoisted_341,
                    _createElementVNode("div", _hoisted_342, [
                      _createElementVNode("button", {
                        class: "login-modal-primary",
                        onClick: _cache[134] || (_cache[134] = (...args) => (_ctx.reshowShareQr && _ctx.reshowShareQr(...args)))
                      }, "再次显示")
                    ])
                  ]))
                : (_openBlock(), _createElementBlock("div", _hoisted_343, [
                    _createElementVNode("div", _hoisted_344, null, 512 /* NEED_PATCH */),
                    (_ctx.shareQrError)
                      ? (_openBlock(), _createElementBlock("div", _hoisted_345, _toDisplayString(_ctx.shareQrError), 1 /* TEXT */))
                      : _createCommentVNode("v-if", true),
                    _hoisted_346,
                    _createElementVNode("div", _hoisted_347, [
                      _createElementVNode("button", {
                        class: "login-modal-cancel",
                        onClick: _cache[135] || (_cache[135] = (...args) => (_ctx.copyShareQrText && _ctx.copyShareQrText(...args)))
                      }, "复制二维码内容"),
                      _createElementVNode("button", {
                        class: "login-modal-primary",
                        onClick: _cache[136] || (_cache[136] = (...args) => (_ctx.clearShareQr && _ctx.clearShareQr(...args)))
                      }, "清除")
                    ])
                  ]))
            ])
          ]),
          _: 1 /* STABLE */
        }, 8 /* PROPS */, ["model-value"])
      ], 36 /* STYLE, HYDRATE_EVENTS */))
}
__sfc__.render = render;

export default __sfc__;
