// Precompiled from assets/TextPreview.vue by tools/build-frontend.mjs. Do not edit.

import { copyTextToClipboard, downloadUrl, showPanToast } from '/assets/main.mjs?v=20261218-08';

// 站内文本 / Markdown 查看器。
// - 纯文本用插值渲染（Vue 自动转义，绝不走 v-html）。
// - Markdown 用内置渲染器：先全文转义，再只生成白名单标签
//   （标题/粗斜体/代码/链接/图片/列表/引用/表格/分割线），
//   链接只放行 http/https/mailto 与站内锚点，图片只放行 http/https，
//   不引任何第三方渲染库，不执行文件里的脚本。
// - 超大文件（>5MB）不拉取全文，只给下载入口。
function escapeHtml(s) {
  return s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function renderInline(s) {
  const codes = [];
  let out = s.replace(/`([^`\n]+)`/g, (_, c) => {
    codes.push(c);
    return '\u0000' + (codes.length - 1) + '\u0000';
  });
  out = out.replace(/!\[([^\]]*)\]\((https?:[^)\s]+)\)/g, '<img alt="$1" src="$2">');
  out = out.replace(
    /\[([^\]]+)\]\((https?:[^)\s]+|mailto:[^)\s]+|#[^)\s]*)\)/g,
    '<a href="$2" target="_blank" rel="noopener">$1</a>'
  );
  out = out.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');
  out = out.replace(/__([^_]+)__/g, '<strong>$1</strong>');
  out = out.replace(/\*([^*]+)\*/g, '<em>$1</em>');
  out = out.replace(/_([^_]+)_/g, '<em>$1</em>');
  out = out.replace(/\u0000(\d+)\u0000/g, (_, i) => '<code>' + codes[+i] + '</code>');
  return out;
}

function renderMarkdown(src) {
  const lines = src.replace(/\r\n?/g, '\n').split('\n');
  let html = '';
  let i = 0;
  const isTableSep = (l) => /^\s*\|?[\s:|-]+\|?\s*$/.test(l) && l.includes('-');
  while (i < lines.length) {
    const line = lines[i];
    if (line.startsWith('```')) {
      const buf = [];
      i += 1;
      while (i < lines.length && !lines[i].startsWith('```')) {
        buf.push(escapeHtml(lines[i]));
        i += 1;
      }
      i += 1;
      html += '<pre><code>' + buf.join('\n') + '</code></pre>';
      continue;
    }
    const heading = line.match(/^(#{1,6})\s+(.*)$/);
    if (heading) {
      html += '<h' + heading[1].length + '>' + renderInline(escapeHtml(heading[2])) + '</h' + heading[1].length + '>';
      i += 1;
      continue;
    }
    if (/^\s*(-{3,}|\*{3,}|_{3,})\s*$/.test(line)) {
      html += '<hr>';
      i += 1;
      continue;
    }
    if (/^\s*>/.test(line)) {
      const buf = [];
      while (i < lines.length && /^\s*>/.test(lines[i])) {
        buf.push(lines[i].replace(/^\s*>\s?/, ''));
        i += 1;
      }
      html += '<blockquote>' + buf.map((l) => renderInline(escapeHtml(l))).join('<br>') + '</blockquote>';
      continue;
    }
    if (/^\s*([-*+]|\d+[.)])\s+/.test(line)) {
      const items = [];
      while (i < lines.length && /^\s*([-*+]|\d+[.)])\s+/.test(lines[i])) {
        const m = lines[i].match(/^\s*([-*+]|\d+[.)])\s+(.*)$/);
        items.push({ ordered: /\d/.test(m[1]), text: m[2] });
        i += 1;
      }
      const ordered = items[0].ordered;
      const tag = ordered ? 'ol' : 'ul';
      html += '<' + tag + '>' + items.map((it) => '<li>' + renderInline(escapeHtml(it.text)) + '</li>').join('') + '</' + tag + '>';
      continue;
    }
    if (line.includes('|') && i + 1 < lines.length && isTableSep(lines[i + 1])) {
      const cells = (l) => l.trim().replace(/^\||\|$/g, '').split('|').map((c) => c.trim());
      const head = cells(line);
      i += 2;
      const rows = [];
      while (i < lines.length && lines[i].includes('|') && lines[i].trim() !== '') {
        rows.push(cells(lines[i]));
        i += 1;
      }
      html += '<table><thead><tr>' + head.map((c) => '<th>' + renderInline(escapeHtml(c)) + '</th>').join('') + '</tr></thead><tbody>';
      rows.forEach((r) => {
        html += '<tr>' + r.map((c) => '<td>' + renderInline(escapeHtml(c)) + '</td>').join('') + '</tr>';
      });
      html += '</tbody></table>';
      continue;
    }
    if (line.trim() === '') {
      i += 1;
      continue;
    }
    const buf = [];
    while (
      i < lines.length && lines[i].trim() !== '' &&
      !lines[i].startsWith('```') && !lines[i].match(/^(#{1,6})\s+/) &&
      !/^\s*([-*+]|\d+[.)])\s+/.test(lines[i]) && !/^\s*>/.test(lines[i])
    ) {
      buf.push(lines[i]);
      i += 1;
    }
    html += '<p>' + buf.map((l) => renderInline(escapeHtml(l))).join('<br>') + '</p>';
  }
  return html;
}

const __sfc__ = {
  props: {
    url: { type: String, required: true },
    name: { type: String, default: '' },
    isMarkdown: { type: Boolean, default: false },
    size: { type: Number, default: 0 },
    playerVisible: { type: Boolean, default: false },
    // 挂载内文本文件时 App.vue 传 true，才显示“编辑”按钮。
    editable: { type: Boolean, default: false },
    saving: { type: Boolean, default: false },
  },

  emits: ['close', 'save'],

  data() {
    return {
      status: 'loading',
      rawText: '',
      truncated: false,
      copied: false,
      // 编辑态：编辑的是原始文本（Markdown 编辑的也是源码，不是渲染后的 HTML）。
      editing: false,
      editText: '',
    };
  },

  computed: {
    loaded() {
      return this.status === 'ready';
    },
    // 编辑按钮的出现条件：App.vue 已 gate 挂载内 + 文本 + ≤500KB；
    // 这里再 gate 全文已加载且未截断（超过 500KB 拉到的不是全文，
    // 编辑会丢内容，宁可不给编）。
    canEdit() {
      return this.editable && this.status === 'ready' && !this.truncated && !this.tooLarge;
    },
    tooLarge() {
      return this.size > 5 * 1024 * 1024;
    },
    sizeText() {
      const s = this.size;
      if (s >= 1024 * 1024) return (s / 1024 / 1024).toFixed(1) + ' MB';
      if (s >= 1024) return (s / 1024).toFixed(1) + ' KB';
      return s + ' B';
    },
    displayText() {
      return this.rawText;
    },
    renderedHtml() {
      return this.isMarkdown ? renderMarkdown(this.rawText) : '';
    },
  },

  watch: {
    url() {
      this.load();
    },
  },

  created() {
    this.load();
  },

  methods: {
    downloadUrl,
    load() {
      this.status = 'loading';
      this.rawText = '';
      this.truncated = false;
      this.copied = false;
      this.editing = false;
      this.editText = '';
      if (this.tooLarge) {
        this.status = 'ready';
        return;
      }
      fetch(this.url)
        .then((r) => {
          if (!r.ok) throw new Error('fetch failed');
          return r.text();
        })
        .then((t) => {
          if (t.length > 500000) {
            this.rawText = t.slice(0, 500000);
            this.truncated = true;
          } else {
            this.rawText = t;
          }
          this.status = 'ready';
        })
        .catch(() => {
          this.status = 'error';
        });
    },

    // 复制全文：走共享剪贴板助手（writeText/ClipboardItem/execCommand
    // 三级回落），成功与失败都出同款 toast，绝不静默吞掉失败
    // （旧写法 catch 空转，iOS 上点完无反应也无提示）。
    async copyText() {
      const text = this.rawText;
      if (!text) return;
      const ok = await copyTextToClipboard(text);
      if (ok) {
        this.copied = true;
        setTimeout(() => { this.copied = false; }, 2000);
        showPanToast('文本已复制', 'success', '粘贴即可使用');
      } else {
        this.copied = false;
        showPanToast('自动复制没成功', 'error', '请长按选择文本手动复制');
      }
    },

    // 编辑态：只改本地文本，不自己发 PUT——保存时 $emit('save')，
    // 由 App.vue 统一走 davFetch（冲突检测 + PUT 覆盖）。
    startEdit() {
      if (!this.canEdit) return;
      this.editText = this.rawText;
      this.editing = true;
    },

    cancelEdit() {
      if (this.editText !== this.rawText) {
        if (!window.confirm('放弃未保存的修改？')) return;
      }
      this.editing = false;
      this.editText = '';
    },

    saveEdit() {
      if (this.saving) return;
      this.$emit('save', this.editText);
      // 保存成功后 App.vue 会把 :key +1 强制重新拉取，editing 随之复位；
      // 保存失败时保持编辑态，让用户改完再试。
    },
  },
};

import { toDisplayString as _toDisplayString, createElementVNode as _createElementVNode, Fragment as _Fragment, openBlock as _openBlock, createElementBlock as _createElementBlock, createCommentVNode as _createCommentVNode, createTextVNode as _createTextVNode, vModelText as _vModelText, withDirectives as _withDirectives, normalizeStyle as _normalizeStyle } from "vue"

const _hoisted_1 = { class: "text-head" }
const _hoisted_2 = ["title"]
const _hoisted_3 = ["disabled"]
const _hoisted_4 = ["href"]
const _hoisted_5 = {
  key: 0,
  class: "text-state"
}
const _hoisted_6 = {
  key: 1,
  class: "text-state"
}
const _hoisted_7 = /*#__PURE__*/_createTextVNode(" 加载失败，请")
const _hoisted_8 = ["href"]
const _hoisted_9 = /*#__PURE__*/_createTextVNode("。 ")
const _hoisted_10 = {
  key: 2,
  class: "text-state"
}
const _hoisted_11 = ["href"]
const _hoisted_12 = /*#__PURE__*/_createTextVNode("。 ")
const _hoisted_13 = ["innerHTML"]
const _hoisted_14 = {
  key: 5,
  class: "text-body"
}
const _hoisted_15 = {
  key: 6,
  class: "text-truncated"
}

function render(_ctx, _cache) {
  return (_openBlock(), _createElementBlock("div", {
    class: "text-preview",
    style: _normalizeStyle({ bottom: _ctx.playerVisible ? '64px' : '0' })
  }, [
    _createElementVNode("div", _hoisted_1, [
      _createElementVNode("span", {
        class: "text-name",
        title: _ctx.name
      }, _toDisplayString(_ctx.name), 9 /* TEXT, PROPS */, _hoisted_2),
      (_ctx.editing)
        ? (_openBlock(), _createElementBlock(_Fragment, { key: 0 }, [
            _createElementVNode("button", {
              class: "text-btn text-save",
              onClick: _cache[0] || (_cache[0] = (...args) => (_ctx.saveEdit && _ctx.saveEdit(...args))),
              disabled: _ctx.saving
            }, _toDisplayString(_ctx.saving ? '保存中…' : '保存'), 9 /* TEXT, PROPS */, _hoisted_3),
            _createElementVNode("button", {
              class: "text-btn",
              onClick: _cache[1] || (_cache[1] = (...args) => (_ctx.cancelEdit && _ctx.cancelEdit(...args)))
            }, "取消")
          ], 64 /* STABLE_FRAGMENT */))
        : (_openBlock(), _createElementBlock(_Fragment, { key: 1 }, [
            (_ctx.canEdit)
              ? (_openBlock(), _createElementBlock("button", {
                  key: 0,
                  class: "text-btn",
                  onClick: _cache[2] || (_cache[2] = (...args) => (_ctx.startEdit && _ctx.startEdit(...args)))
                }, "编辑"))
              : _createCommentVNode("v-if", true),
            (_ctx.loaded)
              ? (_openBlock(), _createElementBlock("button", {
                  key: 1,
                  class: "text-btn",
                  onClick: _cache[3] || (_cache[3] = (...args) => (_ctx.copyText && _ctx.copyText(...args)))
                }, _toDisplayString(_ctx.copied ? '已复制' : '复制'), 1 /* TEXT */))
              : _createCommentVNode("v-if", true),
            _createElementVNode("a", {
              class: "text-btn",
              href: _ctx.downloadUrl(_ctx.url),
              download: ""
            }, "下载", 8 /* PROPS */, _hoisted_4)
          ], 64 /* STABLE_FRAGMENT */)),
      _createElementVNode("button", {
        class: "text-btn text-close",
        onClick: _cache[4] || (_cache[4] = $event => (_ctx.$emit('close'))),
        title: "关闭预览"
      }, "✕")
    ]),
    (_ctx.status === 'loading')
      ? (_openBlock(), _createElementBlock("div", _hoisted_5, "加载中…"))
      : (_ctx.status === 'error')
        ? (_openBlock(), _createElementBlock("div", _hoisted_6, [
            _hoisted_7,
            _createElementVNode("a", {
              href: _ctx.downloadUrl(_ctx.url),
              download: ""
            }, "下载后查看", 8 /* PROPS */, _hoisted_8),
            _hoisted_9
          ]))
        : (_ctx.tooLarge)
          ? (_openBlock(), _createElementBlock("div", _hoisted_10, [
              _createTextVNode(" 文件过大（" + _toDisplayString(_ctx.sizeText) + "），站内不直接渲染，请", 1 /* TEXT */),
              _createElementVNode("a", {
                href: _ctx.downloadUrl(_ctx.url),
                download: ""
              }, "下载后查看", 8 /* PROPS */, _hoisted_11),
              _hoisted_12
            ]))
          : (_ctx.editing)
            ? _withDirectives((_openBlock(), _createElementBlock("textarea", {
                key: 3,
                class: "text-edit",
                "onUpdate:modelValue": _cache[5] || (_cache[5] = $event => ((_ctx.editText) = $event)),
                spellcheck: "false"
              }, null, 512 /* NEED_PATCH */)), [
                [_vModelText, _ctx.editText]
              ])
            : (_ctx.isMarkdown)
              ? (_openBlock(), _createElementBlock("div", {
                  key: 4,
                  class: "text-md",
                  innerHTML: _ctx.renderedHtml
                }, null, 8 /* PROPS */, _hoisted_13))
              : (_openBlock(), _createElementBlock("pre", _hoisted_14, _toDisplayString(_ctx.displayText), 1 /* TEXT */)),
    (_ctx.truncated)
      ? (_openBlock(), _createElementBlock("div", _hoisted_15, "内容过长，仅显示前 500KB。"))
      : _createCommentVNode("v-if", true)
  ], 4 /* STYLE */))
}
__sfc__.render = render;

export default __sfc__;
