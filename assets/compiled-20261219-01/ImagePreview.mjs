// Precompiled from assets/ImagePreview.vue by tools/build-frontend.mjs. Do not edit.

import { downloadUrl } from '/assets/main.mjs?v=20261219-01';
// 站内图片灯箱：同一文件夹的图片可上一张 / 下一张切换，
// 点图片在适应窗口与原始尺寸之间切换，左右方向键切换、Esc 关闭。
// 图片用 <img> 加载（不执行 SVG 里的脚本）；浏览器解不了的格式
// （如 tiff）显示站内错误 + 下载，不踢出站外。
const __sfc__ = {
  props: {
    images: { type: Array, required: true },
    index: { type: Number, default: 0 },
  },

  emits: ['close'],

  data() {
    return {
      currentIndex: this.index,
      failed: false,
      zoomed: false,
      touchStartX: 0,
      touchStartY: 0,
      // 滑动换图后浏览器可能仍合成一次 click：锁住它，不触发缩放。
      swipeLock: false,
    };
  },

  computed: {
    current() {
      return this.images[this.currentIndex] || {};
    },
  },

  watch: {
    index(v) {
      this.currentIndex = v;
      this.failed = false;
      this.zoomed = false;
    },
    images() {
      if (this.currentIndex >= this.images.length) this.currentIndex = 0;
      this.failed = false;
      this.zoomed = false;
    },
    currentIndex() {
      this.preloadNeighbors();
    },
  },

  mounted() {
    window.addEventListener('keydown', this.onKey);
    this.preloadNeighbors();
  },

  beforeUnmount() {
    window.removeEventListener('keydown', this.onKey);
  },

  methods: {
    downloadUrl,
    step(d) {
      const next = this.currentIndex + d;
      if (next < 0 || next >= this.images.length) return;
      this.currentIndex = next;
      this.failed = false;
      this.zoomed = false;
    },

    onKey(e) {
      if (e.key === 'ArrowLeft') this.step(-1);
      else if (e.key === 'ArrowRight') this.step(1);
      else if (e.key === 'Escape') this.$emit('close');
    },

    // 预加载相邻图：切换到下一张时图片已在缓存里，立即显示、不空白。
    preloadNeighbors() {
      const urls = [];
      if (this.currentIndex > 0) {
        const prev = this.images[this.currentIndex - 1];
        if (prev && prev.url) urls.push(prev.url);
      }
      if (this.currentIndex < this.images.length - 1) {
        const next = this.images[this.currentIndex + 1];
        if (next && next.url) urls.push(next.url);
      }
      urls.forEach((url) => {
        const im = new Image();
        im.src = url;
      });
    },

    onStageClick() {
      if (this.swipeLock) return;
      this.zoomed = !this.zoomed;
    },

    // 手机滑动换图：未放大时横滑 >60px 且横向主导则换图；放大时
    // 横滑留给图片自身的滚动（见 touch-action），不换图。
    onTouchStart(e) {
      const t = e.changedTouches && e.changedTouches[0];
      if (!t) return;
      this.touchStartX = t.clientX;
      this.touchStartY = t.clientY;
    },

    onTouchEnd(e) {
      if (this.zoomed) return;
      const t = e.changedTouches && e.changedTouches[0];
      if (!t) return;
      const dx = t.clientX - this.touchStartX;
      const dy = t.clientY - this.touchStartY;
      if (Math.abs(dx) > 60 && Math.abs(dx) > Math.abs(dy) * 1.5) {
        // 锁住随后可能合成的 click，免得换图后立刻被缩放。
        this.swipeLock = true;
        setTimeout(() => {
          this.swipeLock = false;
        }, 80);
        this.step(dx < 0 ? 1 : -1);
      }
    },
  },
};

import { toDisplayString as _toDisplayString, createElementVNode as _createElementVNode, openBlock as _openBlock, createElementBlock as _createElementBlock, createCommentVNode as _createCommentVNode, createTextVNode as _createTextVNode, normalizeClass as _normalizeClass, withModifiers as _withModifiers } from "vue"

const _hoisted_1 = { class: "image-top" }
const _hoisted_2 = ["title"]
const _hoisted_3 = { class: "image-count" }
const _hoisted_4 = ["href"]
const _hoisted_5 = ["disabled"]
const _hoisted_6 = ["src", "alt"]
const _hoisted_7 = {
  key: 1,
  class: "image-error"
}
const _hoisted_8 = /*#__PURE__*/_createTextVNode(" 浏览器无法显示该图片，请")
const _hoisted_9 = ["href"]
const _hoisted_10 = /*#__PURE__*/_createTextVNode("。 ")
const _hoisted_11 = ["disabled"]

function render(_ctx, _cache) {
  return (_openBlock(), _createElementBlock("div", {
    class: "image-preview",
    onClick: _cache[7] || (_cache[7] = _withModifiers($event => (_ctx.$emit('close')), ["self"]))
  }, [
    _createElementVNode("div", _hoisted_1, [
      _createElementVNode("span", {
        class: "image-name",
        title: _ctx.current.name
      }, _toDisplayString(_ctx.current.name), 9 /* TEXT, PROPS */, _hoisted_2),
      _createElementVNode("span", _hoisted_3, _toDisplayString(_ctx.currentIndex + 1) + " / " + _toDisplayString(_ctx.images.length), 1 /* TEXT */),
      _createElementVNode("a", {
        class: "image-btn",
        href: _ctx.downloadUrl(_ctx.current.url),
        download: ""
      }, "下载", 8 /* PROPS */, _hoisted_4),
      _createElementVNode("button", {
        class: "image-btn image-close",
        onClick: _cache[0] || (_cache[0] = $event => (_ctx.$emit('close'))),
        title: "关闭"
      }, "✕")
    ]),
    (_ctx.images.length > 1)
      ? (_openBlock(), _createElementBlock("button", {
          key: 0,
          class: "image-nav image-prev",
          disabled: _ctx.currentIndex === 0,
          onClick: _cache[1] || (_cache[1] = $event => (_ctx.step(-1))),
          title: "上一张"
        }, "‹", 8 /* PROPS */, _hoisted_5))
      : _createCommentVNode("v-if", true),
    _createElementVNode("div", {
      class: _normalizeClass(["image-stage", { zoomed: _ctx.zoomed }]),
      onClick: _cache[3] || (_cache[3] = (...args) => (_ctx.onStageClick && _ctx.onStageClick(...args))),
      onTouchstart: _cache[4] || (_cache[4] = (...args) => (_ctx.onTouchStart && _ctx.onTouchStart(...args))),
      onTouchend: _cache[5] || (_cache[5] = (...args) => (_ctx.onTouchEnd && _ctx.onTouchEnd(...args)))
    }, [
      (!_ctx.failed)
        ? (_openBlock(), _createElementBlock("img", {
            key: 0,
            src: _ctx.current.url,
            alt: _ctx.current.name,
            onError: _cache[2] || (_cache[2] = $event => (_ctx.failed = true))
          }, null, 40 /* PROPS, HYDRATE_EVENTS */, _hoisted_6))
        : (_openBlock(), _createElementBlock("div", _hoisted_7, [
            _hoisted_8,
            _createElementVNode("a", {
              href: _ctx.downloadUrl(_ctx.current.url),
              download: ""
            }, "下载后查看", 8 /* PROPS */, _hoisted_9),
            _hoisted_10
          ]))
    ], 34 /* CLASS, HYDRATE_EVENTS */),
    (_ctx.images.length > 1)
      ? (_openBlock(), _createElementBlock("button", {
          key: 1,
          class: "image-nav image-next",
          disabled: _ctx.currentIndex === _ctx.images.length - 1,
          onClick: _cache[6] || (_cache[6] = $event => (_ctx.step(1))),
          title: "下一张"
        }, "›", 8 /* PROPS */, _hoisted_11))
      : _createCommentVNode("v-if", true)
  ]))
}
__sfc__.render = render;

export default __sfc__;
