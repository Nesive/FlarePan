// Precompiled from assets/VideoPlayer.vue by tools/build-frontend.mjs. Do not edit.

import { downloadUrl } from '/assets/main.mjs?v=20261218-07';
// 站内视频播放器（与音频播放器同款挂载方式）：
// - 挂在 App 根级，不随文件夹切换卸载；打开时不压历史，
//   因此网页前进/后退只换文件夹，绝不中断播放；
// - 默认居中显示（不遮罩，仍可翻文件夹、视频不会停），
//   点“小窗”缩到右下角，点“居中”回到居中；全屏与两种
//   形态正交，退出全屏回到切换前的形态；
// - 整页刷新或进 /admin 仍会中断（文档重载边界，与音频一致）；
// - 同一时间只播一种媒体：打开视频会关掉音频条，打开音频会关掉视频。
const __sfc__ = {
  props: {
    src: {
      type: String,
      required: true,
    },
    name: {
      type: String,
      default: '',
    },
    // R2 里的源文件 key（App 传入）；转码请求用它，不从 URL 反推。
    sourceKey: {
      type: String,
      default: '',
    },
  },

  emits: ['close'],

  data() {
    return {
      // center：居中大窗（默认）；mini：右下角小窗。
      mode: 'center',
      isFullscreen: false,
      hasError: false,
      // 实际在播的地址：初始为原片，转码就绪后切到转码版。
      currentSrc: this.src,
      // 转码轮询中；转码版也播错时不再循环回转码。
      transcoding: false,
      transcodeFailed: false,
      transcodeTried: false,
      transcodeTimer: null,
    };
  },

  watch: {
    // 切到另一个视频时复位错误与转码态（此前旧态会残留到新视频）。
    src(newSrc) {
      this.stopTranscodePoll();
      this.hasError = false;
      this.transcoding = false;
      this.transcodeFailed = false;
      this.transcodeTried = false;
      this.currentSrc = newSrc;
    },
  },

  mounted() {
    document.addEventListener('fullscreenchange', this.onFullscreenChange);
    document.addEventListener('webkitfullscreenchange', this.onFullscreenChange);
  },

  beforeUnmount() {
    document.removeEventListener('fullscreenchange', this.onFullscreenChange);
    document.removeEventListener('webkitfullscreenchange', this.onFullscreenChange);
    this.stopTranscodePoll();
    // 关闭时若正处全屏，先退出，避免关窗后屏幕还停在全屏态。
    if (this.isFullscreen && document.exitFullscreen) {
      document.exitFullscreen().catch(() => {});
    }
  },

  methods: {
    downloadUrl,
    onFullscreenChange() {
      this.isFullscreen = !!(
        document.fullscreenElement || document.webkitFullscreenElement
      );
    },

    toggleFullscreen() {
      if (this.isFullscreen) {
        const exit =
          document.exitFullscreen || document.webkitExitFullscreen;
        if (exit) exit.call(document).catch(() => {});
        return;
      }
      const box = this.$refs.box;
      const video = this.$refs.video;
      const request =
        (box && (box.requestFullscreen || box.webkitRequestFullscreen)) ||
        null;
      if (request) {
        request.call(box).catch(() => {});
      } else if (video && video.webkitEnterFullscreen) {
        // iOS Safari 不支持任意元素全屏，退回视频原生全屏。
        video.webkitEnterFullscreen();
      }
    },

    onError() {
      // 转码版也播错，或轮询中再次报错：不再循环，直接显示失败。
      if (this.transcoding || this.transcodeTried) {
        this.transcoding = false;
        this.hasError = true;
        return;
      }
      // 原片播错：任何格式都要能在站内播，自动走转码，不给死路。
      if (this.sourceKey) {
        this.startTranscode(false);
      } else {
        this.hasError = true;
      }
    },

    transcodeUrl(retry) {
      const key = this.sourceKey
        .split('/')
        .map(encodeURIComponent)
        .join('/');
      return `/transcode/${key}${retry ? '?retry=1' : ''}`;
    },

    startTranscode(retry) {
      this.stopTranscodePoll();
      this.transcoding = true;
      this.transcodeFailed = false;
      this.hasError = false;
      this.transcodeTried = true;
      this.pollTranscode(retry);
    },

    stopTranscodePoll() {
      if (this.transcodeTimer) {
        clearTimeout(this.transcodeTimer);
        this.transcodeTimer = null;
      }
    },

    async pollTranscode(retry) {
      try {
        const res = await fetch(this.transcodeUrl(retry), {
          headers: { Range: 'bytes=0-0' },
        });
        const type = res.headers.get('Content-Type') || '';
        if (type.startsWith('video/')) {
          // 转码版已就绪：切过去直接播。
          this.transcoding = false;
          this.currentSrc = this.transcodeUrl(false);
          this.$nextTick(() => {
            const video = this.$refs.video;
            if (video) video.play().catch(() => {});
          });
          return;
        }
        if (res.status === 401 || res.status === 403) {
          // 登录态丢了（受保护文件）：转码也拿不到，显示原失败。
          this.transcoding = false;
          this.hasError = true;
          return;
        }
        if (res.status === 200) {
          let body = null;
          try {
            body = await res.json();
          } catch (e) {
            // 非 JSON 的 200：继续轮询。
          }
          if (body && body.status === 'failed') {
            this.transcoding = false;
            this.transcodeFailed = true;
            this.hasError = true;
            return;
          }
        }
        // 202 排队中，或其他瞬时响应：继续轮询，关窗即停。
        this.transcodeTimer = setTimeout(
          () => this.pollTranscode(false),
          5000
        );
      } catch (e) {
        // 轮询中网络抖动：继续轮询，关窗即停。
        this.transcodeTimer = setTimeout(
          () => this.pollTranscode(false),
          5000
        );
      }
    },
  },
};

import { toDisplayString as _toDisplayString, createElementVNode as _createElementVNode, openBlock as _openBlock, createElementBlock as _createElementBlock, createCommentVNode as _createCommentVNode, createTextVNode as _createTextVNode, normalizeClass as _normalizeClass } from "vue"

const _hoisted_1 = { class: "video-head" }
const _hoisted_2 = ["title"]
const _hoisted_3 = ["title"]
const _hoisted_4 = ["src"]
const _hoisted_5 = {
  key: 0,
  class: "video-transcoding"
}
const _hoisted_6 = {
  key: 1,
  class: "video-error"
}
const _hoisted_7 = { key: 0 }
const _hoisted_8 = /*#__PURE__*/_createTextVNode(" 转码失败，此文件可能已损坏，请")
const _hoisted_9 = ["href"]
const _hoisted_10 = /*#__PURE__*/_createTextVNode("，或")
const _hoisted_11 = /*#__PURE__*/_createTextVNode("。 ")
const _hoisted_12 = { key: 1 }
const _hoisted_13 = /*#__PURE__*/_createTextVNode(" 此格式浏览器无法直接播放，请")
const _hoisted_14 = ["href"]
const _hoisted_15 = /*#__PURE__*/_createTextVNode("。 ")

function render(_ctx, _cache) {
  return (_openBlock(), _createElementBlock("div", {
    class: _normalizeClass(["video-player", _ctx.mode]),
    ref: "box"
  }, [
    _createElementVNode("div", _hoisted_1, [
      _createElementVNode("span", {
        class: "video-name",
        title: _ctx.name
      }, _toDisplayString(_ctx.name), 9 /* TEXT, PROPS */, _hoisted_2),
      (_ctx.mode === 'center')
        ? (_openBlock(), _createElementBlock("button", {
            key: 0,
            class: "video-btn",
            onClick: _cache[0] || (_cache[0] = $event => (_ctx.mode = 'mini')),
            title: "切换到右下角小窗"
          }, "小窗"))
        : (_openBlock(), _createElementBlock("button", {
            key: 1,
            class: "video-btn",
            onClick: _cache[1] || (_cache[1] = $event => (_ctx.mode = 'center')),
            title: "回到居中显示"
          }, "居中")),
      _createElementVNode("button", {
        class: "video-btn",
        onClick: _cache[2] || (_cache[2] = (...args) => (_ctx.toggleFullscreen && _ctx.toggleFullscreen(...args))),
        title: _ctx.isFullscreen ? '退出全屏' : '全屏'
      }, _toDisplayString(_ctx.isFullscreen ? '退出全屏' : '全屏'), 9 /* TEXT, PROPS */, _hoisted_3),
      _createElementVNode("button", {
        class: "video-btn video-close",
        onClick: _cache[3] || (_cache[3] = $event => (_ctx.$emit('close'))),
        title: "关闭"
      }, "✕")
    ]),
    _createElementVNode("video", {
      ref: "video",
      src: _ctx.currentSrc,
      controls: "",
      autoplay: "",
      playsinline: "",
      "webkit-playsinline": "",
      "x5-video-player-type": "h5",
      "x5-playsinline": "",
      preload: "auto",
      onError: _cache[4] || (_cache[4] = (...args) => (_ctx.onError && _ctx.onError(...args)))
    }, null, 40 /* PROPS, HYDRATE_EVENTS */, _hoisted_4),
    (_ctx.transcoding)
      ? (_openBlock(), _createElementBlock("div", _hoisted_5, " 正在转码，请稍候…任何格式都能播，转好就自动开始放。 "))
      : _createCommentVNode("v-if", true),
    (_ctx.hasError)
      ? (_openBlock(), _createElementBlock("div", _hoisted_6, [
          (_ctx.transcodeFailed)
            ? (_openBlock(), _createElementBlock("span", _hoisted_7, [
                _hoisted_8,
                _createElementVNode("a", {
                  href: _ctx.downloadUrl(_ctx.src),
                  download: ""
                }, "下载后观看", 8 /* PROPS */, _hoisted_9),
                _hoisted_10,
                _createElementVNode("button", {
                  class: "video-retry",
                  onClick: _cache[5] || (_cache[5] = $event => (_ctx.startTranscode(true)))
                }, "重试转码"),
                _hoisted_11
              ]))
            : (_openBlock(), _createElementBlock("span", _hoisted_12, [
                _hoisted_13,
                _createElementVNode("a", {
                  href: _ctx.downloadUrl(_ctx.src),
                  download: ""
                }, "下载后观看", 8 /* PROPS */, _hoisted_14),
                _hoisted_15
              ]))
        ]))
      : _createCommentVNode("v-if", true)
  ], 2 /* CLASS */))
}
__sfc__.render = render;

export default __sfc__;
