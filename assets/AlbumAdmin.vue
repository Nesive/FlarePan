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
      <label class="alba-field alba-folder-pick"><span>文件夹</span>
        <select v-model="selected" @change="onSelect">
          <option value="">请选择文件夹</option>
          <option v-for="f in folders" :key="f" :value="f">{{ f }}{{ markLabels[f] || '' }}</option>
        </select>
        <span v-if="foldersTruncated" class="alba-hint">文件夹较多，列表已截断显示</span>
      </label>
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
          <label class="alba-field"><span>相册标题</span><input v-model="form.title" type="text" maxlength="40" placeholder="留空用文件夹名" /></label>
          <label class="alba-field"><span>副标题</span><input v-model="form.subtitle" type="text" maxlength="60" placeholder="例如：2026 年的旅行与日常" /></label>
          <div class="alba-field"><span>封面</span>
            <div v-if="coverCandidates.length" class="alba-covers">
              <button v-for="c in coverCandidates" :key="c" type="button"
                :class="{ on: form.coverKey === c }" :aria-pressed="String(form.coverKey === c)"
                :aria-label="'设 ' + c.split('/').pop() + ' 为封面'" @click="form.coverKey = c">
                <img :src="rawUrl(c)" alt="" loading="lazy" />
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
          <label class="alba-field"><span>排序</span>
            <select v-model="form.sort">
              <option value="date-desc">拍摄时间 · 新到旧</option>
              <option value="date-asc">拍摄时间 · 旧到新</option>
              <option value="name">文件名</option>
            </select>
          </label>
          <div class="alba-actions">
            <button type="button" class="alba-btn primary" :disabled="busy" @click="save">{{ busy ? '保存中…' : '保存相册设置' }}</button>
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
              <img v-if="previewCover" :src="rawUrl(previewCover)" alt="" />
              <div class="alba-mini-hero-t">
                <div class="alba-mini-hero-a">{{ form.title || selected.replace(/\/$/, '').split('/').pop() }}</div>
                <div v-if="form.subtitle" class="alba-mini-hero-b">{{ form.subtitle }}</div>
              </div>
            </div>
            <div v-if="previewThumbs.length" class="alba-mini-grid">
              <img v-for="c in previewThumbs" :key="c" :src="rawUrl(c)" alt="" loading="lazy" />
            </div>
            <div class="alba-preview-meta">
              <span class="alba-chip"><b>{{ mediaCounts.photos }}</b> 照片</span>
              <span class="alba-chip"><b>{{ mediaCounts.videos }}</b> 视频</span>
              <span class="alba-chip">默认 {{ viewLabel(form.defaultView) }}</span>
              <span class="alba-chip">{{ sortLabel }}</span>
              <span class="alba-chip">{{ form.guestDownload ? '访客可下载原图' : '访客仅查看' }}</span>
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
      coverCandidates: [], mediaCounts: { photos: 0, videos: 0 },
      form: { enabled: true, title: '', subtitle: '', coverKey: '',
        defaultView: 'waterfall', sort: 'date-desc', guestDownload: true },
    };
  },
  computed: {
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
          labels[f] = own.enabled ? '（相册）' : '（已取消相册）';
        } else if (enabled.some((a) => f.startsWith(a.path))) {
          labels[f] = '（继承相册）';
        }
      }
      return labels;
    },
  },
  mounted() { this.load(); },
  methods: {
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
            defaultView: a.defaultView, sort: a.sort,
            guestDownload: a.guestDownload }
        : { enabled: true, title: '', subtitle: '', coverKey: '',
            defaultView: 'waterfall', sort: 'date-desc',
            guestDownload: true };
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
        for (const f of data.value || []) {
          const kind = albumMediaKind(f.key);
          if (kind === 'photo') {
            counts.photos++;
            if (covers.length < 12
                && ALBUM_COVER_EXT.has(fileExtension(f.key))) {
              covers.push(f.key);
            }
          } else if (kind === 'video') counts.videos++;
        }
        this.mediaCounts = counts;
        this.coverCandidates = covers;
        if (this.form.coverKey
            && !this.coverCandidates.includes(this.form.coverKey)) {
          this.coverCandidates.unshift(this.form.coverKey);
        }
      } catch (e) { /* 封面候选拉不到不阻塞设置 */ }
    },
    async save() {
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
        this.msg = this.form.enabled
          ? '已保存，打开该文件夹就是相册页'
          : '已保存，该文件夹恢复普通列表（不再继承上级相册）';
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
</style>
