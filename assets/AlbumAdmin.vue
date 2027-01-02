<template>
  <div class="alba">
    <div class="alba-head">
      <div>
        <div class="alba-crumb">后台 · 文件夹设置</div>
        <h2>相册标记</h2>
        <p v-if="selected" class="alba-path">{{ selected }}</p>
      </div>
      <div class="alba-head-meta">改动即时预览</div>
    </div>
    <div v-if="error" class="alba-error">{{ error }} <button type="button" @click="load">重试</button></div>
    <div v-if="loading" class="alba-loading">正在加载…</div>
    <template v-else>
      <div class="alba-field alba-folder-pick"><span>文件夹</span>
        <div class="alba-picker" ref="picker" @keydown="pickerKey">
          <button type="button" class="alba-picker-trigger" ref="pickerTrigger"
            aria-haspopup="listbox" :aria-expanded="String(pickerOpen)"
            @click="togglePicker">
            <svg class="alba-folder-glyph" viewBox="0 0 576 512" aria-hidden="true"><path d="M384 480l48 0c11.4 0 21.9-6 27.6-15.9l112-192c5.8-9.9 5.8-22.1 .1-32.1S555.5 224 544 224l-400 0c-11.4 0-21.9 6-27.6 15.9L48 357.1 48 96c0-8.8 7.2-16 16-16l117.5 0c4.2 0 8.3 1.7 11.3 4.7l26.5 26.5c21 21 49.5 32.8 79.2 32.8L416 144c8.8 0 16 7.2 16 16l0 32 48 0 0-32c0-35.3-28.7-64-64-64L298.5 96c-17 0-33.3-6.7-45.3-18.7L226.7 50.7c-12-12-28.3-18.7-45.3-18.7L64 32C28.7 32 0 60.7 0 96L0 416c0 35.3 28.7 64 64 64l23.7 0L384 480z"/></svg>
            <span class="alba-picker-trigger-main">
              <span class="alba-picker-trigger-name">{{ selected ? folderName(selected) : '请选择文件夹' }}</span>
              <span v-if="selected" class="alba-picker-trigger-path">{{ selected }}</span>
            </span>
            <span v-if="selected && markLabels[selected]" class="alba-picker-badge">{{ markLabels[selected] }}</span>
            <svg class="alba-picker-chev" :class="{ open: pickerOpen }" viewBox="0 0 24 24" aria-hidden="true"><path d="m6 9 6 6 6-6"/></svg>
          </button>
          <div v-if="pickerOpen" class="alba-picker-panel">
            <div class="alba-picker-search">
              <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.8-3.8"/></svg>
              <input ref="pickerSearch" v-model="pickerSearch" type="text"
                placeholder="搜索文件夹" aria-label="搜索文件夹" />
              <button v-if="pickerSearch" type="button" class="alba-picker-clear"
                aria-label="清除搜索" @click="pickerSearch = ''">×</button>
            </div>
            <div class="alba-picker-tree" role="listbox" aria-label="文件夹">
              <div v-for="row in pickerRows" :key="row.path"
                class="alba-picker-row" :class="{ on: row.path === selected }"
                :style="{ paddingLeft: (row.depth * 18 + 6) + 'px' }">
                <button v-if="row.hasChildren && !pickerSearch" type="button"
                  class="alba-picker-exp" :aria-expanded="String(!!pickerExpanded[row.path])"
                  :aria-label="(pickerExpanded[row.path] ? '收起 ' : '展开 ') + folderName(row.path)"
                  @click="toggleExpand(row.path)">
                  <svg :class="{ open: pickerExpanded[row.path] }" viewBox="0 0 24 24" aria-hidden="true"><path d="m9 6 6 6-6 6"/></svg>
                </button>
                <span v-else class="alba-picker-exp-spacer"></span>
                <button type="button" class="alba-picker-main" role="option"
                  :aria-selected="String(row.path === selected)"
                  :data-picker-path="row.path" @click="chooseFolder(row.path)">
                  <svg class="alba-folder-glyph" viewBox="0 0 576 512" aria-hidden="true"><path d="M384 480l48 0c11.4 0 21.9-6 27.6-15.9l112-192c5.8-9.9 5.8-22.1 .1-32.1S555.5 224 544 224l-400 0c-11.4 0-21.9 6-27.6 15.9L48 357.1 48 96c0-8.8 7.2-16 16-16l117.5 0c4.2 0 8.3 1.7 11.3 4.7l26.5 26.5c21 21 49.5 32.8 79.2 32.8L416 144c8.8 0 16 7.2 16 16l0 32 48 0 0-32c0-35.3-28.7-64-64-64L298.5 96c-17 0-33.3-6.7-45.3-18.7L226.7 50.7c-12-12-28.3-18.7-45.3-18.7L64 32C28.7 32 0 60.7 0 96L0 416c0 35.3 28.7 64 64 64l23.7 0L384 480z"/></svg>
                  <span class="alba-picker-name-wrap">
                    <span class="alba-picker-name">{{ folderName(row.path) }}</span>
                    <span v-if="pickerSearch" class="alba-picker-path">{{ row.path }}</span>
                  </span>
                  <span v-if="markLabels[row.path]" class="alba-picker-badge">{{ markLabels[row.path] }}</span>
                  <span v-if="countsLabel(row.path)" class="alba-picker-counts">{{ countsLabel(row.path) }}</span>
                  <svg v-if="row.path === selected" class="alba-picker-check" viewBox="0 0 24 24" aria-hidden="true"><path d="m4.5 12.5 5 5 10-11"/></svg>
                </button>
              </div>
              <div v-if="!pickerRows.length" class="alba-picker-empty">
                {{ pickerSearch ? '没有匹配的文件夹' : '暂无文件夹' }}
              </div>
            </div>
            <div class="alba-picker-foot">
              共 {{ folders.length }} 个文件夹{{ foldersTruncated ? ' · 较多，列表已截断' : '' }}
            </div>
          </div>
        </div>
      </div>
      <div v-if="selected" class="alba-grid">
        <div class="alba-panel">
          <h3><svg viewBox="0 0 24 24"><rect x="3" y="5" width="18" height="15" rx="2.5"/><circle cx="8.6" cy="10" r="1.7"/><path d="m5 18 4.6-4.6 3 3L16 13l3 3.4"/></svg>相册设置</h3>
          <p class="alba-hint">标记后，前台与分享页以相册方式展示此文件夹。标记只存设置，不动文件本身；子文件夹自动继承，可单独取消。</p>
          <div class="alba-switch-row">
            <div>
              <div class="alba-switch-t">标记为相册</div>
              <div class="alba-switch-d">{{ form.enabled ? '已标记 · 前台以相册打开' : '未标记 · 按普通文件夹展示（不继承上级）' }}</div>
            </div>
            <button type="button" class="alba-switch" role="switch" :aria-checked="String(form.enabled)" aria-label="标记为相册" @click="form.enabled = !form.enabled"></button>
          </div>
          <div class="alba-switch-row">
            <div>
              <div class="alba-switch-t">允许访客下载原图</div>
              <div class="alba-switch-d">{{ form.guestDownload ? '分享页可下载原图' : '分享页仅在线查看（服务端拒绝下载）' }}</div>
            </div>
            <button type="button" class="alba-switch" role="switch" :aria-checked="String(form.guestDownload)" aria-label="允许访客下载原图" @click="form.guestDownload = !form.guestDownload"></button>
          </div>
          <div class="alba-switch-row">
            <div>
              <div class="alba-switch-t">链接预览显示封面</div>
              <div class="alba-switch-d">{{ form.previewCover ? '分享链接发到微信/Telegram 等，预览卡带封面图（带提取码也显示）' : '预览卡只显示相册标题；无提取码的分享仍带封面' }}</div>
            </div>
            <button type="button" class="alba-switch" role="switch" :aria-checked="String(form.previewCover)" aria-label="链接预览显示封面" @click="form.previewCover = !form.previewCover"></button>
          </div>
          <label class="alba-field"><span>相册标题</span><input v-model="form.title" type="text" maxlength="40" placeholder="留空用文件夹名" /></label>
          <label class="alba-field"><span>副标题</span><input v-model="form.subtitle" type="text" maxlength="60" placeholder="例如：2026 年的旅行与日常" /></label>
          <div class="alba-field"><span>封面</span>
            <div v-if="coverCandidates.length" class="alba-covers">
              <button v-for="c in coverCandidates" :key="c" type="button"
                :class="{ on: form.coverKey === c }" :aria-pressed="String(form.coverKey === c)"
                :aria-label="'设 ' + c.split('/').pop() + ' 为封面'" @click="form.coverKey = c">
                <img :src="coverThumbUrls[c] || rawUrl(c)" alt="" loading="lazy" decoding="async" />
                <span class="alba-tick"><svg viewBox="0 0 24 24"><path d="m4.5 12.5 5 5 10-11"/></svg></span>
              </button>
            </div>
            <div v-else class="alba-hint">该文件夹下暂无可选照片（封面自动用第一张，或在相册查看器里「设为封面」）</div>
          </div>
          <div class="alba-field"><span>默认视图</span>
            <div class="alba-seg" role="group" aria-label="默认视图">
              <button type="button" :class="{ on: form.defaultView === 'waterfall' }" @click="form.defaultView = 'waterfall'">瀑布流</button>
              <button type="button" :class="{ on: form.defaultView === 'timeline' }" @click="form.defaultView = 'timeline'">时间线</button>
              <button type="button" :class="{ on: form.defaultView === 'slideshow' }" @click="form.defaultView = 'slideshow'">沉浸放映</button>
            </div>
          </div>
          <div class="alba-field"><span>排序</span>
            <div class="alba-seg" role="group" aria-label="排序">
              <button type="button" :class="{ on: form.sort === 'date-desc' }" @click="form.sort = 'date-desc'">时间 · 新到旧</button>
              <button type="button" :class="{ on: form.sort === 'date-asc' }" @click="form.sort = 'date-asc'">时间 · 旧到新</button>
              <button type="button" :class="{ on: form.sort === 'name' }" @click="form.sort = 'name'">文件名</button>
            </div>
          </div>
          <div class="alba-field"><span>沉浸放映背景音乐</span>
            <div v-if="form.musicKey" class="alba-music-now">
              <span class="alba-music-name">{{ form.musicKey.split('/').pop() }}</span>
              <audio :src="rawUrl(form.musicKey)" controls preload="none"></audio>
              <button type="button" class="alba-btn ghost" @click="pickMusic('')">清除</button>
            </div>
            <p v-else class="alba-hint">未设置，放映时保持安静。可选网盘内任意音频，分享访客放映时同样播放。</p>
            <input v-model="musicSearch" type="text" placeholder="搜索网盘内音频" aria-label="搜索网盘内音频" />
            <div v-if="musicOptions.length" class="alba-music-list" role="listbox" aria-label="可选背景音乐">
              <button v-for="k in musicOptions" :key="k" type="button" role="option"
                :class="{ on: form.musicKey === k }" :aria-selected="String(form.musicKey === k)"
                @click="pickMusic(k)">
                <span>{{ k.split('/').pop() }}</span><small>{{ k }}</small>
              </button>
            </div>
            <p v-else class="alba-hint">网盘里暂无可选音频文件</p>
          </div>
          <div class="alba-actions">
            <button type="button" class="alba-btn primary" :disabled="busy" @click="save()">{{ busy ? '保存中…' : '保存相册设置' }}</button>
            <button v-if="existing" type="button" class="alba-btn ghost" :disabled="busy" @click="removeMark">移除标记（恢复继承/普通列表）</button>
          </div>
          <div v-if="msg" class="alba-msg">{{ msg }}</div>
        </div>

        <div class="alba-panel alba-preview">
          <h3><svg viewBox="0 0 24 24"><path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12Z"/><circle cx="12" cy="12" r="3"/></svg>实时预览</h3>
          <p class="alba-hint">访客与前台看到的样子。</p>
          <div v-if="!form.enabled" class="alba-unmarked">
            <svg viewBox="0 0 24 24"><path d="M3 7.5A1.5 1.5 0 0 1 4.5 6h4l2 2.5h9A1.5 1.5 0 0 1 21 10v8a1.5 1.5 0 0 1-1.5 1.5h-15A1.5 1.5 0 0 1 3 18Z"/></svg>
            <div class="alba-unmarked-t">{{ selected.replace(/\/$/, '').split('/').pop() }}</div>
            <p>普通文件夹 · {{ mediaCounts.photos + mediaCounts.videos }} 项媒体</p>
          </div>
          <template v-else>
            <div class="alba-mini-hero">
              <img v-if="previewCover" :src="coverThumbUrls[previewCover] || rawUrl(previewCover)" alt="" decoding="async" />
              <div class="alba-mini-hero-t">
                <div class="alba-mini-hero-a">{{ form.title || selected.replace(/\/$/, '').split('/').pop() }}</div>
                <div v-if="form.subtitle" class="alba-mini-hero-b">{{ form.subtitle }}</div>
              </div>
            </div>
            <div v-if="previewThumbs.length" class="alba-mini-grid">
              <img v-for="c in previewThumbs" :key="c" :src="coverThumbUrls[c] || rawUrl(c)" alt="" loading="lazy" decoding="async" />
            </div>
            <div class="alba-preview-meta">
              <span class="alba-chip"><b>{{ mediaCounts.photos }}</b> 照片</span>
              <span class="alba-chip"><b>{{ mediaCounts.videos }}</b> 视频</span>
              <span class="alba-chip">默认 {{ viewLabel(form.defaultView) }}</span>
              <span class="alba-chip">{{ sortLabel }}</span>
              <span class="alba-chip">{{ form.guestDownload ? '访客可下载原图' : '访客仅查看' }}</span>
              <span class="alba-chip">{{ form.previewCover ? '链接预览带封面' : '链接预览仅标题' }}</span>
              <span v-if="form.musicKey" class="alba-chip">放映音乐 {{ form.musicKey.split('/').pop() }}</span>
            </div>
          </template>
          <div class="alba-actions">
            <a class="alba-btn primary" :href="'/?p=' + encodeURIComponent(selected)" target="_blank" rel="noopener">打开相册</a>
            <a class="alba-btn ghost" href="/admin" @click.prevent="msg = '分享链接在前台文件夹菜单里生成，访客看到同一相册视图'">查看分享页</a>
          </div>
        </div>
      </div>
      <div v-if="albums.length" class="alba-list">
        <h3>已标记</h3>
        <ul>
          <li v-for="a in albums" :key="a.path">
            <button type="button" @click="selected = a.path; onSelect()">{{ a.title || a.path }}</button>
            <span>{{ a.path }} · {{ a.enabled ? '相册' : '已取消（不继承）' }} · {{ viewLabel(a.defaultView) }} · 访客下载{{ a.guestDownload ? '开' : '关' }}</span>
          </li>
        </ul>
      </div>
    </template>
  </div>
</template>
<script>
// 后台「相册」页：标记/取消、标题、副标题、封面点选、默认视图、
// 访客下载开关、排序。数据走 /api/admin/albums（D1）。
import {
  ALBUM_COVER_EXT, albumMediaKind, fileExtension,
} from '/assets/file-type.mjs';
export default {
  name: 'AlbumAdmin',
  data() {
    return {
      loading: true, error: '', busy: false, msg: '',
      albums: [], folders: [], foldersTruncated: false, selected: '',
      folderCounts: {}, pickerOpen: false, pickerSearch: '',
      audioFiles: [], musicSearch: '',
      pickerExpanded: {},
      coverCandidates: [], coverThumbUrls: {}, mediaCounts: { photos: 0, videos: 0 },
      form: { enabled: true, title: '', subtitle: '', coverKey: '',
        musicKey: '', defaultView: 'waterfall', sort: 'date-desc',
        guestDownload: true, previewCover: false },
    };
  },
  computed: {
    musicOptions() {
      const q = this.musicSearch.trim().toLowerCase();
      const list = q
        ? this.audioFiles.filter((k) => k.toLowerCase().includes(q))
        : this.audioFiles;
      return list.slice(0, 50);
    },
    previewCover() {
      return this.form.coverKey || this.coverCandidates[0] || '';
    },
    previewThumbs() {
      return this.coverCandidates.slice(0, 6);
    },
    sortLabel() {
      return { 'date-desc': '拍摄时间 · 新到旧',
        'date-asc': '拍摄时间 · 旧到新', name: '文件名' }[this.form.sort]
        || '拍摄时间 · 新到旧';
    },
    existing() {
      return this.albums.find((a) => a.path === this.selected) || null;
    },
    // Precomputed once per albums/folders change; the old per-option
    // markLabel() re-filtered and re-sorted albums for every folder.
    markLabels() {
      const labels = {};
      const byPath = new Map(this.albums.map((a) => [a.path, a]));
      const enabled = this.albums.filter((a) => a.enabled)
        .sort((x, y) => y.path.length - x.path.length);
      for (const f of this.folders) {
        const own = byPath.get(f);
        if (own) {
          labels[f] = own.enabled ? '相册' : '已取消';
        } else if (enabled.some((a) => f.startsWith(a.path))) {
          labels[f] = '继承相册';
        }
      }
      return labels;
    },
    pickerRows() {
      const set = new Set(this.folders);
      const children = new Map();
      for (const f of this.folders) {
        const parent = f.replace(/[^/]+\/$/, '');
        if (!children.has(parent)) children.set(parent, []);
        children.get(parent).push(f);
      }
      const q = this.pickerSearch.trim().toLowerCase();
      if (q) {
        return this.folders
          .filter((f) => f.toLowerCase().includes(q))
          .map((f) => ({ path: f, depth: 0,
            hasChildren: (children.get(f) || []).length > 0 }));
      }
      const rows = [];
      const walk = (parent, depth) => {
        for (const f of children.get(parent) || []) {
          const kids = children.get(f) || [];
          rows.push({ path: f, depth, hasChildren: kids.length > 0 });
          if (kids.length && this.pickerExpanded[f]) walk(f, depth + 1);
        }
      };
      // Roots are folders whose parent is not itself a listed folder.
      for (const f of this.folders) {
        const parent = f.replace(/[^/]+\/$/, '');
        if (parent && !set.has(parent) && !children.has('')) {
          children.set('', []);
        }
      }
      const roots = this.folders.filter(
        (f) => !set.has(f.replace(/[^/]+\/$/, '')));
      children.set('', roots);
      walk('', 0);
      return rows;
    },
  },
  mounted() {
    this.load();
    this._pickerOutside = (e) => {
      if (this.pickerOpen && this.$refs.picker
          && !this.$refs.picker.contains(e.target)) {
        this.pickerOpen = false;
      }
    };
    document.addEventListener('click', this._pickerOutside);
  },
  beforeUnmount() {
    document.removeEventListener('click', this._pickerOutside);
  },
  methods: {
    folderName(path) {
      return String(path).replace(/\/$/, '').split('/').pop() || path;
    },
    countsLabel(path) {
      const c = this.folderCounts[path];
      if (!c || (!c.photos && !c.videos)) return '';
      const parts = [];
      if (c.photos) parts.push(c.photos + ' 照片');
      if (c.videos) parts.push(c.videos + ' 视频');
      return parts.join(' · ');
    },
    togglePicker() {
      this.pickerOpen = !this.pickerOpen;
      if (!this.pickerOpen) return;
      this.pickerSearch = '';
      // Expand ancestors of the current selection so it is visible.
      if (this.selected) {
        const parts = this.selected.split('/').filter(Boolean);
        let acc = '';
        for (let i = 0; i < parts.length - 1; i++) {
          acc += parts[i] + '/';
          this.pickerExpanded[acc] = true;
        }
      }
      this.$nextTick(() => {
        if (this.$refs.pickerSearch) this.$refs.pickerSearch.focus();
      });
    },
    toggleExpand(path) {
      this.pickerExpanded[path] = !this.pickerExpanded[path];
    },
    chooseFolder(path) {
      this.selected = path;
      this.pickerOpen = false;
      this.onSelect();
      this.$nextTick(() => {
        if (this.$refs.pickerTrigger) this.$refs.pickerTrigger.focus();
      });
    },
    pickerKey(e) {
      if (e.key === 'Escape' && this.pickerOpen) {
        e.preventDefault();
        this.pickerOpen = false;
        if (this.$refs.pickerTrigger) this.$refs.pickerTrigger.focus();
        return;
      }
      if (!this.pickerOpen) return;
      if (!['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(e.key)) return;
      const items = [...this.$refs.picker
        .querySelectorAll('.alba-picker-main')];
      if (!items.length) return;
      e.preventDefault();
      const i = items.indexOf(document.activeElement);
      let next = 0;
      if (e.key === 'ArrowDown') next = i < 0 ? 0 : Math.min(i + 1, items.length - 1);
      else if (e.key === 'ArrowUp') next = i <= 0 ? 0 : i - 1;
      else if (e.key === 'End') next = items.length - 1;
      items[next].focus();
      items[next].scrollIntoView({ block: 'nearest' });
    },
    rawUrl(key) {
      return '/raw/' + String(key).split('/').map(encodeURIComponent).join('/');
    },
    viewLabel(v) {
      return { waterfall: '瀑布流', timeline: '时间线',
        slideshow: '沉浸放映' }[v] || v;
    },
    async load() {
      this.loading = true; this.error = '';
      try {
        const res = await fetch('/api/admin/albums');
        if (res.status === 401) { this.error = '登录已失效，请重新登录'; return; }
        if (!res.ok) throw new Error('http_' + res.status);
        const data = await res.json();
        this.albums = data.albums || [];
        this.folders = data.folders || [];
        this.foldersTruncated = !!data.foldersTruncated;
        this.folderCounts = data.folderCounts || {};
        this.audioFiles = data.audio || [];
      } catch (e) {
        this.error = '加载失败，请重试';
      } finally { this.loading = false; }
    },
    async onSelect() {
      this.msg = '';
      const a = this.existing;
      this.form = a
        ? { enabled: a.enabled, title: a.title || '',
            subtitle: a.subtitle || '', coverKey: a.coverKey || '',
            musicKey: a.musicKey || '',
            defaultView: a.defaultView, sort: a.sort,
            guestDownload: a.guestDownload,
            previewCover: !!a.previewCover }
        : { enabled: true, title: '', subtitle: '', coverKey: '',
            musicKey: '', defaultView: 'waterfall', sort: 'date-desc',
            guestDownload: true, previewCover: false };
      this.coverCandidates = [];
      this.mediaCounts = { photos: 0, videos: 0 };
      if (!this.selected) return;
      const seq = (this._selectSeq = (this._selectSeq || 0) + 1);
      try {
        const res = await fetch('/api/children/' + this.selected
          .split('/').filter(Boolean).map(encodeURIComponent).join('/'));
        if (!res.ok || seq !== this._selectSeq) return;
        const data = await res.json();
        if (seq !== this._selectSeq) return;
        const counts = { photos: 0, videos: 0 };
        const covers = [];
        const thumbUrls = {};
        for (const f of data.value || []) {
          const kind = albumMediaKind(f.key);
          if (kind === 'photo') {
            counts.photos++;
            if (f.albumThumb && (f.albumThumb.m || f.albumThumb.t)) {
              thumbUrls[f.key] = f.albumThumb.m || f.albumThumb.t;
            }
            if (covers.length < 12
                && ALBUM_COVER_EXT.has(fileExtension(f.key))) {
              covers.push(f.key);
            }
          } else if (kind === 'video') counts.videos++;
        }
        this.mediaCounts = counts;
        this.coverCandidates = covers;
        this.coverThumbUrls = thumbUrls;
        if (this.form.coverKey
            && !this.coverCandidates.includes(this.form.coverKey)) {
          this.coverCandidates.unshift(this.form.coverKey);
        }
      } catch (e) { /* 封面候选拉不到不阻塞设置 */ }
    },
    // Music choice saves immediately (2026-12-28: picking a track
    // and leaving without the save button silently lost it, and
    // the slideshow stayed silent). Other fields save with it,
    // matching the live preview the admin already sees.
    pickMusic(key) {
      this.form.musicKey = key;
      this.save(key ? '背景音乐已保存，放映时自动播放'
        : '背景音乐已清除');
    },
    async save(doneMsg) {
      this.busy = true; this.msg = '';
      try {
        const res = await fetch('/api/admin/albums', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ path: this.selected, ...this.form }),
        });
        if (!res.ok) throw new Error('http_' + res.status);
        const data = await res.json().catch(() => ({}));
        if (data.album) {
          const i = this.albums.findIndex(
            (a) => a.path === data.album.path);
          if (i >= 0) this.albums.splice(i, 1, data.album);
          else this.albums.push(data.album);
          this.albums.sort((a, b) => a.path.localeCompare(b.path));
        }
        this.msg = (typeof doneMsg === 'string' && doneMsg) || (this.form.enabled
          ? '已保存，打开该文件夹就是相册页'
          : '已保存，该文件夹恢复普通列表（不再继承上级相册）');
      } catch (e) {
        this.msg = '保存失败，请重试';
      } finally { this.busy = false; }
    },
    async removeMark() {
      this.busy = true; this.msg = '';
      try {
        const res = await fetch('/api/admin/albums', {
          method: 'DELETE',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ path: this.selected }),
        });
        if (!res.ok) throw new Error('http_' + res.status);
        this.msg = '标记已移除';
        this.albums = this.albums.filter(
          (a) => a.path !== this.selected);
        this.onSelect();
      } catch (e) {
        this.msg = '移除失败，请重试';
      } finally { this.busy = false; }
    },
  },
};
</script>
<style>
/* 后台相册页按原型 settings 视图：双栏设置 + 粘性实时预览、
   开关行、封面 6 列点选带勾、seg 默认视图。 */
.alba {
  --alba-accent: #26747e;
  --alba-on-accent: #fff;
  --alba-accent-soft: rgba(57, 144, 155, 0.13);
  --alba-ink: #16303a;
  --alba-ink2: #4c6670;
  --alba-ink3: #5f7a84;
  --alba-glass: rgba(255, 255, 255, 0.62);
  --alba-glass-strong: rgba(255, 255, 255, 0.85);
  --alba-panel: rgba(248, 251, 251, 0.97);
  --alba-line: rgba(22, 48, 58, 0.14);
  --alba-shadow-sm: 0 8px 24px -12px rgba(28, 78, 88, 0.32);
  color: var(--alba-ink);
  text-align: left;
}
html[data-skin="starship"] .alba {
  --alba-accent: #00e5ff;
  --alba-on-accent: #03222b;
  --alba-accent-soft: rgba(0, 229, 255, 0.12);
  --alba-ink: #e8f6ff;
  --alba-ink2: #a9c3d8;
  --alba-ink3: #8ba6bd;
  --alba-glass: rgba(16, 26, 48, 0.55);
  --alba-glass-strong: rgba(18, 30, 56, 0.82);
  --alba-panel: rgba(13, 27, 48, 0.97);
  --alba-line: rgba(140, 200, 255, 0.18);
  --alba-shadow-sm: 0 10px 28px -14px rgba(0, 0, 0, 0.8);
}
.alba svg { width: 18px; height: 18px; flex: none; stroke: currentColor; fill: none; stroke-width: 1.8; stroke-linecap: round; stroke-linejoin: round; }
.alba-head { display: flex; align-items: flex-end; justify-content: space-between; gap: 16px; flex-wrap: wrap; margin-bottom: 22px; }
.alba-crumb { font-size: 13px; color: var(--alba-ink3); margin-bottom: 4px; }
.alba-head h2 { font-size: clamp(26px, 4vw, 36px); line-height: 1.2; margin: 0; font-weight: 700; }
.alba-path { color: var(--alba-ink2); margin: 6px 0 0; font-size: 15px; }
.alba-head-meta { font-size: 13px; color: var(--alba-ink3); }
.alba-folder-pick { max-width: 640px; }
.alba-grid { display: grid; grid-template-columns: minmax(0, 1.15fr) minmax(300px, 0.85fr); gap: 22px; align-items: start; }
.alba-panel { border: 1px solid var(--alba-line); border-radius: 22px; background: var(--alba-glass); box-shadow: var(--alba-shadow-sm); padding: clamp(18px, 3vw, 28px); backdrop-filter: blur(14px); -webkit-backdrop-filter: blur(14px); }
.alba-panel h3 { font-size: 18px; margin: 0 0 4px; display: flex; align-items: center; gap: 9px; }
.alba-panel h3 svg { color: var(--alba-accent); }
.alba-hint { font-size: 13px; color: var(--alba-ink3); margin: 0 0 18px; line-height: 1.6; }
.alba-preview { position: sticky; top: 92px; }
.alba-field { display: block; margin-bottom: 20px; }
.alba-field > span { display: block; font-size: 13.5px; font-weight: 600; margin-bottom: 9px; color: var(--alba-ink2); }
.alba-field input, .alba-field select { width: 100%; height: 44px; padding: 0 15px; border-radius: 13px; border: 1px solid var(--alba-line); background: var(--alba-glass-strong); color: var(--alba-ink); outline: none; font-size: 15px; box-sizing: border-box; transition: border-color 0.2s, box-shadow 0.2s; }
.alba-field input:focus, .alba-field select:focus { border-color: var(--alba-accent); box-shadow: 0 0 0 3px var(--alba-accent-soft); }
.alba-switch-row { display: flex; align-items: center; justify-content: space-between; gap: 16px; padding: 14px 16px; border: 1px solid var(--alba-line); border-radius: 15px; background: var(--alba-glass-strong); margin-bottom: 12px; }
.alba-switch-t { font-size: 15px; font-weight: 600; }
.alba-switch-d { font-size: 12.5px; color: var(--alba-ink3); margin-top: 1px; }
/* 与后台既有开关（WebDAV/短链 .switch-track）同一几何：48x28、滑块 22。
   选择器带 .admin-page 提特异性，压过后台通用 button 的
   padding/min-height/hover 底色——上一轮开关臃肿即因此。 */
.admin-page .alba-switch { position: relative; box-sizing: border-box; width: 48px; height: 28px; min-width: 48px; min-height: 28px; flex: none; border-radius: 999px; background: rgba(120, 140, 135, 0.55); border: 0; cursor: pointer; transition: background 0.25s ease; padding: 0; }
.admin-page .alba-switch:hover:not(:disabled) { background: rgba(120, 140, 135, 0.7); }
.admin-page .alba-switch::after { content: ""; position: absolute; top: 3px; left: 3px; width: 22px; height: 22px; border-radius: 50%; background: #fff; box-shadow: 0 1px 3px rgba(0,0,0,0.3); transition: transform 0.25s cubic-bezier(0.22,0.9,0.3,1); }
.admin-page .alba-switch[aria-checked="true"] { background: var(--alba-accent); }
.admin-page .alba-switch[aria-checked="true"]:hover:not(:disabled) { background: var(--alba-accent); filter: brightness(1.08); }
.admin-page .alba-switch[aria-checked="true"]::after { transform: translateX(20px); }
.alba-covers { display: grid; grid-template-columns: repeat(6, 1fr); gap: 9px; }
.alba-covers button { position: relative; padding: 0; border-radius: 11px; overflow: hidden; aspect-ratio: 1; border: 2px solid transparent; background: none; cursor: pointer; transition: all 0.2s ease; min-height: 44px; }
.alba-covers button img { width: 100%; height: 100%; object-fit: cover; display: block; }
.alba-covers button:hover { transform: translateY(-2px); }
.alba-covers button.on { border-color: var(--alba-accent); box-shadow: 0 0 0 2px var(--alba-accent-soft), var(--alba-shadow-sm); }
.alba-tick { position: absolute; top: 5px; right: 5px; width: 19px; height: 19px; border-radius: 50%; background: var(--alba-accent); color: var(--alba-on-accent); display: none; place-items: center; }
.alba-tick svg { width: 11px; height: 11px; stroke-width: 3; }
.alba-covers button.on .alba-tick { display: grid; }
.alba-music-now { display: flex; align-items: center; gap: 10px; flex-wrap: wrap; margin-bottom: 10px; }
.alba-music-name { font-size: 14px; font-weight: 600; }
.alba-music-now audio { height: 36px; max-width: 260px; }
.alba-music-list { margin-top: 10px; max-height: 220px; overflow-y: auto; border: 1px solid var(--alba-line); border-radius: 13px; background: var(--alba-glass-strong); }
.alba-music-list button { display: flex; flex-direction: column; align-items: flex-start; gap: 1px; width: 100%; padding: 9px 14px; background: none; border: 0; border-bottom: 1px solid var(--alba-line); cursor: pointer; text-align: left; color: var(--alba-ink); font-size: 13.5px; min-height: 40px; }
.alba-music-list button:last-child { border-bottom: 0; }
.alba-music-list button small { color: var(--alba-ink3); font-size: 11.5px; word-break: break-all; }
.alba-music-list button.on { background: var(--alba-accent-soft); }
.alba-seg { display: flex; gap: 4px; padding: 4px; border: 1px solid var(--alba-line); border-radius: 999px; background: var(--alba-glass-strong); box-shadow: var(--alba-shadow-sm); width: fit-content; max-width: 100%; }
.alba-seg button { padding: 7px 15px; border-radius: 999px; font-size: 13.5px; color: var(--alba-ink2); background: none; border: 0; cursor: pointer; white-space: nowrap; min-height: 36px; transition: all 0.22s ease; }
.alba-seg button.on { background: var(--alba-accent); color: var(--alba-on-accent); }
.alba-actions { display: flex; gap: 10px; align-items: center; flex-wrap: wrap; margin-top: 18px; }
.alba-btn { display: inline-flex; align-items: center; gap: 8px; padding: 10px 20px; border-radius: 999px; font-weight: 600; font-size: 14px; cursor: pointer; text-decoration: none; transition: transform 0.2s ease, box-shadow 0.2s ease; min-height: 42px; }
.alba-btn.primary { background: var(--alba-accent); color: var(--alba-on-accent); border: 1px solid transparent; box-shadow: var(--alba-shadow-sm); }
.alba-btn.ghost { background: var(--alba-glass-strong); color: var(--alba-ink); border: 1px solid var(--alba-line); }
.alba-btn:hover { transform: translateY(-1px); }
.alba-btn:disabled { opacity: 0.45; cursor: not-allowed; transform: none; }
.alba-msg { color: var(--alba-accent); margin: 12px 0 0; font-size: 14px; }
.alba-error { color: #c0392b; margin: 12px 0; }
.alba-mini-hero { position: relative; border-radius: 17px; overflow: hidden; aspect-ratio: 16/8.2; border: 1px solid var(--alba-line); background: linear-gradient(150deg, var(--alba-accent-soft), transparent 75%); }
.alba-mini-hero img { width: 100%; height: 100%; object-fit: cover; display: block; }
.alba-mini-hero::after { content: ""; position: absolute; inset: 0; background: linear-gradient(180deg, transparent 32%, rgba(4,18,22,0.72)); }
.alba-mini-hero-t { position: absolute; z-index: 1; left: 16px; right: 16px; bottom: 13px; color: #fff; }
.alba-mini-hero-a { font-size: 19px; font-weight: 700; line-height: 1.25; }
.alba-mini-hero-b { font-size: 12.5px; color: rgba(255,255,255,0.86); }
.alba-mini-grid { display: grid; grid-template-columns: repeat(3, 1fr); gap: 9px; margin-top: 11px; }
.alba-mini-grid img { width: 100%; aspect-ratio: 1; object-fit: cover; border-radius: 11px; border: 1px solid var(--alba-line); display: block; }
.alba-preview-meta { display: flex; gap: 8px; flex-wrap: wrap; margin-top: 14px; }
.alba-chip { display: inline-flex; align-items: center; gap: 6px; font-size: 12.5px; color: var(--alba-ink2); padding: 4px 10px; border-radius: 999px; border: 1px solid var(--alba-line); background: var(--alba-glass-strong); }
.alba-chip b { color: var(--alba-ink); font-weight: 700; }
.alba-unmarked { border: 1px dashed var(--alba-line); border-radius: 22px; padding: 34px 18px; text-align: center; background: var(--alba-glass); }
.alba-unmarked svg { width: 60px; height: 60px; color: var(--alba-ink3); stroke-width: 1.1; }
.alba-unmarked-t { font-size: 17px; font-weight: 700; margin: 14px 0 6px; }
.alba-unmarked p { color: var(--alba-ink2); margin: 0; }
.alba-list { margin-top: 28px; }
.alba-list ul { list-style: none; padding: 0; margin: 0; }
.alba-list li { display: flex; gap: 12px; align-items: baseline; padding: 8px 0; border-bottom: 1px solid var(--alba-line); flex-wrap: wrap; }
.alba-list button { background: none; border: 0; cursor: pointer; font-size: 15px; font-weight: 600; color: inherit; padding: 0; }
.alba-list span { font-size: 13px; color: var(--alba-ink3); }
@media (max-width: 1020px) {
  .alba-grid { grid-template-columns: 1fr; }
  .alba-preview { position: static; }
}
@media (max-width: 680px) {
  .alba-covers { grid-template-columns: repeat(4, 1fr); }
  .alba-seg { width: 100%; }
  .alba-seg button { flex: 1; padding: 8px 6px; }
}

/* 文件夹选择器：贴主题树形面板，替代原生 select（灰底平铺路径）。
   选择器带 .admin-page 压过后台通用 button 规则。 */
.alba-picker { position: relative; }
.admin-page .alba-picker-trigger { width: 100%; box-sizing: border-box; display: flex; align-items: center; gap: 11px; min-height: 52px; padding: 8px 14px; border-radius: 15px; border: 1px solid var(--alba-line); background: var(--alba-glass-strong); color: var(--alba-ink); cursor: pointer; text-align: left; box-shadow: var(--alba-shadow-sm); transition: border-color 0.2s, box-shadow 0.2s; }
.admin-page .alba-picker-trigger:hover:not(:disabled) { background: var(--alba-glass-strong); border-color: var(--alba-accent); }
.alba-picker-trigger:focus-visible { outline: 2px solid var(--alba-accent); outline-offset: 2px; }
.alba svg.alba-folder-glyph { width: 24px; height: 24px; flex: none; fill: #1a1a1a; stroke: none; }
html[data-skin="starship"] .alba svg.alba-folder-glyph { fill: #cfe9ff; }
.alba-picker-trigger-main { flex: 1; min-width: 0; display: flex; flex-direction: column; }
.alba-picker-trigger-name { font-size: 15.5px; font-weight: 600; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.alba-picker-trigger-path { font-size: 12px; color: var(--alba-ink3); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.alba-picker-badge { flex: none; font-size: 11.5px; font-weight: 600; color: var(--alba-accent); background: var(--alba-accent-soft); border: 1px solid var(--alba-line); padding: 2px 8px; border-radius: 999px; white-space: nowrap; }
html[data-skin="starship"] .alba-picker-badge { color: #7df3ff; }
.alba-picker-chev { width: 18px; height: 18px; flex: none; color: var(--alba-ink3); transition: transform 0.22s ease; }
.alba-picker-chev.open { transform: rotate(180deg); }
.alba-picker-panel { position: absolute; z-index: 40; top: calc(100% + 8px); left: 0; right: 0; border: 1px solid var(--alba-line); border-radius: 18px; background: var(--alba-panel); box-shadow: 0 24px 48px -18px rgba(10, 40, 48, 0.38); backdrop-filter: blur(18px) saturate(1.35); -webkit-backdrop-filter: blur(18px) saturate(1.35); overflow: hidden; animation: alba-picker-in 0.18s ease; }
@keyframes alba-picker-in { from { opacity: 0; transform: translateY(-5px); } to { opacity: 1; transform: none; } }
.alba-picker-search { display: flex; align-items: center; gap: 9px; padding: 11px 14px; border-bottom: 1px solid var(--alba-line); }
.alba-picker-search svg { width: 17px; height: 17px; color: var(--alba-ink3); }
.admin-page .alba-picker .alba-picker-search input[type="text"] { flex: 1; background: transparent; border: 0; border-radius: 0; box-shadow: none; min-height: 0; min-width: 0; border: 0; outline: none; background: transparent; color: var(--alba-ink); font-size: 15px; padding: 2px 0; height: auto; }
.admin-page .alba-picker-clear { flex: none; width: 28px; height: 28px; min-height: 28px; padding: 0; border-radius: 50%; border: 0; background: var(--alba-accent-soft); color: var(--alba-ink2); font-size: 16px; line-height: 1; cursor: pointer; }
.alba-picker-tree { max-height: min(46vh, 380px); overflow-y: auto; padding: 7px; }
.alba-picker-row { display: flex; align-items: center; gap: 2px; border-radius: 11px; }
.alba-picker-row:hover { background: var(--alba-accent-soft); }
.alba-picker-row.on { background: var(--alba-accent-soft); box-shadow: inset 0 0 0 1px var(--alba-line); }
.admin-page .alba-picker-exp { flex: none; width: 30px; height: 38px; min-height: 38px; padding: 0; border: 0; background: transparent; color: var(--alba-ink3); cursor: pointer; display: grid; place-items: center; border-radius: 9px; }
.admin-page .alba-picker-exp:hover:not(:disabled) { background: transparent; color: var(--alba-accent); }
.alba-picker-exp svg { width: 15px; height: 15px; transition: transform 0.18s ease; }
.alba-picker-exp svg.open { transform: rotate(90deg); }
.alba-picker-exp-spacer { flex: none; width: 30px; }
.admin-page .alba-picker-main { flex: 1; min-width: 0; display: flex; align-items: center; gap: 10px; min-height: 44px; padding: 6px 10px 6px 4px; border: 0; background: transparent; color: var(--alba-ink); cursor: pointer; text-align: left; border-radius: 10px; }
.admin-page .alba-picker-main:hover:not(:disabled) { background: transparent; }
.alba-picker-main:focus-visible, .alba-picker-exp:focus-visible { outline: 2px solid var(--alba-accent); outline-offset: -2px; }
.alba-picker-main svg.alba-folder-glyph { width: 21px; height: 21px; }
.alba-picker-name-wrap { flex: 1; min-width: 0; display: flex; flex-direction: column; }
.alba-picker-name { font-size: 15px; font-weight: 550; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.alba-picker-row.on .alba-picker-name { font-weight: 700; }
.alba-picker-path { font-size: 11.5px; color: var(--alba-ink3); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.alba-picker-counts { flex: none; font-size: 12px; color: var(--alba-ink3); white-space: nowrap; }
.alba-picker-check { width: 17px; height: 17px; flex: none; color: var(--alba-accent); stroke-width: 2.6; }
.alba-picker-empty { padding: 26px 12px; text-align: center; color: var(--alba-ink3); font-size: 14px; }
.alba-picker-foot { padding: 9px 14px; border-top: 1px solid var(--alba-line); font-size: 12px; color: var(--alba-ink3); }
@media (max-width: 680px) {
  .alba-picker-counts { font-size: 11px; }
  .alba-seg button { font-size: 12.5px; padding: 8px 2px; }
  .alba-picker-badge { font-size: 10.5px; padding: 2px 6px; }
  .alba-picker-tree { max-height: 52vh; }
}
</style>
