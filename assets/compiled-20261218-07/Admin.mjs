// Precompiled from assets/Admin.vue by tools/build-frontend.mjs. Do not edit.

import MimeIcon from './MimeIcon.mjs';
import {
  beginClipboardCopy,
  copyTextToClipboard,
  multipartUpload,
  showPanToast,
  showPanToastPending,
} from '/assets/main.mjs?v=20261218-07';

// 前端文件列表用的文件夹图标原物（App.vue 内联 SVG，viewBox 0 0 576 512），
// 管理后台文件行与受保护勾选行直接复用同一图形，不再用 emoji 占位。
const FolderIcon = {
  template: `<svg viewBox="0 0 576 512" xmlns="http://www.w3.org/2000/svg" width="36" height="36"><path d="M384 480l48 0c11.4 0 21.9-6 27.6-15.9l112-192c5.8-9.9 5.8-22.1 .1-32.1S555.5 224 544 224l-400 0c-11.4 0-21.9 6-27.6 15.9L48 357.1 48 96c0-8.8 7.2-16 16-16l117.5 0c4.2 0 8.3 1.7 11.3 4.7l26.5 26.5c21 21 49.5 32.8 79.2 32.8L416 144c8.8 0 16 7.2 16 16l0 32 48 0 0-32c0-35.3-28.7-64-64-64L298.5 96c-17 0-33.3-6.7-45.3-18.7L226.7 50.7c-12-12-28.3-18.7-45.3-18.7L64 32C28.7 32 0 60.7 0 96L0 416c0 35.3 28.7 64 64 64l23.7 0L384 480z"/></svg>`,
};

const __sfc__ = {
  components: { MimeIcon, FolderIcon },
  data: () => ({
    view: 'login',
    tab: 'overview',
    user: null,
    isAdmin: false,
    loginUser: '',
    loginPass: '',
    loginError: '',
    loginBusy: false,
    globalError: '',
    // 概览（GET /api/admin/overview）：存储、分享、挂载、账号四个数
    // + 最近动态；登录后默认落地页。
    overview: null,
    overviewLoading: false,
    overviewError: '',
    // 挂载（GET/POST /api/admin/mounts）：OAuth 配置。clientSecret
    // 只在保存时发，留空表示不改；服务端只回 hasSecret，绝不回显。
    mountGoogle: { enabled: false, clientId: '', clientSecret: '', redirectUri: '', scopes: [], hasSecret: false },
    mountLoading: false,
    mountSaving: false,
    mountError: '',
    mountOk: '',
    // 文件
    cwd: '',
    files: [],
    folders: [],
    filesLoading: false,
    filesError: '',
    // 请求序号 guard：快速连点文件夹时，旧响应后到直接丢弃。
    adminFetchSeq: 0,
    uploadError: '',
    uploadSummary: '',
    uploadQueue: [],
    uploadQueueSeq: 0,
    uploading: false,
    uploadLoginExpired: false,
    uploadBatchIds: [],
    uploadBatchIndex: 0,
    uploadBatchCount: 0,
    uploadBatchLoaded: 0,
    uploadBatchTotal: 0,
    newFolderName: '',
    actionError: '',
    actionOk: '',
    // 受保护
    protList: [],
    protPick: '',
    protError: '',
    protOk: '',
    protCorrupted: false,
    protBusy: false,
    protTopFolders: [],
    protFoldersLoading: false,
    protFoldersError: '',
    // 文件树：扁平可见行（kind: folder | empty），展开按需拉子文件夹；
    // 子级缓存于 protTreeChildren，折叠只收行不丢缓存；失败节点进 protTreeFailed。
    protTreeRows: [],
    protTreeChildren: {},
    protTreeExpanded: {},
    protTreeLoading: {},
    protTreeFailed: [],
    // 服务端重载代次：勾选框的 DOM 状态会被浏览器原生点击改写，Vue 的 :checked
    // diff 看不到这次改动，失败重载时必须靠 key 换代重建输入框才能复原服务端真相。
    protSeq: 0,
    // 文件夹选择器：受保护增加、分享、规则、移动四处共用；单选，确认才写回。
    // 树状态与受保护树互相独立（各自的缓存与展开态），互不干扰。
    pickerOpen: false,
    pickerTarget: '',
    pickerSelected: '',
    pickerMoveKey: '',
    pickerTopFolders: [],
    pickerRootLoading: false,
    pickerRootError: '',
    pickerRows: [],
    pickerChildren: {},
    pickerExpanded: {},
    pickerLoading: {},
    pickerFailed: [],
    // WebDAV
    davEnabled: null,
    davSwitchBusy: false,
    davError: '',
    davOk: '',
    davCopyOk: '',
    // 短链（总开关：关闭时全部短链入口与配置区隐藏，开关本身常驻）。
    shortenEnabled: true,
    // Theme skin: site-wide setting stored in D1 settings (key skin).
    skinLocal: 'original',
    skinSaving: false,
    skinError: '',
    skinOk: '',
    shortenSwitchBusy: false,
    shortenBaseUrl: '',
    shortenToken: '',
    shortenHasToken: false,
    shortenConfigured: false,
    shortenSource: 'none',
    shortenCorrupted: false,
    shortenError: '',
    shortenOk: '',
    // 分享
    shares: [],
    shareForm: { prefix: '', code: '', expiresIn: '30d' },
    shareResult: null,
    shareError: '',
    shareOk: '',
    shareWarn: '',
    // 手动复制兜底框（剪贴板两种写法都失败时用，替代 window.prompt）。
    showManualCopy: false,
    manualCopyTitle: '',
    manualCopyText: '',
    // 删除文件夹确认框：自定义弹窗替代原生 window.confirm。
    // deleteConfirm 为 null 时不显示；非 null 时为
    // { folder, name, info }，info 是 delete-folder preview 的回包。
    deleteConfirm: null,
    deleteConfirmBusy: false,
    shareBusy: false,
    shareFilterPrefix: 'all',
    shareFilterStatus: 'all',
    shareMenuSlug: null,
    // 统计排行（GET /api/admin/stats）：范围 + 排序都走服务端。
    stats: null,
    statsLoading: false,
    statsError: '',
    statsRange: '30d',
    statsSort: 'downloads',
    statsRanges: [
      { id: 'today', label: '今天' },
      { id: '7d', label: '7 天' },
      { id: '30d', label: '30 天' },
      { id: 'all', label: '全部' },
    ],
    shareExpanded: {},
    shareShortlinks: {},
    shareShortlinksLoading: {},
    shareShortlinksError: {},
    // 账号
    users: [],
    acctError: '',
    acctOk: '',
    myNewPass: '',
    myNewPass2: '',
    newAcct: { user: '', password: '', role: 'user', davEnabled: false },
    // 权限
    rules: [],
    permError: '',
    permOk: '',
    newRule: { user: '', prefix: '', access: 'read' },
    // 上传限制
    limitMaxFile: 500,
    limitDaily: 2048,
    limitTotal: 0,
    limitExpiry: 0,
    limitError: '',
    limitOk: '',
  }),

  computed: {
    // 侧栏四组：内容 / 连接 / 访问 / 系统。角标只给有明确数量的项
    //（文件对象数、分享数、已启用挂载数、账号数），其余不显示。
    navGroups() {
      const o = this.overview;
      return [
        { id: 'content', label: '内容', items: [
          { id: 'files', label: '文件', badge: o ? o.storage.fileCount : null },
          { id: 'shares', label: '分享', badge: o ? o.shares.count : null },
          { id: 'stats', label: '统计排行', badge: null },
          { id: 'shorten', label: '短链', badge: null },
        ] },
        { id: 'connection', label: '连接', items: [
          { id: 'dav', label: 'WebDAV', badge: null },
          { id: 'mounts', label: '挂载', badge: o ? o.mounts.enabled.length : null },
        ] },
        { id: 'access', label: '访问', items: [
          { id: 'accounts', label: '账号', badge: o ? o.accounts.count : null },
          { id: 'permissions', label: '权限', badge: null },
          { id: 'protection', label: '受保护文件夹', badge: null },
        ] },
        { id: 'system', label: '系统', items: [
          { id: 'limits', label: '上传限制', badge: null },
          { id: 'skin', label: '主题皮肤', badge: null },
        ] },
      ];
    },

    statsConversionText() {
      if (!this.stats || !this.stats.totals.opens) return '—';
      return Math.round(
        this.stats.totals.downloads / this.stats.totals.opens * 100) + '%';
    },

    // 存储已用百分比（不限量时为 0）。
    storagePct() {
      const o = this.overview;
      if (!o || !o.storage.totalMb) return 0;
      const total = o.storage.totalMb * 1024 * 1024;
      if (!total) return 0;
      return Math.min(100, Math.round((o.storage.totalBytes / total) * 100));
    },

    // 概览一句话：最值得注意的那件事，优先报存储告急。
    overviewSentence() {
      const o = this.overview;
      if (!o) return '';
      if (o.storage.totalMb && this.storagePct >= 90) {
        return '存储快满了（已用 ' + this.storagePct + '%），先清一清再传新文件。';
      }
      if (o.mounts.enabled.length) {
        return o.mounts.enabled.map((p) => p.name).join('、') + ' 已接好，存储用了 ' + (o.storage.totalMb ? this.storagePct + '%' : '不限量') + '，一切正常。';
      }
      if (o.shares.count) {
        return '有 ' + o.shares.count + ' 条分享在跑，存储用了 ' + (o.storage.totalMb ? this.storagePct + '%' : '不限量') + '。';
      }
      return '一切正常，存储' + (o.storage.totalMb ? '用了 ' + this.storagePct + '%' : '不限量') + '。';
    },

    // 侧栏底部状态行：绿点 = 服务正常。
    overviewOk() {
      return !!this.overview && !this.overviewError;
    },
    overviewStatusText() {
      if (this.overviewLoading && !this.overview) return '正在加载…';
      if (this.overviewError) return '服务异常';
      if (this.overview) return '服务正常';
      return '未加载';
    },

    davAddr() {
      return window.location.origin + '/dav';
    },

    shortenSourceText() {
      if (this.shortenSource === 'admin') return '后台配置';
      if (this.shortenSource === 'env') return '环境变量';
      return '未配置';
    },

    shareResultLink() {
      return this
      .shareResult ? window
      .location
      .origin + this
      .shareResult
      .shareUrl : '';
    },

    shareFilterPrefixes() {
      const seen = {};
      this.shares.forEach((s) => { seen[s.prefix] = true; });
      return Object.keys(seen).sort();
    },

    filteredShares() {
      return this.shares.filter((s) => {
        if (this.shareFilterPrefix !== 'all'
          && s.prefix !== this.shareFilterPrefix) return false;
        if (this.shareFilterStatus !== 'all'
          && this.shareStatus(s) !== this.shareFilterStatus) return false;
        return true;
      });
    },

    hasFailedRows() {
      return this.uploadQueue.some((row) => row.status === 'failed'
        || row.status === 'cleaned');
    },

    hasDoneRows() {
      return this.uploadQueue.some((row) => row.status === 'done');
    },

    totalPercent() {
      if (!this.uploadBatchTotal) return 0;
      return Math.min(100,
        Math.round((this.uploadBatchLoaded / this.uploadBatchTotal) * 100));
    },

    // 规则账号下拉选项：D1 账号表 + 当前登录账号（env-admin 可能不在表里，
    // 不补进来的话它反而建不了规则）。
    permUserOptions() {
      const names = this.users.map((u) => u.user);
      if (this.user && !names.includes(this.user)) names.push(this.user);
      return names;
    },

    // 树里管不到的已保护前缀：树外孤 prefix（文件夹已删）与加载失败分支下的
    // prefix；树内子目录已由树行管理，不再重复进组。存储的前缀都以 / 结尾，
    // startsWith 不会把 App2/ 误算成 App/ 的子级。
    protOther() {
      return this.protList.filter((p) => {
        if (this.protTopFolders.includes(p)) return false;
        if (this.protTreeFailed.some((f) => p !== f
        && p.startsWith(f))) return true;
        if (this.protTopFolders.some((t) => p.startsWith(t))) return false;
        return true;
      });
    },
  },

  watch: {
    // 操作反馈（删除/新建/复制短链等）改走顶部悬浮提示后，成功提示 5 秒
    // 自动消失，错误提示 8 秒自动消失；用户也可点 × 立即关闭。
    // 计时到时两条一起清，避免旧的成功提示在错误消失后又冒出来。
    actionOk(val) {
      if (!val) return;
      clearTimeout(this._toastTimer);
      this._toastTimer = setTimeout(() => { this.actionOk = ''; this.actionError = ''; }, 5000);
    },
    actionError(val) {
      if (!val) return;
      clearTimeout(this._toastTimer);
      this._toastTimer = setTimeout(() => { this.actionOk = ''; this.actionError = ''; }, 8000);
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

    async readJson(res) {
      try {
        return await res.json();
      } catch (e) {
        return {};
      }
    },

    goLogin(msg) {
      this.view = 'login';
      this.user = null;
      this.isAdmin = false;
      this.overview = null;
      this.clearOverviewCache();
      if (msg) this.loginError = msg;
    },

    // 概览 SWR 缓存：按账号隔离存 sessionStorage，秒开先显旧数据、
    // 后台静默刷新；退出/失效时全清，不跨账号串数据。
    overviewCacheKey() {
      return 'pan-admin-overview:' + (this.user || '');
    },

    clearOverviewCache() {
      try {
        const keys = [];
        for (let i = 0; i < sessionStorage.length; i++) {
          const k = sessionStorage.key(i);
          if (k && k.startsWith('pan-admin-overview:')) keys.push(k);
        }
        keys.forEach((k) => sessionStorage.removeItem(k));
      } catch (e) {}
    },

    hydrateOverviewCache() {
      if (this.overview || !this.user) return;
      try {
        const raw = sessionStorage.getItem(this.overviewCacheKey());
        if (!raw) return;
        const data = JSON.parse(raw);
        if (data && data.storage && data.shares && data.accounts
            && data.mounts) {
          this.overview = data;
        }
      } catch (e) {}
    },

    async checkStatus() {
      try {
        const res = await fetch('/api/auth/status');
        const data = await this.readJson(res);
        if (res.ok && data.loggedIn) {
          this.user = data.user;
          this.isAdmin = !!data.isAdmin;
          // 普通账号没有管理权限：不进控制台，直接在登录页明说，
          // 别放进去再让 9 个栏目逐个报“加载失败”。
          if (!this.isAdmin) {
            this.view = 'login';
            this.loginError = '当前账号没有管理员权限，请用管理员账号登录';
            return;
          }
          this.view = 'console';
          this.loadOverview();
          this.fetchFilesAdmin();
        } else {
          this.view = 'login';
        }
      } catch (e) {
        this.view = 'login';
      }
    },

    async doLogin() {
      this.loginError = '';
      this.loginBusy = true;
      try {
        const res = await fetch('/api/auth/login', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ username: this.loginUser,
          password: this.loginPass }),
        });
        if (res.status === 401) {
          this.loginError = '账号或密码错误';
          return;
        }
        if (!res.ok) {
          this.loginError = '登录失败，请重试';
          return;
        }
        // 登录成功后用状态接口确认身份再进控制台
        const st = await fetch('/api/auth/status');
        const data = await this.readJson(st);
        if (!st.ok || !data.loggedIn) {
          this.loginError = '登录失败，请重试';
          return;
        }
        this.user = data.user;
        this.isAdmin = !!data.isAdmin;
        // 普通账号没有管理权限：不进控制台，直接在登录页明说，
        // 别放进去再让 9 个栏目逐个报“加载失败”。
        if (!this.isAdmin) {
          this.loginError = '当前账号没有管理员权限，请用管理员账号登录';
          return;
        }
        this.loginPass = '';
        this.view = 'console';
        this.tab = 'overview';
        this.loadOverview();
      } catch (e) {
        this.loginError = '登录失败，请重试';
      } finally {
        this.loginBusy = false;
      }
    },

    async doLogout() {
      try {
        await fetch('/api/auth/logout', { method: 'POST' });
      } catch (e) { /* 退出失败也回到登录页，不静默 */ }
      this.view = 'login';
      this.user = null;
      this.loginPass = '';
      this.overview = null;
      this.clearOverviewCache();
    },

    async saveSkin(skin) {
      this.skinError = '';
      this.skinOk = '';
      this.skinSaving = true;
      try {
        const res = await fetch('/api/admin/skin', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ skin }),
        });
        if (res.status === 401) {
          this.goLogin('登录已失效，请重新登录');
          return;
        }
        if (!res.ok) {
          const data = await this.readJson(res);
          this.skinError = data.error ? `保存失败：${data.error}`
              : '保存失败，请重试';
          return;
        }
        const data = await res.json();
        this.skinLocal = data.skin || skin;
        try { localStorage.setItem('pan-skin', this.skinLocal); }
        catch (e) {}
        // 一键换装：保存成功即在当前页生效，不用刷新。
        this.applySkin(this.skinLocal);
        this.skinOk = '已切换，全站即时生效';
      } catch (e) {
        this.skinError = '保存失败，请重试';
      } finally {
        this.skinSaving = false;
      }
    },

    switchTab(t) {
      this.tab = t;
      this.globalError = '';
      if (t === 'overview') this.loadOverview();
      if (t === 'files') this.fetchFilesAdmin();
      if (t === 'protection') { this.loadProtection(); this.loadProtFolders(); }
      if (t === 'shares') this.loadShares();
      if (t === 'stats') this.loadStats();
      if (t === 'dav') this.loadDav();
      if (t === 'shorten') this.loadShorten();
      if (t === 'accounts') this.loadAccounts();
      if (t === 'permissions') {
        this.loadPermissions();
        if (!this.users.length) this.loadAccounts();
      }
      if (t === 'limits') this.loadLimits();
      if (t === 'mounts') this.loadMounts();
    },

    setStatsRange(range) {
      if (this.statsRange === range) return;
      this.statsRange = range;
      this.loadStats();
    },

    setStatsSort(sort) {
      if (this.statsSort === sort) return;
      this.statsSort = sort;
      this.loadStats();
    },

    // 统计排行：范围/排序参数直达服务端聚合接口。
    async loadStats() {
      if (this.statsLoading) return;
      this.statsLoading = true;
      this.statsError = '';
      try {
        const res = await fetch('/api/admin/stats?range='
          + encodeURIComponent(this.statsRange)
          + '&sort=' + encodeURIComponent(this.statsSort));
        if (res.status === 401) {
          this.goLogin('登录已失效，请重新登录');
          return;
        }
        if (res.status === 403) {
          this.statsError = '没有管理员权限';
          return;
        }
        const data = await this.readJson(res);
        if (!res.ok) {
          this.statsError = '加载失败，请重试';
          return;
        }
        this.stats = data;
      } catch (e) {
        this.statsError = '加载失败，请重试';
      } finally {
        this.statsLoading = false;
      }
    },

    // 概览：四个数 + 最近动态（GET /api/admin/overview）。
    async loadOverview() {
      if (this.overviewLoading) return;
      this.hydrateOverviewCache();
      this.overviewLoading = true;
      this.overviewError = '';
      try {
        const res = await fetch('/api/admin/overview');
        if (res.status === 401) {
          this.goLogin('登录已失效，请重新登录');
          return;
        }
        if (res.status === 403) {
          if (!this.overview) this.overviewError = '没有管理员权限';
          return;
        }
        const data = await this.readJson(res);
        if (!res.ok) {
          if (!this.overview) this.overviewError = '加载失败，请重试';
          return;
        }
        this.overview = data;
        try {
          sessionStorage.setItem(
            this.overviewCacheKey(), JSON.stringify(data));
        } catch (e) {}
      } catch (e) {
        if (!this.overview) this.overviewError = '加载失败，请重试';
      } finally {
        this.overviewLoading = false;
      }
    },

    // 挂载配置：GET 全部提供商状态（Secret 只回 hasSecret）。
    async loadMounts() {
      if (this.mountLoading) return;
      this.mountLoading = true;
      this.mountError = '';
      try {
        const res = await fetch('/api/admin/mounts');
        if (res.status === 401) {
          this.goLogin('登录已失效，请重新登录');
          return;
        }
        if (res.status === 403) {
          this.mountError = '没有管理员权限';
          return;
        }
        const data = await this.readJson(res);
        if (!res.ok) {
          this.mountError = '加载失败，请重试';
          return;
        }
        const g = (data.providers || []).find((p) => p.id === 'google-drive');
        if (g) {
          this.mountGoogle = {
            enabled: !!g.enabled,
            clientId: g.clientId || '',
            clientSecret: '',
            redirectUri: g.redirectUri || '',
            scopes: Array.isArray(g.scopes) ? g.scopes : [],
            hasSecret: !!g.hasSecret,
          };
        }
      } catch (e) {
        this.mountError = '加载失败，请重试';
      } finally {
        this.mountLoading = false;
      }
    },

    // 保存某提供商的挂载配置：Secret 留空表示保持现有值。
    async saveMount(provider) {
      this.mountError = '';
      this.mountOk = '';
      this.mountSaving = true;
      try {
        const body = { provider };
        if (provider === 'google-drive') {
          body.enabled = !!this.mountGoogle.enabled;
          body.client_id = String(this.mountGoogle.clientId || '').trim();
          body.client_secret = String(this.mountGoogle.clientSecret || '');
          body.redirect_uri = String(this.mountGoogle.redirectUri || '').trim();
        }
        const res = await fetch('/api/admin/mounts', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(body),
        });
        if (res.status === 401) {
          this.goLogin('登录已失效，请重新登录');
          return;
        }
        const data = await this.readJson(res);
        if (!res.ok) {
          this.mountError = (data && data.error) || '保存失败，请重试';
          return;
        }
        if (provider === 'google-drive') {
          this.mountGoogle.clientSecret = '';
          this.mountGoogle.hasSecret = !!(data.provider && data.provider.hasSecret);
        }
        this.mountOk = '已保存';
        // 配置变了，概览的挂载数也变了，下次进概览会重拉。
        this.overview = null;
      } catch (e) {
        this.mountError = '保存失败，请重试';
      } finally {
        this.mountSaving = false;
      }
    },

    // Unix 秒时间戳 → 本地「YYYY-MM-DD HH:mm」。
    formatTime(ts) {
      if (!ts) return '';
      const d = new Date(ts * 1000);
      const p = (n) => String(n).padStart(2, '0');
      return d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate()) + ' ' + p(d.getHours()) + ':' + p(d.getMinutes());
    },

    formatSize(size) {
      const units = ['B', 'KB', 'MB', 'GB', 'TB'];
      let i = 0;
      let v = size || 0;
      while (v >= 1024) {
        v /= 1024;
        i++;
      }
      return `${v.toFixed(1)} ${units[i]}`;
    },

    // 与前端一致：只显示文件夹最后一段（"Backup/" → "Backup"）
    folderDisplayName(f) {
      const m = (f || '').match(/.*?([^/]*)\/?$/);
      return m ? m[1] : f;
    },

    // 文件夹标记（"_$folder$"）是存储层内部对象：服务端各列表
    // 已过滤，这里再兜底一道，防服务端回归或缓存旧响应。
    withoutMarkerKeys(list) {
      return (list || []).filter((k) =>
        !String(k || '').split('/').includes('_$folder$'));
    },

    formatDate(t) {
      if (!t) return '—';
      const d = new Date(t);
      return isNaN(d.getTime()) ? '—' : d.toLocaleString();
    },

    // ---- 文件 ----
    async fetchFilesAdmin() {
      // 请求序号 guard：快速连点文件夹时，旧响应后到直接丢弃。
      // 不加缓存：上传/改名/移动/删除后每次都重新请求，数据一定新鲜；
      // 加载时旧列表保留在界面上（见模板），只换新数据。
      // fetch 加 no-store：/api/children/ 不带显式 Cache-Control 时
      // 浏览器可能启发式缓存 GET 响应，删除后重拉会拿到含已删文件
      // 夹的旧列表（已删文件夹仍显示、点进去报「不存在」）；no-store
      // 保证每次重拉都直达服务端。
      const seq = ++this.adminFetchSeq;
      this.filesLoading = true;
      this.filesError = '';
      try {
        const res = await fetch(`/api/children/${this.cwd}`, { cache: 'no-store' });
        if (seq !== this.adminFetchSeq) return;
        if (res.status === 401) {
          this.goLogin('登录已失效，请重新登录');
          return;
        }
        if (!res.ok) throw new Error('http_' + res.status);
        const data = await this.readJson(res);
        if (seq !== this.adminFetchSeq) return;
        // 文件夹标记（"_$folder$"）是存储层内部对象：服务端各列表
        // 已过滤，这里再兜底一道，防服务端回归或缓存旧响应。
        this.files = (data.value || []).filter((f) =>
          !String(f.key || '').split('/').includes('_$folder$'));
        this.folders = this.withoutMarkerKeys(data.folders);
      } catch (e) {
        if (seq !== this.adminFetchSeq) return;
        this.files = [];
        this.folders = [];
        this.filesError = '加载失败，请稍后重试';
      } finally {
        if (seq === this.adminFetchSeq) this.filesLoading = false;
      }
    },

    goUp() {
      this.cwd = this.cwd.replace(/[^\/]+\/$/, '');
      this.fetchFilesAdmin();
    },

    uploadStatusText(row) {
      if (row.status === 'queued') return '排队';
      if (row.status === 'uploading') return '上传中';
      if (row.status === 'done') return '成功';
      if (row.status === 'cleaned') return '已清理';
      return '失败';
    },

    uploadErrorText(status, code) {
      if (status === 413 || code === 'upload_too_large') return '单文件超出上限';
      if (status === 429 || code === 'daily_quota_exceeded') {
        return '今日上传额度已满';
      }
      if (status === 507 || code === 'storage_quota_exceeded') {
        return '存储总量已满';
      }
      if (status === 403 || code === 'forbidden') return '无写权限';
      if (status === 401) return '登录失效';
      return '上传失败，请重试';
    },

    pickFiles() {
      const input = this.$refs.uploadInput;
      if (input) input.click();
    },

    onPickFiles() {
      const input = this.$refs.uploadInput;
      if (!input || !input.files) return;
      let dup = 0;
      for (const file of Array.from(input.files)) {
        const exists = this.uploadQueue.some((row) => row.name === file.name
          && row.size === file.size);
        if (exists) {
          dup += 1;
          continue;
        }
        this.uploadQueueSeq += 1;
        this.uploadQueue.push({
          id: this.uploadQueueSeq,
          file,
          name: file.name,
          size: file.size,
          status: 'queued',
          loaded: 0,
          percent: 0,
          error: '',
          note: '',
          cleaned: false,
          existedBefore: null,
          key: '',
        });
      }
      input.value = '';
      this.uploadError = dup
        ? `已跳过 ${dup} 个重复文件（同名同大小已在队列中）`
        : '';
    },

    removeRow(row) {
      this.uploadQueue = this.uploadQueue.filter((item) => item.id !== row.id);
    },

    clearDoneRows() {
      this.uploadQueue = this.uploadQueue.filter(
        (row) => row.status !== 'done');
    },

    updateBatchProgress() {
      let loaded = 0;
      for (const row of this.uploadQueue) {
        if (!this.uploadBatchIds.includes(row.id)) continue;
        loaded += row.status === 'done' ? row.size : row.loaded;
      }
      this.uploadBatchLoaded = loaded;
    },

    // Admin upload via R2 multipart (same helper as the main frontend):
    // the old single-POST carried the whole file in one request, which
    // Cloudflare's edge rejects with 413 once the body exceeds the plan
    // limit (100 MB on Free/Pro) — long before the configured per-file
    // cap (500 MB) is ever evaluated. Chunking at 50 MB keeps every
    // request under that edge ceiling with margin; the server still
    // enforces the configured per-file/daily/total caps at create and
    // at complete time, so quota behavior is unchanged.
    async uploadOneFile(row) {
      const key = this.cwd + row.file.name;
      try {
        await multipartUpload(key, row.file, {
          chunkSize: 50 * 1000 * 1000,
          onUploadProgress: (e) => {
            row.loaded = e.loaded;
            row.percent = row.size
              ? Math.min(100, Math.round((e.loaded / row.size) * 100))
              : 0;
            this.updateBatchProgress();
          },
        });
        row.status = 'done';
        row.loaded = row.size;
        row.percent = 100;
        row.error = '';
        row.note = '';
        row.key = key;
        this.updateBatchProgress();
        return true;
      } catch (err) {
        const status = err && err.response ? err.response.status : 0;
        const code = err && err.response && err.response.data
          ? err.response.data.error
          : '';
        if (status === 401) {
          this.uploadLoginExpired = true;
          this.goLogin('登录已失效，请重新登录');
          row.status = 'failed';
          row.error = '登录失效';
          return false;
        }
        row.status = 'failed';
        row.error = this.uploadErrorText(status, code);
        return false;
      }
    },

    async autoCleanupRow(row) {
      // Only clean when the failed attempt reported where it wrote:
      // without a key and existedBefore flag, cleanup could target the
      // wrong object, so it is skipped and the row stays retryable.
      if (!row.key || typeof row.existedBefore !== 'boolean') {
        row.note = '可重试';
        return;
      }
      try {
        const res = await fetch('/api/admin/files/cleanup', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            key: row.key,
            existedBefore: row.existedBefore,
          }),
        });
        if (res.status === 401) {
          this.goLogin('登录已失效，请重新登录');
          row.note = '可重试';
          return;
        }
        const data = await this.readJson(res);
        if (!res.ok) {
          row.note = '清理失败，可重试';
          return;
        }
        if (data.deletedObject || data.deletedReservations) {
          row.status = 'cleaned';
          row.cleaned = true;
          row.note = '已清理残留，可重试';
        } else if (data.reason === 'has_ledger') {
          row.note = '已有账本记录，对象与账本未动，可重试';
        } else if (data.reason === 'existed_before') {
          row.note = '上传前文件已存在，未动旧文件，可重试';
        } else {
          row.note = '无残留，可重试';
        }
      } catch (e) {
        row.note = '清理失败，可重试';
      }
    },

    async runUploadRows(rows) {
      if (this.uploading) return null;
      this.uploading = true;
      this.uploadError = '';
      this.uploadSummary = '';
      this.uploadLoginExpired = false;
      this.uploadBatchIds = rows.map((row) => row.id);
      this.uploadBatchTotal = rows.reduce((sum, row) => sum + row.size, 0);
      this.uploadBatchCount = rows.length;
      this.uploadBatchIndex = 0;
      this.uploadBatchLoaded = 0;
      let ok = 0;
      let fail = 0;
      for (const row of rows) {
        if (this.uploadLoginExpired) break;
        this.uploadBatchIndex += 1;
        row.status = 'uploading';
        row.loaded = 0;
        row.percent = 0;
        row.error = '';
        row.note = '';
        row.cleaned = false;
        const done = await this.uploadOneFile(row);
        if (this.uploadLoginExpired) break;
        if (done) {
          ok += 1;
        } else {
          fail += 1;
          await this.autoCleanupRow(row);
        }
        this.updateBatchProgress();
      }
      this.uploading = false;
      if (!this.uploadLoginExpired) {
        this.uploadSummary = `${ok} 个成功，${fail} 个失败`;
        if (ok) this.fetchFilesAdmin();
      }
      return { ok, fail };
    },

    async startUploadBatch() {
      const rows = this.uploadQueue.filter((row) => row.status === 'queued'
        || row.status === 'failed' || row.status === 'cleaned');
      if (!rows.length) {
        this.uploadError = '没有可上传的文件';
        return;
      }
      await this.runUploadRows(rows);
    },

    async retryRow(row) {
      await this.runUploadRows([row]);
    },

    async retryAllFailed() {
      const rows = this.uploadQueue.filter((row) => row.status === 'failed'
        || row.status === 'cleaned');
      if (rows.length) await this.runUploadRows(rows);
    },

    async cleanAndRetryRow(row) {
      if (this.uploading) return;
      if (row.key && typeof row.existedBefore === 'boolean') {
        try {
          const res = await fetch('/api/admin/files/cleanup', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              key: row.key,
              existedBefore: row.existedBefore,
            }),
          });
          if (res.status === 401) {
            this.goLogin('登录已失效，请重新登录');
            return;
          }
        } catch (e) {
          // 清理失败仍继续重试：新上传会重新判断并回滚自身残留。
        }
      }
      await this.runUploadRows([row]);
    },

    async adminFileAction(body) {
      this.actionError = '';
      this.actionOk = '';
      try {
        const res = await fetch('/api/admin/files/action', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(body),
        });
        if (res.status === 401) {
          this.goLogin('登录已失效，请重新登录');
          return false;
        }
        if (!res.ok) {
          const data = await this.readJson(res);
          this.actionError = data.error ? `操作失败：${data.error}` : '操作失败，请重试';
          return false;
        }
        return true;
      } catch (e) {
        this.actionError = '操作失败，请重试';
        return false;
      }
    },

    async deleteItem(key) {
      if (!window.confirm(`确定要删除 ${key} 吗？`)) return;
      if (await this.adminFileAction({ action: 'delete', key })) {
        this.actionOk = '已删除';
        this.fetchFilesAdmin();
      }
    },

    async renameItem(key) {
      const name = window.prompt('重命名为：', key.split('/').pop());
      if (!name) return;
      const dir = key.slice(0, key.length - key.split('/').pop().length);
      if (await this.adminFileAction({ action: 'rename',
      key,
      target: dir + name })) {
        this.actionOk = '已改名';
        this.fetchFilesAdmin();
      }
    },

    // 文件夹同级改名：只改最后一段，不跨目录移动。f 带尾斜杠
    // （如 "docs/sub/"），后端 key/target 不带尾斜杠。
    async renameFolder(prefix) {
      const name = window.prompt('重命名为：', this.folderDisplayName(prefix));
      if (!name) return;
      const folder = prefix.replace(/\/$/, '');
      const parent = folder.slice(0, folder.length
        - folder.split('/').pop().length);
      if (await this.adminFileAction({ action: 'rename-folder',
      key: folder,
      target: parent + name })) {
        this.actionOk = '已改名';
        this.fetchFilesAdmin();
      }
    },

    // 删除文件夹：先向后端预览（只计数、不删除），把真实对象数
    // 与关联的分享/权限/保护写进确认框；确认后才真正递归删除。
    // 受保护的文件夹后端直接拒绝，前端据此提示先去取消保护。
    async deleteFolderPreview(key) {
      this.actionError = '';
      try {
        const res = await fetch('/api/admin/files/action', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ action: 'delete-folder', key, preview: true }),
        });
        if (res.status === 401) {
          this.goLogin('登录已失效，请重新登录');
          return null;
        }
        const data = await this.readJson(res);
        if (!res.ok) {
          this.actionError = this.deleteFolderErrorText(data && data.error);
          return null;
        }
        return data;
      } catch (e) {
        this.actionError = '操作失败，请重试';
        return null;
      }
    },

    deleteFolderErrorText(code) {
      if (code === 'protected_folder') {
        return '该文件夹受保护，删除前请先在「受保护文件夹」页取消保护';
      }
      if (code === 'not_found') return '文件夹不存在或已被删除';
      if (code === 'forbidden') return '没有删除权限';
      if (code === 'invalid_key') return '文件夹路径无效';
      return code ? `操作失败：${code}` : '操作失败，请重试';
    },

    // 删除文件夹：先向后端预览（只计数、不删除），把真实对象数
    // 与关联的分享/权限/保护写进自定义确认框；点「删除」后才真正
    // 递归删除。受保护的文件夹后端直接拒绝，前端据此提示先去取消保护。
    async deleteFolder(prefix) {
      const folder = prefix.replace(/\/$/, '');
      const name = this.folderDisplayName(prefix);
      const info = await this.deleteFolderPreview(folder);
      if (!info) return;
      this.deleteConfirmBusy = false;
      this.deleteConfirm = { folder, name, info };
    },

    closeDeleteConfirm() {
      if (this.deleteConfirmBusy) return;
      this.deleteConfirm = null;
    },

    async confirmDeleteFolder() {
      const pending = this.deleteConfirm;
      if (!pending || this.deleteConfirmBusy) return;
      this.deleteConfirmBusy = true;
      this.actionError = '';
      try {
        const res = await fetch('/api/admin/files/action', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ action: 'delete-folder', key: pending.folder }),
        });
        if (res.status === 401) {
          this.deleteConfirm = null;
          this.deleteConfirmBusy = false;
          this.goLogin('登录已失效，请重新登录');
          return;
        }
        const data = await this.readJson(res);
        if (!res.ok) {
          this.deleteConfirm = null;
          this.deleteConfirmBusy = false;
          this.actionError = this.deleteFolderErrorText(data && data.error);
          return;
        }
        this.actionOk = `已删除文件夹 ${pending.name}（${data.deleted || 0} 个对象）`
          + (data.sinkQueued && data.sinkQueued.length
            ? `，${data.sinkQueued.length} 个短链已加入自动重试删除队列`
            : '');
        // 删除后列表立即刷新：先乐观地把该文件夹从当前列表里拿掉，
        // 让它当场消失；再向服务端重拉一份权威列表对齐。
        // 只乐观移除是不够的——若服务端重拉拿到的是浏览器缓存的旧
        // 列表，已删文件夹会重新出现，所以重拉走 no-store。
        const key = pending.folder + '/';
        this.folders = (this.folders || []).filter((f) => f !== key);
        this.deleteConfirm = null;
        this.deleteConfirmBusy = false;
        this.fetchFilesAdmin();
      } catch (e) {
        this.deleteConfirm = null;
        this.deleteConfirmBusy = false;
        this.actionError = '操作失败，请重试';
      }
    },

    // 移动目标走文件夹选择器：选中文件夹即目标，根目录选项对应留空；
    // 取消不做任何事。目标文件名由确认时拼接。
    moveItem(key) {
      this.pickerMoveKey = key;
      this.openPicker('move');
    },

    async mkdirItem() {
      const name = (this.newFolderName || '').trim();
      if (!name) {
        this.actionError = '请先输入文件夹名称';
        return;
      }
      if (await this.adminFileAction({ action: 'mkdir',
      key: this.cwd + name + '/' })) {
        this.actionOk = '文件夹已创建';
        this.newFolderName = '';
        this.fetchFilesAdmin();
      }
    },

    // 复制反馈统一走 main.mjs 共享 toast（与前台同款双皮肤惊喜提示）；
    // shareOk/actionOk 行内文字保留备查，但不再是唯一反馈（可能在视口外）。
    async copyWithToast(text, successText, sub) {
      const ok = await copyTextToClipboard(text);
      if (ok) showPanToast(successText, 'success', sub || '粘贴即可分享');
      return ok;
    },

    // 需先请求接口再复制的入口：点击同步阶段 beginClipboardCopy()
    // 锚定手势（iOS await 后写剪贴板会被拒），pending 提示立刻可见，
    // 成功后同一提示变形。run(gesture, toast) 负责请求与 complete/cancel。
    async copyShortLink(target) {
      if (!this.shortenEnabled) return;
      this.actionError = '';
      const gesture = beginClipboardCopy();
      const toast = showPanToastPending('正在生成短链…', '马上就好');
      try {
        const res = await fetch('/api/shorten', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ target }),
        });
        const data = await this.readJson(res);
        if (res.status === 401) {
          gesture.cancel();
          toast.dismiss();
          this.goLogin('登录已失效，请重新登录');
          return;
        }
        if (!res.ok || !data.shortLink) {
          gesture.cancel();
          this.actionError = data.error ? `复制短链失败：${data.error}` : '复制短链失败，请重试';
          toast.error('复制短链失败', '请稍后重试');
          return;
        }
        if (await gesture.complete(data.shortLink)) {
          this.actionOk = data.degraded
            ? (data.warning || '短链服务暂不可用，已复制长链')
              + '：' + data.shortLink
            : '短链已复制：' + data.shortLink;
          if (data.degraded) {
            toast.warning(data.warning || '短链服务暂不可用，已复制长链', '粘贴即可分享');
          } else {
            toast.success('短链已复制', '粘贴即可分享');
          }
        } else {
          toast.error('自动复制没成功', '请手动复制下面的地址');
          this.openManualCopy(data.degraded
            ? '长链地址（短链服务暂不可用，请手动复制）：'
            : '短链地址（请手动复制）：', data.shortLink);
        }
      } catch (e) {
        gesture.cancel();
        this.actionError = '复制短链失败，请重试';
        toast.error('复制短链失败', '请稍后重试');
      }
    },

    // ---- 受保护文件夹 ----
    async loadProtection() {
      this.protError = '';
      this.protOk = '';
      this.protCorrupted = false;
      try {
        const res = await fetch('/api/auth/protection');
        if (res.status === 401) {
          this.goLogin('登录已失效，请重新登录');
          return;
        }
        if (res.status === 403) {
          this.protError = '没有管理员权限';
          return;
        }
        const data = await this.readJson(res);
        if (!res.ok) {
          this.protError = '加载失败，请重试';
          return;
        }
        this.protList = data.protected || [];
        this.protSeq++;
        if (data.corrupted) this.protCorrupted = true;
      } catch (e) {
        this.protError = '加载失败，请重试';
      }
    },

    // 受保护列表的唯一写入口：PUT 后以服务端返回为准，失败时从服务端重载，
    // 列表永远只反映已落盘的状态，不存在“本地改了、服务端没存”的中间态。
    async putProtection(next) {
      const res = await fetch('/api/auth/protection', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ protected: next }),
      });
      if (res.status === 401) {
        this.goLogin('登录已失效，请重新登录');
        return null;
      }
      const data = await this.readJson(res);
      if (!res.ok) {
        return { error: data.error ? `保存失败：${data.error}` : '保存失败，请重试' };
      }
      return { protected: data.protected || next };
    },

    // 增加保护只接受选择器给的前缀（已是文件夹前缀、末尾带 /）；不再手输。
    async addProtection(picked) {
      if (this.protBusy) return;
      const prefix = picked || '';
      if (!prefix) {
        this.protError = '请先选择文件夹';
        return;
      }
      if (this.protList.includes(prefix)) {
        this.protError = '';
        this.protOk = '该文件夹已在受保护列表中，无需重复添加';
        return;
      }
      this.protError = '';
      this.protOk = '';
      this.protBusy = true;
      try {
        const result = await this.putProtection([...this.protList, prefix]);
        if (!result) return;
        if (result.error) {
          await this.loadProtection();
          this.protError = result.error;
          return;
        }
        this.protList = result.protected;
        this.protCorrupted = false;
        if (this.protList.includes(prefix)) {
          this.protOk = `已保存：${prefix} 已受保护`;
          this.protPick = '';
          this.loadProtFolders();
        } else {
          this.protError = '保存后服务端未包含该前缀，请检查格式';
        }
      } catch (e) {
        await this.loadProtection();
        this.protError = '保存失败，请重试';
      } finally {
        this.protBusy = false;
      }
    },

    // 受保护页的顶层文件夹：与文件页同源（GET /api/children/ 根目录），不新增接口。
    // 失败时不阻塞：已保护前缀仍进“其他”组继续用勾选管理。
    async loadProtFolders() {
      this.protFoldersLoading = true;
      this.protFoldersError = '';
      try {
        const res = await fetch('/api/children/');
        if (res.status === 401) {
          this.goLogin('登录已失效，请重新登录');
          return;
        }
        if (!res.ok) throw new Error('http_' + res.status);
        const data = await this.readJson(res);
        this.protTopFolders = this.withoutMarkerKeys(data.folders);
        this.resetProtTree();
      } catch (e) {
        this.protTopFolders = [];
        this.resetProtTree();
        this.protFoldersError = '文件夹列表加载失败，仍可管理已保护前缀';
      } finally {
        this.protFoldersLoading = false;
      }
    },

    // 树状态复位：根目录重载时可见行回到顶层，缓存与失败态一并清掉。
    resetProtTree() {
      this.protTreeRows = this.protTopFolders.map((f) => ({ kind: 'folder',
      prefix: f,
      depth: 0,
      key: f }));
      this.protTreeChildren = {};
      this.protTreeExpanded = {};
      this.protTreeLoading = {};
      this.protTreeFailed = [];
    },

    // 该前缀是否被某个祖先前缀覆盖（精确前缀本身不算，勾选态另由 isProtected 判定）。
    isCoveredByAncestor(prefix) {
      return this.protList.some((p) => p !== prefix && prefix.startsWith(p));
    },

    // 展开/折叠：子文件夹按需拉取并缓存；折叠收起全部后代行并把后代展开态复位，
    // 使再次展开时从缓存重建，不出现“展开符已开但子行缺失”的错位。
    async toggleTreeNode(row) {
      const prefix = row.prefix;
      if (this.protTreeLoading[prefix]) return;
      if (this.protTreeExpanded[prefix]) {
        const idx = this.protTreeRows.findIndex((r) => r.key === row.key);
        if (idx >= 0) {
          let end = idx + 1;
          while (end < this.protTreeRows.length
          && this.protTreeRows[end].depth > row.depth) {
            if (this.protTreeRows[end].kind === 'folder') this
            .protTreeExpanded[this.protTreeRows[end].prefix] = false;
            end++;
          }
          this.protTreeRows.splice(idx + 1, end - (idx + 1));
        }
        this.protTreeExpanded[prefix] = false;
        return;
      }
      const cached = this.protTreeChildren[prefix];
      if (cached) {
        this.protTreeExpanded[prefix] = true;
        this.insertTreeChildren(row, cached);
        return;
      }
      this.protTreeLoading[prefix] = true;
      this.protTreeFailed = this.protTreeFailed.filter((f) => f !== prefix);
      try {
        const res = await fetch(`/api/children/${prefix}`);
        if (res.status === 401) {
          this.goLogin('登录已失效，请重新登录');
          return;
        }
        if (!res.ok) throw new Error('http_' + res.status);
        const data = await this.readJson(res);
        const children = this.withoutMarkerKeys(data.folders);
        this.protTreeChildren[prefix] = children;
        this.protTreeExpanded[prefix] = true;
        this.insertTreeChildren(row, children);
      } catch (e) {
        if (!this.protTreeFailed.includes(prefix)) this
        .protTreeFailed
        .push(prefix);
      } finally {
        this.protTreeLoading[prefix] = false;
      }
    },

    insertTreeChildren(row, children) {
      const idx = this.protTreeRows.findIndex((r) => r.key === row.key);
      if (idx < 0) return;
      const rows = children.length
        ? children.map((c) => ({ kind: 'folder',
        prefix: c,
        depth: row.depth + 1,
        key: c }))
        : [{ kind: 'empty',
        parent: row.prefix,
        depth: row.depth + 1,
        key: 'empty:' + row.prefix }];
      this.protTreeRows.splice(idx + 1, 0, ...rows);
    },

    isProtected(prefix) {
      return this.protList.includes(prefix);
    },

    // 勾选即自动保存：与旧的增加/删除共用唯一写入口 putProtection，
    // 成功回显具体对象，失败时错误可见并从服务端重载回真相（勾选框随服务端状态复原）。
    async toggleProtection(prefix, on) {
      if (this.protBusy) return;
      const already = this.protList.includes(prefix);
      if (on === already) return;
      const next = on ? [...this.protList,
      prefix] : this.protList.filter((x) => x !== prefix);
      this.protError = '';
      this.protOk = '';
      this.protBusy = true;
      try {
        const result = await this.putProtection(next);
        if (!result) return;
        if (result.error) {
          await this.loadProtection();
          this.protError = result.error;
          return;
        }
        this.protList = result.protected;
        this.protCorrupted = false;
        if (on) {
          this.protOk = `已保存：${prefix} 已受保护`;
        } else if (this.isCoveredByAncestor(prefix)) {
          this.protOk = `已保存：已取消保护 ${prefix}（仍由父级覆盖）`;
        } else {
          this.protOk = `已保存：已取消保护 ${prefix}`;
        }
      } catch (e) {
        await this.loadProtection();
        this.protError = '保存失败，请重试';
      } finally {
        this.protBusy = false;
      }
    },

    // 仅配置损坏时出现：把当前列表原样写回服务端，覆盖损坏的配置。
    async repairProtection() {
      if (this.protBusy) return;
      this.protError = '';
      this.protOk = '';
      this.protBusy = true;
      try {
        const result = await this.putProtection(this.protList);
        if (!result) return;
        if (result.error) {
          await this.loadProtection();
          this.protError = result.error;
          return;
        }
        this.protList = result.protected;
        this.protCorrupted = false;
        this.protOk = '已用当前列表覆盖修复';
      } catch (e) {
        await this.loadProtection();
        this.protError = '保存失败，请重试';
      } finally {
        this.protBusy = false;
      }
    },

    // ---- 文件夹选择器（受保护增加、分享、规则、移动共用） ----
    openPicker(target) {
      this.pickerTarget = target;
      if (target !== 'move') this.pickerMoveKey = '';
      // 预选调用方当前值：分享/规则是表单值，移动是当前目录，新增保护无预选。
      if (target === 'share') this.pickerSelected = this.shareForm.prefix;
      else if (target === 'rule') this.pickerSelected = this.newRule.prefix;
      else if (target === 'move') this.pickerSelected = this.cwd;
      else this.pickerSelected = '';
      this.pickerOpen = true;
      this.loadPickerRoot();
    },

    closePicker() {
      this.pickerOpen = false;
      this.pickerTarget = '';
    },

    // 选择器根目录独立拉取（与受保护树互不干扰）：受保护树根加载失败时，
    // 选择器仍可自己重试，不依赖受保护页的状态。
    async loadPickerRoot() {
      this.pickerRootLoading = true;
      this.pickerRootError = '';
      try {
        const res = await fetch('/api/children/');
        if (res.status === 401) {
          this.closePicker();
          this.goLogin('登录已失效，请重新登录');
          return;
        }
        if (!res.ok) throw new Error('http_' + res.status);
        const data = await this.readJson(res);
        this.pickerTopFolders = data.folders || [];
        this.pickerRows = this.pickerTopFolders.map((f) => ({ kind: 'folder',
        prefix: f,
        depth: 0,
        key: f }));
        this.pickerChildren = {};
        this.pickerExpanded = {};
        this.pickerLoading = {};
        this.pickerFailed = [];
      } catch (e) {
        this.pickerTopFolders = [];
        this.pickerRows = [];
        this.pickerRootError = '文件夹列表加载失败，请重试';
      } finally {
        this.pickerRootLoading = false;
      }
    },

    // 与受保护树同一套懒加载套路：展开按需拉子文件夹并缓存；折叠收起全部
    // 后代行并把后代展开态复位，使再次展开时从缓存重建。
    async togglePickerNode(row) {
      const prefix = row.prefix;
      if (this.pickerLoading[prefix]) return;
      if (this.pickerExpanded[prefix]) {
        const idx = this.pickerRows.findIndex((r) => r.key === row.key);
        if (idx >= 0) {
          let end = idx + 1;
          while (end < this.pickerRows.length
          && this.pickerRows[end].depth > row.depth) {
            if (this.pickerRows[end].kind === 'folder') this
            .pickerExpanded[this.pickerRows[end].prefix] = false;
            end++;
          }
          this.pickerRows.splice(idx + 1, end - (idx + 1));
        }
        this.pickerExpanded[prefix] = false;
        return;
      }
      const cached = this.pickerChildren[prefix];
      if (cached) {
        this.pickerExpanded[prefix] = true;
        this.insertPickerChildren(row, cached);
        return;
      }
      this.pickerLoading[prefix] = true;
      this.pickerFailed = this.pickerFailed.filter((f) => f !== prefix);
      try {
        const res = await fetch(`/api/children/${prefix}`);
        if (res.status === 401) {
          this.closePicker();
          this.goLogin('登录已失效，请重新登录');
          return;
        }
        if (!res.ok) throw new Error('http_' + res.status);
        const data = await this.readJson(res);
        const children = this.withoutMarkerKeys(data.folders);
        this.pickerChildren[prefix] = children;
        this.pickerExpanded[prefix] = true;
        this.insertPickerChildren(row, children);
      } catch (e) {
        if (!this.pickerFailed.includes(prefix)) this.pickerFailed.push(prefix);
      } finally {
        this.pickerLoading[prefix] = false;
      }
    },

    insertPickerChildren(row, children) {
      const idx = this.pickerRows.findIndex((r) => r.key === row.key);
      if (idx < 0) return;
      const rows = children.length
        ? children.map((c) => ({ kind: 'folder',
        prefix: c,
        depth: row.depth + 1,
        key: c }))
        : [{ kind: 'empty',
        parent: row.prefix,
        depth: row.depth + 1,
        key: 'empty:' + row.prefix }];
      this.pickerRows.splice(idx + 1, 0, ...rows);
    },

    // 确认才写回：取消不改任何值。移动目标直接执行，其余三处只写回表单字段。
    async confirmPicker() {
      const target = this.pickerTarget;
      const selected = this.pickerSelected;
      this.closePicker();
      if (target === 'protection') {
        this.protPick = selected;
      } else if (target === 'share') {
        this.shareForm.prefix = selected;
      } else if (target === 'rule') {
        this.newRule.prefix = selected;
      } else if (target === 'move') {
        await this.confirmMove();
      }
    },

    async confirmMove() {
      const key = this.pickerMoveKey;
      if (!key) return;
      const target = (this.pickerSelected || '') + key.split('/').pop();
      if (await this.adminFileAction({ action: 'move', key, target })) {
        this.actionOk = '已移动';
        this.fetchFilesAdmin();
      }
    },

    // ---- WebDAV ----
    async loadDav() {
      this.davError = '';
      this.davOk = '';
      try {
        const res = await fetch('/api/admin/dav-settings');
        if (res.status === 401) {
          this.goLogin('登录已失效，请重新登录');
          return;
        }
        if (res.status === 403) {
          this.davError = '没有管理员权限';
          return;
        }
        const data = await this.readJson(res);
        if (!res.ok) {
          this.davError = '加载失败，请重试';
          return;
        }
        this.davEnabled = !!data.enabled;
      } catch (e) {
        this.davError = '加载失败，请重试';
      }
    },

    async saveDav() {
      this.davSwitchBusy = true;
      this.davError = '';
      this.davOk = '';
      try {
        const res = await fetch('/api/admin/dav-settings', {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ enabled: !!this.davEnabled }),
        });
        if (res.status === 401) {
          this.goLogin('登录已失效，请重新登录');
          return;
        }
        const data = await this.readJson(res);
        if (!res.ok) {
          this.davError = data.error ? `保存失败：${data.error}` : '保存失败，请重试';
          return;
        }
        this.davEnabled = !!data.enabled;
        this.davOk = this.davEnabled ? 'WebDAV 已开启' : 'WebDAV 已关闭，DAV 接口会拒绝请求';
      } catch (e) {
        this.davError = '保存失败，请重试';
      } finally {
        this.davSwitchBusy = false;
      }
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

    async copyDavAddr() {
      this.davCopyOk = '';
      if (await this.copyWithToast(this.davAddr, 'WebDAV 地址已复制', '粘贴即可使用')) {
        this.davCopyOk = '已复制';
      } else {
        showPanToast('自动复制没成功', 'error', '请手动复制下面的地址');
        this.openManualCopy('WebDAV 地址（请手动复制）：', this.davAddr);
      }
    },

    // ---- 短链 ----
    async loadShorten() {
      this.shortenError = '';
      this.shortenOk = '';
      try {
        const res = await fetch('/api/admin/shorten-settings');
        if (res.status === 401) {
          this.goLogin('登录已失效，请重新登录');
          return;
        }
        if (res.status === 403) {
          this.shortenError = '没有管理员权限';
          return;
        }
        const data = await this.readJson(res);
        if (!res.ok) {
          this.shortenError = '加载失败，请重试';
          return;
        }
        this.shortenEnabled = data.enabled !== false;
        this.shortenBaseUrl = data.baseUrl || '';
        this.shortenHasToken = !!data.hasToken;
        this.shortenConfigured = !!data.configured;
        this.shortenSource = data.source || 'none';
        this.shortenCorrupted = !!data.corrupted;
        this.shortenToken = '';
      } catch (e) {
        this.shortenError = '加载失败，请重试';
      }
    },

    // 只保存总开关：不碰服务地址与 Token 输入框（勾选即立即生效）。
    async saveShortenEnabled() {
      if (this.shortenSwitchBusy) return;
      this.shortenSwitchBusy = true;
      this.shortenError = '';
      this.shortenOk = '';
      try {
        const res = await fetch('/api/admin/shorten-settings', {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ enabled: this.shortenEnabled }),
        });
        if (res.status === 401) {
          this.goLogin('登录已失效，请重新登录');
          return;
        }
        const data = await this.readJson(res);
        if (!res.ok) {
          this.shortenError = data.error ? `保存失败：${data.error}` : '保存失败，请重试';
          return;
        }
        this.shortenEnabled = data.enabled !== false;
        this.shortenOk = this.shortenEnabled ? '短链功能已开启' : '短链功能已关闭，全部短链入口已隐藏';
      } catch (e) {
        this.shortenError = '保存失败，请重试';
      }
    },

    async saveShorten() {
      this.shortenError = '';
      this.shortenOk = '';
      try {
        const res = await fetch('/api/admin/shorten-settings', {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ baseUrl: (this.shortenBaseUrl || '').trim(),
          token: this.shortenToken || '',
            enabled: this.shortenEnabled }),
        });
        if (res.status === 401) {
          this.goLogin('登录已失效，请重新登录');
          return;
        }
        const data = await this.readJson(res);
        if (!res.ok) {
          this.shortenError = data.error ? `保存失败：${data.error}` : '保存失败，请重试';
          return;
        }
        this.shortenEnabled = data.enabled !== false;
        this.shortenBaseUrl = data.baseUrl || '';
        this.shortenHasToken = !!data.hasToken;
        this.shortenConfigured = !!data.configured;
        this.shortenSource = data.source || 'none';
        this.shortenCorrupted = !!data.corrupted;
        this.shortenToken = '';
        if (data.configured) {
          this.shortenOk = '已保存，后台配置已生效';
        } else if (data.source === 'env') {
          this.shortenOk = '已保存，后台未配齐，当前仍沿用环境变量';
        } else {
          this.shortenOk = '已保存，但后台未配齐且无环境变量，短链仍未配置';
        }
      } catch (e) {
        this.shortenError = '保存失败，请重试';
      } finally {
        this.shortenSwitchBusy = false;
      }
    },

    // ---- 上传限制 ----
    async loadLimits() {
      this.limitError = '';
      this.limitOk = '';
      try {
        const res = await fetch('/api/admin/upload-limits');
        if (res.status === 401) {
          this.goLogin('登录已失效，请重新登录');
          return;
        }
        if (res.status === 403) {
          this.limitError = '没有管理员权限';
          return;
        }
        const data = await this.readJson(res);
        if (!res.ok) {
          this.limitError = '加载失败，请重试';
          return;
        }
        this.limitMaxFile = data.max_file_mb;
        this.limitDaily = data.daily_mb;
        this.limitTotal = data.total_mb;
        this.limitExpiry = data.expiry_hours;
      } catch (e) {
        this.limitError = '加载失败，请重试';
      }
    },

    async saveLimits() {
      this.limitError = '';
      this.limitOk = '';
      try {
        const res = await fetch('/api/admin/upload-limits', {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            max_file_mb: this.limitMaxFile,
            daily_mb: this.limitDaily,
            total_mb: this.limitTotal,
            expiry_hours: this.limitExpiry,
          }),
        });
        if (res.status === 401) {
          this.goLogin('登录已失效，请重新登录');
          return;
        }
        const data = await this.readJson(res);
        if (!res.ok) {
          this.limitError = data.error ? `保存失败：${data.error}` : '保存失败，请重试';
          return;
        }
        this.limitMaxFile = data.max_file_mb;
        this.limitDaily = data.daily_mb;
        this.limitTotal = data.total_mb;
        this.limitExpiry = data.expiry_hours;
        this.limitOk = '已保存，上传限制已生效';
      } catch (e) {
        this.limitError = '保存失败，请重试';
      }
    },

    // ---- 分享 ----
    shareFolder(prefix) {
      this.shareForm.prefix = prefix;
      this.shareResult = null;
      this.shareOk = '';
      this.switchTab('shares');
    },

    shareLinkOf(s) {
      return window.location.origin + '/s/' + s.slug;
    },

    shareIsFolder(s) {
      return !s.prefix || s.prefix.endsWith('/');
    },

    shareTitle(s) {
      const clean = String(s.prefix || '').replace(/\/+$/, '');
      if (!clean) return '根目录';
      return clean.split('/').pop() || clean;
    },

    shareParent(s) {
      const clean = String(s.prefix || '').replace(/\/+$/, '');
      const parts = clean.split('/').filter(Boolean);
      if (parts.length <= 1) return this.shareIsFolder(s) ? '文件夹 · 根目录' : '文件 · 根目录';
      return (this.shareIsFolder(s) ? '文件夹 · ' : '文件 · ')
        + parts.slice(0, -1).join(' / ');
    },

    toggleShareMenu(s) {
      this.shareMenuSlug = this.shareMenuSlug === s.slug ? null : s.slug;
    },

    shareExpiryText(s) {
      if (!s.expiresAt) return '永久有效';
      return '有效期至 ' + new Date(s.expiresAt * 1000).toLocaleString();
    },

    async loadShares() {
      this.shareError = '';
      try {
        const res = await fetch('/api/admin/shares');
        if (res.status === 401) {
          this.goLogin('登录已失效，请重新登录');
          return;
        }
        if (res.status === 403) {
          this.shareError = '没有管理员权限';
          return;
        }
        const data = await this.readJson(res);
        if (!res.ok) {
          this.shareError = '加载失败，请重试';
          return;
        }
        this.shares = data.shares || [];
      } catch (e) {
        this.shareError = '加载失败，请重试';
      }
    },

    async createShare() {
      this.shareError = '';
      this.shareOk = '';
      this.shareResult = null;
      if (!this.shareForm.prefix) {
        this.shareError = '请先选择文件夹';
        return;
      }
      this.shareBusy = true;
      try {
        const res = await fetch('/api/admin/shares', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            prefix: this.shareForm.prefix,
            code: this.shareForm.code,
            expiresIn: this.shareForm.expiresIn,
          }),
        });
        const data = await this.readJson(res);
        if (res.status === 401) {
          this.goLogin('登录已失效，请重新登录');
          return;
        }
        if (!res.ok) {
          if (data.error === 'not_protected') this
          .shareError = '该文件夹当前不受保护，请先在受保护页勾选';
          else if (data.error === 'invalid_code') this
          .shareError = '提取码须为 4-8 位字母数字';
          else if (data.error === 'invalid_prefix') this.shareError = '文件夹前缀无效';
          else if (data.error === 'invalid_expires') this.shareError = '有效期无效';
          else this.shareError = '生成失败，请重试';
          return;
        }
        this.shareResult = data;
        this.shareForm.code = '';
        this.shareOk = '分享已生成，请立即复制提取码';
        await this.loadShares();
      } catch (e) {
        this.shareError = '生成失败，请重试';
      } finally {
        this.shareBusy = false;
      }
    },

    async deleteShare(s) {
      if (!confirm('撤销后该分享链接与提取码立即失效，确定撤销？')) return;
      this.shareError = '';
      this.shareOk = '';
      this.shareWarn = '';
      try {
        const res = await fetch(`/api/admin/shares/${encodeURIComponent(s.slug)}`, {
          method: 'DELETE',
        });
        if (res.status === 401) {
          this.goLogin('登录已失效，请重新登录');
          return;
        }
        if (!res.ok) {
          this.shareError = '撤销失败，请重试';
          return;
        }
        const data = await res.json().catch(() => ({}));
        this.shareOk = '已撤销';
        // 撤销本身已成功；短链删除失败已入自动重试队列，只作提醒。
        const queued = Array
        .isArray(data.sinkQueued) ? data
        .sinkQueued : [];
        if (queued.length) {
          const codes = queued.map((f) => f.shortCode).filter(Boolean);
          this.shareWarn = codes.length
            ? `以下短链已加入自动重试删除队列，无需手动处理：${codes.join('、')}`
            : '短链已加入自动重试删除队列，无需手动处理';
        }
        await this.loadShares();
      } catch (e) {
        this.shareError = '撤销失败，请重试';
      }
    },

    async regenerateShare(s) {
      this.shareError = '';
      this.shareOk = '';
      this.shareResult = null;
      try {
        const res = await fetch(`/api/admin/shares/${encodeURIComponent(s.slug)}`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ action: 'regenerate' }),
        });
        const data = await this.readJson(res);
        if (res.status === 401) {
          this.goLogin('登录已失效，请重新登录');
          return;
        }
        if (!res.ok) {
          this.shareError = '重新生成失败，请重试';
          return;
        }
        this.shareResult = data;
        this.shareOk = '新提取码已生成，旧码已失效，请立即复制';
        await this.loadShares();
      } catch (e) {
        this.shareError = '重新生成失败，请重试';
      }
    },

    // ---- 分享链接管理 ----
    // 状态判定（前端按行字段算）：已过期是终态，优先于已锁定。
    shareStatus(s) {
      const now = Math.floor(Date.now() / 1000);
      if (s.expiresAt && s.expiresAt <= now) return 'expired';
      if (s.lockedUntil && s.lockedUntil > now) return 'locked';
      if (!s.enabled) return 'disabled';
      return 'active';
    },

    shareStatusText(s) {
      const texts = {
        active: '正常',
        expired: '已过期',
        locked: '已锁定',
        disabled: '已停用',
      };
      return texts[this.shareStatus(s)] || '正常';
    },

    shareShortlinkTypeText(r) {
      if (r.targetKind === 'with_code') return '带码短链';
      if (r.targetKind === 'plain') return '普通短链';
      return '未知类型';
    },

    shortlinkTimeText(r) {
      if (!r.createdAt) return '';
      return new Date(r.createdAt * 1000).toLocaleString();
    },

    shareShortlinksRows(s) {
      return this.shareShortlinks[s.slug] || [];
    },

    async toggleShareDetail(s) {
      const on = !this.shareExpanded[s.slug];
      this.shareExpanded = Object.assign({}, this.shareExpanded,
        { [s.slug]: on });
      if (on && !this.shareShortlinks[s.slug] && this.shortenEnabled) {
        await this.loadShareShortlinks(s);
      }
    },

    async loadShareShortlinks(s) {
      this.shareShortlinksLoading = Object.assign(
        {}, this.shareShortlinksLoading, { [s.slug]: true });
      this.shareShortlinksError = Object.assign(
        {}, this.shareShortlinksError, { [s.slug]: '' });
      try {
        const res = await fetch(
          `/api/admin/shares/${encodeURIComponent(s.slug)}/shortlinks`);
        if (res.status === 401) {
          this.goLogin('登录已失效，请重新登录');
          return;
        }
        const data = await this.readJson(res);
        if (!res.ok) {
          this.shareShortlinksError = Object.assign(
            {}, this.shareShortlinksError, { [s.slug]: '短链加载失败，请重试' });
          return;
        }
        this.shareShortlinks = Object.assign({}, this.shareShortlinks,
          { [s.slug]: data.shortlinks || [] });
      } catch (e) {
        this.shareShortlinksError = Object.assign(
          {}, this.shareShortlinksError, { [s.slug]: '短链加载失败，请重试' });
      } finally {
        this.shareShortlinksLoading = Object.assign(
          {}, this.shareShortlinksLoading, { [s.slug]: false });
      }
    },

    async setShareEnabled(s, enabled) {
      if (!enabled && !confirm(
        '停用后该分享链接与提取码立即失效，短链跳转后同样无法访问，确定停用？')) return;
      this.shareError = '';
      this.shareOk = '';
      try {
        const res = await fetch(
          `/api/admin/shares/${encodeURIComponent(s.slug)}`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ action: enabled ? 'enable' : 'disable' }),
          });
        if (res.status === 401) {
          this.goLogin('登录已失效，请重新登录');
          return;
        }
        const data = await this.readJson(res);
        if (!res.ok) {
          this.shareError = enabled ? '启用失败，请重试' : '停用失败，请重试';
          return;
        }
        s.enabled = data.enabled !== false;
        this.shareOk = enabled ? '已启用' : '已停用';
      } catch (e) {
        this.shareError = enabled ? '启用失败，请重试' : '停用失败，请重试';
      }
    },

    // 重新生成并直接复制带码链接：与“重新生成提取码”同一接口，
    // 只是成功后把带码链接写进剪贴板（结果框仍展示新码备查）。
    async regenerateAndCopyCodeLink(s) {
      this.shareError = '';
      this.shareOk = '';
      this.shareResult = null;
      const gesture = beginClipboardCopy();
      const toast = showPanToastPending('正在生成新提取码…', '马上就好');
      try {
        const res = await fetch(
          `/api/admin/shares/${encodeURIComponent(s.slug)}`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ action: 'regenerate' }),
          });
        const data = await this.readJson(res);
        if (res.status === 401) {
          gesture.cancel();
          toast.dismiss();
          this.goLogin('登录已失效，请重新登录');
          return;
        }
        if (!res.ok) {
          gesture.cancel();
          this.shareError = '重新生成失败，请重试';
          toast.error('重新生成失败', '请稍后重试');
          return;
        }
        this.shareResult = data;
        this.shareOk = '新提取码已生成，旧码已失效，请立即复制';
        const link = window.location.origin + data.shareUrl
          + '?code=' + encodeURIComponent(data.code);
        if (await gesture.complete(link)) {
          this.shareOk = '带提取码的链接已复制，新码见上方结果框';
          toast.success('带提取码的链接已复制', '粘贴即可分享');
        } else {
          toast.error('自动复制没成功', '请手动复制下面的地址');
          this.openManualCopy('带提取码的链接（请手动复制）：', link);
        }
        await this.loadShares();
      } catch (e) {
        gesture.cancel();
        this.shareError = '重新生成失败，请重试';
        toast.error('重新生成失败', '请稍后重试');
      }
    },

    async createPlainShortlink(s) {
      await this.copyShareShortLink(s);
      if (this.shareExpanded[s.slug]) await this.loadShareShortlinks(s);
    },

    async copyShortlinkRow(r) {
      if (!r.shortLink) return;
      if (await this.copyWithToast(r.shortLink, '短链已复制')) {
        this.shareOk = '短链已复制：' + r.shortLink;
      } else {
        showPanToast('自动复制没成功', 'error', '请手动复制下面的地址');
        this.openManualCopy('短链地址（请手动复制）：', r.shortLink);
      }
    },

    async deleteShortlinkRow(s, r) {
      if (!confirm(
        '删除后该短链立即失效，Sink 没有回收站，无法恢复；分享本身不受影响，确定删除？')) return;
      this.shareError = '';
      this.shareOk = '';
      this.shareWarn = '';
      try {
        const res = await fetch(
          `/api/admin/shares/${encodeURIComponent(s.slug)}/shortlinks/${encodeURIComponent(r.shortCode)}`, {
            method: 'DELETE',
          });
        if (res.status === 401) {
          this.goLogin('登录已失效，请重新登录');
          return;
        }
        const data = await this.readJson(res);
        if (!res.ok) {
          this.shareError = '删除短链失败，请重试';
          return;
        }
        const queued = Array.isArray(data.sinkQueued)
          ? data.sinkQueued : [];
        if (queued.length) {
          this.shareWarn = '短链已加入自动重试删除队列，无需手动处理：'
            + queued.map((f) => f.shortCode).filter(Boolean).join('、');
        } else {
          this.shareOk = '短链已删除';
        }
        await this.loadShareShortlinks(s);
        await this.loadShares();
      } catch (e) {
        this.shareError = '删除短链失败，请重试';
      }
    },

    async purgeExpiredShares() {
      if (!confirm(
        '将删除全部已过期分享及其已记录短链，此操作不可恢复，确定清理？')) return;
      this.shareError = '';
      this.shareOk = '';
      this.shareWarn = '';
      try {
        const res = await fetch('/api/admin/shares', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ action: 'purge_expired' }),
        });
        if (res.status === 401) {
          this.goLogin('登录已失效，请重新登录');
          return;
        }
        const data = await this.readJson(res);
        if (!res.ok) {
          this.shareError = '清理失败，请重试';
          return;
        }
        this.shareOk = `已清理 ${data.purgedCount || 0} 条过期分享`;
        const queued = Array.isArray(data.sinkQueued)
          ? data.sinkQueued : [];
        if (queued.length) {
          const codes = queued.map((f) => f.shortCode).filter(Boolean);
          this.shareWarn = codes.length
            ? `以下短链已加入自动重试删除队列，无需手动处理：${codes.join('、')}`
            : '短链已加入自动重试删除队列，无需手动处理';
        }
        await this.loadShares();
      } catch (e) {
        this.shareError = '清理失败，请重试';
      }
    },

    clearShareFilters() {
      this.shareFilterPrefix = 'all';
      this.shareFilterStatus = 'all';
    },

    async copyShareLink(s) {
      if (await this.copyWithToast(this.shareLinkOf(s), '分享链接已复制')) {
        this.shareOk = '链接已复制';
      } else {
        showPanToast('自动复制没成功', 'error', '请手动复制下面的地址');
        this.openManualCopy('链接地址（请手动复制）：', this.shareLinkOf(s));
      }
    },

    async copyShareShortLink(s) {
      if (!this.shortenEnabled) return;
      this.shareError = '';
      const gesture = beginClipboardCopy();
      const toast = showPanToastPending('正在生成短链…', '马上就好');
      try {
        const res = await fetch('/api/shorten', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ target: '/s/' + s.slug }),
        });
        const data = await this.readJson(res);
        if (res.status === 401) {
          gesture.cancel();
          toast.dismiss();
          this.goLogin('登录已失效，请重新登录');
          return;
        }
        if (!res.ok || !data.shortLink) {
          gesture.cancel();
          this.shareError = data.error ? `复制短链失败：${data.error}` : '复制短链失败，请重试';
          toast.error('复制短链失败', '请稍后重试');
          return;
        }
        if (await gesture.complete(data.shortLink)) {
          this.shareOk = data.degraded
            ? (data.warning || '短链服务暂不可用，已复制长链')
              + '：' + data.shortLink
            : '短链已复制：' + data.shortLink;
          if (data.degraded) {
            toast.warning(data.warning || '短链服务暂不可用，已复制长链', '粘贴即可分享');
          } else {
            toast.success('短链已复制', '粘贴即可分享');
          }
        } else {
          toast.error('自动复制没成功', '请手动复制下面的地址');
          this.openManualCopy(data.degraded
            ? '长链地址（短链服务暂不可用，请手动复制）：'
            : '短链地址（请手动复制）：', data.shortLink);
        }
        if (this.shareExpanded[s.slug]) await this.loadShareShortlinks(s);
      } catch (e) {
        gesture.cancel();
        this.shareError = '复制短链失败，请重试';
        toast.error('复制短链失败', '请稍后重试');
      }
    },

    async copyShareResult() {
      if (!this.shareResult) return;
      const text = `链接：${this.shareResultLink}\n提取码：${this.shareResult.code}`;
      if (await this.copyWithToast(text, '链接与提取码已复制')) {
        this.shareOk = '链接与提取码已复制';
      } else {
        showPanToast('自动复制没成功', 'error', '请手动复制下面的内容');
        this.openManualCopy('链接与提取码（请手动复制）：', text);
      }
    },

    // 带提取码的链接：origin + /s/<slug> + ?code=<code>，访客打开即自动验码。
    // 只在生成/重新生成结果框里出现（提取码只显示一次，列表里拿不回原文）。
    async copyShareCodeLink() {
      if (!this.shareResult) return;
      const link = this
      .shareResultLink + '?code=' + encodeURIComponent(this.shareResult.code);
      if (await this.copyWithToast(link, '带提取码的链接已复制')) {
        this.shareOk = '带提取码的链接已复制';
      } else {
        showPanToast('自动复制没成功', 'error', '请手动复制下面的地址');
        this.openManualCopy('带提取码的链接（请手动复制）：', link);
      }
    },

    // 带提取码的短链：把带码链接交给 /api/shorten，短链跳转后访客仍落
    // 在带码链接上、自动验码一次。同样只在结果框里出现（列表行没有
    // 提取码原文，做不出带码短链）。
    async copyShareCodeShortLink() {
      if (!this.shareResult) return;
      this.shareError = '';
      const gesture = beginClipboardCopy();
      const toast = showPanToastPending('正在生成短链…', '马上就好');
      try {
        const res = await fetch('/api/shorten', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            target: this.shareResult.shareUrl + '?code='
              + encodeURIComponent(this.shareResult.code),
          }),
        });
        if (res.status === 401) {
          gesture.cancel();
          toast.dismiss();
          this.goLogin('登录已失效，请重新登录');
          return;
        }
        const data = await this.readJson(res);
        if (!res.ok || !data.shortLink) {
          gesture.cancel();
          this.shareError = data.error ? `复制失败：${data.error}` : '复制失败，请重试';
          toast.error('复制失败', '请稍后重试');
          return;
        }
        if (await gesture.complete(data.shortLink)) {
          this.shareOk = data.degraded
            ? (data.warning || '短链服务暂不可用，已复制长链')
              + '：' + data.shortLink
            : '带提取码的短链已复制：' + data.shortLink;
          if (data.degraded) {
            toast.warning(data.warning || '短链服务暂不可用，已复制长链', '粘贴即可分享');
          } else {
            toast.success('带提取码的短链已复制', '粘贴即可分享');
          }
        } else {
          toast.error('自动复制没成功', '请手动复制下面的地址');
          this.openManualCopy(data.degraded
            ? '长链地址（短链服务暂不可用，请手动复制）：'
            : '带提取码的短链（请手动复制）：', data.shortLink);
        }
      } catch (e) {
        gesture.cancel();
        this.shareError = '复制失败，请重试';
        toast.error('复制失败', '请稍后重试');
      }
    },

    // ---- 账号 ----
    async loadAccounts() {
      this.acctError = '';
      this.acctOk = '';
      try {
        const res = await fetch('/api/admin/accounts');
        if (res.status === 401) {
          this.goLogin('登录已失效，请重新登录');
          return;
        }
        if (res.status === 403) {
          this.acctError = '没有管理员权限';
          return;
        }
        const data = await this.readJson(res);
        if (!res.ok) {
          this.acctError = '加载失败，请重试';
          return;
        }
        this.users = (data.users || []).map((u) => ({
          user: u.user,
          role: u.role || 'user',
          enabled: u.enabled !== false,
          davEnabled: !!u.davEnabled,
          _newPass: '',
        }));
      } catch (e) {
        this.acctError = '加载失败，请重试';
      }
    },

    async createUser() {
      this.acctError = '';
      this.acctOk = '';
      if (!this.newAcct.user || !this.newAcct.password) {
        this.acctError = '请填写账号和密码';
        return;
      }
      try {
        const res = await fetch('/api/admin/accounts', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            user: this.newAcct.user,
            password: this.newAcct.password,
            role: this.newAcct.role,
            davEnabled: !!this.newAcct.davEnabled,
          }),
        });
        if (res.status === 401) {
          this.goLogin('登录已失效，请重新登录');
          return;
        }
        const data = await this.readJson(res);
        if (!res.ok) {
          this.acctError = data.error ? `新建失败：${data.error}` : '新建失败，请重试';
          return;
        }
        this.acctOk = '账号已创建';
        this.newAcct = { user: '',
        password: '',
        role: 'user',
        davEnabled: false };
        this.loadAccounts();
      } catch (e) {
        this.acctError = '新建失败，请重试';
      }
    },

    async saveUser(u) {
      this.acctError = '';
      this.acctOk = '';
      const body = { role: u.role,
      enabled: !!u.enabled,
      davEnabled: !!u.davEnabled };
      if (u._newPass) body.password = u._newPass;
      try {
        const res = await fetch('/api/admin/accounts/'
          + encodeURIComponent(u.user),
        {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(body),
        });
        if (res.status === 401) {
          this.goLogin('登录已失效，请重新登录');
          return;
        }
        const data = await this.readJson(res);
        if (!res.ok) {
          this.acctError = data.error ? `保存失败：${data.error}` : '保存失败，请重试';
          return;
        }
        u._newPass = '';
        this.acctOk = '已保存';
      } catch (e) {
        this.acctError = '保存失败，请重试';
      }
    },

    // 修改当前登录账号的口令。账号已在库里时直接 PUT 改密；部署口令
    // 账号（不在库里）首次设置时在库里为其建 admin 行，此后该账号的
    // 登录口令以库里为准（账号库行存在时优先于部署口令，见 read-auth）。
    // 列表过期导致首选路径走错时，按 404/409 各重试一次另一路径。
    async changeMyPassword() {
      this.acctError = '';
      this.acctOk = '';
      if (!this.user) {
        this.acctError = '请先登录';
        return;
      }
      if (!this.myNewPass || this.myNewPass.length > 256) {
        this.acctError = '请填写新密码（不超过 256 字符）';
        return;
      }
      if (this.myNewPass !== this.myNewPass2) {
        this.acctError = '两次输入的新密码不一致';
        return;
      }
      const base = '/api/admin/accounts';
      const attempt = (method, body) => fetch(
        method === 'POST'
          ? base
          : base + '/' + encodeURIComponent(this.user),
        {
          method,
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(body),
        });
      const putBody = { password: this.myNewPass };
      const postBody = {
        user: this.user,
        password: this.myNewPass,
        role: 'admin',
        davEnabled: false,
      };
      try {
        const inLibrary = this.users.some((u) => u.user === this.user);
        let res = inLibrary
          ? await attempt('PUT', putBody)
          : await attempt('POST', postBody);
        let data = await this.readJson(res);
        if (!res.ok
          && ((res.status === 404 && inLibrary)
            || (res.status === 409 && !inLibrary))) {
          res = inLibrary
            ? await attempt('POST', postBody)
            : await attempt('PUT', putBody);
          data = await this.readJson(res);
        }
        if (res.status === 401) {
          this.goLogin('登录已失效，请重新登录');
          return;
        }
        if (!res.ok) {
          this.acctError = data.error ? `保存失败：${data.error}` : '保存失败，请重试';
          return;
        }
        this.myNewPass = '';
        this.myNewPass2 = '';
        // loadAccounts 会先清掉 acctOk，故成功文案必须在它完成后再写，
        // 否则刚显示就被清掉（删账号旧代码同病，已一并改顺）。
        await this.loadAccounts();
        if (!this.acctError) {
          this.acctOk = inLibrary
            ? '我的密码已修改，下次登录请用新密码'
            : '我的密码已修改（已在账号库中建立该账号，此后登录口令以库里为准），下次登录请用新密码';
        }
      } catch (e) {
        this.acctError = '保存失败，请重试';
      }
    },

    async deleteUser(username) {
      if (!window.confirm(`确定要删除账号 ${username} 吗？`)) return;
      try {
        const res = await fetch('/api/admin/accounts/'
          + encodeURIComponent(username),
        { method: 'DELETE' });
        if (res.status === 401) {
          this.goLogin('登录已失效，请重新登录');
          return;
        }
        if (!res.ok) {
          const data = await this.readJson(res);
          this.acctError = data.error ? `删除失败：${data.error}` : '删除失败，请重试';
          return;
        }
        await this.loadAccounts();
        if (!this.acctError) this.acctOk = '账号已删除';
      } catch (e) {
        this.acctError = '删除失败，请重试';
      }
    },

    // ---- 权限 ----
    async loadPermissions() {
      this.permError = '';
      this.permOk = '';
      try {
        const res = await fetch('/api/admin/permissions');
        if (res.status === 401) {
          this.goLogin('登录已失效，请重新登录');
          return;
        }
        if (res.status === 403) {
          this.permError = '没有管理员权限';
          return;
        }
        const data = await this.readJson(res);
        if (!res.ok) {
          this.permError = '加载失败，请重试';
          return;
        }
        this.rules = data.rules || [];
      } catch (e) {
        this.permError = '加载失败，请重试';
      }
    },

    async createRule() {
      this.permError = '';
      this.permOk = '';
      if (!this.newRule.user || !this.newRule.prefix) {
        this.permError = '请选择账号和文件夹';
        return;
      }
      try {
        const res = await fetch('/api/admin/permissions', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            user: this.newRule.user,
            prefix: this.newRule.prefix,
            access: this.newRule.access,
          }),
        });
        if (res.status === 401) {
          this.goLogin('登录已失效，请重新登录');
          return;
        }
        const data = await this.readJson(res);
        if (!res.ok) {
          this.permError = data.error ? `新增失败：${data.error}` : '新增失败，请重试';
          return;
        }
        this.permOk = '规则已新增';
        this.newRule = { user: '', prefix: '', access: 'read' };
        this.loadPermissions();
      } catch (e) {
        this.permError = '新增失败，请重试';
      }
    },

    async deleteRule(r) {
      try {
        const res = await fetch('/api/admin/permissions', {
          method: 'DELETE',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ user: r.user, prefix: r.prefix }),
        });
        if (res.status === 401) {
          this.goLogin('登录已失效，请重新登录');
          return;
        }
        if (!res.ok) {
          const data = await this.readJson(res);
          this.permError = data.error ? `删除失败：${data.error}` : '删除失败，请重试';
          return;
        }
        this.permOk = '规则已删除';
        this.loadPermissions();
      } catch (e) {
        this.permError = '删除失败，请重试';
      }
    },
  },

  created() {
    this.checkStatus();
    // 短链总开关（公开配置；取不到时默认开启，与旧行为一致）。
    fetch('/api/site-config')
      .then((res) => res.json())
      .then((data) => {
        if (data && typeof data.shortlink_enabled === 'boolean') {
          this.shortenEnabled = data.shortlink_enabled;
        }
        if (data && (data.skin === 'starship'
            || data.skin === 'original')) {
          this.skinLocal = data.skin;
          this.applySkin(data.skin);
        }
      })
      .catch(() => {});
    // 跨页签联动：另一页换肤写 localStorage 后，本页收到 storage 事件
    // 即时跟换，不刷新。
    this._onSkinStorage = (e) => {
      if (e.key === 'pan-skin' && (e.newValue === 'starship'
          || e.newValue === 'original')) {
        this.skinLocal = e.newValue;
        this.applySkin(e.newValue);
      }
    };
    window.addEventListener('storage', this._onSkinStorage);
  },
};

import { createCommentVNode as _createCommentVNode, createElementVNode as _createElementVNode, createTextVNode as _createTextVNode, vModelText as _vModelText, withDirectives as _withDirectives, withKeys as _withKeys, toDisplayString as _toDisplayString, openBlock as _openBlock, createElementBlock as _createElementBlock, normalizeClass as _normalizeClass, renderList as _renderList, Fragment as _Fragment, normalizeStyle as _normalizeStyle, resolveComponent as _resolveComponent, createVNode as _createVNode, vModelSelect as _vModelSelect, withModifiers as _withModifiers, vModelCheckbox as _vModelCheckbox, createStaticVNode as _createStaticVNode } from "vue"

const _hoisted_1 = { class: "admin-page" }
const _hoisted_2 = {
  key: 0,
  class: "admin-login"
}
const _hoisted_3 = /*#__PURE__*/_createElementVNode("h1", null, [
  /*#__PURE__*/_createElementVNode("a", {
    class: "admin-home-link",
    href: "/",
    title: "回到网盘首页",
    "aria-label": "回到网盘首页"
  }, [
    /*#__PURE__*/_createElementVNode("img", {
      src: "/assets/homescreen.png",
      alt: ""
    }),
    /*#__PURE__*/_createTextVNode("FlarePan 管理后台")
  ])
], -1 /* HOISTED */)
const _hoisted_4 = /*#__PURE__*/_createElementVNode("p", { class: "admin-sub" }, "请登录后管理文件、受保护文件夹、分享、WebDAV、短链、账号与权限。", -1 /* HOISTED */)
const _hoisted_5 = { class: "admin-form" }
const _hoisted_6 = /*#__PURE__*/_createTextVNode("账号 ")
const _hoisted_7 = /*#__PURE__*/_createTextVNode("密码 ")
const _hoisted_8 = {
  key: 0,
  class: "admin-error"
}
const _hoisted_9 = ["disabled"]
const _hoisted_10 = { class: "admin-console" }
const _hoisted_11 = { class: "admin-bar" }
const _hoisted_12 = /*#__PURE__*/_createElementVNode("h1", null, [
  /*#__PURE__*/_createElementVNode("a", {
    class: "admin-home-link",
    href: "/",
    title: "回到网盘首页",
    "aria-label": "回到网盘首页"
  }, [
    /*#__PURE__*/_createElementVNode("img", {
      src: "/assets/homescreen.png",
      alt: ""
    }),
    /*#__PURE__*/_createTextVNode("FlarePan 管理后台")
  ])
], -1 /* HOISTED */)
const _hoisted_13 = {
  key: 0,
  class: "admin-who"
}
const _hoisted_14 = { class: "admin-layout" }
const _hoisted_15 = { class: "admin-sidebar" }
const _hoisted_16 = /*#__PURE__*/_createElementVNode("span", { class: "admin-nav-label" }, "概览", -1 /* HOISTED */)
const _hoisted_17 = [
  _hoisted_16
]
const _hoisted_18 = { class: "admin-nav-group-title" }
const _hoisted_19 = ["onClick"]
const _hoisted_20 = { class: "admin-nav-label" }
const _hoisted_21 = {
  key: 0,
  class: "admin-nav-badge"
}
const _hoisted_22 = { class: "admin-nav-status" }
const _hoisted_23 = { class: "admin-main" }
const _hoisted_24 = {
  key: 0,
  class: "admin-error"
}
const _hoisted_25 = { key: 1 }
const _hoisted_26 = /*#__PURE__*/_createElementVNode("h2", null, "概览", -1 /* HOISTED */)
const _hoisted_27 = {
  key: 0,
  class: "admin-ov-skeleton",
  "aria-busy": "true",
  "aria-label": "概览加载中"
}
const _hoisted_28 = { class: "admin-ov-grid" }
const _hoisted_29 = /*#__PURE__*/_createElementVNode("div", { class: "admin-skel admin-skel-num" }, null, -1 /* HOISTED */)
const _hoisted_30 = /*#__PURE__*/_createElementVNode("div", { class: "admin-skel admin-skel-label" }, null, -1 /* HOISTED */)
const _hoisted_31 = /*#__PURE__*/_createElementVNode("div", { class: "admin-skel admin-skel-sub" }, null, -1 /* HOISTED */)
const _hoisted_32 = [
  _hoisted_29,
  _hoisted_30,
  _hoisted_31
]
const _hoisted_33 = /*#__PURE__*/_createElementVNode("div", { class: "admin-skel admin-skel-line" }, null, -1 /* HOISTED */)
const _hoisted_34 = /*#__PURE__*/_createElementVNode("div", { class: "admin-skel admin-skel-line short" }, null, -1 /* HOISTED */)
const _hoisted_35 = {
  key: 1,
  class: "admin-error"
}
const _hoisted_36 = { key: 2 }
const _hoisted_37 = { class: "admin-ov-grid" }
const _hoisted_38 = { class: "admin-ov-card" }
const _hoisted_39 = { class: "admin-ov-num" }
const _hoisted_40 = /*#__PURE__*/_createElementVNode("div", { class: "admin-ov-label" }, "存储用量", -1 /* HOISTED */)
const _hoisted_41 = {
  key: 0,
  class: "admin-ov-bar"
}
const _hoisted_42 = {
  key: 1,
  class: "admin-ov-bar"
}
const _hoisted_43 = /*#__PURE__*/_createElementVNode("div", {
  class: "admin-ov-bar-fill is-unlimited",
  title: "不限量"
}, null, -1 /* HOISTED */)
const _hoisted_44 = [
  _hoisted_43
]
const _hoisted_45 = {
  key: 2,
  class: "admin-ov-sub"
}
const _hoisted_46 = {
  key: 3,
  class: "admin-ov-sub"
}
const _hoisted_47 = { class: "admin-ov-card" }
const _hoisted_48 = { class: "admin-ov-num" }
const _hoisted_49 = /*#__PURE__*/_createElementVNode("div", { class: "admin-ov-label" }, "分享中", -1 /* HOISTED */)
const _hoisted_50 = ["title"]
const _hoisted_51 = { class: "admin-ov-card" }
const _hoisted_52 = { class: "admin-ov-num" }
const _hoisted_53 = /*#__PURE__*/_createElementVNode("div", { class: "admin-ov-label" }, "挂载", -1 /* HOISTED */)
const _hoisted_54 = { class: "admin-ov-sub" }
const _hoisted_55 = { class: "admin-ov-card" }
const _hoisted_56 = { class: "admin-ov-num" }
const _hoisted_57 = /*#__PURE__*/_createElementVNode("div", { class: "admin-ov-label" }, "账号", -1 /* HOISTED */)
const _hoisted_58 = { class: "admin-ov-sub" }
const _hoisted_59 = { class: "admin-ov-sentence" }
const _hoisted_60 = /*#__PURE__*/_createElementVNode("h3", { class: "admin-ov-h3" }, "最近动态", -1 /* HOISTED */)
const _hoisted_61 = { class: "admin-ov-activity" }
const _hoisted_62 = /*#__PURE__*/_createElementVNode("span", { class: "admin-ov-act-kind" }, "分享", -1 /* HOISTED */)
const _hoisted_63 = ["title"]
const _hoisted_64 = { key: 0 }
const _hoisted_65 = { class: "admin-ov-act-time" }
const _hoisted_66 = {
  key: 0,
  class: "admin-ov-act-empty"
}
const _hoisted_67 = { class: "admin-ov-actions" }
const _hoisted_68 = { key: 2 }
const _hoisted_69 = /*#__PURE__*/_createElementVNode("h2", null, "文件", -1 /* HOISTED */)
const _hoisted_70 = { class: "admin-row" }
const _hoisted_71 = {
  key: 0,
  class: "admin-error"
}
const _hoisted_72 = { key: 1 }
const _hoisted_73 = {
  key: 2,
  class: "list-loading-bar"
}
const _hoisted_74 = {
  key: 3,
  class: "admin-list"
}
const _hoisted_75 = { class: "admin-file-icon" }
const _hoisted_76 = /*#__PURE__*/_createElementVNode("div", { class: "admin-file-info" }, [
  /*#__PURE__*/_createElementVNode("span", { class: "admin-file-name" }, "返回上级目录")
], -1 /* HOISTED */)
const _hoisted_77 = { class: "admin-file-icon" }
const _hoisted_78 = { class: "admin-file-info" }
const _hoisted_79 = ["onClick"]
const _hoisted_80 = /*#__PURE__*/_createElementVNode("span", { class: "admin-file-meta" }, "文件夹", -1 /* HOISTED */)
const _hoisted_81 = { class: "admin-file-actions" }
const _hoisted_82 = ["onClick"]
const _hoisted_83 = ["onClick"]
const _hoisted_84 = ["onClick"]
const _hoisted_85 = { class: "admin-file-icon" }
const _hoisted_86 = { class: "admin-file-info" }
const _hoisted_87 = { class: "admin-file-name" }
const _hoisted_88 = { class: "admin-file-meta" }
const _hoisted_89 = { class: "admin-file-actions" }
const _hoisted_90 = ["href"]
const _hoisted_91 = ["onClick"]
const _hoisted_92 = ["onClick"]
const _hoisted_93 = ["onClick"]
const _hoisted_94 = ["onClick"]
const _hoisted_95 = {
  key: 4,
  class: "admin-empty"
}
const _hoisted_96 = { class: "admin-box" }
const _hoisted_97 = /*#__PURE__*/_createElementVNode("h3", null, "上传到当前目录", -1 /* HOISTED */)
const _hoisted_98 = ["disabled"]
const _hoisted_99 = { class: "admin-row" }
const _hoisted_100 = ["disabled"]
const _hoisted_101 = ["disabled"]
const _hoisted_102 = {
  key: 0,
  class: "admin-busy"
}
const _hoisted_103 = {
  key: 1,
  class: "admin-upload-queue"
}
const _hoisted_104 = { class: "admin-upload-row-top" }
const _hoisted_105 = ["title"]
const _hoisted_106 = { class: "admin-progress" }
const _hoisted_107 = { class: "admin-upload-row-bottom" }
const _hoisted_108 = { class: "admin-upload-meta" }
const _hoisted_109 = {
  key: 0,
  class: "admin-upload-error"
}
const _hoisted_110 = {
  key: 1,
  class: "admin-upload-note"
}
const _hoisted_111 = { class: "admin-upload-actions" }
const _hoisted_112 = ["onClick", "disabled"]
const _hoisted_113 = ["onClick", "disabled"]
const _hoisted_114 = ["onClick", "disabled"]
const _hoisted_115 = {
  key: 2,
  class: "admin-upload-batchbar"
}
const _hoisted_116 = ["disabled"]
const _hoisted_117 = ["disabled"]
const _hoisted_118 = {
  key: 0,
  class: "admin-upload-totalbar"
}
const _hoisted_119 = { class: "admin-upload-total" }
const _hoisted_120 = { class: "admin-progress" }
const _hoisted_121 = {
  key: 3,
  class: "admin-ok"
}
const _hoisted_122 = {
  key: 4,
  class: "admin-error"
}
const _hoisted_123 = { class: "admin-box" }
const _hoisted_124 = /*#__PURE__*/_createElementVNode("h3", null, "新建文件夹", -1 /* HOISTED */)
const _hoisted_125 = { key: 3 }
const _hoisted_126 = /*#__PURE__*/_createElementVNode("h2", null, "受保护文件夹", -1 /* HOISTED */)
const _hoisted_127 = /*#__PURE__*/_createElementVNode("p", { class: "admin-desc" }, "未登录访客看不到这些文件夹，也打不开里面的文件。勾选或取消勾选会立即保存，立即生效。点 ▸ 可展开子文件夹，任意深度都能勾选；勾选父级后其下内容在读取时一并被挡，子级不会被自动勾选。", -1 /* HOISTED */)
const _hoisted_128 = {
  key: 0,
  class: "admin-warn"
}
const _hoisted_129 = {
  key: 1,
  class: "admin-row"
}
const _hoisted_130 = ["disabled"]
const _hoisted_131 = {
  key: 2,
  class: "admin-error"
}
const _hoisted_132 = {
  key: 3,
  class: "admin-ok"
}
const _hoisted_133 = {
  key: 4,
  class: "admin-busy"
}
const _hoisted_134 = { key: 5 }
const _hoisted_135 = { key: 6 }
const _hoisted_136 = { class: "admin-list" }
const _hoisted_137 = ["disabled", "onClick"]
const _hoisted_138 = { class: "admin-check-row admin-tree-check" }
const _hoisted_139 = ["checked", "disabled", "onChange"]
const _hoisted_140 = { class: "admin-tree-icon" }
const _hoisted_141 = { class: "admin-name" }
const _hoisted_142 = {
  key: 0,
  class: "admin-prot-tag"
}
const _hoisted_143 = {
  key: 1,
  class: "admin-tree-covered"
}
const _hoisted_144 = ["onClick"]
const _hoisted_145 = {
  key: 0,
  class: "admin-empty"
}
const _hoisted_146 = {
  key: 1,
  class: "admin-error"
}
const _hoisted_147 = { key: 2 }
const _hoisted_148 = /*#__PURE__*/_createElementVNode("h3", { class: "admin-subhead" }, "其他已保护前缀", -1 /* HOISTED */)
const _hoisted_149 = /*#__PURE__*/_createElementVNode("p", { class: "admin-desc" }, "这些前缀不在文件夹树里（文件夹已被删除，或所在分支加载失败），取消勾选即可解除保护。", -1 /* HOISTED */)
const _hoisted_150 = { class: "admin-list" }
const _hoisted_151 = { class: "admin-check-row" }
const _hoisted_152 = ["disabled", "onChange"]
const _hoisted_153 = { class: "admin-name" }
const _hoisted_154 = ["onClick"]
const _hoisted_155 = { class: "admin-box" }
const _hoisted_156 = /*#__PURE__*/_createElementVNode("h3", null, "增加保护", -1 /* HOISTED */)
const _hoisted_157 = /*#__PURE__*/_createElementVNode("p", { class: "admin-desc" }, "从文件夹树里选一个文件夹，再点增加。要保护新文件夹时，先在文件页建好文件夹，再回来从树里选。", -1 /* HOISTED */)
const _hoisted_158 = { class: "admin-row" }
const _hoisted_159 = ["disabled"]
const _hoisted_160 = { key: 4 }
const _hoisted_161 = /*#__PURE__*/_createElementVNode("h2", null, "分享", -1 /* HOISTED */)
const _hoisted_162 = /*#__PURE__*/_createElementVNode("p", { class: "admin-desc" }, "给受保护文件夹生成分享链接与提取码，访客不用登录，输对码就能浏览和下载该文件夹。提取码只在创建或重新生成时显示一次，之后任何地方都拿不回原文，丢了只能重新生成。带码链接与带码短链也只在生成时显示一次；之后如需新的带码形态，请在列表里重新生成提取码（旧码立即失效）。", -1 /* HOISTED */)
const _hoisted_163 = {
  key: 0,
  class: "admin-error"
}
const _hoisted_164 = {
  key: 1,
  class: "admin-ok"
}
const _hoisted_165 = {
  key: 2,
  class: "admin-warn"
}
const _hoisted_166 = { class: "admin-box" }
const _hoisted_167 = /*#__PURE__*/_createElementVNode("h3", null, "新建分享", -1 /* HOISTED */)
const _hoisted_168 = { class: "admin-row" }
const _hoisted_169 = /*#__PURE__*/_createElementVNode("option", { value: "30d" }, "30 天", -1 /* HOISTED */)
const _hoisted_170 = /*#__PURE__*/_createElementVNode("option", { value: "7d" }, "7 天", -1 /* HOISTED */)
const _hoisted_171 = /*#__PURE__*/_createElementVNode("option", { value: "permanent" }, "永久", -1 /* HOISTED */)
const _hoisted_172 = [
  _hoisted_169,
  _hoisted_170,
  _hoisted_171
]
const _hoisted_173 = ["disabled"]
const _hoisted_174 = {
  key: 3,
  class: "admin-box"
}
const _hoisted_175 = /*#__PURE__*/_createElementVNode("h3", null, "分享已生成（提取码只显示这一次）", -1 /* HOISTED */)
const _hoisted_176 = /*#__PURE__*/_createTextVNode("链接：")
const _hoisted_177 = /*#__PURE__*/_createTextVNode("提取码：")
const _hoisted_178 = { class: "admin-row" }
const _hoisted_179 = {
  key: 4,
  class: "share-filter",
  role: "toolbar",
  "aria-label": "分享筛选"
}
const _hoisted_180 = { class: "share-filter-field" }
const _hoisted_181 = /*#__PURE__*/_createElementVNode("span", null, "文件夹", -1 /* HOISTED */)
const _hoisted_182 = /*#__PURE__*/_createElementVNode("option", { value: "all" }, "全部文件夹", -1 /* HOISTED */)
const _hoisted_183 = ["value"]
const _hoisted_184 = { class: "share-filter-field" }
const _hoisted_185 = /*#__PURE__*/_createElementVNode("span", null, "状态", -1 /* HOISTED */)
const _hoisted_186 = /*#__PURE__*/_createStaticVNode("<option value=\"all\">全部状态</option><option value=\"active\">正常</option><option value=\"expired\">已过期</option><option value=\"locked\">已锁定</option><option value=\"disabled\">已停用</option>", 5)
const _hoisted_191 = [
  _hoisted_186
]
const _hoisted_192 = { class: "share-filter-count" }
const _hoisted_193 = { class: "admin-list" }
const _hoisted_194 = { class: "share-card-head" }
const _hoisted_195 = {
  key: 0,
  viewBox: "0 0 24 24",
  fill: "none",
  stroke: "currentColor",
  "stroke-width": "1.8",
  "stroke-linejoin": "round"
}
const _hoisted_196 = /*#__PURE__*/_createElementVNode("path", { d: "M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z" }, null, -1 /* HOISTED */)
const _hoisted_197 = [
  _hoisted_196
]
const _hoisted_198 = {
  key: 1,
  viewBox: "0 0 24 24",
  fill: "none",
  stroke: "currentColor",
  "stroke-width": "1.8",
  "stroke-linejoin": "round"
}
const _hoisted_199 = /*#__PURE__*/_createElementVNode("path", { d: "M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z" }, null, -1 /* HOISTED */)
const _hoisted_200 = /*#__PURE__*/_createElementVNode("path", { d: "M14 3v5h5" }, null, -1 /* HOISTED */)
const _hoisted_201 = [
  _hoisted_199,
  _hoisted_200
]
const _hoisted_202 = { class: "share-card-titles" }
const _hoisted_203 = ["title"]
const _hoisted_204 = ["title"]
const _hoisted_205 = { class: "share-card-meta" }
const _hoisted_206 = ["title"]
const _hoisted_207 = { class: "share-meta-item" }
const _hoisted_208 = /*#__PURE__*/_createElementVNode("span", { class: "share-meta-item" }, "提取码已设置", -1 /* HOISTED */)
const _hoisted_209 = {
  key: 0,
  class: "share-meta-item"
}
const _hoisted_210 = { class: "share-card-actions" }
const _hoisted_211 = ["onClick"]
const _hoisted_212 = ["onClick"]
const _hoisted_213 = ["aria-expanded", "onClick"]
const _hoisted_214 = /*#__PURE__*/_createElementVNode("span", { class: "share-actions-spacer" }, null, -1 /* HOISTED */)
const _hoisted_215 = { class: "share-menu-wrap" }
const _hoisted_216 = ["aria-expanded", "onClick"]
const _hoisted_217 = {
  key: 0,
  class: "share-menu",
  role: "menu"
}
const _hoisted_218 = ["onClick"]
const _hoisted_219 = ["onClick"]
const _hoisted_220 = ["onClick"]
const _hoisted_221 = ["onClick"]
const _hoisted_222 = {
  key: 0,
  class: "share-detail"
}
const _hoisted_223 = { class: "share-detail-section" }
const _hoisted_224 = /*#__PURE__*/_createElementVNode("h4", null, "链接", -1 /* HOISTED */)
const _hoisted_225 = /*#__PURE__*/_createTextVNode("普通链接：")
const _hoisted_226 = /*#__PURE__*/_createTextVNode()
const _hoisted_227 = ["onClick"]
const _hoisted_228 = { class: "admin-desc" }
const _hoisted_229 = /*#__PURE__*/_createTextVNode("提取码只显示一次，当前无法重新显示；如需带码链接请重新生成（旧码立即失效）。 ")
const _hoisted_230 = ["onClick"]
const _hoisted_231 = {
  key: 0,
  class: "share-detail-section"
}
const _hoisted_232 = /*#__PURE__*/_createTextVNode("短链")
const _hoisted_233 = { key: 0 }
const _hoisted_234 = { key: 0 }
const _hoisted_235 = {
  key: 1,
  class: "admin-error"
}
const _hoisted_236 = {
  key: 2,
  class: "admin-list"
}
const _hoisted_237 = { class: "share-type-pill" }
const _hoisted_238 = ["onClick"]
const _hoisted_239 = ["onClick"]
const _hoisted_240 = {
  key: 3,
  class: "admin-desc"
}
const _hoisted_241 = /*#__PURE__*/_createTextVNode("尚未生成短链 ")
const _hoisted_242 = ["onClick"]
const _hoisted_243 = {
  key: 1,
  class: "admin-desc"
}
const _hoisted_244 = {
  key: 6,
  class: "admin-empty"
}
const _hoisted_245 = /*#__PURE__*/_createTextVNode("暂无分享")
const _hoisted_246 = /*#__PURE__*/_createElementVNode("br", null, null, -1 /* HOISTED */)
const _hoisted_247 = /*#__PURE__*/_createElementVNode("span", null, "先在“受保护文件夹”页勾选文件夹，再回来新建分享。", -1 /* HOISTED */)
const _hoisted_248 = [
  _hoisted_245,
  _hoisted_246,
  _hoisted_247
]
const _hoisted_249 = {
  key: 7,
  class: "admin-empty"
}
const _hoisted_250 = /*#__PURE__*/_createTextVNode("没有符合条件的分享 ")
const _hoisted_251 = { key: 5 }
const _hoisted_252 = /*#__PURE__*/_createElementVNode("h2", null, "统计排行", -1 /* HOISTED */)
const _hoisted_253 = /*#__PURE__*/_createElementVNode("p", { class: "admin-desc" }, "服务端聚合统计：创建分享与打开分享页记在被分享的文件夹上，实际下载记在文件上（经分享下载的也同时记到该文件夹，转化率才有意义）。预览与流式播放不算下载，同一访客 10 分钟内重复下载同一文件只计一次。统计只存索引码、日期与次数，不存提取码、链接、IP 与文件名；文件名在这里按索引码反查显示。", -1 /* HOISTED */)
const _hoisted_254 = {
  class: "admin-row stats-range",
  role: "group",
  "aria-label": "统计范围"
}
const _hoisted_255 = ["onClick"]
const _hoisted_256 = ["disabled"]
const _hoisted_257 = {
  key: 0,
  class: "admin-error"
}
const _hoisted_258 = { key: 1 }
const _hoisted_259 = { key: 2 }
const _hoisted_260 = { class: "admin-ov-grid stats-totals" }
const _hoisted_261 = { class: "admin-ov-card" }
const _hoisted_262 = { class: "admin-ov-num" }
const _hoisted_263 = /*#__PURE__*/_createElementVNode("div", { class: "admin-ov-label" }, "创建分享", -1 /* HOISTED */)
const _hoisted_264 = { class: "admin-ov-card" }
const _hoisted_265 = { class: "admin-ov-num" }
const _hoisted_266 = /*#__PURE__*/_createElementVNode("div", { class: "admin-ov-label" }, "打开分享页", -1 /* HOISTED */)
const _hoisted_267 = { class: "admin-ov-card" }
const _hoisted_268 = { class: "admin-ov-num" }
const _hoisted_269 = /*#__PURE__*/_createElementVNode("div", { class: "admin-ov-label" }, "实际下载", -1 /* HOISTED */)
const _hoisted_270 = { class: "admin-ov-card" }
const _hoisted_271 = { class: "admin-ov-num" }
const _hoisted_272 = /*#__PURE__*/_createElementVNode("div", { class: "admin-ov-label" }, "总转化率（下载/打开）", -1 /* HOISTED */)
const _hoisted_273 = {
  key: 0,
  class: "stats-table-wrap"
}
const _hoisted_274 = { class: "stats-table" }
const _hoisted_275 = /*#__PURE__*/_createElementVNode("th", { class: "stats-rank" }, "#", -1 /* HOISTED */)
const _hoisted_276 = /*#__PURE__*/_createElementVNode("th", null, "文件 / 文件夹", -1 /* HOISTED */)
const _hoisted_277 = /*#__PURE__*/_createElementVNode("th", null, "索引码", -1 /* HOISTED */)
const _hoisted_278 = { class: "stats-num" }
const _hoisted_279 = { class: "stats-num" }
const _hoisted_280 = { class: "stats-num" }
const _hoisted_281 = { class: "stats-num" }
const _hoisted_282 = { class: "stats-rank" }
const _hoisted_283 = { class: "stats-name" }
const _hoisted_284 = { class: "stats-kind" }
const _hoisted_285 = ["title"]
const _hoisted_286 = {
  key: 0,
  class: "stats-path"
}
const _hoisted_287 = { class: "stats-num" }
const _hoisted_288 = { class: "stats-num" }
const _hoisted_289 = { class: "stats-num stats-downloads" }
const _hoisted_290 = { class: "stats-num" }
const _hoisted_291 = {
  key: 0,
  class: "stats-none"
}
const _hoisted_292 = {
  key: 1,
  class: "stats-conv"
}
const _hoisted_293 = { class: "stats-conv-bar" }
const _hoisted_294 = {
  key: 1,
  class: "admin-empty"
}
const _hoisted_295 = /*#__PURE__*/_createTextVNode("这个范围内还没有统计数据")
const _hoisted_296 = /*#__PURE__*/_createElementVNode("br", null, null, -1 /* HOISTED */)
const _hoisted_297 = /*#__PURE__*/_createElementVNode("span", null, "创建分享、访客打开分享页或下载文件后，这里会出现排行。", -1 /* HOISTED */)
const _hoisted_298 = [
  _hoisted_295,
  _hoisted_296,
  _hoisted_297
]
const _hoisted_299 = { key: 6 }
const _hoisted_300 = /*#__PURE__*/_createElementVNode("h2", null, "WebDAV", -1 /* HOISTED */)
const _hoisted_301 = {
  key: 0,
  class: "admin-error"
}
const _hoisted_302 = {
  key: 1,
  class: "admin-ok"
}
const _hoisted_303 = { class: "admin-row" }
const _hoisted_304 = { class: "switch-row" }
const _hoisted_305 = /*#__PURE__*/_createElementVNode("span", { class: "switch-label" }, "启用 WebDAV", -1 /* HOISTED */)
const _hoisted_306 = { class: "switch" }
const _hoisted_307 = ["disabled"]
const _hoisted_308 = /*#__PURE__*/_createElementVNode("span", { class: "switch-track" }, [
  /*#__PURE__*/_createElementVNode("span", { class: "switch-thumb" })
], -1 /* HOISTED */)
const _hoisted_309 = { class: "switch-hint" }
const _hoisted_310 = {
  key: 2,
  class: "admin-desc"
}
const _hoisted_311 = { key: 3 }
const _hoisted_312 = { class: "admin-box" }
const _hoisted_313 = /*#__PURE__*/_createTextVNode("WebDAV 地址：")
const _hoisted_314 = {
  key: 0,
  class: "admin-ok"
}
const _hoisted_315 = { class: "admin-box" }
const _hoisted_316 = /*#__PURE__*/_createElementVNode("h3", null, "接入指引", -1 /* HOISTED */)
const _hoisted_317 = /*#__PURE__*/_createElementVNode("p", null, "Finder：前往 → 连接服务器，输入上方 WebDAV 地址，按提示输入账号密码。", -1 /* HOISTED */)
const _hoisted_318 = /*#__PURE__*/_createElementVNode("p", null, "Windows：文件资源管理器 → 映射网络驱动器，文件夹填上方 WebDAV 地址，勾选“使用其他凭据连接”。", -1 /* HOISTED */)
const _hoisted_319 = /*#__PURE__*/_createElementVNode("p", null, "rclone 配置示例（请把占位符换成你自己的账号）：", -1 /* HOISTED */)
const _hoisted_320 = /*#__PURE__*/_createElementVNode("p", null, "每账号的 DAV 开关在“账号”页里单独设置。", -1 /* HOISTED */)
const _hoisted_321 = { key: 7 }
const _hoisted_322 = /*#__PURE__*/_createElementVNode("h2", null, "短链", -1 /* HOISTED */)
const _hoisted_323 = /*#__PURE__*/_createElementVNode("p", { class: "admin-desc" }, "复制短链用的短链服务配置。保存后立即生效，不用重部署；Token 只在服务端用，保存后不会再显示。Token 以 Sink 的密钥为准，保存时会自动去掉首尾空白。后台没配齐时沿用部署环境变量。", -1 /* HOISTED */)
const _hoisted_324 = { class: "admin-row" }
const _hoisted_325 = { class: "switch-row" }
const _hoisted_326 = /*#__PURE__*/_createElementVNode("span", { class: "switch-label" }, "启用短链功能", -1 /* HOISTED */)
const _hoisted_327 = { class: "switch" }
const _hoisted_328 = ["disabled"]
const _hoisted_329 = /*#__PURE__*/_createElementVNode("span", { class: "switch-track" }, [
  /*#__PURE__*/_createElementVNode("span", { class: "switch-thumb" })
], -1 /* HOISTED */)
const _hoisted_330 = { class: "switch-hint" }
const _hoisted_331 = {
  key: 0,
  class: "admin-desc"
}
const _hoisted_332 = { key: 1 }
const _hoisted_333 = {
  key: 0,
  class: "admin-warn"
}
const _hoisted_334 = {
  key: 1,
  class: "admin-error"
}
const _hoisted_335 = {
  key: 2,
  class: "admin-ok"
}
const _hoisted_336 = { class: "admin-row" }
const _hoisted_337 = { class: "admin-row" }
const _hoisted_338 = /*#__PURE__*/_createElementVNode("span", null, "服务地址", -1 /* HOISTED */)
const _hoisted_339 = { class: "admin-row" }
const _hoisted_340 = /*#__PURE__*/_createElementVNode("span", null, "Token", -1 /* HOISTED */)
const _hoisted_341 = ["placeholder"]
const _hoisted_342 = { class: "admin-row" }
const _hoisted_343 = { key: 8 }
const _hoisted_344 = /*#__PURE__*/_createElementVNode("h2", null, "账号", -1 /* HOISTED */)
const _hoisted_345 = /*#__PURE__*/_createElementVNode("p", null, "这里只显示账号名、角色与开关，绝不显示口令或哈希值。", -1 /* HOISTED */)
const _hoisted_346 = {
  key: 0,
  class: "admin-error"
}
const _hoisted_347 = {
  key: 1,
  class: "admin-ok"
}
const _hoisted_348 = { class: "admin-box" }
const _hoisted_349 = /*#__PURE__*/_createElementVNode("h3", null, "修改我的密码", -1 /* HOISTED */)
const _hoisted_350 = { class: "admin-row" }
const _hoisted_351 = { class: "admin-list" }
const _hoisted_352 = /*#__PURE__*/_createTextVNode("角色 ")
const _hoisted_353 = ["onUpdate:modelValue"]
const _hoisted_354 = /*#__PURE__*/_createElementVNode("option", { value: "admin" }, "admin", -1 /* HOISTED */)
const _hoisted_355 = /*#__PURE__*/_createElementVNode("option", { value: "user" }, "user", -1 /* HOISTED */)
const _hoisted_356 = [
  _hoisted_354,
  _hoisted_355
]
const _hoisted_357 = ["onUpdate:modelValue"]
const _hoisted_358 = /*#__PURE__*/_createTextVNode(" 启用")
const _hoisted_359 = ["onUpdate:modelValue"]
const _hoisted_360 = /*#__PURE__*/_createTextVNode(" DAV")
const _hoisted_361 = ["onUpdate:modelValue"]
const _hoisted_362 = ["onClick"]
const _hoisted_363 = ["onClick"]
const _hoisted_364 = { class: "admin-box" }
const _hoisted_365 = /*#__PURE__*/_createElementVNode("h3", null, "新建账号", -1 /* HOISTED */)
const _hoisted_366 = { class: "admin-row" }
const _hoisted_367 = /*#__PURE__*/_createElementVNode("option", { value: "user" }, "user", -1 /* HOISTED */)
const _hoisted_368 = /*#__PURE__*/_createElementVNode("option", { value: "admin" }, "admin", -1 /* HOISTED */)
const _hoisted_369 = [
  _hoisted_367,
  _hoisted_368
]
const _hoisted_370 = /*#__PURE__*/_createTextVNode(" DAV")
const _hoisted_371 = { key: 9 }
const _hoisted_372 = /*#__PURE__*/_createElementVNode("h2", null, "权限", -1 /* HOISTED */)
const _hoisted_373 = /*#__PURE__*/_createElementVNode("p", { class: "admin-rules" }, "规则：无权限即不可见；写包含读；管理员不受规则限制。", -1 /* HOISTED */)
const _hoisted_374 = {
  key: 0,
  class: "admin-error"
}
const _hoisted_375 = {
  key: 1,
  class: "admin-ok"
}
const _hoisted_376 = { class: "admin-list" }
const _hoisted_377 = ["onClick"]
const _hoisted_378 = {
  key: 2,
  class: "admin-empty"
}
const _hoisted_379 = { class: "admin-box" }
const _hoisted_380 = /*#__PURE__*/_createElementVNode("h3", null, "新增规则", -1 /* HOISTED */)
const _hoisted_381 = { class: "admin-row" }
const _hoisted_382 = /*#__PURE__*/_createElementVNode("option", {
  disabled: "",
  value: ""
}, "请选择账号", -1 /* HOISTED */)
const _hoisted_383 = ["value"]
const _hoisted_384 = /*#__PURE__*/_createElementVNode("option", { value: "read" }, "read", -1 /* HOISTED */)
const _hoisted_385 = /*#__PURE__*/_createElementVNode("option", { value: "write" }, "write", -1 /* HOISTED */)
const _hoisted_386 = /*#__PURE__*/_createElementVNode("option", { value: "none" }, "none", -1 /* HOISTED */)
const _hoisted_387 = [
  _hoisted_384,
  _hoisted_385,
  _hoisted_386
]
const _hoisted_388 = { key: 10 }
const _hoisted_389 = /*#__PURE__*/_createElementVNode("h2", null, "主题皮肤", -1 /* HOISTED */)
const _hoisted_390 = /*#__PURE__*/_createElementVNode("p", { class: "admin-desc" }, "皮肤是全站设置，点一下立即换装，其他已打开的页面也会同步换装。默认皮肤为原始主题。", -1 /* HOISTED */)
const _hoisted_391 = {
  key: 0,
  class: "admin-error"
}
const _hoisted_392 = {
  key: 1,
  class: "admin-ok"
}
const _hoisted_393 = { class: "admin-skin-cards" }
const _hoisted_394 = /*#__PURE__*/_createElementVNode("h3", null, "原始主题", -1 /* HOISTED */)
const _hoisted_395 = /*#__PURE__*/_createElementVNode("p", null, "浅色清新语言：青色点缀、半透明面板、圆润字体。", -1 /* HOISTED */)
const _hoisted_396 = {
  key: 0,
  class: "admin-skin-current"
}
const _hoisted_397 = ["disabled"]
const _hoisted_398 = /*#__PURE__*/_createElementVNode("h3", null, "星际航行者", -1 /* HOISTED */)
const _hoisted_399 = /*#__PURE__*/_createElementVNode("p", null, "深空渐变、星云行星、玻璃拟态，科幻舰桥风。", -1 /* HOISTED */)
const _hoisted_400 = {
  key: 0,
  class: "admin-skin-current"
}
const _hoisted_401 = ["disabled"]
const _hoisted_402 = { key: 11 }
const _hoisted_403 = /*#__PURE__*/_createElementVNode("h2", null, "上传限制", -1 /* HOISTED */)
const _hoisted_404 = /*#__PURE__*/_createElementVNode("p", { class: "admin-desc" }, "防恶意上传的额度：单文件上限、每身份每日量、存储总量、过期时间。总量填 0 表示不限量，过期填 0 表示永不过期；其余两项必须大于 0。过期文件在每次上传时顺带清理（每次最多 50 条），总量上限是硬兜底，即使清理延迟也不会冲爆额度。", -1 /* HOISTED */)
const _hoisted_405 = {
  key: 0,
  class: "admin-error"
}
const _hoisted_406 = {
  key: 1,
  class: "admin-ok"
}
const _hoisted_407 = { class: "admin-limit-grid" }
const _hoisted_408 = { class: "admin-limit-card" }
const _hoisted_409 = /*#__PURE__*/_createElementVNode("div", { class: "admin-limit-label" }, "单文件上限", -1 /* HOISTED */)
const _hoisted_410 = { class: "admin-limit-field" }
const _hoisted_411 = /*#__PURE__*/_createElementVNode("span", { class: "admin-limit-unit" }, "MB", -1 /* HOISTED */)
const _hoisted_412 = /*#__PURE__*/_createElementVNode("div", { class: "admin-limit-hint" }, "必须大于 0", -1 /* HOISTED */)
const _hoisted_413 = { class: "admin-limit-card" }
const _hoisted_414 = /*#__PURE__*/_createElementVNode("div", { class: "admin-limit-label" }, "每身份每日量", -1 /* HOISTED */)
const _hoisted_415 = { class: "admin-limit-field" }
const _hoisted_416 = /*#__PURE__*/_createElementVNode("span", { class: "admin-limit-unit" }, "MB", -1 /* HOISTED */)
const _hoisted_417 = /*#__PURE__*/_createElementVNode("div", { class: "admin-limit-hint" }, "必须大于 0", -1 /* HOISTED */)
const _hoisted_418 = { class: "admin-limit-card" }
const _hoisted_419 = /*#__PURE__*/_createElementVNode("div", { class: "admin-limit-label" }, "存储总量", -1 /* HOISTED */)
const _hoisted_420 = { class: "admin-limit-field" }
const _hoisted_421 = /*#__PURE__*/_createElementVNode("span", { class: "admin-limit-unit" }, "MB", -1 /* HOISTED */)
const _hoisted_422 = /*#__PURE__*/_createElementVNode("div", { class: "admin-limit-hint" }, "0 = 不限量", -1 /* HOISTED */)
const _hoisted_423 = { class: "admin-limit-card" }
const _hoisted_424 = /*#__PURE__*/_createElementVNode("div", { class: "admin-limit-label" }, "过期时间", -1 /* HOISTED */)
const _hoisted_425 = { class: "admin-limit-field" }
const _hoisted_426 = /*#__PURE__*/_createElementVNode("span", { class: "admin-limit-unit" }, "小时", -1 /* HOISTED */)
const _hoisted_427 = /*#__PURE__*/_createElementVNode("div", { class: "admin-limit-hint" }, "0 = 永不过期", -1 /* HOISTED */)
const _hoisted_428 = { class: "admin-row" }
const _hoisted_429 = { key: 12 }
const _hoisted_430 = /*#__PURE__*/_createElementVNode("h2", null, "挂载", -1 /* HOISTED */)
const _hoisted_431 = /*#__PURE__*/_createElementVNode("p", { class: "admin-desc" }, "第三方网盘挂载的 OAuth 配置存在这里。配好后，前台「添加挂载」里才会出现对应的入口；停用后入口消失，已绑的挂载不受影响。Client Secret 只保存在服务端，保存时留空表示不改。", -1 /* HOISTED */)
const _hoisted_432 = {
  key: 0,
  class: "admin-error"
}
const _hoisted_433 = {
  key: 1,
  class: "admin-ok"
}
const _hoisted_434 = { class: "admin-box" }
const _hoisted_435 = /*#__PURE__*/_createElementVNode("h3", null, "Google Drive", -1 /* HOISTED */)
const _hoisted_436 = /*#__PURE__*/_createElementVNode("p", { class: "admin-desc" }, "用 Google OAuth2 连接，只读。重定向 URI 须与 Google Cloud Console 里填的一致（本站同源，含尾部斜杠）。", -1 /* HOISTED */)
const _hoisted_437 = { class: "admin-row" }
const _hoisted_438 = /*#__PURE__*/_createElementVNode("span", { class: "admin-field-label" }, "启用", -1 /* HOISTED */)
const _hoisted_439 = /*#__PURE__*/_createElementVNode("span", { class: "admin-desc" }, "关掉后前台不再显示 Google Drive 入口", -1 /* HOISTED */)
const _hoisted_440 = { class: "admin-row" }
const _hoisted_441 = /*#__PURE__*/_createElementVNode("span", { class: "admin-field-label" }, "Client ID", -1 /* HOISTED */)
const _hoisted_442 = { class: "admin-row" }
const _hoisted_443 = /*#__PURE__*/_createElementVNode("span", { class: "admin-field-label" }, "Client Secret", -1 /* HOISTED */)
const _hoisted_444 = {
  key: 0,
  class: "admin-desc"
}
const _hoisted_445 = { class: "admin-row" }
const _hoisted_446 = /*#__PURE__*/_createElementVNode("span", { class: "admin-field-label" }, "重定向 URI", -1 /* HOISTED */)
const _hoisted_447 = { class: "admin-row" }
const _hoisted_448 = /*#__PURE__*/_createElementVNode("span", { class: "admin-field-label" }, "作用域", -1 /* HOISTED */)
const _hoisted_449 = {
  class: "admin-scope",
  title: "只读：授权时固定请求此作用域"
}
const _hoisted_450 = { class: "admin-row" }
const _hoisted_451 = ["disabled"]
const _hoisted_452 = /*#__PURE__*/_createStaticVNode("<div class=\"admin-box\"><h3>OneDrive <span class=\"admin-coming\">即将推出</span></h3><p class=\"admin-desc\">OneDrive 挂载正在开发中，配置入口稍后开放。</p></div><div class=\"admin-box\"><h3>Dropbox <span class=\"admin-coming\">即将推出</span></h3><p class=\"admin-desc\">Dropbox 挂载正在开发中，配置入口稍后开放。</p></div>", 2)
const _hoisted_454 = { class: "admin-picker" }
const _hoisted_455 = /*#__PURE__*/_createElementVNode("h3", null, "选择文件夹", -1 /* HOISTED */)
const _hoisted_456 = {
  key: 0,
  class: "admin-desc"
}
const _hoisted_457 = { key: 1 }
const _hoisted_458 = {
  key: 2,
  class: "admin-error"
}
const _hoisted_459 = {
  key: 3,
  class: "admin-list"
}
const _hoisted_460 = { class: "admin-tree-icon" }
const _hoisted_461 = /*#__PURE__*/_createElementVNode("span", { class: "admin-name" }, "根目录（/）", -1 /* HOISTED */)
const _hoisted_462 = ["onClick"]
const _hoisted_463 = ["disabled", "onClick"]
const _hoisted_464 = { class: "admin-tree-icon" }
const _hoisted_465 = { class: "admin-name" }
const _hoisted_466 = {
  key: 4,
  class: "admin-empty"
}
const _hoisted_467 = { class: "admin-row" }
const _hoisted_468 = ["disabled"]
const _hoisted_469 = { class: "admin-picker" }
const _hoisted_470 = ["value"]
const _hoisted_471 = /*#__PURE__*/_createElementVNode("p", { class: "admin-desc" }, "长按 / 右键可手动复制上面整段地址。", -1 /* HOISTED */)
const _hoisted_472 = { class: "admin-row" }
const _hoisted_473 = { class: "admin-picker admin-delete-confirm" }
const _hoisted_474 = /*#__PURE__*/_createElementVNode("div", { class: "admin-delete-confirm-head" }, [
  /*#__PURE__*/_createElementVNode("span", { class: "admin-delete-confirm-icon" }, "!"),
  /*#__PURE__*/_createElementVNode("h3", null, "删除文件夹")
], -1 /* HOISTED */)
const _hoisted_475 = { class: "admin-delete-confirm-name" }
const _hoisted_476 = { class: "admin-delete-confirm-desc" }
const _hoisted_477 = { key: 0 }
const _hoisted_478 = /*#__PURE__*/_createTextVNode("，删除后无法恢复。 ")
const _hoisted_479 = {
  key: 0,
  class: "admin-delete-confirm-list"
}
const _hoisted_480 = { key: 0 }
const _hoisted_481 = { key: 1 }
const _hoisted_482 = { key: 2 }
const _hoisted_483 = { class: "admin-row admin-delete-confirm-actions" }
const _hoisted_484 = ["disabled"]

function render(_ctx, _cache) {
  const _component_FolderIcon = _resolveComponent("FolderIcon")
  const _component_MimeIcon = _resolveComponent("MimeIcon")

  return (_openBlock(), _createElementBlock("div", _hoisted_1, [
    _createCommentVNode(" 登录页：整页表单，杜绝遮罩冒泡误关 "),
    (_ctx.view === 'login')
      ? (_openBlock(), _createElementBlock("div", _hoisted_2, [
          _hoisted_3,
          _hoisted_4,
          _createElementVNode("div", _hoisted_5, [
            _createElementVNode("label", null, [
              _hoisted_6,
              _withDirectives(_createElementVNode("input", {
                "onUpdate:modelValue": _cache[0] || (_cache[0] = $event => ((_ctx.loginUser) = $event)),
                placeholder: "账号",
                autocomplete: "username"
              }, null, 512 /* NEED_PATCH */), [
                [_vModelText, _ctx.loginUser]
              ])
            ]),
            _createElementVNode("label", null, [
              _hoisted_7,
              _withDirectives(_createElementVNode("input", {
                "onUpdate:modelValue": _cache[1] || (_cache[1] = $event => ((_ctx.loginPass) = $event)),
                type: "password",
                placeholder: "密码",
                autocomplete: "current-password",
                onKeyup: _cache[2] || (_cache[2] = _withKeys((...args) => (_ctx.doLogin && _ctx.doLogin(...args)), ["enter"]))
              }, null, 544 /* HYDRATE_EVENTS, NEED_PATCH */), [
                [_vModelText, _ctx.loginPass]
              ])
            ]),
            (_ctx.loginError)
              ? (_openBlock(), _createElementBlock("div", _hoisted_8, _toDisplayString(_ctx.loginError), 1 /* TEXT */))
              : _createCommentVNode("v-if", true),
            _createElementVNode("button", {
              onClick: _cache[3] || (_cache[3] = (...args) => (_ctx.doLogin && _ctx.doLogin(...args))),
              disabled: _ctx.loginBusy,
              class: "admin-btn-primary"
            }, _toDisplayString(_ctx.loginBusy ? "登录中..." : "登录"), 9 /* TEXT, PROPS */, _hoisted_9)
          ])
        ]))
      : (_openBlock(), _createElementBlock(_Fragment, { key: 1 }, [
          _createCommentVNode(" 控制台 "),
          _createElementVNode("div", _hoisted_10, [
            _createElementVNode("div", _hoisted_11, [
              _hoisted_12,
              (_ctx.user)
                ? (_openBlock(), _createElementBlock("span", _hoisted_13, "当前账号：" + _toDisplayString(_ctx.user), 1 /* TEXT */))
                : _createCommentVNode("v-if", true),
              _createElementVNode("button", {
                onClick: _cache[4] || (_cache[4] = (...args) => (_ctx.doLogout && _ctx.doLogout(...args))),
                class: "admin-btn"
              }, "退出")
            ]),
            _createElementVNode("div", _hoisted_14, [
              _createElementVNode("nav", _hoisted_15, [
                _createElementVNode("button", {
                  class: _normalizeClass(["admin-nav-item", { on: _ctx.tab === 'overview' }]),
                  onClick: _cache[5] || (_cache[5] = $event => (_ctx.switchTab('overview')))
                }, _hoisted_17, 2 /* CLASS */),
                (_openBlock(true), _createElementBlock(_Fragment, null, _renderList(_ctx.navGroups, (group) => {
                  return (_openBlock(), _createElementBlock("div", {
                    key: group.id,
                    class: "admin-nav-group"
                  }, [
                    _createElementVNode("div", _hoisted_18, _toDisplayString(group.label), 1 /* TEXT */),
                    (_openBlock(true), _createElementBlock(_Fragment, null, _renderList(group.items, (item) => {
                      return (_openBlock(), _createElementBlock("button", {
                        key: item.id,
                        class: _normalizeClass(["admin-nav-item", { on: _ctx.tab === item.id }]),
                        onClick: $event => (_ctx.switchTab(item.id))
                      }, [
                        _createElementVNode("span", _hoisted_20, _toDisplayString(item.label), 1 /* TEXT */),
                        (item.badge !== null && item.badge !== undefined)
                          ? (_openBlock(), _createElementBlock("span", _hoisted_21, _toDisplayString(item.badge), 1 /* TEXT */))
                          : _createCommentVNode("v-if", true)
                      ], 10 /* CLASS, PROPS */, _hoisted_19))
                    }), 128 /* KEYED_FRAGMENT */))
                  ]))
                }), 128 /* KEYED_FRAGMENT */)),
                _createElementVNode("div", _hoisted_22, [
                  _createElementVNode("span", {
                    class: _normalizeClass(["admin-status-dot", { ok: _ctx.overviewOk, bad: !!_ctx.overviewError }])
                  }, null, 2 /* CLASS */),
                  _createElementVNode("span", null, _toDisplayString(_ctx.overviewStatusText), 1 /* TEXT */)
                ])
              ]),
              _createElementVNode("main", _hoisted_23, [
                (_ctx.globalError)
                  ? (_openBlock(), _createElementBlock("div", _hoisted_24, _toDisplayString(_ctx.globalError), 1 /* TEXT */))
                  : _createCommentVNode("v-if", true),
                _createCommentVNode(" 概览页 "),
                (_ctx.tab === 'overview')
                  ? (_openBlock(), _createElementBlock("section", _hoisted_25, [
                      _hoisted_26,
                      (_ctx.overviewLoading && !_ctx.overview)
                        ? (_openBlock(), _createElementBlock("div", _hoisted_27, [
                            _createElementVNode("div", _hoisted_28, [
                              (_openBlock(), _createElementBlock(_Fragment, null, _renderList(4, (i) => {
                                return _createElementVNode("div", {
                                  key: i,
                                  class: "admin-ov-card admin-ov-skel-card"
                                }, _hoisted_32)
                              }), 64 /* STABLE_FRAGMENT */))
                            ]),
                            _hoisted_33,
                            _hoisted_34
                          ]))
                        : (_ctx.overviewError && !_ctx.overview)
                          ? (_openBlock(), _createElementBlock("div", _hoisted_35, [
                              _createTextVNode(_toDisplayString(_ctx.overviewError) + " ", 1 /* TEXT */),
                              _createElementVNode("button", {
                                onClick: _cache[6] || (_cache[6] = (...args) => (_ctx.loadOverview && _ctx.loadOverview(...args)))
                              }, "重试")
                            ]))
                          : (_ctx.overview)
                            ? (_openBlock(), _createElementBlock("div", _hoisted_36, [
                                _createElementVNode("div", _hoisted_37, [
                                  _createElementVNode("div", _hoisted_38, [
                                    _createElementVNode("div", _hoisted_39, _toDisplayString(_ctx.formatSize(_ctx.overview.storage.totalBytes)), 1 /* TEXT */),
                                    _hoisted_40,
                                    (_ctx.overview.storage.totalMb)
                                      ? (_openBlock(), _createElementBlock("div", _hoisted_41, [
                                          _createElementVNode("div", {
                                            class: "admin-ov-bar-fill",
                                            style: _normalizeStyle({ width: _ctx.storagePct + '%' })
                                          }, null, 4 /* STYLE */)
                                        ]))
                                      : (_openBlock(), _createElementBlock("div", _hoisted_42, _hoisted_44)),
                                    (_ctx.overview.storage.totalMb)
                                      ? (_openBlock(), _createElementBlock("div", _hoisted_45, "共 " + _toDisplayString(_ctx.formatSize(_ctx.overview.storage.totalMb * 1024 * 1024)) + " · 已用 " + _toDisplayString(_ctx.storagePct) + "%", 1 /* TEXT */))
                                      : (_openBlock(), _createElementBlock("div", _hoisted_46, _toDisplayString(_ctx.overview.storage.fileCount) + " 个对象 · 不限量", 1 /* TEXT */))
                                  ]),
                                  _createElementVNode("div", _hoisted_47, [
                                    _createElementVNode("div", _hoisted_48, _toDisplayString(_ctx.overview.shares.count), 1 /* TEXT */),
                                    _hoisted_49,
                                    _createElementVNode("div", {
                                      class: "admin-ov-sub",
                                      title: _ctx.overview.shares.recent[0] ? _ctx.overview.shares.recent[0].prefix : ''
                                    }, _toDisplayString(_ctx.overview.shares.count ? '最近：' + (_ctx.overview.shares.recent[0] ? _ctx.overview.shares.recent[0].prefix : '') : '还没有分享'), 9 /* TEXT, PROPS */, _hoisted_50)
                                  ]),
                                  _createElementVNode("div", _hoisted_51, [
                                    _createElementVNode("div", _hoisted_52, _toDisplayString(_ctx.overview.mounts.enabled.length), 1 /* TEXT */),
                                    _hoisted_53,
                                    _createElementVNode("div", _hoisted_54, _toDisplayString(_ctx.overview.mounts.enabled.length ? _ctx.overview.mounts.enabled.map((p) => p.name).join('、') + ' 已配置' : '未配置第三方挂载'), 1 /* TEXT */)
                                  ]),
                                  _createElementVNode("div", _hoisted_55, [
                                    _createElementVNode("div", _hoisted_56, _toDisplayString(_ctx.overview.accounts.count), 1 /* TEXT */),
                                    _hoisted_57,
                                    _createElementVNode("div", _hoisted_58, _toDisplayString(_ctx.overview.accounts.adminCount) + " 个管理员", 1 /* TEXT */)
                                  ])
                                ]),
                                _createElementVNode("p", _hoisted_59, _toDisplayString(_ctx.overviewSentence), 1 /* TEXT */),
                                _hoisted_60,
                                _createElementVNode("ul", _hoisted_61, [
                                  (_openBlock(true), _createElementBlock(_Fragment, null, _renderList(_ctx.overview.shares.recent, (a) => {
                                    return (_openBlock(), _createElementBlock("li", {
                                      key: a.slug
                                    }, [
                                      _hoisted_62,
                                      _createElementVNode("span", {
                                        class: "admin-ov-act-main",
                                        title: (a.prefix || '/') + (a.slug ? ' · ' + a.slug : '')
                                      }, [
                                        _createTextVNode(_toDisplayString(a.prefix || '/'), 1 /* TEXT */),
                                        (a.slug)
                                          ? (_openBlock(), _createElementBlock("span", _hoisted_64, " · " + _toDisplayString(a.slug), 1 /* TEXT */))
                                          : _createCommentVNode("v-if", true)
                                      ], 8 /* PROPS */, _hoisted_63),
                                      _createElementVNode("span", _hoisted_65, _toDisplayString(_ctx.formatTime(a.createdAt)), 1 /* TEXT */)
                                    ]))
                                  }), 128 /* KEYED_FRAGMENT */)),
                                  (!_ctx.overview.shares.recent || !_ctx.overview.shares.recent.length)
                                    ? (_openBlock(), _createElementBlock("li", _hoisted_66, "暂无动态"))
                                    : _createCommentVNode("v-if", true)
                                ]),
                                _createElementVNode("div", _hoisted_67, [
                                  _createElementVNode("button", {
                                    class: "admin-btn-primary",
                                    onClick: _cache[7] || (_cache[7] = $event => (_ctx.switchTab('files')))
                                  }, "上传文件"),
                                  _createElementVNode("button", {
                                    class: "admin-btn",
                                    onClick: _cache[8] || (_cache[8] = $event => (_ctx.switchTab('shares')))
                                  }, "新建分享"),
                                  _createElementVNode("button", {
                                    class: "admin-btn",
                                    onClick: _cache[9] || (_cache[9] = $event => (_ctx.switchTab('mounts')))
                                  }, "添加挂载")
                                ])
                              ]))
                            : _createCommentVNode("v-if", true)
                    ]))
                  : _createCommentVNode("v-if", true),
                _createCommentVNode(" 文件页 "),
                (_ctx.tab === 'files')
                  ? (_openBlock(), _createElementBlock("section", _hoisted_68, [
                      _hoisted_69,
                      _createElementVNode("div", _hoisted_70, [
                        _createElementVNode("span", null, "当前目录：" + _toDisplayString(_ctx.cwd || "/"), 1 /* TEXT */)
                      ]),
                      (_ctx.filesError)
                        ? (_openBlock(), _createElementBlock("div", _hoisted_71, _toDisplayString(_ctx.filesError), 1 /* TEXT */))
                        : _createCommentVNode("v-if", true),
                      _createCommentVNode(" 加载态只在列表为空时占位；有旧列表时保留旧列表、顶部一条\n             细加载条，切文件夹不再整列表闪白。 "),
                      (_ctx.filesLoading && !_ctx.files.length && !_ctx.folders.length)
                        ? (_openBlock(), _createElementBlock("div", _hoisted_72, "加载中..."))
                        : _createCommentVNode("v-if", true),
                      (_ctx.filesLoading && (_ctx.files.length || _ctx.folders.length))
                        ? (_openBlock(), _createElementBlock("div", _hoisted_73))
                        : _createCommentVNode("v-if", true),
                      (_ctx.files.length || _ctx.folders.length || !_ctx.filesLoading)
                        ? (_openBlock(), _createElementBlock("ul", _hoisted_74, [
                            (_ctx.cwd !== '')
                              ? (_openBlock(), _createElementBlock("li", {
                                  key: 0,
                                  class: "admin-file-row admin-up-row",
                                  onClick: _cache[10] || (_cache[10] = (...args) => (_ctx.goUp && _ctx.goUp(...args)))
                                }, [
                                  _createElementVNode("div", _hoisted_75, [
                                    _createVNode(_component_FolderIcon)
                                  ]),
                                  _hoisted_76
                                ]))
                              : _createCommentVNode("v-if", true),
                            (_openBlock(true), _createElementBlock(_Fragment, null, _renderList(_ctx.folders, (f) => {
                              return (_openBlock(), _createElementBlock("li", {
                                key: f,
                                class: "admin-file-row"
                              }, [
                                _createElementVNode("div", _hoisted_77, [
                                  _createVNode(_component_FolderIcon)
                                ]),
                                _createElementVNode("div", _hoisted_78, [
                                  _createElementVNode("span", {
                                    class: "admin-file-name admin-folder-name",
                                    onClick: $event => {_ctx.cwd = f; _ctx.fetchFilesAdmin()}
                                  }, _toDisplayString(_ctx.folderDisplayName(f)), 9 /* TEXT, PROPS */, _hoisted_79),
                                  _hoisted_80
                                ]),
                                _createElementVNode("div", _hoisted_81, [
                                  (_ctx.shortenEnabled)
                                    ? (_openBlock(), _createElementBlock("button", {
                                        key: 0,
                                        onClick: $event => (_ctx.copyShortLink('/?p=' + encodeURIComponent(f)))
                                      }, "复制短链", 8 /* PROPS */, _hoisted_82))
                                    : _createCommentVNode("v-if", true),
                                  _createElementVNode("button", {
                                    onClick: $event => (_ctx.renameFolder(f))
                                  }, "改名", 8 /* PROPS */, _hoisted_83),
                                  _createElementVNode("button", {
                                    onClick: $event => (_ctx.deleteFolder(f)),
                                    class: "admin-danger"
                                  }, "删除", 8 /* PROPS */, _hoisted_84)
                                ])
                              ]))
                            }), 128 /* KEYED_FRAGMENT */)),
                            (_openBlock(true), _createElementBlock(_Fragment, null, _renderList(_ctx.files, (file) => {
                              return (_openBlock(), _createElementBlock("li", {
                                key: file.key,
                                class: "admin-file-row"
                              }, [
                                _createElementVNode("div", _hoisted_85, [
                                  _createVNode(_component_MimeIcon, {
                                    "content-type": file.httpMetadata ? file.httpMetadata.contentType : '',
                                    thumbnail: file.customMetadata && file.customMetadata.thumbnail
                  ? `/raw/_$flaredrive$/thumbnails/${file.customMetadata.thumbnail}.png`
                  : null
                                  }, null, 8 /* PROPS */, ["content-type", "thumbnail"])
                                ]),
                                _createElementVNode("div", _hoisted_86, [
                                  _createElementVNode("span", _hoisted_87, _toDisplayString(file.key.split("/").pop()), 1 /* TEXT */),
                                  _createElementVNode("span", _hoisted_88, _toDisplayString(_ctx.formatDate(file.uploaded)) + " · " + _toDisplayString(_ctx.formatSize(file.size)), 1 /* TEXT */)
                                ]),
                                _createElementVNode("div", _hoisted_89, [
                                  _createElementVNode("a", {
                                    href: '/raw/' + file.key.split('/').map(encodeURIComponent).join('/'),
                                    target: "_blank"
                                  }, "预览/下载", 8 /* PROPS */, _hoisted_90),
                                  (_ctx.shortenEnabled)
                                    ? (_openBlock(), _createElementBlock("button", {
                                        key: 0,
                                        onClick: $event => (_ctx.copyShortLink('/raw/' + file.key.split('/').map(encodeURIComponent).join('/')))
                                      }, "复制短链", 8 /* PROPS */, _hoisted_91))
                                    : _createCommentVNode("v-if", true),
                                  _createElementVNode("button", {
                                    onClick: $event => (_ctx.renameItem(file.key))
                                  }, "改名", 8 /* PROPS */, _hoisted_92),
                                  _createElementVNode("button", {
                                    onClick: $event => (_ctx.moveItem(file.key))
                                  }, "移动", 8 /* PROPS */, _hoisted_93),
                                  _createElementVNode("button", {
                                    onClick: $event => (_ctx.deleteItem(file.key)),
                                    class: "admin-danger"
                                  }, "删除", 8 /* PROPS */, _hoisted_94)
                                ])
                              ]))
                            }), 128 /* KEYED_FRAGMENT */))
                          ]))
                        : _createCommentVNode("v-if", true),
                      (!_ctx.filesLoading && !_ctx.files.length && !_ctx.folders.length && !_ctx.filesError)
                        ? (_openBlock(), _createElementBlock("div", _hoisted_95, "没有文件"))
                        : _createCommentVNode("v-if", true),
                      _createElementVNode("div", _hoisted_96, [
                        _hoisted_97,
                        _createElementVNode("input", {
                          type: "file",
                          ref: "uploadInput",
                          multiple: "",
                          onChange: _cache[11] || (_cache[11] = (...args) => (_ctx.onPickFiles && _ctx.onPickFiles(...args))),
                          disabled: _ctx.uploading,
                          style: {"display":"none"}
                        }, null, 40 /* PROPS, HYDRATE_EVENTS */, _hoisted_98),
                        _createElementVNode("div", _hoisted_99, [
                          _createElementVNode("button", {
                            onClick: _cache[12] || (_cache[12] = (...args) => (_ctx.pickFiles && _ctx.pickFiles(...args))),
                            disabled: _ctx.uploading
                          }, "选择文件", 8 /* PROPS */, _hoisted_100),
                          _createElementVNode("button", {
                            onClick: _cache[13] || (_cache[13] = (...args) => (_ctx.startUploadBatch && _ctx.startUploadBatch(...args))),
                            disabled: _ctx.uploading || !_ctx.uploadQueue.length,
                            class: "admin-btn-primary"
                          }, _toDisplayString(_ctx.uploading ? '上传中…' : '开始上传'), 9 /* TEXT, PROPS */, _hoisted_101)
                        ]),
                        (_ctx.uploading)
                          ? (_openBlock(), _createElementBlock("div", _hoisted_102, "正在上传 " + _toDisplayString(_ctx.uploadBatchIndex) + "/" + _toDisplayString(_ctx.uploadBatchCount) + " · " + _toDisplayString(_ctx.totalPercent) + "% · " + _toDisplayString(_ctx.formatSize(_ctx.uploadBatchLoaded)) + "/" + _toDisplayString(_ctx.formatSize(_ctx.uploadBatchTotal)), 1 /* TEXT */))
                          : _createCommentVNode("v-if", true),
                        (_ctx.uploadQueue.length)
                          ? (_openBlock(), _createElementBlock("div", _hoisted_103, [
                              (_openBlock(true), _createElementBlock(_Fragment, null, _renderList(_ctx.uploadQueue, (row) => {
                                return (_openBlock(), _createElementBlock("div", {
                                  key: row.id,
                                  class: "admin-upload-row"
                                }, [
                                  _createElementVNode("div", _hoisted_104, [
                                    _createElementVNode("span", {
                                      class: "admin-upload-name",
                                      title: row.name
                                    }, _toDisplayString(row.name), 9 /* TEXT, PROPS */, _hoisted_105),
                                    _createElementVNode("span", {
                                      class: _normalizeClass('admin-upload-pill admin-upload-pill-' + row.status)
                                    }, _toDisplayString(_ctx.uploadStatusText(row)), 3 /* TEXT, CLASS */)
                                  ]),
                                  _createElementVNode("div", _hoisted_106, [
                                    _createElementVNode("div", {
                                      class: "admin-progress-fill",
                                      style: _normalizeStyle({ width: row.percent + '%' })
                                    }, null, 4 /* STYLE */)
                                  ]),
                                  _createElementVNode("div", _hoisted_107, [
                                    _createElementVNode("span", _hoisted_108, _toDisplayString(_ctx.formatSize(row.loaded)) + " / " + _toDisplayString(_ctx.formatSize(row.size)) + " · " + _toDisplayString(row.percent) + "%", 1 /* TEXT */),
                                    (row.error)
                                      ? (_openBlock(), _createElementBlock("span", _hoisted_109, _toDisplayString(row.error), 1 /* TEXT */))
                                      : _createCommentVNode("v-if", true),
                                    (row.note)
                                      ? (_openBlock(), _createElementBlock("span", _hoisted_110, _toDisplayString(row.note), 1 /* TEXT */))
                                      : _createCommentVNode("v-if", true),
                                    _createElementVNode("span", _hoisted_111, [
                                      (row.status === 'failed' || row.status === 'cleaned')
                                        ? (_openBlock(), _createElementBlock("button", {
                                            key: 0,
                                            onClick: $event => (_ctx.retryRow(row)),
                                            disabled: _ctx.uploading
                                          }, "重试", 8 /* PROPS */, _hoisted_112))
                                        : _createCommentVNode("v-if", true),
                                      (row.status === 'failed' || row.status === 'cleaned')
                                        ? (_openBlock(), _createElementBlock("button", {
                                            key: 1,
                                            onClick: $event => (_ctx.cleanAndRetryRow(row)),
                                            disabled: _ctx.uploading
                                          }, "清理并重试", 8 /* PROPS */, _hoisted_113))
                                        : _createCommentVNode("v-if", true),
                                      (row.status === 'queued' || row.status === 'failed' || row.status === 'cleaned')
                                        ? (_openBlock(), _createElementBlock("button", {
                                            key: 2,
                                            onClick: $event => (_ctx.removeRow(row)),
                                            disabled: _ctx.uploading
                                          }, "移除", 8 /* PROPS */, _hoisted_114))
                                        : _createCommentVNode("v-if", true)
                                    ])
                                  ])
                                ]))
                              }), 128 /* KEYED_FRAGMENT */))
                            ]))
                          : _createCommentVNode("v-if", true),
                        (_ctx.uploadQueue.length)
                          ? (_openBlock(), _createElementBlock("div", _hoisted_115, [
                              _createElementVNode("button", {
                                onClick: _cache[14] || (_cache[14] = (...args) => (_ctx.retryAllFailed && _ctx.retryAllFailed(...args))),
                                disabled: _ctx.uploading || !_ctx.hasFailedRows
                              }, "重试全部失败", 8 /* PROPS */, _hoisted_116),
                              _createElementVNode("button", {
                                onClick: _cache[15] || (_cache[15] = (...args) => (_ctx.clearDoneRows && _ctx.clearDoneRows(...args))),
                                disabled: _ctx.uploading || !_ctx.hasDoneRows
                              }, "清空已完成", 8 /* PROPS */, _hoisted_117),
                              (_ctx.uploadBatchCount)
                                ? (_openBlock(), _createElementBlock("div", _hoisted_118, [
                                    _createElementVNode("span", _hoisted_119, "总进度 " + _toDisplayString(_ctx.formatSize(_ctx.uploadBatchLoaded)) + " / " + _toDisplayString(_ctx.formatSize(_ctx.uploadBatchTotal)) + " · " + _toDisplayString(_ctx.totalPercent) + "%", 1 /* TEXT */),
                                    _createElementVNode("div", _hoisted_120, [
                                      _createElementVNode("div", {
                                        class: "admin-progress-fill",
                                        style: _normalizeStyle({ width: _ctx.totalPercent + '%' })
                                      }, null, 4 /* STYLE */)
                                    ])
                                  ]))
                                : _createCommentVNode("v-if", true)
                            ]))
                          : _createCommentVNode("v-if", true),
                        (_ctx.uploadSummary)
                          ? (_openBlock(), _createElementBlock("div", _hoisted_121, _toDisplayString(_ctx.uploadSummary), 1 /* TEXT */))
                          : _createCommentVNode("v-if", true),
                        (_ctx.uploadError)
                          ? (_openBlock(), _createElementBlock("div", _hoisted_122, _toDisplayString(_ctx.uploadError), 1 /* TEXT */))
                          : _createCommentVNode("v-if", true)
                      ]),
                      _createElementVNode("div", _hoisted_123, [
                        _hoisted_124,
                        _withDirectives(_createElementVNode("input", {
                          "onUpdate:modelValue": _cache[16] || (_cache[16] = $event => ((_ctx.newFolderName) = $event)),
                          placeholder: "文件夹名称"
                        }, null, 512 /* NEED_PATCH */), [
                          [_vModelText, _ctx.newFolderName]
                        ]),
                        _createElementVNode("button", {
                          onClick: _cache[17] || (_cache[17] = (...args) => (_ctx.mkdirItem && _ctx.mkdirItem(...args)))
                        }, "新建")
                      ])
                    ]))
                  : _createCommentVNode("v-if", true),
                _createCommentVNode(" 受保护文件夹页：勾选即自动保存，无两步歧义；增加保护走文件夹选择器，不手输前缀 "),
                (_ctx.tab === 'protection')
                  ? (_openBlock(), _createElementBlock("section", _hoisted_125, [
                      _hoisted_126,
                      _hoisted_127,
                      (_ctx.protCorrupted)
                        ? (_openBlock(), _createElementBlock("div", _hoisted_128, "配置损坏：下方列表以服务端为准。如列表无误，点“用当前列表覆盖修复”即可覆盖损坏的配置；平时勾选或取消勾选一项也会自动覆盖。"))
                        : _createCommentVNode("v-if", true),
                      (_ctx.protCorrupted)
                        ? (_openBlock(), _createElementBlock("div", _hoisted_129, [
                            _createElementVNode("button", {
                              onClick: _cache[18] || (_cache[18] = (...args) => (_ctx.repairProtection && _ctx.repairProtection(...args))),
                              disabled: _ctx.protBusy,
                              class: "admin-btn-primary"
                            }, "用当前列表覆盖修复", 8 /* PROPS */, _hoisted_130)
                          ]))
                        : _createCommentVNode("v-if", true),
                      (_ctx.protError)
                        ? (_openBlock(), _createElementBlock("div", _hoisted_131, _toDisplayString(_ctx.protError), 1 /* TEXT */))
                        : _createCommentVNode("v-if", true),
                      (_ctx.protOk)
                        ? (_openBlock(), _createElementBlock("div", _hoisted_132, _toDisplayString(_ctx.protOk), 1 /* TEXT */))
                        : _createCommentVNode("v-if", true),
                      (_ctx.protBusy)
                        ? (_openBlock(), _createElementBlock("div", _hoisted_133, "保存中…"))
                        : _createCommentVNode("v-if", true),
                      (_ctx.protFoldersLoading)
                        ? (_openBlock(), _createElementBlock("div", _hoisted_134, "正在加载文件夹…"))
                        : (_openBlock(), _createElementBlock("div", _hoisted_135, [
                            _createElementVNode("ul", _hoisted_136, [
                              (_openBlock(true), _createElementBlock(_Fragment, null, _renderList(_ctx.protTreeRows, (row) => {
                                return (_openBlock(), _createElementBlock("li", {
                                  key: row.key
                                }, [
                                  (row.kind === 'folder')
                                    ? (_openBlock(), _createElementBlock(_Fragment, { key: 0 }, [
                                        _createElementVNode("div", {
                                          class: "admin-tree-row",
                                          style: _normalizeStyle({ paddingLeft: (row.depth * 16) + 'px' })
                                        }, [
                                          _createElementVNode("button", {
                                            class: "admin-tree-exp",
                                            disabled: !!_ctx.protTreeLoading[row.prefix],
                                            onClick: $event => (_ctx.toggleTreeNode(row))
                                          }, _toDisplayString(_ctx.protTreeExpanded[row.prefix] ? "▾" : "▸"), 9 /* TEXT, PROPS */, _hoisted_137),
                                          _createElementVNode("label", _hoisted_138, [
                                            (_openBlock(), _createElementBlock("input", {
                                              type: "checkbox",
                                              key: 'tree:' + row.prefix + ':' + _ctx.protSeq,
                                              checked: _ctx.isProtected(row.prefix),
                                              disabled: _ctx.protBusy,
                                              onChange: $event => (_ctx.toggleProtection(row.prefix, $event.target.checked))
                                            }, null, 40 /* PROPS, HYDRATE_EVENTS */, _hoisted_139)),
                                            _createElementVNode("span", _hoisted_140, [
                                              _createVNode(_component_FolderIcon)
                                            ]),
                                            _createElementVNode("span", _hoisted_141, _toDisplayString(_ctx.folderDisplayName(row.prefix)), 1 /* TEXT */),
                                            (_ctx.isProtected(row.prefix))
                                              ? (_openBlock(), _createElementBlock("span", _hoisted_142, "受保护"))
                                              : (_ctx.isCoveredByAncestor(row.prefix))
                                                ? (_openBlock(), _createElementBlock("span", _hoisted_143, "已由父级覆盖"))
                                                : _createCommentVNode("v-if", true),
                                            (_ctx.isProtected(row.prefix))
                                              ? (_openBlock(), _createElementBlock("button", {
                                                  key: 2,
                                                  onClick: $event => (_ctx.shareFolder(row.prefix))
                                                }, "分享", 8 /* PROPS */, _hoisted_144))
                                              : _createCommentVNode("v-if", true)
                                          ])
                                        ], 4 /* STYLE */),
                                        (_ctx.protTreeLoading[row.prefix])
                                          ? (_openBlock(), _createElementBlock("div", {
                                              key: 0,
                                              class: "admin-tree-status",
                                              style: _normalizeStyle({ paddingLeft: (row.depth * 16 + 32) + 'px' })
                                            }, "加载中…", 4 /* STYLE */))
                                          : _createCommentVNode("v-if", true),
                                        (_ctx.protTreeFailed.includes(row.prefix))
                                          ? (_openBlock(), _createElementBlock("div", {
                                              key: 1,
                                              class: "admin-tree-status",
                                              style: _normalizeStyle({ paddingLeft: (row.depth * 16 + 32) + 'px' })
                                            }, "加载失败，点击 ▸ 重试", 4 /* STYLE */))
                                          : _createCommentVNode("v-if", true)
                                      ], 64 /* STABLE_FRAGMENT */))
                                    : (_openBlock(), _createElementBlock("div", {
                                        key: 1,
                                        class: "admin-tree-empty",
                                        style: _normalizeStyle({ paddingLeft: (row.depth * 16 + 32) + 'px' })
                                      }, "空文件夹", 4 /* STYLE */))
                                ]))
                              }), 128 /* KEYED_FRAGMENT */))
                            ]),
                            (!_ctx.protTreeRows.length && !_ctx.protFoldersError)
                              ? (_openBlock(), _createElementBlock("div", _hoisted_145, "暂无文件夹"))
                              : _createCommentVNode("v-if", true),
                            (_ctx.protFoldersError)
                              ? (_openBlock(), _createElementBlock("div", _hoisted_146, _toDisplayString(_ctx.protFoldersError), 1 /* TEXT */))
                              : _createCommentVNode("v-if", true),
                            (_ctx.protOther.length)
                              ? (_openBlock(), _createElementBlock("div", _hoisted_147, [
                                  _hoisted_148,
                                  _hoisted_149,
                                  _createElementVNode("ul", _hoisted_150, [
                                    (_openBlock(true), _createElementBlock(_Fragment, null, _renderList(_ctx.protOther, (p) => {
                                      return (_openBlock(), _createElementBlock("li", { key: p }, [
                                        _createElementVNode("label", _hoisted_151, [
                                          (_openBlock(), _createElementBlock("input", {
                                            type: "checkbox",
                                            key: 'other:' + p + ':' + _ctx.protSeq,
                                            checked: true,
                                            disabled: _ctx.protBusy,
                                            onChange: $event => (_ctx.toggleProtection(p, $event.target.checked))
                                          }, null, 40 /* PROPS, HYDRATE_EVENTS */, _hoisted_152)),
                                          _createElementVNode("span", _hoisted_153, "🔒 " + _toDisplayString(p), 1 /* TEXT */)
                                        ]),
                                        _createElementVNode("button", {
                                          onClick: $event => (_ctx.shareFolder(p))
                                        }, "分享", 8 /* PROPS */, _hoisted_154)
                                      ]))
                                    }), 128 /* KEYED_FRAGMENT */))
                                  ])
                                ]))
                              : _createCommentVNode("v-if", true),
                            _createElementVNode("div", _hoisted_155, [
                              _hoisted_156,
                              _hoisted_157,
                              _createElementVNode("div", _hoisted_158, [
                                _createElementVNode("span", null, "已选文件夹：" + _toDisplayString(_ctx.protPick || "未选择"), 1 /* TEXT */),
                                _createElementVNode("button", {
                                  onClick: _cache[19] || (_cache[19] = $event => (_ctx.openPicker('protection')))
                                }, "选择文件夹"),
                                _createElementVNode("button", {
                                  onClick: _cache[20] || (_cache[20] = $event => (_ctx.addProtection(_ctx.protPick))),
                                  disabled: _ctx.protBusy || !_ctx.protPick,
                                  class: "admin-btn-primary"
                                }, "增加保护", 8 /* PROPS */, _hoisted_159)
                              ])
                            ])
                          ]))
                    ]))
                  : _createCommentVNode("v-if", true),
                _createCommentVNode(" 分享页 "),
                (_ctx.tab === 'shares')
                  ? (_openBlock(), _createElementBlock("section", _hoisted_160, [
                      _hoisted_161,
                      _hoisted_162,
                      (_ctx.shareError)
                        ? (_openBlock(), _createElementBlock("div", _hoisted_163, _toDisplayString(_ctx.shareError), 1 /* TEXT */))
                        : _createCommentVNode("v-if", true),
                      (_ctx.shareOk)
                        ? (_openBlock(), _createElementBlock("div", _hoisted_164, _toDisplayString(_ctx.shareOk), 1 /* TEXT */))
                        : _createCommentVNode("v-if", true),
                      (_ctx.shareWarn)
                        ? (_openBlock(), _createElementBlock("div", _hoisted_165, _toDisplayString(_ctx.shareWarn), 1 /* TEXT */))
                        : _createCommentVNode("v-if", true),
                      _createElementVNode("div", _hoisted_166, [
                        _hoisted_167,
                        _createElementVNode("div", _hoisted_168, [
                          _createElementVNode("span", null, "文件夹：" + _toDisplayString(_ctx.shareForm.prefix || "未选择"), 1 /* TEXT */),
                          _createElementVNode("button", {
                            onClick: _cache[21] || (_cache[21] = $event => (_ctx.openPicker('share')))
                          }, "选择文件夹"),
                          _withDirectives(_createElementVNode("input", {
                            "onUpdate:modelValue": _cache[22] || (_cache[22] = $event => ((_ctx.shareForm.code) = $event)),
                            placeholder: "提取码（留空自动生成，4-8 位字母数字）"
                          }, null, 512 /* NEED_PATCH */), [
                            [_vModelText, _ctx.shareForm.code]
                          ]),
                          _withDirectives(_createElementVNode("select", {
                            "onUpdate:modelValue": _cache[23] || (_cache[23] = $event => ((_ctx.shareForm.expiresIn) = $event))
                          }, _hoisted_172, 512 /* NEED_PATCH */), [
                            [_vModelSelect, _ctx.shareForm.expiresIn]
                          ]),
                          _createElementVNode("button", {
                            onClick: _cache[24] || (_cache[24] = (...args) => (_ctx.createShare && _ctx.createShare(...args))),
                            disabled: _ctx.shareBusy,
                            class: "admin-btn-primary"
                          }, "生成分享", 8 /* PROPS */, _hoisted_173)
                        ])
                      ]),
                      (_ctx.shareResult)
                        ? (_openBlock(), _createElementBlock("div", _hoisted_174, [
                            _hoisted_175,
                            _createElementVNode("div", null, [
                              _hoisted_176,
                              _createElementVNode("code", null, _toDisplayString(_ctx.shareResultLink), 1 /* TEXT */)
                            ]),
                            _createElementVNode("div", null, [
                              _hoisted_177,
                              _createElementVNode("code", null, _toDisplayString(_ctx.shareResult.code), 1 /* TEXT */)
                            ]),
                            _createElementVNode("div", _hoisted_178, [
                              _createElementVNode("button", {
                                onClick: _cache[25] || (_cache[25] = (...args) => (_ctx.copyShareResult && _ctx.copyShareResult(...args))),
                                class: "admin-btn-primary"
                              }, "复制链接与提取码"),
                              _createElementVNode("button", {
                                onClick: _cache[26] || (_cache[26] = (...args) => (_ctx.copyShareCodeLink && _ctx.copyShareCodeLink(...args)))
                              }, "复制带提取码的链接"),
                              _createElementVNode("button", {
                                onClick: _cache[27] || (_cache[27] = (...args) => (_ctx.copyShareCodeShortLink && _ctx.copyShareCodeShortLink(...args)))
                              }, "复制带提取码的短链"),
                              (_ctx.shortenEnabled)
                                ? (_openBlock(), _createElementBlock("button", {
                                    key: 0,
                                    onClick: _cache[28] || (_cache[28] = $event => (_ctx.copyShareShortLink(_ctx.shareResult)))
                                  }, "复制短链"))
                                : _createCommentVNode("v-if", true)
                            ])
                          ]))
                        : _createCommentVNode("v-if", true),
                      (_ctx.shares.length)
                        ? (_openBlock(), _createElementBlock("div", _hoisted_179, [
                            _createElementVNode("label", _hoisted_180, [
                              _hoisted_181,
                              _withDirectives(_createElementVNode("select", {
                                "onUpdate:modelValue": _cache[29] || (_cache[29] = $event => ((_ctx.shareFilterPrefix) = $event)),
                                "aria-label": "按文件夹筛选"
                              }, [
                                _hoisted_182,
                                (_openBlock(true), _createElementBlock(_Fragment, null, _renderList(_ctx.shareFilterPrefixes, (p) => {
                                  return (_openBlock(), _createElementBlock("option", {
                                    key: p,
                                    value: p
                                  }, _toDisplayString(p), 9 /* TEXT, PROPS */, _hoisted_183))
                                }), 128 /* KEYED_FRAGMENT */))
                              ], 512 /* NEED_PATCH */), [
                                [_vModelSelect, _ctx.shareFilterPrefix]
                              ])
                            ]),
                            _createElementVNode("label", _hoisted_184, [
                              _hoisted_185,
                              _withDirectives(_createElementVNode("select", {
                                "onUpdate:modelValue": _cache[30] || (_cache[30] = $event => ((_ctx.shareFilterStatus) = $event)),
                                "aria-label": "按状态筛选"
                              }, _hoisted_191, 512 /* NEED_PATCH */), [
                                [_vModelSelect, _ctx.shareFilterStatus]
                              ])
                            ]),
                            _createElementVNode("span", _hoisted_192, _toDisplayString(_ctx.filteredShares.length) + " / " + _toDisplayString(_ctx.shares.length) + " 条", 1 /* TEXT */),
                            _createElementVNode("button", {
                              class: "share-purge-btn",
                              onClick: _cache[31] || (_cache[31] = (...args) => (_ctx.purgeExpiredShares && _ctx.purgeExpiredShares(...args)))
                            }, "清理已过期")
                          ]))
                        : _createCommentVNode("v-if", true),
                      _createElementVNode("ul", _hoisted_193, [
                        (_openBlock(true), _createElementBlock(_Fragment, null, _renderList(_ctx.filteredShares, (s) => {
                          return (_openBlock(), _createElementBlock("li", {
                            key: s.slug,
                            class: "share-row"
                          }, [
                            _createElementVNode("div", _hoisted_194, [
                              _createElementVNode("span", {
                                class: _normalizeClass(["share-kind-icon", _ctx.shareIsFolder(s) ? 'is-folder' : 'is-file']),
                                "aria-hidden": "true"
                              }, [
                                (_ctx.shareIsFolder(s))
                                  ? (_openBlock(), _createElementBlock("svg", _hoisted_195, _hoisted_197))
                                  : (_openBlock(), _createElementBlock("svg", _hoisted_198, _hoisted_201))
                              ], 2 /* CLASS */),
                              _createElementVNode("div", _hoisted_202, [
                                _createElementVNode("div", {
                                  class: "share-card-title",
                                  title: s.prefix
                                }, _toDisplayString(_ctx.shareTitle(s)), 9 /* TEXT, PROPS */, _hoisted_203),
                                _createElementVNode("div", {
                                  class: "share-card-path",
                                  title: s.prefix
                                }, _toDisplayString(_ctx.shareParent(s)), 9 /* TEXT, PROPS */, _hoisted_204)
                              ]),
                              _createElementVNode("span", {
                                class: _normalizeClass('share-status-pill share-status-' + _ctx.shareStatus(s))
                              }, _toDisplayString(_ctx.shareStatusText(s)), 3 /* TEXT, CLASS */)
                            ]),
                            _createElementVNode("div", _hoisted_205, [
                              _createElementVNode("code", {
                                class: "share-card-link",
                                title: _ctx.shareLinkOf(s)
                              }, _toDisplayString(_ctx.shareLinkOf(s)), 9 /* TEXT, PROPS */, _hoisted_206),
                              _createElementVNode("span", _hoisted_207, _toDisplayString(_ctx.shareExpiryText(s)), 1 /* TEXT */),
                              _hoisted_208,
                              (typeof s.shortlinkCount === 'number')
                                ? (_openBlock(), _createElementBlock("span", _hoisted_209, "短链 " + _toDisplayString(s.shortlinkCount) + " 条", 1 /* TEXT */))
                                : _createCommentVNode("v-if", true)
                            ]),
                            _createElementVNode("div", _hoisted_210, [
                              _createElementVNode("button", {
                                class: "share-btn-primary",
                                onClick: $event => (_ctx.copyShareLink(s))
                              }, "复制链接", 8 /* PROPS */, _hoisted_211),
                              (_ctx.shortenEnabled)
                                ? (_openBlock(), _createElementBlock("button", {
                                    key: 0,
                                    class: "share-btn",
                                    onClick: $event => (_ctx.copyShareShortLink(s))
                                  }, "复制短链", 8 /* PROPS */, _hoisted_212))
                                : _createCommentVNode("v-if", true),
                              _createElementVNode("button", {
                                class: "share-btn share-btn-ghost",
                                "aria-expanded": !!_ctx.shareExpanded[s.slug],
                                onClick: $event => (_ctx.toggleShareDetail(s))
                              }, _toDisplayString(_ctx.shareExpanded[s.slug] ? '收起管理' : '链接管理'), 9 /* TEXT, PROPS */, _hoisted_213),
                              _hoisted_214,
                              _createElementVNode("span", _hoisted_215, [
                                _createElementVNode("button", {
                                  class: "share-btn share-btn-ghost",
                                  "aria-haspopup": "menu",
                                  "aria-expanded": _ctx.shareMenuSlug === s.slug,
                                  onClick: _withModifiers($event => (_ctx.toggleShareMenu(s)), ["stop"])
                                }, "更多", 8 /* PROPS */, _hoisted_216),
                                (_ctx.shareMenuSlug === s.slug)
                                  ? (_openBlock(), _createElementBlock("span", _hoisted_217, [
                                      _createElementVNode("button", {
                                        role: "menuitem",
                                        onClick: $event => {_ctx.shareMenuSlug = null; _ctx.regenerateShare(s)}
                                      }, "重新生成提取码", 8 /* PROPS */, _hoisted_218),
                                      (s.enabled)
                                        ? (_openBlock(), _createElementBlock("button", {
                                            key: 0,
                                            role: "menuitem",
                                            onClick: $event => {_ctx.shareMenuSlug = null; _ctx.setShareEnabled(s, false)}
                                          }, "停用分享", 8 /* PROPS */, _hoisted_219))
                                        : (_openBlock(), _createElementBlock("button", {
                                            key: 1,
                                            role: "menuitem",
                                            onClick: $event => {_ctx.shareMenuSlug = null; _ctx.setShareEnabled(s, true)}
                                          }, "启用分享", 8 /* PROPS */, _hoisted_220)),
                                      _createElementVNode("button", {
                                        role: "menuitem",
                                        class: "share-menu-danger",
                                        onClick: $event => {_ctx.shareMenuSlug = null; _ctx.deleteShare(s)}
                                      }, "撤销分享", 8 /* PROPS */, _hoisted_221)
                                    ]))
                                  : _createCommentVNode("v-if", true)
                              ])
                            ]),
                            (_ctx.shareExpanded[s.slug])
                              ? (_openBlock(), _createElementBlock("div", _hoisted_222, [
                                  _createElementVNode("div", _hoisted_223, [
                                    _hoisted_224,
                                    _createElementVNode("div", null, [
                                      _hoisted_225,
                                      _createElementVNode("code", null, _toDisplayString(_ctx.shareLinkOf(s)), 1 /* TEXT */),
                                      _hoisted_226,
                                      _createElementVNode("button", {
                                        onClick: $event => (_ctx.copyShareLink(s))
                                      }, "复制", 8 /* PROPS */, _hoisted_227)
                                    ]),
                                    _createElementVNode("div", _hoisted_228, [
                                      _hoisted_229,
                                      _createElementVNode("button", {
                                        onClick: $event => (_ctx.regenerateAndCopyCodeLink(s))
                                      }, "重新生成并复制带码链接", 8 /* PROPS */, _hoisted_230)
                                    ])
                                  ]),
                                  (_ctx.shortenEnabled)
                                    ? (_openBlock(), _createElementBlock("div", _hoisted_231, [
                                        _createElementVNode("h4", null, [
                                          _hoisted_232,
                                          (typeof s.shortlinkCount === 'number')
                                            ? (_openBlock(), _createElementBlock("span", _hoisted_233, "（" + _toDisplayString(s.shortlinkCount) + " 条）", 1 /* TEXT */))
                                            : _createCommentVNode("v-if", true)
                                        ]),
                                        (_ctx.shareShortlinksLoading[s.slug])
                                          ? (_openBlock(), _createElementBlock("div", _hoisted_234, "加载中…"))
                                          : (_ctx.shareShortlinksError[s.slug])
                                            ? (_openBlock(), _createElementBlock("div", _hoisted_235, _toDisplayString(_ctx.shareShortlinksError[s.slug]), 1 /* TEXT */))
                                            : (_ctx.shareShortlinksRows(s).length)
                                              ? (_openBlock(), _createElementBlock("ul", _hoisted_236, [
                                                  (_openBlock(true), _createElementBlock(_Fragment, null, _renderList(_ctx.shareShortlinksRows(s), (r) => {
                                                    return (_openBlock(), _createElementBlock("li", {
                                                      key: r.shortCode,
                                                      class: "share-shortlink-row"
                                                    }, [
                                                      _createElementVNode("span", null, [
                                                        _createElementVNode("code", null, _toDisplayString(r.shortLink || r.shortCode), 1 /* TEXT */)
                                                      ]),
                                                      _createElementVNode("span", _hoisted_237, _toDisplayString(_ctx.shareShortlinkTypeText(r)), 1 /* TEXT */),
                                                      _createElementVNode("span", null, _toDisplayString(_ctx.shortlinkTimeText(r)), 1 /* TEXT */),
                                                      (r.shortLink)
                                                        ? (_openBlock(), _createElementBlock("button", {
                                                            key: 0,
                                                            onClick: $event => (_ctx.copyShortlinkRow(r))
                                                          }, "复制短链", 8 /* PROPS */, _hoisted_238))
                                                        : _createCommentVNode("v-if", true),
                                                      _createElementVNode("button", {
                                                        onClick: $event => (_ctx.deleteShortlinkRow(s, r)),
                                                        class: "admin-danger"
                                                      }, "删除短链", 8 /* PROPS */, _hoisted_239)
                                                    ]))
                                                  }), 128 /* KEYED_FRAGMENT */))
                                                ]))
                                              : (_openBlock(), _createElementBlock("div", _hoisted_240, [
                                                  _hoisted_241,
                                                  _createElementVNode("button", {
                                                    onClick: $event => (_ctx.createPlainShortlink(s))
                                                  }, "生成普通短链", 8 /* PROPS */, _hoisted_242)
                                                ]))
                                      ]))
                                    : (_openBlock(), _createElementBlock("div", _hoisted_243, "短链功能已关闭，去“短链”页签开启。"))
                                ]))
                              : _createCommentVNode("v-if", true)
                          ]))
                        }), 128 /* KEYED_FRAGMENT */))
                      ]),
                      (_ctx.shareMenuSlug)
                        ? (_openBlock(), _createElementBlock("div", {
                            key: 5,
                            class: "share-menu-backdrop",
                            onClick: _cache[32] || (_cache[32] = $event => (_ctx.shareMenuSlug = null))
                          }))
                        : _createCommentVNode("v-if", true),
                      (!_ctx.shares.length && !_ctx.shareError)
                        ? (_openBlock(), _createElementBlock("div", _hoisted_244, _hoisted_248))
                        : (_ctx.shares.length && !_ctx.filteredShares.length)
                          ? (_openBlock(), _createElementBlock("div", _hoisted_249, [
                              _hoisted_250,
                              _createElementVNode("button", {
                                onClick: _cache[33] || (_cache[33] = (...args) => (_ctx.clearShareFilters && _ctx.clearShareFilters(...args)))
                              }, "清除筛选")
                            ]))
                          : _createCommentVNode("v-if", true)
                    ]))
                  : _createCommentVNode("v-if", true),
                _createCommentVNode(" 统计排行页 "),
                (_ctx.tab === 'stats')
                  ? (_openBlock(), _createElementBlock("section", _hoisted_251, [
                      _hoisted_252,
                      _hoisted_253,
                      _createElementVNode("div", _hoisted_254, [
                        (_openBlock(true), _createElementBlock(_Fragment, null, _renderList(_ctx.statsRanges, (r) => {
                          return (_openBlock(), _createElementBlock("button", {
                            key: r.id,
                            class: _normalizeClass(["stats-range-btn", { on: _ctx.statsRange === r.id }]),
                            onClick: $event => (_ctx.setStatsRange(r.id))
                          }, _toDisplayString(r.label), 11 /* TEXT, CLASS, PROPS */, _hoisted_255))
                        }), 128 /* KEYED_FRAGMENT */)),
                        _createElementVNode("button", {
                          class: "stats-refresh",
                          disabled: _ctx.statsLoading,
                          onClick: _cache[34] || (_cache[34] = (...args) => (_ctx.loadStats && _ctx.loadStats(...args)))
                        }, _toDisplayString(_ctx.statsLoading ? '刷新中…' : '刷新'), 9 /* TEXT, PROPS */, _hoisted_256)
                      ]),
                      (_ctx.statsError)
                        ? (_openBlock(), _createElementBlock("div", _hoisted_257, [
                            _createTextVNode(_toDisplayString(_ctx.statsError) + " ", 1 /* TEXT */),
                            _createElementVNode("button", {
                              onClick: _cache[35] || (_cache[35] = (...args) => (_ctx.loadStats && _ctx.loadStats(...args)))
                            }, "重试")
                          ]))
                        : (_ctx.statsLoading && !_ctx.stats)
                          ? (_openBlock(), _createElementBlock("div", _hoisted_258, "正在加载…"))
                          : (_ctx.stats)
                            ? (_openBlock(), _createElementBlock("div", _hoisted_259, [
                                _createElementVNode("div", _hoisted_260, [
                                  _createElementVNode("div", _hoisted_261, [
                                    _createElementVNode("div", _hoisted_262, _toDisplayString(_ctx.stats.totals.shares), 1 /* TEXT */),
                                    _hoisted_263
                                  ]),
                                  _createElementVNode("div", _hoisted_264, [
                                    _createElementVNode("div", _hoisted_265, _toDisplayString(_ctx.stats.totals.opens), 1 /* TEXT */),
                                    _hoisted_266
                                  ]),
                                  _createElementVNode("div", _hoisted_267, [
                                    _createElementVNode("div", _hoisted_268, _toDisplayString(_ctx.stats.totals.downloads), 1 /* TEXT */),
                                    _hoisted_269
                                  ]),
                                  _createElementVNode("div", _hoisted_270, [
                                    _createElementVNode("div", _hoisted_271, _toDisplayString(_ctx.statsConversionText), 1 /* TEXT */),
                                    _hoisted_272
                                  ])
                                ]),
                                (_ctx.stats.rows.length)
                                  ? (_openBlock(), _createElementBlock("div", _hoisted_273, [
                                      _createElementVNode("table", _hoisted_274, [
                                        _createElementVNode("thead", null, [
                                          _createElementVNode("tr", null, [
                                            _hoisted_275,
                                            _hoisted_276,
                                            _hoisted_277,
                                            _createElementVNode("th", _hoisted_278, [
                                              _createElementVNode("button", {
                                                class: _normalizeClass(["stats-sort", { on: _ctx.statsSort === 'shares' }]),
                                                onClick: _cache[36] || (_cache[36] = $event => (_ctx.setStatsSort('shares')))
                                              }, "分享次数" + _toDisplayString(_ctx.statsSort === 'shares' ? ' ↓' : ''), 3 /* TEXT, CLASS */)
                                            ]),
                                            _createElementVNode("th", _hoisted_279, [
                                              _createElementVNode("button", {
                                                class: _normalizeClass(["stats-sort", { on: _ctx.statsSort === 'opens' }]),
                                                onClick: _cache[37] || (_cache[37] = $event => (_ctx.setStatsSort('opens')))
                                              }, "打开次数" + _toDisplayString(_ctx.statsSort === 'opens' ? ' ↓' : ''), 3 /* TEXT, CLASS */)
                                            ]),
                                            _createElementVNode("th", _hoisted_280, [
                                              _createElementVNode("button", {
                                                class: _normalizeClass(["stats-sort", { on: _ctx.statsSort === 'downloads' }]),
                                                onClick: _cache[38] || (_cache[38] = $event => (_ctx.setStatsSort('downloads')))
                                              }, "下载次数" + _toDisplayString(_ctx.statsSort === 'downloads' ? ' ↓' : ''), 3 /* TEXT, CLASS */)
                                            ]),
                                            _createElementVNode("th", _hoisted_281, [
                                              _createElementVNode("button", {
                                                class: _normalizeClass(["stats-sort", { on: _ctx.statsSort === 'conversion' }]),
                                                onClick: _cache[39] || (_cache[39] = $event => (_ctx.setStatsSort('conversion')))
                                              }, "转化率" + _toDisplayString(_ctx.statsSort === 'conversion' ? ' ↓' : ''), 3 /* TEXT, CLASS */)
                                            ])
                                          ])
                                        ]),
                                        _createElementVNode("tbody", null, [
                                          (_openBlock(true), _createElementBlock(_Fragment, null, _renderList(_ctx.stats.rows, (r, i) => {
                                            return (_openBlock(), _createElementBlock("tr", {
                                              key: r.code
                                            }, [
                                              _createElementVNode("td", _hoisted_282, [
                                                _createElementVNode("span", {
                                                  class: _normalizeClass(["stats-rank-badge", 'stats-rank-' + (i + 1)])
                                                }, _toDisplayString(i + 1), 3 /* TEXT, CLASS */)
                                              ]),
                                              _createElementVNode("td", _hoisted_283, [
                                                _createElementVNode("span", _hoisted_284, _toDisplayString(r.kind === 'folder' ? '文件夹' : '文件'), 1 /* TEXT */),
                                                _createElementVNode("span", {
                                                  class: "stats-file-name",
                                                  title: r.key || ''
                                                }, _toDisplayString(r.name || '（已删除）'), 9 /* TEXT, PROPS */, _hoisted_285),
                                                (r.key && r.key !== r.name)
                                                  ? (_openBlock(), _createElementBlock("span", _hoisted_286, _toDisplayString(r.key), 1 /* TEXT */))
                                                  : _createCommentVNode("v-if", true)
                                              ]),
                                              _createElementVNode("td", null, [
                                                _createElementVNode("code", null, _toDisplayString(r.code), 1 /* TEXT */)
                                              ]),
                                              _createElementVNode("td", _hoisted_287, _toDisplayString(r.shares), 1 /* TEXT */),
                                              _createElementVNode("td", _hoisted_288, _toDisplayString(r.opens), 1 /* TEXT */),
                                              _createElementVNode("td", _hoisted_289, _toDisplayString(r.downloads), 1 /* TEXT */),
                                              _createElementVNode("td", _hoisted_290, [
                                                (r.conversion === null)
                                                  ? (_openBlock(), _createElementBlock("span", _hoisted_291, "—"))
                                                  : (_openBlock(), _createElementBlock("span", _hoisted_292, [
                                                      _createElementVNode("span", _hoisted_293, [
                                                        _createElementVNode("span", {
                                                          class: "stats-conv-fill",
                                                          style: _normalizeStyle({ width: Math.min(100, r.conversion * 100) + '%' })
                                                        }, null, 4 /* STYLE */)
                                                      ]),
                                                      _createTextVNode(_toDisplayString(Math.round(r.conversion * 100)) + "%", 1 /* TEXT */)
                                                    ]))
                                              ])
                                            ]))
                                          }), 128 /* KEYED_FRAGMENT */))
                                        ])
                                      ])
                                    ]))
                                  : (_openBlock(), _createElementBlock("div", _hoisted_294, _hoisted_298))
                              ]))
                            : _createCommentVNode("v-if", true)
                    ]))
                  : _createCommentVNode("v-if", true),
                _createCommentVNode(" WebDAV 页 "),
                (_ctx.tab === 'dav')
                  ? (_openBlock(), _createElementBlock("section", _hoisted_299, [
                      _hoisted_300,
                      (_ctx.davError)
                        ? (_openBlock(), _createElementBlock("div", _hoisted_301, _toDisplayString(_ctx.davError), 1 /* TEXT */))
                        : _createCommentVNode("v-if", true),
                      (_ctx.davOk)
                        ? (_openBlock(), _createElementBlock("div", _hoisted_302, _toDisplayString(_ctx.davOk), 1 /* TEXT */))
                        : _createCommentVNode("v-if", true),
                      _createElementVNode("div", _hoisted_303, [
                        _createElementVNode("label", _hoisted_304, [
                          _hoisted_305,
                          _createElementVNode("span", _hoisted_306, [
                            _withDirectives(_createElementVNode("input", {
                              type: "checkbox",
                              "onUpdate:modelValue": _cache[40] || (_cache[40] = $event => ((_ctx.davEnabled) = $event)),
                              onChange: _cache[41] || (_cache[41] = (...args) => (_ctx.saveDav && _ctx.saveDav(...args))),
                              disabled: _ctx.davSwitchBusy || _ctx.davEnabled === null
                            }, null, 40 /* PROPS, HYDRATE_EVENTS */, _hoisted_307), [
                              [_vModelCheckbox, _ctx.davEnabled]
                            ]),
                            _hoisted_308
                          ]),
                          _createElementVNode("span", _hoisted_309, _toDisplayString(_ctx.davSwitchBusy ? '保存中…' : (_ctx.davEnabled ? '已开启' : '已关闭')), 1 /* TEXT */)
                        ])
                      ]),
                      (_ctx.davEnabled === false)
                        ? (_openBlock(), _createElementBlock("div", _hoisted_310, "WebDAV 功能已关闭：DAV 接口会拒绝全部请求，客户端将无法连接。重新打开上方开关即可恢复。"))
                        : _createCommentVNode("v-if", true),
                      (_ctx.davEnabled)
                        ? (_openBlock(), _createElementBlock("div", _hoisted_311, [
                            _createElementVNode("div", _hoisted_312, [
                              _createElementVNode("div", null, [
                                _hoisted_313,
                                _createElementVNode("code", null, _toDisplayString(_ctx.davAddr), 1 /* TEXT */),
                                _createElementVNode("button", {
                                  onClick: _cache[42] || (_cache[42] = (...args) => (_ctx.copyDavAddr && _ctx.copyDavAddr(...args)))
                                }, "复制")
                              ]),
                              (_ctx.davCopyOk)
                                ? (_openBlock(), _createElementBlock("div", _hoisted_314, _toDisplayString(_ctx.davCopyOk), 1 /* TEXT */))
                                : _createCommentVNode("v-if", true)
                            ]),
                            _createElementVNode("div", _hoisted_315, [
                              _hoisted_316,
                              _hoisted_317,
                              _hoisted_318,
                              _hoisted_319,
                              _createElementVNode("pre", null, "[pan]\ntype = webdav\nurl = " + _toDisplayString(_ctx.davAddr) + "\nvendor = other\nuser = <你的账号>\npass = <你的密码>", 1 /* TEXT */),
                              _hoisted_320
                            ])
                          ]))
                        : _createCommentVNode("v-if", true)
                    ]))
                  : _createCommentVNode("v-if", true),
                _createCommentVNode(" 短链页 "),
                (_ctx.tab === 'shorten')
                  ? (_openBlock(), _createElementBlock("section", _hoisted_321, [
                      _hoisted_322,
                      _hoisted_323,
                      _createElementVNode("div", _hoisted_324, [
                        _createElementVNode("label", _hoisted_325, [
                          _hoisted_326,
                          _createElementVNode("span", _hoisted_327, [
                            _withDirectives(_createElementVNode("input", {
                              type: "checkbox",
                              "onUpdate:modelValue": _cache[43] || (_cache[43] = $event => ((_ctx.shortenEnabled) = $event)),
                              onChange: _cache[44] || (_cache[44] = (...args) => (_ctx.saveShortenEnabled && _ctx.saveShortenEnabled(...args))),
                              disabled: _ctx.shortenSwitchBusy
                            }, null, 40 /* PROPS, HYDRATE_EVENTS */, _hoisted_328), [
                              [_vModelCheckbox, _ctx.shortenEnabled]
                            ]),
                            _hoisted_329
                          ]),
                          _createElementVNode("span", _hoisted_330, _toDisplayString(_ctx.shortenSwitchBusy ? '保存中…' : (_ctx.shortenEnabled ? '已开启' : '已关闭')), 1 /* TEXT */)
                        ])
                      ]),
                      (!_ctx.shortenEnabled)
                        ? (_openBlock(), _createElementBlock("div", _hoisted_331, "短链功能已关闭：前台与本后台不再显示任何短链入口，短链接口也会拒绝请求。重新勾选上方开关即可恢复。"))
                        : _createCommentVNode("v-if", true),
                      (_ctx.shortenEnabled)
                        ? (_openBlock(), _createElementBlock("div", _hoisted_332, [
                            (_ctx.shortenCorrupted)
                              ? (_openBlock(), _createElementBlock("div", _hoisted_333, "后台配置损坏：已存的值不合法，已按未配置处理，请重新保存正确的地址和 Token。"))
                              : _createCommentVNode("v-if", true),
                            (_ctx.shortenError)
                              ? (_openBlock(), _createElementBlock("div", _hoisted_334, _toDisplayString(_ctx.shortenError), 1 /* TEXT */))
                              : _createCommentVNode("v-if", true),
                            (_ctx.shortenOk)
                              ? (_openBlock(), _createElementBlock("div", _hoisted_335, _toDisplayString(_ctx.shortenOk), 1 /* TEXT */))
                              : _createCommentVNode("v-if", true),
                            _createElementVNode("div", _hoisted_336, [
                              _createElementVNode("span", null, "当前生效来源：" + _toDisplayString(_ctx.shortenSourceText), 1 /* TEXT */)
                            ]),
                            _createElementVNode("div", _hoisted_337, [
                              _hoisted_338,
                              _withDirectives(_createElementVNode("input", {
                                "onUpdate:modelValue": _cache[45] || (_cache[45] = $event => ((_ctx.shortenBaseUrl) = $event)),
                                placeholder: "https://your-shortlink-service.example"
                              }, null, 512 /* NEED_PATCH */), [
                                [_vModelText, _ctx.shortenBaseUrl]
                              ])
                            ]),
                            _createElementVNode("div", _hoisted_339, [
                              _hoisted_340,
                              _withDirectives(_createElementVNode("input", {
                                "onUpdate:modelValue": _cache[46] || (_cache[46] = $event => ((_ctx.shortenToken) = $event)),
                                type: "password",
                                placeholder: _ctx.shortenHasToken ? '已配置，留空不改' : '未配置，必填'
                              }, null, 8 /* PROPS */, _hoisted_341), [
                                [_vModelText, _ctx.shortenToken]
                              ])
                            ]),
                            _createElementVNode("div", _hoisted_342, [
                              _createElementVNode("button", {
                                onClick: _cache[47] || (_cache[47] = (...args) => (_ctx.saveShorten && _ctx.saveShorten(...args))),
                                class: "admin-btn-primary"
                              }, "保存")
                            ])
                          ]))
                        : _createCommentVNode("v-if", true)
                    ]))
                  : _createCommentVNode("v-if", true),
                _createCommentVNode(" 账号页 "),
                (_ctx.tab === 'accounts')
                  ? (_openBlock(), _createElementBlock("section", _hoisted_343, [
                      _hoisted_344,
                      _hoisted_345,
                      (_ctx.acctError)
                        ? (_openBlock(), _createElementBlock("div", _hoisted_346, _toDisplayString(_ctx.acctError), 1 /* TEXT */))
                        : _createCommentVNode("v-if", true),
                      (_ctx.acctOk)
                        ? (_openBlock(), _createElementBlock("div", _hoisted_347, _toDisplayString(_ctx.acctOk), 1 /* TEXT */))
                        : _createCommentVNode("v-if", true),
                      _createElementVNode("div", _hoisted_348, [
                        _hoisted_349,
                        _createElementVNode("p", null, "当前登录：" + _toDisplayString(_ctx.user || "—") + "。已在账号库里的账号直接改库；部署口令账号首次设置时，会在库里为该账号建 admin 行，此后登录口令以库里为准、原部署口令对该账号不再生效。当前登录会话不受影响。", 1 /* TEXT */),
                        _createElementVNode("div", _hoisted_350, [
                          _withDirectives(_createElementVNode("input", {
                            "onUpdate:modelValue": _cache[48] || (_cache[48] = $event => ((_ctx.myNewPass) = $event)),
                            type: "password",
                            placeholder: "新密码"
                          }, null, 512 /* NEED_PATCH */), [
                            [_vModelText, _ctx.myNewPass]
                          ]),
                          _withDirectives(_createElementVNode("input", {
                            "onUpdate:modelValue": _cache[49] || (_cache[49] = $event => ((_ctx.myNewPass2) = $event)),
                            type: "password",
                            placeholder: "确认新密码"
                          }, null, 512 /* NEED_PATCH */), [
                            [_vModelText, _ctx.myNewPass2]
                          ]),
                          _createElementVNode("button", {
                            onClick: _cache[50] || (_cache[50] = (...args) => (_ctx.changeMyPassword && _ctx.changeMyPassword(...args))),
                            class: "admin-btn-primary"
                          }, "保存新密码")
                        ])
                      ]),
                      _createElementVNode("ul", _hoisted_351, [
                        (_openBlock(true), _createElementBlock(_Fragment, null, _renderList(_ctx.users, (u) => {
                          return (_openBlock(), _createElementBlock("li", {
                            key: u.user,
                            class: "admin-user-row"
                          }, [
                            _createElementVNode("strong", null, _toDisplayString(u.user), 1 /* TEXT */),
                            _createElementVNode("label", null, [
                              _hoisted_352,
                              _withDirectives(_createElementVNode("select", {
                                "onUpdate:modelValue": $event => ((u.role) = $event)
                              }, _hoisted_356, 8 /* PROPS */, _hoisted_353), [
                                [_vModelSelect, u.role]
                              ])
                            ]),
                            _createElementVNode("label", null, [
                              _withDirectives(_createElementVNode("input", {
                                type: "checkbox",
                                "onUpdate:modelValue": $event => ((u.enabled) = $event)
                              }, null, 8 /* PROPS */, _hoisted_357), [
                                [_vModelCheckbox, u.enabled]
                              ]),
                              _hoisted_358
                            ]),
                            _createElementVNode("label", null, [
                              _withDirectives(_createElementVNode("input", {
                                type: "checkbox",
                                "onUpdate:modelValue": $event => ((u.davEnabled) = $event)
                              }, null, 8 /* PROPS */, _hoisted_359), [
                                [_vModelCheckbox, u.davEnabled]
                              ]),
                              _hoisted_360
                            ]),
                            _withDirectives(_createElementVNode("input", {
                              "onUpdate:modelValue": $event => ((u._newPass) = $event),
                              type: "password",
                              placeholder: "新密码（留空不改）"
                            }, null, 8 /* PROPS */, _hoisted_361), [
                              [_vModelText, u._newPass]
                            ]),
                            _createElementVNode("button", {
                              onClick: $event => (_ctx.saveUser(u))
                            }, "保存", 8 /* PROPS */, _hoisted_362),
                            _createElementVNode("button", {
                              onClick: $event => (_ctx.deleteUser(u.user)),
                              class: "admin-danger"
                            }, "删除", 8 /* PROPS */, _hoisted_363)
                          ]))
                        }), 128 /* KEYED_FRAGMENT */))
                      ]),
                      _createElementVNode("div", _hoisted_364, [
                        _hoisted_365,
                        _createElementVNode("div", _hoisted_366, [
                          _withDirectives(_createElementVNode("input", {
                            "onUpdate:modelValue": _cache[51] || (_cache[51] = $event => ((_ctx.newAcct.user) = $event)),
                            placeholder: "账号"
                          }, null, 512 /* NEED_PATCH */), [
                            [_vModelText, _ctx.newAcct.user]
                          ]),
                          _withDirectives(_createElementVNode("input", {
                            "onUpdate:modelValue": _cache[52] || (_cache[52] = $event => ((_ctx.newAcct.password) = $event)),
                            type: "password",
                            placeholder: "密码"
                          }, null, 512 /* NEED_PATCH */), [
                            [_vModelText, _ctx.newAcct.password]
                          ]),
                          _withDirectives(_createElementVNode("select", {
                            "onUpdate:modelValue": _cache[53] || (_cache[53] = $event => ((_ctx.newAcct.role) = $event))
                          }, _hoisted_369, 512 /* NEED_PATCH */), [
                            [_vModelSelect, _ctx.newAcct.role]
                          ]),
                          _createElementVNode("label", null, [
                            _withDirectives(_createElementVNode("input", {
                              type: "checkbox",
                              "onUpdate:modelValue": _cache[54] || (_cache[54] = $event => ((_ctx.newAcct.davEnabled) = $event))
                            }, null, 512 /* NEED_PATCH */), [
                              [_vModelCheckbox, _ctx.newAcct.davEnabled]
                            ]),
                            _hoisted_370
                          ]),
                          _createElementVNode("button", {
                            onClick: _cache[55] || (_cache[55] = (...args) => (_ctx.createUser && _ctx.createUser(...args))),
                            class: "admin-btn-primary"
                          }, "新建")
                        ])
                      ])
                    ]))
                  : _createCommentVNode("v-if", true),
                _createCommentVNode(" 权限页 "),
                (_ctx.tab === 'permissions')
                  ? (_openBlock(), _createElementBlock("section", _hoisted_371, [
                      _hoisted_372,
                      _hoisted_373,
                      (_ctx.permError)
                        ? (_openBlock(), _createElementBlock("div", _hoisted_374, _toDisplayString(_ctx.permError), 1 /* TEXT */))
                        : _createCommentVNode("v-if", true),
                      (_ctx.permOk)
                        ? (_openBlock(), _createElementBlock("div", _hoisted_375, _toDisplayString(_ctx.permOk), 1 /* TEXT */))
                        : _createCommentVNode("v-if", true),
                      _createElementVNode("ul", _hoisted_376, [
                        (_openBlock(true), _createElementBlock(_Fragment, null, _renderList(_ctx.rules, (r) => {
                          return (_openBlock(), _createElementBlock("li", {
                            key: r.user + '|' + r.prefix
                          }, [
                            _createElementVNode("span", null, _toDisplayString(r.user) + " — " + _toDisplayString(r.prefix) + " — " + _toDisplayString(r.access), 1 /* TEXT */),
                            _createElementVNode("button", {
                              onClick: $event => (_ctx.deleteRule(r)),
                              class: "admin-danger"
                            }, "删除", 8 /* PROPS */, _hoisted_377)
                          ]))
                        }), 128 /* KEYED_FRAGMENT */))
                      ]),
                      (!_ctx.rules.length && !_ctx.permError)
                        ? (_openBlock(), _createElementBlock("div", _hoisted_378, "暂无权限规则"))
                        : _createCommentVNode("v-if", true),
                      _createElementVNode("div", _hoisted_379, [
                        _hoisted_380,
                        _createElementVNode("div", _hoisted_381, [
                          _withDirectives(_createElementVNode("select", {
                            "onUpdate:modelValue": _cache[56] || (_cache[56] = $event => ((_ctx.newRule.user) = $event))
                          }, [
                            _hoisted_382,
                            (_openBlock(true), _createElementBlock(_Fragment, null, _renderList(_ctx.permUserOptions, (u) => {
                              return (_openBlock(), _createElementBlock("option", {
                                key: u,
                                value: u
                              }, _toDisplayString(u), 9 /* TEXT, PROPS */, _hoisted_383))
                            }), 128 /* KEYED_FRAGMENT */))
                          ], 512 /* NEED_PATCH */), [
                            [_vModelSelect, _ctx.newRule.user]
                          ]),
                          _createElementVNode("span", null, "文件夹：" + _toDisplayString(_ctx.newRule.prefix || "未选择"), 1 /* TEXT */),
                          _createElementVNode("button", {
                            onClick: _cache[57] || (_cache[57] = $event => (_ctx.openPicker('rule')))
                          }, "选择文件夹"),
                          _withDirectives(_createElementVNode("select", {
                            "onUpdate:modelValue": _cache[58] || (_cache[58] = $event => ((_ctx.newRule.access) = $event))
                          }, _hoisted_387, 512 /* NEED_PATCH */), [
                            [_vModelSelect, _ctx.newRule.access]
                          ]),
                          _createElementVNode("button", {
                            onClick: _cache[59] || (_cache[59] = (...args) => (_ctx.createRule && _ctx.createRule(...args))),
                            class: "admin-btn-primary"
                          }, "新增")
                        ])
                      ])
                    ]))
                  : _createCommentVNode("v-if", true),
                (_ctx.tab === 'skin')
                  ? (_openBlock(), _createElementBlock("section", _hoisted_388, [
                      _hoisted_389,
                      _hoisted_390,
                      (_ctx.skinError)
                        ? (_openBlock(), _createElementBlock("div", _hoisted_391, _toDisplayString(_ctx.skinError), 1 /* TEXT */))
                        : _createCommentVNode("v-if", true),
                      (_ctx.skinOk)
                        ? (_openBlock(), _createElementBlock("div", _hoisted_392, _toDisplayString(_ctx.skinOk), 1 /* TEXT */))
                        : _createCommentVNode("v-if", true),
                      _createElementVNode("div", _hoisted_393, [
                        _createElementVNode("div", {
                          class: _normalizeClass(["admin-skin-card", { on: _ctx.skinLocal === 'original' }])
                        }, [
                          _hoisted_394,
                          _hoisted_395,
                          (_ctx.skinLocal === 'original')
                            ? (_openBlock(), _createElementBlock("span", _hoisted_396, "当前"))
                            : (_openBlock(), _createElementBlock("button", {
                                key: 1,
                                disabled: _ctx.skinSaving,
                                onClick: _cache[60] || (_cache[60] = $event => (_ctx.saveSkin('original'))),
                                class: "admin-btn-primary"
                              }, "设为当前", 8 /* PROPS */, _hoisted_397))
                        ], 2 /* CLASS */),
                        _createElementVNode("div", {
                          class: _normalizeClass(["admin-skin-card", { on: _ctx.skinLocal === 'starship' }])
                        }, [
                          _hoisted_398,
                          _hoisted_399,
                          (_ctx.skinLocal === 'starship')
                            ? (_openBlock(), _createElementBlock("span", _hoisted_400, "当前"))
                            : (_openBlock(), _createElementBlock("button", {
                                key: 1,
                                disabled: _ctx.skinSaving,
                                onClick: _cache[61] || (_cache[61] = $event => (_ctx.saveSkin('starship'))),
                                class: "admin-btn-primary"
                              }, "设为当前", 8 /* PROPS */, _hoisted_401))
                        ], 2 /* CLASS */)
                      ])
                    ]))
                  : _createCommentVNode("v-if", true),
                (_ctx.tab === 'limits')
                  ? (_openBlock(), _createElementBlock("section", _hoisted_402, [
                      _hoisted_403,
                      _hoisted_404,
                      (_ctx.limitError)
                        ? (_openBlock(), _createElementBlock("div", _hoisted_405, _toDisplayString(_ctx.limitError), 1 /* TEXT */))
                        : _createCommentVNode("v-if", true),
                      (_ctx.limitOk)
                        ? (_openBlock(), _createElementBlock("div", _hoisted_406, _toDisplayString(_ctx.limitOk), 1 /* TEXT */))
                        : _createCommentVNode("v-if", true),
                      _createElementVNode("div", _hoisted_407, [
                        _createElementVNode("div", _hoisted_408, [
                          _hoisted_409,
                          _createElementVNode("div", _hoisted_410, [
                            _withDirectives(_createElementVNode("input", {
                              "onUpdate:modelValue": _cache[62] || (_cache[62] = $event => ((_ctx.limitMaxFile) = $event)),
                              type: "number",
                              min: "1"
                            }, null, 512 /* NEED_PATCH */), [
                              [
                                _vModelText,
                                _ctx.limitMaxFile,
                                void 0,
                                { number: true }
                              ]
                            ]),
                            _hoisted_411
                          ]),
                          _hoisted_412
                        ]),
                        _createElementVNode("div", _hoisted_413, [
                          _hoisted_414,
                          _createElementVNode("div", _hoisted_415, [
                            _withDirectives(_createElementVNode("input", {
                              "onUpdate:modelValue": _cache[63] || (_cache[63] = $event => ((_ctx.limitDaily) = $event)),
                              type: "number",
                              min: "1"
                            }, null, 512 /* NEED_PATCH */), [
                              [
                                _vModelText,
                                _ctx.limitDaily,
                                void 0,
                                { number: true }
                              ]
                            ]),
                            _hoisted_416
                          ]),
                          _hoisted_417
                        ]),
                        _createElementVNode("div", _hoisted_418, [
                          _hoisted_419,
                          _createElementVNode("div", _hoisted_420, [
                            _withDirectives(_createElementVNode("input", {
                              "onUpdate:modelValue": _cache[64] || (_cache[64] = $event => ((_ctx.limitTotal) = $event)),
                              type: "number",
                              min: "0"
                            }, null, 512 /* NEED_PATCH */), [
                              [
                                _vModelText,
                                _ctx.limitTotal,
                                void 0,
                                { number: true }
                              ]
                            ]),
                            _hoisted_421
                          ]),
                          _hoisted_422
                        ]),
                        _createElementVNode("div", _hoisted_423, [
                          _hoisted_424,
                          _createElementVNode("div", _hoisted_425, [
                            _withDirectives(_createElementVNode("input", {
                              "onUpdate:modelValue": _cache[65] || (_cache[65] = $event => ((_ctx.limitExpiry) = $event)),
                              type: "number",
                              min: "0"
                            }, null, 512 /* NEED_PATCH */), [
                              [
                                _vModelText,
                                _ctx.limitExpiry,
                                void 0,
                                { number: true }
                              ]
                            ]),
                            _hoisted_426
                          ]),
                          _hoisted_427
                        ])
                      ]),
                      _createElementVNode("div", _hoisted_428, [
                        _createElementVNode("button", {
                          onClick: _cache[66] || (_cache[66] = (...args) => (_ctx.saveLimits && _ctx.saveLimits(...args))),
                          class: "admin-btn-primary"
                        }, "保存")
                      ])
                    ]))
                  : _createCommentVNode("v-if", true),
                _createCommentVNode(" 挂载页 "),
                (_ctx.tab === 'mounts')
                  ? (_openBlock(), _createElementBlock("section", _hoisted_429, [
                      _hoisted_430,
                      _hoisted_431,
                      (_ctx.mountError)
                        ? (_openBlock(), _createElementBlock("div", _hoisted_432, _toDisplayString(_ctx.mountError), 1 /* TEXT */))
                        : _createCommentVNode("v-if", true),
                      (_ctx.mountOk)
                        ? (_openBlock(), _createElementBlock("div", _hoisted_433, _toDisplayString(_ctx.mountOk), 1 /* TEXT */))
                        : _createCommentVNode("v-if", true),
                      _createElementVNode("div", _hoisted_434, [
                        _hoisted_435,
                        _hoisted_436,
                        _createElementVNode("div", _hoisted_437, [
                          _hoisted_438,
                          _withDirectives(_createElementVNode("input", {
                            type: "checkbox",
                            "onUpdate:modelValue": _cache[67] || (_cache[67] = $event => ((_ctx.mountGoogle.enabled) = $event))
                          }, null, 512 /* NEED_PATCH */), [
                            [_vModelCheckbox, _ctx.mountGoogle.enabled]
                          ]),
                          _hoisted_439
                        ]),
                        _createElementVNode("div", _hoisted_440, [
                          _hoisted_441,
                          _withDirectives(_createElementVNode("input", {
                            "onUpdate:modelValue": _cache[68] || (_cache[68] = $event => ((_ctx.mountGoogle.clientId) = $event)),
                            placeholder: "xxx.apps.googleusercontent.com"
                          }, null, 512 /* NEED_PATCH */), [
                            [_vModelText, _ctx.mountGoogle.clientId]
                          ])
                        ]),
                        _createElementVNode("div", _hoisted_442, [
                          _hoisted_443,
                          _withDirectives(_createElementVNode("input", {
                            "onUpdate:modelValue": _cache[69] || (_cache[69] = $event => ((_ctx.mountGoogle.clientSecret) = $event)),
                            type: "password",
                            placeholder: "留空表示不改"
                          }, null, 512 /* NEED_PATCH */), [
                            [_vModelText, _ctx.mountGoogle.clientSecret]
                          ]),
                          (_ctx.mountGoogle.hasSecret)
                            ? (_openBlock(), _createElementBlock("span", _hoisted_444, "已配置"))
                            : _createCommentVNode("v-if", true)
                        ]),
                        _createElementVNode("div", _hoisted_445, [
                          _hoisted_446,
                          _withDirectives(_createElementVNode("input", {
                            "onUpdate:modelValue": _cache[70] || (_cache[70] = $event => ((_ctx.mountGoogle.redirectUri) = $event)),
                            placeholder: "https://pan.nesive.com/"
                          }, null, 512 /* NEED_PATCH */), [
                            [_vModelText, _ctx.mountGoogle.redirectUri]
                          ])
                        ]),
                        _createElementVNode("div", _hoisted_447, [
                          _hoisted_448,
                          _createElementVNode("span", _hoisted_449, _toDisplayString(_ctx.mountGoogle.scopes.length ? _ctx.mountGoogle.scopes.join(', ') : 'https://www.googleapis.com/auth/drive.readonly（默认只读）'), 1 /* TEXT */)
                        ]),
                        _createElementVNode("div", _hoisted_450, [
                          _createElementVNode("button", {
                            onClick: _cache[71] || (_cache[71] = $event => (_ctx.saveMount('google-drive'))),
                            class: "admin-btn-primary",
                            disabled: _ctx.mountSaving
                          }, _toDisplayString(_ctx.mountSaving ? '保存中…' : '保存'), 9 /* TEXT, PROPS */, _hoisted_451)
                        ])
                      ]),
                      _hoisted_452
                    ]))
                  : _createCommentVNode("v-if", true)
              ])
            ])
          ])
        ], 2112 /* STABLE_FRAGMENT, DEV_ROOT_FRAGMENT */)),
    _createCommentVNode(" 操作反馈悬浮提示：必须是 .admin-page 的直接子元素。\n         不能放在 .admin-console 里——它带 backdrop-filter，会让\n         position:fixed 相对它定位、随页面滚动（2026-11-17 实测）。\n         放这里才能真正固定在视口顶部，文件列表再长也看得见。 "),
    (_ctx.view === 'console' && (_ctx.actionError || _ctx.actionOk))
      ? (_openBlock(), _createElementBlock("div", {
          key: 2,
          class: _normalizeClass(["admin-toast", _ctx.actionError ? 'admin-toast-error' : 'admin-toast-ok']),
          role: "alert"
        }, [
          _createElementVNode("span", null, _toDisplayString(_ctx.actionError || _ctx.actionOk), 1 /* TEXT */),
          _createElementVNode("button", {
            class: "admin-toast-close",
            onClick: _cache[72] || (_cache[72] = $event => {_ctx.actionError = ''; _ctx.actionOk = ''}),
            "aria-label": "关闭"
          }, "×")
        ], 2 /* CLASS */))
      : _createCommentVNode("v-if", true),
    _createCommentVNode(" 文件夹选择器：受保护增加、分享、规则、移动四处共用，单选，确认才写回 "),
    (_ctx.pickerOpen)
      ? (_openBlock(), _createElementBlock("div", {
          key: 3,
          class: "admin-picker-backdrop",
          onClick: _cache[77] || (_cache[77] = _withModifiers((...args) => (_ctx.closePicker && _ctx.closePicker(...args)), ["self"]))
        }, [
          _createElementVNode("div", _hoisted_454, [
            _hoisted_455,
            (_ctx.pickerTarget === 'move')
              ? (_openBlock(), _createElementBlock("p", _hoisted_456, "选择移动目标文件夹，或选根目录。"))
              : _createCommentVNode("v-if", true),
            (_ctx.pickerRootLoading)
              ? (_openBlock(), _createElementBlock("div", _hoisted_457, "正在加载文件夹…"))
              : (_ctx.pickerRootError)
                ? (_openBlock(), _createElementBlock("div", _hoisted_458, [
                    _createTextVNode(_toDisplayString(_ctx.pickerRootError) + " ", 1 /* TEXT */),
                    _createElementVNode("button", {
                      onClick: _cache[73] || (_cache[73] = (...args) => (_ctx.loadPickerRoot && _ctx.loadPickerRoot(...args)))
                    }, "重试")
                  ]))
                : (_openBlock(), _createElementBlock("ul", _hoisted_459, [
                    (_ctx.pickerTarget === 'move')
                      ? (_openBlock(), _createElementBlock("li", {
                          key: 0,
                          class: _normalizeClass(["admin-picker-row", { 'admin-picker-selected': _ctx.pickerSelected === '' }]),
                          onClick: _cache[74] || (_cache[74] = $event => (_ctx.pickerSelected = ''))
                        }, [
                          _createElementVNode("span", _hoisted_460, [
                            _createVNode(_component_FolderIcon)
                          ]),
                          _hoisted_461
                        ], 2 /* CLASS */))
                      : _createCommentVNode("v-if", true),
                    (_openBlock(true), _createElementBlock(_Fragment, null, _renderList(_ctx.pickerRows, (row) => {
                      return (_openBlock(), _createElementBlock("li", {
                        key: row.key
                      }, [
                        (row.kind === 'folder')
                          ? (_openBlock(), _createElementBlock(_Fragment, { key: 0 }, [
                              _createElementVNode("div", {
                                class: _normalizeClass(["admin-tree-row admin-picker-row", { 'admin-picker-selected': _ctx.pickerSelected === row.prefix }]),
                                style: _normalizeStyle({ paddingLeft: (row.depth * 16) + 'px' }),
                                onClick: $event => (_ctx.pickerSelected = row.prefix)
                              }, [
                                _createElementVNode("button", {
                                  class: "admin-tree-exp",
                                  disabled: !!_ctx.pickerLoading[row.prefix],
                                  onClick: _withModifiers($event => (_ctx.togglePickerNode(row)), ["stop"])
                                }, _toDisplayString(_ctx.pickerExpanded[row.prefix] ? "▾" : "▸"), 9 /* TEXT, PROPS */, _hoisted_463),
                                _createElementVNode("span", _hoisted_464, [
                                  _createVNode(_component_FolderIcon)
                                ]),
                                _createElementVNode("span", _hoisted_465, _toDisplayString(_ctx.folderDisplayName(row.prefix)), 1 /* TEXT */)
                              ], 14 /* CLASS, STYLE, PROPS */, _hoisted_462),
                              (_ctx.pickerLoading[row.prefix])
                                ? (_openBlock(), _createElementBlock("div", {
                                    key: 0,
                                    class: "admin-tree-status",
                                    style: _normalizeStyle({ paddingLeft: (row.depth * 16 + 32) + 'px' })
                                  }, "加载中…", 4 /* STYLE */))
                                : _createCommentVNode("v-if", true),
                              (_ctx.pickerFailed.includes(row.prefix))
                                ? (_openBlock(), _createElementBlock("div", {
                                    key: 1,
                                    class: "admin-tree-status",
                                    style: _normalizeStyle({ paddingLeft: (row.depth * 16 + 32) + 'px' })
                                  }, "加载失败，点击 ▸ 重试", 4 /* STYLE */))
                                : _createCommentVNode("v-if", true)
                            ], 64 /* STABLE_FRAGMENT */))
                          : (_openBlock(), _createElementBlock("div", {
                              key: 1,
                              class: "admin-tree-empty",
                              style: _normalizeStyle({ paddingLeft: (row.depth * 16 + 32) + 'px' })
                            }, "空文件夹", 4 /* STYLE */))
                      ]))
                    }), 128 /* KEYED_FRAGMENT */))
                  ])),
            (!_ctx.pickerRootLoading && !_ctx.pickerRootError && !_ctx.pickerRows.length && _ctx.pickerTarget !== 'move')
              ? (_openBlock(), _createElementBlock("div", _hoisted_466, "暂无文件夹"))
              : _createCommentVNode("v-if", true),
            _createElementVNode("div", _hoisted_467, [
              _createElementVNode("span", null, "已选：" + _toDisplayString(_ctx.pickerTarget === 'move' && _ctx.pickerSelected === '' ? '根目录（/）' : (_ctx.pickerSelected || '未选择')), 1 /* TEXT */),
              _createElementVNode("button", {
                onClick: _cache[75] || (_cache[75] = (...args) => (_ctx.confirmPicker && _ctx.confirmPicker(...args))),
                disabled: _ctx.pickerTarget !== 'move' && !_ctx.pickerSelected,
                class: "admin-btn-primary"
              }, "确认", 8 /* PROPS */, _hoisted_468),
              _createElementVNode("button", {
                onClick: _cache[76] || (_cache[76] = (...args) => (_ctx.closePicker && _ctx.closePicker(...args)))
              }, "取消")
            ])
          ])
        ]))
      : _createCommentVNode("v-if", true),
    _createCommentVNode(" 手动复制兜底框：剪贴板两种写法都失败时用（替代 window.prompt，\n         prompt 在微信等内置浏览器里常被屏蔽、点完无反应）。 "),
    (_ctx.showManualCopy)
      ? (_openBlock(), _createElementBlock("div", {
          key: 4,
          class: "admin-picker-backdrop",
          onClick: _cache[81] || (_cache[81] = _withModifiers((...args) => (_ctx.closeManualCopy && _ctx.closeManualCopy(...args)), ["self"]))
        }, [
          _createElementVNode("div", _hoisted_469, [
            _createElementVNode("h3", null, _toDisplayString(_ctx.manualCopyTitle), 1 /* TEXT */),
            _createElementVNode("input", {
              ref: "manualCopyInput",
              value: _ctx.manualCopyText,
              readonly: "",
              class: "manual-copy-input",
              onFocus: _cache[78] || (_cache[78] = $event => ($event.target.select())),
              onClick: _cache[79] || (_cache[79] = $event => ($event.target.select()))
            }, null, 40 /* PROPS, HYDRATE_EVENTS */, _hoisted_470),
            _hoisted_471,
            _createElementVNode("div", _hoisted_472, [
              _createElementVNode("button", {
                onClick: _cache[80] || (_cache[80] = (...args) => (_ctx.closeManualCopy && _ctx.closeManualCopy(...args))),
                class: "admin-btn-primary"
              }, "关闭")
            ])
          ])
        ]))
      : _createCommentVNode("v-if", true),
    _createCommentVNode(" 删除文件夹确认框：自定义弹窗替代原生 window.confirm。\n         原生确认框在各浏览器长相不一、且无法展示对象数与关联项，\n         改为与手动复制框同款的 admin-picker 弹窗；点遮罩或取消关闭。 "),
    (_ctx.deleteConfirm)
      ? (_openBlock(), _createElementBlock("div", {
          key: 5,
          class: "admin-picker-backdrop",
          onClick: _cache[84] || (_cache[84] = _withModifiers((...args) => (_ctx.closeDeleteConfirm && _ctx.closeDeleteConfirm(...args)), ["self"]))
        }, [
          _createElementVNode("div", _hoisted_473, [
            _hoisted_474,
            _createElementVNode("p", _hoisted_475, _toDisplayString(_ctx.deleteConfirm.name), 1 /* TEXT */),
            _createElementVNode("p", _hoisted_476, [
              _createTextVNode(" 其中包含 " + _toDisplayString(_ctx.deleteConfirm.info.count) + " 个对象", 1 /* TEXT */),
              (_ctx.deleteConfirm.info.truncated)
                ? (_openBlock(), _createElementBlock("span", _hoisted_477, "（仅统计前 1000 个）"))
                : _createCommentVNode("v-if", true),
              _hoisted_478
            ]),
            (_ctx.deleteConfirm.info.shares || _ctx.deleteConfirm.info.permissions || _ctx.deleteConfirm.info.protected)
              ? (_openBlock(), _createElementBlock("ul", _hoisted_479, [
                  (_ctx.deleteConfirm.info.shares)
                    ? (_openBlock(), _createElementBlock("li", _hoisted_480, "关联的分享 " + _toDisplayString(_ctx.deleteConfirm.info.shares) + " 个将被一并删除（含短链撤销）。", 1 /* TEXT */))
                    : _createCommentVNode("v-if", true),
                  (_ctx.deleteConfirm.info.permissions)
                    ? (_openBlock(), _createElementBlock("li", _hoisted_481, "关联的权限规则 " + _toDisplayString(_ctx.deleteConfirm.info.permissions) + " 条将被一并删除。", 1 /* TEXT */))
                    : _createCommentVNode("v-if", true),
                  (_ctx.deleteConfirm.info.protected)
                    ? (_openBlock(), _createElementBlock("li", _hoisted_482, "其中 " + _toDisplayString(_ctx.deleteConfirm.info.protected) + " 个子文件夹的保护将被一并解除。", 1 /* TEXT */))
                    : _createCommentVNode("v-if", true)
                ]))
              : _createCommentVNode("v-if", true),
            _createElementVNode("div", _hoisted_483, [
              _createElementVNode("button", {
                onClick: _cache[82] || (_cache[82] = (...args) => (_ctx.closeDeleteConfirm && _ctx.closeDeleteConfirm(...args)))
              }, "取消"),
              _createElementVNode("button", {
                onClick: _cache[83] || (_cache[83] = (...args) => (_ctx.confirmDeleteFolder && _ctx.confirmDeleteFolder(...args))),
                disabled: _ctx.deleteConfirmBusy,
                class: "admin-btn-danger"
              }, _toDisplayString(_ctx.deleteConfirmBusy ? '删除中…' : '删除'), 9 /* TEXT, PROPS */, _hoisted_484)
            ])
          ])
        ]))
      : _createCommentVNode("v-if", true)
  ]))
}
__sfc__.render = render;

export default __sfc__;
