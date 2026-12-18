<template>
  <Dialog :model-value="true" aria-label="文件信息" @update:model-value="$emit('close')">
    <div class="info-preview" role="dialog" aria-modal="true" :aria-label="file.name">
      <button class="info-close" @click="$emit('close')" aria-label="关闭" title="关闭">
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6 L18 18 M18 6 L6 18"/></svg>
      </button>
      <div class="info-badge" :class="'info-badge-' + category" aria-hidden="true">
        <svg viewBox="0 0 24 24"><path d="M7 3h7l5 5v13a1 1 0 0 1-1 1H7a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1z"/><path d="M14 3v5h5"/></svg>
        <span>{{ extLabel }}</span>
      </div>
      <div class="info-name" :title="file.name">{{ file.name }}</div>
      <div class="info-chips">
        <span v-if="file.sizeText" class="info-chip">{{ file.sizeText }}</span>
        <span class="info-chip">{{ typeLabel }}</span>
      </div>
      <div class="info-note">{{ note }}</div>
      <div class="info-actions">
        <a v-if="!file.noDownload" class="info-btn info-btn-primary" :href="downloadUrl(file.url)" download>
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 4v11m0 0 4.5-4.5M12 15 7.5 10.5M5 20h14"/></svg>
          <span>下载{{ file.sizeText ? ' · ' + file.sizeText : '' }}</span>
        </a>
        <div class="info-actions-row">
          <a v-if="file.webViewLink" class="info-btn info-btn-secondary" :href="file.webViewLink" target="_blank" rel="noopener">在 Google Drive 中打开</a>
          <button class="info-btn info-btn-ghost" @click="$emit('close')">关闭</button>
        </div>
      </div>
    </div>
  </Dialog>
</template>

<script>
// 兜底卡片：所有没有专属查看器的格式点开都落到这里，站内展示
// 文件信息 + 下载，绝不踢出站外、不留空白页。
// Office 文档、压缩包、可执行文件与未知格式目前只给下载入口，
// 不在站内渲染（渲染它们需要重型第三方库，且 HTML 类文件以内嵌
// 方式打开会有脚本注入风险，统一走下载最安全）。
// 设计：与复制 toast 同一语言——original 青绿液态玻璃、starship
// 深空玻璃+青色辉光；主操作实心高对比，文字双皮肤均达 WCAG AA。
// （旧版按钮写死星际近白字 #e6edf3，白底上对比度仅 1.18:1，
// 「下载/关闭」几乎看不见，用户截图实证后重做。）
import Dialog from './Dialog.vue';
import { downloadUrl } from '/assets/main.mjs';

const EXT_TYPES = {
  apk: ['Android 安装包', 'apk'],
  exe: ['Windows 程序', 'exe'], msi: ['Windows 安装包', 'exe'],
  dmg: ['macOS 镜像', 'exe'], pkg: ['macOS 安装包', 'exe'],
  bat: ['批处理脚本', 'exe'], sh: ['Shell 脚本', 'exe'],
  zip: ['ZIP 压缩包', 'zip'], rar: ['RAR 压缩包', 'zip'],
  '7z': ['7z 压缩包', 'zip'], tar: ['TAR 归档', 'zip'],
  gz: ['GZIP 压缩包', 'zip'], bz2: ['BZIP2 压缩包', 'zip'],
  xz: ['XZ 压缩包', 'zip'],
  doc: ['Word 文档', 'doc'], docx: ['Word 文档', 'doc'],
  xls: ['Excel 表格', 'xls'], xlsx: ['Excel 表格', 'xls'],
  ppt: ['PowerPoint 演示', 'ppt'], pptx: ['PowerPoint 演示', 'ppt'],
  odt: ['OpenDocument 文档', 'doc'], ods: ['OpenDocument 表格', 'xls'],
  odp: ['OpenDocument 演示', 'ppt'],
  pages: ['Pages 文档', 'doc'], numbers: ['Numbers 表格', 'xls'],
  key: ['Keynote 演示', 'ppt'],
  pdf: ['PDF 文档', 'pdf'],
};

export default {
  components: { Dialog },

  props: {
    file: { type: Object, required: true },
  },

  emits: ['close'],

  methods: {
    downloadUrl,
  },

  computed: {
    ext() {
      const name = this.file.name || '';
      const i = name.lastIndexOf('.');
      return i > 0 ? name.slice(i + 1).toLowerCase() : '';
    },
    extLabel() {
      return (this.ext || 'FILE').toUpperCase().slice(0, 5);
    },
    category() {
      const hit = EXT_TYPES[this.ext];
      return hit ? hit[1] : 'other';
    },
    typeLabel() {
      const hit = EXT_TYPES[this.ext];
      if (hit) return hit[0];
      const type = this.file.type || '';
      if (type.startsWith('application/vnd.google-apps.')) return 'Google 原生文件';
      if (type === 'application/octet-stream') return '未知类型文件';
      return type || '未知类型';
    },
    note() {
      // Google 原生文档（表单等无导出格式）：站内无法下载/预览，
      // 请去 Google Drive 打开。
      if (this.file.noDownload) {
        return '这是 Google 原生文件，无法直接下载或站内预览，请在 Google Drive 中打开。';
      }
      if (['doc', 'docx', 'xls', 'xlsx', 'ppt', 'pptx', 'odt', 'ods', 'odp', 'pages', 'numbers', 'key'].includes(this.ext)) {
        return 'Office 文档暂不支持站内渲染，下载后即可查看。';
      }
      if (['zip', 'rar', '7z', 'tar', 'gz', 'bz2', 'xz'].includes(this.ext)) {
        return '压缩包暂不支持站内解压预览，下载后即可查看。';
      }
      if (this.ext === 'apk') {
        return 'Android 安装包不支持预览，下载后在手机上安装。';
      }
      if (['exe', 'msi', 'dmg', 'pkg', 'bat', 'sh'].includes(this.ext)) {
        return '可执行文件不支持预览，下载后即可使用。';
      }
      return '该格式暂不支持站内预览，下载后即可查看。';
    },
  },
};
</script>

<style>
.info-preview {
  position: relative;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 12px;
  box-sizing: border-box;
  width: min(400px, calc(100vw - 72px));
  padding: 30px 24px 22px;
  text-align: center;
  color: #173f45;
}
.info-close {
  position: absolute;
  top: 10px;
  right: 10px;
  width: 38px;
  height: 38px;
  border: none;
  border-radius: 50%;
  background: rgba(57, 144, 155, 0.10);
  color: #256b73;
  cursor: pointer;
  display: flex;
  align-items: center;
  justify-content: center;
}
.info-close svg {
  width: 17px;
  height: 17px;
  fill: none;
  stroke: currentColor;
  stroke-width: 2.4;
  stroke-linecap: round;
}
.info-close:hover { background: rgba(57, 144, 155, 0.20); }
.info-badge {
  width: 78px;
  height: 78px;
  border-radius: 22px;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 1px;
  color: #fff;
  background: linear-gradient(145deg, #64748b, #475569);
  box-shadow: 0 12px 26px rgba(15, 40, 55, 0.28), inset 0 1px 0 rgba(255, 255, 255, 0.45);
}
.info-badge svg {
  width: 30px;
  height: 30px;
  fill: none;
  stroke: currentColor;
  stroke-width: 1.8;
  stroke-linecap: round;
  stroke-linejoin: round;
}
.info-badge span {
  font-size: 13px;
  font-weight: 800;
  letter-spacing: 0.06em;
}
.info-badge-apk { background: linear-gradient(145deg, #2e9e52, #1f7a3d); }
.info-badge-exe { background: linear-gradient(145deg, #3b82f6, #2563eb); }
.info-badge-zip { background: linear-gradient(145deg, #d97706, #b45309); }
.info-badge-doc { background: linear-gradient(145deg, #2563eb, #1d4ed8); }
.info-badge-xls { background: linear-gradient(145deg, #16a34a, #15803d); }
.info-badge-ppt { background: linear-gradient(145deg, #ea580c, #c2410c); }
.info-badge-pdf { background: linear-gradient(145deg, #dc2626, #b91c1c); }
.info-name {
  max-width: 100%;
  font-size: 18px;
  font-weight: 700;
  line-height: 1.4;
  overflow-wrap: anywhere;
  display: -webkit-box;
  -webkit-line-clamp: 3;
  -webkit-box-orient: vertical;
  overflow: hidden;
}
.info-chips {
  display: flex;
  flex-wrap: wrap;
  justify-content: center;
  gap: 8px;
}
.info-chip {
  padding: 4px 12px;
  border-radius: 999px;
  font-size: 13px;
  font-weight: 600;
  color: #256b73;
  background: rgba(57, 144, 155, 0.12);
  border: 1px solid rgba(57, 144, 155, 0.28);
}
.info-note {
  color: #3d5a61;
  font-size: 14px;
  line-height: 1.65;
}
.info-actions {
  display: flex;
  flex-direction: column;
  gap: 10px;
  width: 100%;
  margin-top: 6px;
}
.info-actions-row {
  display: flex;
  gap: 10px;
}
.info-actions-row .info-btn { flex: 1; }
.info-btn {
  box-sizing: border-box;
  min-height: 48px;
  padding: 10px 18px;
  border-radius: 16px;
  font-size: 15px;
  font-weight: 650;
  text-decoration: none;
  cursor: pointer;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 8px;
  transition: transform 0.15s ease, box-shadow 0.2s ease, background 0.2s ease;
}
.info-btn:active { transform: scale(0.985); }
.info-btn:focus-visible, .info-close:focus-visible {
  outline: 2px solid #256b73;
  outline-offset: 2px;
}
.info-btn-primary {
  min-height: 54px;
  font-size: 16px;
  color: #fff;
  background: linear-gradient(135deg, #2c7d86, #256b73);
  border: 1px solid rgba(37, 107, 115, 0.55);
  box-shadow: 0 10px 24px rgba(44, 125, 134, 0.38), inset 0 1px 0 rgba(255, 255, 255, 0.35);
}
.info-btn-primary:hover {
  box-shadow: 0 12px 28px rgba(44, 125, 134, 0.48), inset 0 1px 0 rgba(255, 255, 255, 0.35);
}
.info-btn-primary svg {
  width: 20px;
  height: 20px;
  fill: none;
  stroke: currentColor;
  stroke-width: 2.2;
  stroke-linecap: round;
  stroke-linejoin: round;
}
.info-btn-secondary {
  color: #256b73;
  background: rgba(57, 144, 155, 0.10);
  border: 1.5px solid rgba(37, 107, 115, 0.45);
}
.info-btn-ghost {
  color: #3d5a61;
  background: transparent;
  border: 1.5px solid rgba(61, 90, 97, 0.35);
}
.info-btn-secondary:hover, .info-btn-ghost:hover {
  background: rgba(57, 144, 155, 0.16);
}
@media (max-width: 480px) {
  .info-preview { padding: 26px 18px 18px; }
  .info-actions-row { flex-direction: column; }
  .info-actions-row .info-btn { width: 100%; }
}
/* starship：深空玻璃 + 青色/紫罗兰辉光，与复制 toast 同一语言。 */
html[data-skin="starship"] .info-preview { color: #e8f6ff; }
html[data-skin="starship"] .info-close {
  background: rgba(0, 229, 255, 0.10);
  color: #a5f3fc;
}
html[data-skin="starship"] .info-close:hover { background: rgba(0, 229, 255, 0.20); }
html[data-skin="starship"] .info-badge {
  box-shadow: 0 0 24px rgba(0, 229, 255, 0.28), 0 12px 28px rgba(0, 0, 0, 0.5),
    inset 0 1px 0 rgba(255, 255, 255, 0.45);
}
html[data-skin="starship"] .info-chip {
  color: #a5f3fc;
  background: rgba(0, 229, 255, 0.10);
  border-color: rgba(0, 229, 255, 0.38);
}
html[data-skin="starship"] .info-note { color: #c9d1d9; }
html[data-skin="starship"] .info-btn-primary {
  color: #0b0630;
  background: linear-gradient(135deg, #00e5ff, #a78bfa);
  border-color: transparent;
  box-shadow: 0 0 26px rgba(0, 229, 255, 0.45), 0 10px 24px rgba(124, 58, 237, 0.35);
}
/* 描边必须写全：skin-starship.css 的 html[data-skin] button
   全局 border:none 特异性高于单类选择器，只写 border-color 会被盖掉。 */
html[data-skin="starship"] .info-btn-secondary {
  color: #e8f6ff;
  background: rgba(255, 255, 255, 0.07);
  border: 1.5px solid rgba(0, 229, 255, 0.45);
}
html[data-skin="starship"] .info-btn-ghost {
  color: #c9d1d9;
  background: transparent;
  border: 1.5px solid rgba(201, 209, 217, 0.45);
}
html[data-skin="starship"] .info-btn-secondary:hover,
html[data-skin="starship"] .info-btn-ghost:hover {
  background: rgba(0, 229, 255, 0.14);
}
html[data-skin="starship"] .info-btn:focus-visible,
html[data-skin="starship"] .info-close:focus-visible {
  outline-color: #00e5ff;
}
@media (prefers-reduced-motion: reduce) {
  .info-btn { transition: none; }
}
</style>
