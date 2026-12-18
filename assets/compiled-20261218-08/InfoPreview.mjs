// Precompiled from assets/InfoPreview.vue by tools/build-frontend.mjs. Do not edit.

// 兜底卡片：所有没有专属查看器的格式点开都落到这里，站内展示
// 文件信息 + 下载，绝不踢出站外、不留空白页。
// Office 文档、压缩包、可执行文件与未知格式目前只给下载入口，
// 不在站内渲染（渲染它们需要重型第三方库，且 HTML 类文件以内嵌
// 方式打开会有脚本注入风险，统一走下载最安全）。
// 设计：与复制 toast 同一语言——original 青绿液态玻璃、starship
// 深空玻璃+青色辉光；主操作实心高对比，文字双皮肤均达 WCAG AA。
// （旧版按钮写死星际近白字 #e6edf3，白底上对比度仅 1.18:1，
// 「下载/关闭」几乎看不见，用户截图实证后重做。）
import Dialog from './Dialog.mjs';
import { downloadUrl } from '/assets/main.mjs?v=20261218-08';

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

const __sfc__ = {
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

import { createElementVNode as _createElementVNode, openBlock as _openBlock, createElementBlock as _createElementBlock, toDisplayString as _toDisplayString, normalizeClass as _normalizeClass, createCommentVNode as _createCommentVNode, resolveComponent as _resolveComponent, withCtx as _withCtx, createBlock as _createBlock } from "vue"

const _hoisted_1 = ["aria-label"]
const _hoisted_2 = /*#__PURE__*/_createElementVNode("svg", {
  viewBox: "0 0 24 24",
  "aria-hidden": "true"
}, [
  /*#__PURE__*/_createElementVNode("path", { d: "M6 6 L18 18 M18 6 L6 18" })
], -1 /* HOISTED */)
const _hoisted_3 = [
  _hoisted_2
]
const _hoisted_4 = /*#__PURE__*/_createElementVNode("svg", { viewBox: "0 0 24 24" }, [
  /*#__PURE__*/_createElementVNode("path", { d: "M7 3h7l5 5v13a1 1 0 0 1-1 1H7a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1z" }),
  /*#__PURE__*/_createElementVNode("path", { d: "M14 3v5h5" })
], -1 /* HOISTED */)
const _hoisted_5 = ["title"]
const _hoisted_6 = { class: "info-chips" }
const _hoisted_7 = {
  key: 0,
  class: "info-chip"
}
const _hoisted_8 = { class: "info-chip" }
const _hoisted_9 = { class: "info-note" }
const _hoisted_10 = { class: "info-actions" }
const _hoisted_11 = ["href"]
const _hoisted_12 = /*#__PURE__*/_createElementVNode("svg", {
  viewBox: "0 0 24 24",
  "aria-hidden": "true"
}, [
  /*#__PURE__*/_createElementVNode("path", { d: "M12 4v11m0 0 4.5-4.5M12 15 7.5 10.5M5 20h14" })
], -1 /* HOISTED */)
const _hoisted_13 = { class: "info-actions-row" }
const _hoisted_14 = ["href"]

function render(_ctx, _cache) {
  const _component_Dialog = _resolveComponent("Dialog")

  return (_openBlock(), _createBlock(_component_Dialog, {
    "model-value": true,
    "aria-label": "文件信息",
    "onUpdate:modelValue": _cache[2] || (_cache[2] = $event => (_ctx.$emit('close')))
  }, {
    default: _withCtx(() => [
      _createElementVNode("div", {
        class: "info-preview",
        role: "dialog",
        "aria-modal": "true",
        "aria-label": _ctx.file.name
      }, [
        _createElementVNode("button", {
          class: "info-close",
          onClick: _cache[0] || (_cache[0] = $event => (_ctx.$emit('close'))),
          "aria-label": "关闭",
          title: "关闭"
        }, _hoisted_3),
        _createElementVNode("div", {
          class: _normalizeClass(["info-badge", 'info-badge-' + _ctx.category]),
          "aria-hidden": "true"
        }, [
          _hoisted_4,
          _createElementVNode("span", null, _toDisplayString(_ctx.extLabel), 1 /* TEXT */)
        ], 2 /* CLASS */),
        _createElementVNode("div", {
          class: "info-name",
          title: _ctx.file.name
        }, _toDisplayString(_ctx.file.name), 9 /* TEXT, PROPS */, _hoisted_5),
        _createElementVNode("div", _hoisted_6, [
          (_ctx.file.sizeText)
            ? (_openBlock(), _createElementBlock("span", _hoisted_7, _toDisplayString(_ctx.file.sizeText), 1 /* TEXT */))
            : _createCommentVNode("v-if", true),
          _createElementVNode("span", _hoisted_8, _toDisplayString(_ctx.typeLabel), 1 /* TEXT */)
        ]),
        _createElementVNode("div", _hoisted_9, _toDisplayString(_ctx.note), 1 /* TEXT */),
        _createElementVNode("div", _hoisted_10, [
          (!_ctx.file.noDownload)
            ? (_openBlock(), _createElementBlock("a", {
                key: 0,
                class: "info-btn info-btn-primary",
                href: _ctx.downloadUrl(_ctx.file.url),
                download: ""
              }, [
                _hoisted_12,
                _createElementVNode("span", null, "下载" + _toDisplayString(_ctx.file.sizeText ? ' · ' + _ctx.file.sizeText : ''), 1 /* TEXT */)
              ], 8 /* PROPS */, _hoisted_11))
            : _createCommentVNode("v-if", true),
          _createElementVNode("div", _hoisted_13, [
            (_ctx.file.webViewLink)
              ? (_openBlock(), _createElementBlock("a", {
                  key: 0,
                  class: "info-btn info-btn-secondary",
                  href: _ctx.file.webViewLink,
                  target: "_blank",
                  rel: "noopener"
                }, "在 Google Drive 中打开", 8 /* PROPS */, _hoisted_14))
              : _createCommentVNode("v-if", true),
            _createElementVNode("button", {
              class: "info-btn info-btn-ghost",
              onClick: _cache[1] || (_cache[1] = $event => (_ctx.$emit('close')))
            }, "关闭")
          ])
        ])
      ], 8 /* PROPS */, _hoisted_1)
    ]),
    _: 1 /* STABLE */
  }))
}
__sfc__.render = render;

export default __sfc__;
