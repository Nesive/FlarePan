// Precompiled from assets/AudioPlayer.vue by tools/build-frontend.mjs. Do not edit.

const __sfc__ = {
  props: {
    queue: {
      type: Array,
      required: true,
    },
    startIndex: {
      type: Number,
      default: 0,
    },
    skin: {
      type: String,
      default: 'original',
    },
  },

  emits: ['ended', 'close'],

  data: () => ({
    currentIndex: 0,
    playing: false,
    currentTime: 0,
    duration: 0,
    volume: 1,
    showList: false,
  }),

  computed: {
    current() {
      return this.queue[this.currentIndex] || null;
    },
    // 下一曲在队尾（含单曲队列）无动作 → 禁用变淡；上一曲在队首
    // 是回跳开头、有动作，永不禁用。
    hasNext() {
      return this.currentIndex < this.queue.length - 1;
    },
    progressPercent() {
      if (!this.duration || !isFinite(this.duration)) return 0;
      return Math.min(100, Math.max(0, (this.currentTime / this.duration) * 100));
    },
  },

  watch: {
    // App 每次点播都传一个新 queue：切到新队列的起始曲并起播。
    // 组件本身不卸载，音频元素常驻，前进后退、开 PDF 都不影响它。
    queue() {
      this.currentIndex = this.startIndex || 0;
      this.$nextTick(() => this.loadCurrent(true));
    },
  },

  mounted() {
    this.currentIndex = this.startIndex || 0;
    this.setupMediaSession();
    this.loadCurrent(true);
  },

  beforeUnmount() {
    const a = this.$refs.audio;
    if (a) {
      a.pause();
      a.removeAttribute('src');
    }
    if ('mediaSession' in navigator) {
      navigator.mediaSession.metadata = null;
    }
  },

  methods: {
    formatTime(s) {
      if (!s || isNaN(s) || !isFinite(s)) return '0:00';
      const m = Math.floor(s / 60);
      const sec = Math.floor(s % 60);
      return m + ':' + (sec < 10 ? '0' + sec : sec);
    },

    loadCurrent(autoplay) {
      const a = this.$refs.audio;
      const t = this.current;
      if (!a || !t) return;
      if (a.getAttribute('src') !== t.url) {
        a.src = t.url;
        this.currentTime = 0;
        this.duration = 0;
      }
      this.updateMediaSession();
      if (autoplay) {
        const p = a.play();
        if (p && p.catch) {
          p.catch(() => {
            // 自动播放被浏览器拦下时保持暂停态，用户点播放键即可继续。
            this.playing = false;
          });
        }
      }
    },

    resume() {
      const a = this.$refs.audio;
      if (!a) return;
      const p = a.play();
      if (p && p.catch) p.catch(() => { this.playing = false; });
    },

    togglePlay() {
      const a = this.$refs.audio;
      if (!a) return;
      if (this.playing) a.pause();
      else this.resume();
    },

    playIndex(i) {
      if (i < 0 || i >= this.queue.length) return;
      this.currentIndex = i;
      this.$nextTick(() => this.loadCurrent(true));
    },

    next() {
      if (this.currentIndex < this.queue.length - 1) {
        this.playIndex(this.currentIndex + 1);
      }
    },

    prev() {
      if (this.currentIndex > 0) {
        this.playIndex(this.currentIndex - 1);
      } else {
        const a = this.$refs.audio;
        if (a) a.currentTime = 0;
      }
    },

    onEnded() {
      // 播完一首自动进下一首；整队播完通知 App 撤掉播放条（自动退出）。
      if (this.currentIndex < this.queue.length - 1) {
        this.playIndex(this.currentIndex + 1);
      } else {
        this.$emit('ended');
      }
    },

    onError() {
      // 坏文件不卡住队列：跳下一首；队尾出错同样视为播完退出。
      if (this.currentIndex < this.queue.length - 1) {
        this.playIndex(this.currentIndex + 1);
      } else {
        this.$emit('ended');
      }
    },

    onTimeUpdate() {
      const a = this.$refs.audio;
      if (a) this.currentTime = a.currentTime;
    },

    onLoadedMetadata() {
      const a = this.$refs.audio;
      if (a) this.duration = a.duration || 0;
    },

    onSeek(e) {
      const a = this.$refs.audio;
      const v = parseFloat(e.target.value);
      if (!a || isNaN(v)) return;
      a.currentTime = v;
      this.currentTime = v;
    },

    onVolume(e) {
      const a = this.$refs.audio;
      const v = parseFloat(e.target.value) / 100;
      if (isNaN(v)) return;
      this.volume = v;
      if (a) a.volume = v;
    },

    setupMediaSession() {
      if (!('mediaSession' in navigator)) return;
      navigator.mediaSession.setActionHandler('play', () => this.resume());
      navigator.mediaSession.setActionHandler('pause', () => {
        const a = this.$refs.audio;
        if (a) a.pause();
      });
      navigator.mediaSession.setActionHandler('previoustrack', () => this.prev());
      navigator.mediaSession.setActionHandler('nexttrack', () => this.next());
    },

    updateMediaSession() {
      if (!('mediaSession' in navigator)) return;
      const t = this.current;
      if (!t) return;
      navigator.mediaSession.metadata = new MediaMetadata({
        title: t.name,
        artist: 'FlarePan',
        album: '',
      });
    },
  },
};

import { renderList as _renderList, Fragment as _Fragment, openBlock as _openBlock, createElementBlock as _createElementBlock, createElementVNode as _createElementVNode, createCommentVNode as _createCommentVNode, toDisplayString as _toDisplayString, normalizeClass as _normalizeClass, normalizeStyle as _normalizeStyle, createStaticVNode as _createStaticVNode } from "vue"

const _hoisted_1 = { class: "audio-player" }
const _hoisted_2 = {
  key: 0,
  class: "ap-list"
}
const _hoisted_3 = ["onClick"]
const _hoisted_4 = {
  class: "ap-list-state",
  "aria-hidden": "true"
}
const _hoisted_5 = {
  key: 0,
  class: "ap-eq",
  viewBox: "0 0 24 24",
  fill: "currentColor"
}
const _hoisted_6 = /*#__PURE__*/_createElementVNode("rect", {
  x: "4",
  y: "10",
  width: "3.4",
  height: "9",
  rx: "1.7"
}, null, -1 /* HOISTED */)
const _hoisted_7 = /*#__PURE__*/_createElementVNode("rect", {
  x: "10.3",
  y: "5",
  width: "3.4",
  height: "14",
  rx: "1.7"
}, null, -1 /* HOISTED */)
const _hoisted_8 = /*#__PURE__*/_createElementVNode("rect", {
  x: "16.6",
  y: "8",
  width: "3.4",
  height: "11",
  rx: "1.7"
}, null, -1 /* HOISTED */)
const _hoisted_9 = [
  _hoisted_6,
  _hoisted_7,
  _hoisted_8
]
const _hoisted_10 = {
  key: 1,
  viewBox: "0 0 24 24",
  fill: "currentColor"
}
const _hoisted_11 = /*#__PURE__*/_createElementVNode("rect", {
  x: "6.5",
  y: "5.5",
  width: "3.6",
  height: "13",
  rx: "1.8"
}, null, -1 /* HOISTED */)
const _hoisted_12 = /*#__PURE__*/_createElementVNode("rect", {
  x: "13.9",
  y: "5.5",
  width: "3.6",
  height: "13",
  rx: "1.8"
}, null, -1 /* HOISTED */)
const _hoisted_13 = [
  _hoisted_11,
  _hoisted_12
]
const _hoisted_14 = { class: "ap-list-name" }
const _hoisted_15 = { class: "ap-bar" }
const _hoisted_16 = /*#__PURE__*/_createElementVNode("svg", {
  viewBox: "0 0 24 24",
  fill: "currentColor",
  "aria-hidden": "true"
}, [
  /*#__PURE__*/_createElementVNode("rect", {
    x: "4.6",
    y: "5.6",
    width: "2.9",
    height: "12.8",
    rx: "1.45"
  }),
  /*#__PURE__*/_createElementVNode("path", { d: "M19.2 6.1v11.8c0 .9-1 1.5-1.8 1L9.6 13c-.7-.5-.7-1.5 0-2l7.8-5.9c.8-.5 1.8.1 1.8 1z" })
], -1 /* HOISTED */)
const _hoisted_17 = [
  _hoisted_16
]
const _hoisted_18 = ["title", "aria-label"]
const _hoisted_19 = {
  key: 0,
  viewBox: "0 0 24 24",
  fill: "currentColor",
  "aria-hidden": "true"
}
const _hoisted_20 = /*#__PURE__*/_createElementVNode("rect", {
  x: "6.4",
  y: "5.2",
  width: "3.9",
  height: "13.6",
  rx: "1.95"
}, null, -1 /* HOISTED */)
const _hoisted_21 = /*#__PURE__*/_createElementVNode("rect", {
  x: "13.7",
  y: "5.2",
  width: "3.9",
  height: "13.6",
  rx: "1.95"
}, null, -1 /* HOISTED */)
const _hoisted_22 = [
  _hoisted_20,
  _hoisted_21
]
const _hoisted_23 = {
  key: 1,
  class: "ap-play-tri",
  viewBox: "0 0 24 24",
  fill: "currentColor",
  "aria-hidden": "true"
}
const _hoisted_24 = /*#__PURE__*/_createElementVNode("path", { d: "M8.6 5.4v13.2c0 .9 1 1.5 1.8 1l10-6.6c.7-.5.7-1.5 0-2l-10-6.6c-.8-.5-1.8.1-1.8 1z" }, null, -1 /* HOISTED */)
const _hoisted_25 = [
  _hoisted_24
]
const _hoisted_26 = ["disabled"]
const _hoisted_27 = /*#__PURE__*/_createElementVNode("svg", {
  viewBox: "0 0 24 24",
  fill: "currentColor",
  "aria-hidden": "true"
}, [
  /*#__PURE__*/_createElementVNode("rect", {
    x: "16.5",
    y: "5.6",
    width: "2.9",
    height: "12.8",
    rx: "1.45"
  }),
  /*#__PURE__*/_createElementVNode("path", { d: "M4.8 6.1v11.8c0 .9 1 1.5 1.8 1l7.8-5.9c.7-.5.7-1.5 0-2L6.6 5.1c-.8-.5-1.8.1-1.8 1z" })
], -1 /* HOISTED */)
const _hoisted_28 = [
  _hoisted_27
]
const _hoisted_29 = { class: "ap-name" }
const _hoisted_30 = {
  key: 0,
  class: "ap-count"
}
const _hoisted_31 = /*#__PURE__*/_createElementVNode("i", null, null, -1 /* HOISTED */)
const _hoisted_32 = /*#__PURE__*/_createElementVNode("i", null, null, -1 /* HOISTED */)
const _hoisted_33 = /*#__PURE__*/_createElementVNode("i", null, null, -1 /* HOISTED */)
const _hoisted_34 = /*#__PURE__*/_createElementVNode("i", null, null, -1 /* HOISTED */)
const _hoisted_35 = [
  _hoisted_31,
  _hoisted_32,
  _hoisted_33,
  _hoisted_34
]
const _hoisted_36 = { class: "ap-time" }
const _hoisted_37 = ["max", "value"]
const _hoisted_38 = { class: "ap-volume" }
const _hoisted_39 = {
  class: "ap-vol-icon",
  viewBox: "0 0 24 24",
  fill: "none",
  stroke: "currentColor",
  "stroke-width": "1.9",
  "stroke-linecap": "round",
  "aria-hidden": "true"
}
const _hoisted_40 = /*#__PURE__*/_createElementVNode("path", {
  d: "M11 5.2 6.4 9H3.4v6h3l4.6 3.8z",
  fill: "currentColor",
  stroke: "none"
}, null, -1 /* HOISTED */)
const _hoisted_41 = {
  key: 0,
  d: "M15.2 9.2a4.2 4.2 0 0 1 0 5.6M17.8 6.8a7.6 7.6 0 0 1 0 10.4"
}
const _hoisted_42 = {
  key: 1,
  d: "m15.5 9.8 5 4.4m0-4.4-5 4.4"
}
const _hoisted_43 = ["value"]
const _hoisted_44 = ["title", "aria-label", "aria-expanded"]
const _hoisted_45 = /*#__PURE__*/_createStaticVNode("<svg viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"2.3\" stroke-linecap=\"round\" aria-hidden=\"true\"><path d=\"M8.5 6h11M8.5 12h11M8.5 18h11\"></path><circle cx=\"4.4\" cy=\"6\" r=\"1.35\" fill=\"currentColor\" stroke=\"none\"></circle><circle cx=\"4.4\" cy=\"12\" r=\"1.35\" fill=\"currentColor\" stroke=\"none\"></circle><circle cx=\"4.4\" cy=\"18\" r=\"1.35\" fill=\"currentColor\" stroke=\"none\"></circle></svg>", 1)
const _hoisted_46 = [
  _hoisted_45
]
const _hoisted_47 = /*#__PURE__*/_createElementVNode("svg", {
  viewBox: "0 0 24 24",
  fill: "none",
  stroke: "currentColor",
  "stroke-width": "2.4",
  "stroke-linecap": "round",
  "aria-hidden": "true"
}, [
  /*#__PURE__*/_createElementVNode("path", { d: "m6.5 6.5 11 11m0-11-11 11" })
], -1 /* HOISTED */)
const _hoisted_48 = [
  _hoisted_47
]

function render(_ctx, _cache) {
  return (_openBlock(), _createElementBlock("div", _hoisted_1, [
    (_ctx.showList)
      ? (_openBlock(), _createElementBlock("div", _hoisted_2, [
          (_openBlock(true), _createElementBlock(_Fragment, null, _renderList(_ctx.queue, (t, i) => {
            return (_openBlock(), _createElementBlock("div", {
              key: t.key,
              class: _normalizeClass(["ap-list-item", { active: i === _ctx.currentIndex }]),
              onClick: $event => (_ctx.playIndex(i))
            }, [
              _createElementVNode("span", _hoisted_4, [
                (i === _ctx.currentIndex && _ctx.playing)
                  ? (_openBlock(), _createElementBlock("svg", _hoisted_5, _hoisted_9))
                  : (i === _ctx.currentIndex)
                    ? (_openBlock(), _createElementBlock("svg", _hoisted_10, _hoisted_13))
                    : _createCommentVNode("v-if", true)
              ]),
              _createElementVNode("span", _hoisted_14, _toDisplayString(t.name), 1 /* TEXT */)
            ], 10 /* CLASS, PROPS */, _hoisted_3))
          }), 128 /* KEYED_FRAGMENT */))
        ]))
      : _createCommentVNode("v-if", true),
    _createElementVNode("div", _hoisted_15, [
      _createElementVNode("button", {
        class: "ap-btn ap-prev",
        onClick: _cache[0] || (_cache[0] = (...args) => (_ctx.prev && _ctx.prev(...args))),
        title: "上一首",
        "aria-label": "上一首"
      }, _hoisted_17),
      _createElementVNode("button", {
        class: "ap-btn ap-play",
        onClick: _cache[1] || (_cache[1] = (...args) => (_ctx.togglePlay && _ctx.togglePlay(...args))),
        title: _ctx.playing ? '暂停' : '播放',
        "aria-label": _ctx.playing ? '暂停' : '播放'
      }, [
        (_ctx.playing)
          ? (_openBlock(), _createElementBlock("svg", _hoisted_19, _hoisted_22))
          : (_openBlock(), _createElementBlock("svg", _hoisted_23, _hoisted_25))
      ], 8 /* PROPS */, _hoisted_18),
      _createElementVNode("button", {
        class: "ap-btn ap-next",
        onClick: _cache[2] || (_cache[2] = (...args) => (_ctx.next && _ctx.next(...args))),
        title: "下一首",
        "aria-label": "下一首",
        disabled: !_ctx.hasNext
      }, _hoisted_28, 8 /* PROPS */, _hoisted_26),
      _createElementVNode("div", {
        class: "ap-track",
        onClick: _cache[3] || (_cache[3] = $event => (_ctx.showList = !_ctx.showList)),
        title: "播放列表"
      }, [
        _createElementVNode("span", _hoisted_29, _toDisplayString(_ctx.current ? _ctx.current.name : ''), 1 /* TEXT */),
        (_ctx.queue.length > 1)
          ? (_openBlock(), _createElementBlock("span", _hoisted_30, _toDisplayString(_ctx.currentIndex + 1) + " / " + _toDisplayString(_ctx.queue.length), 1 /* TEXT */))
          : _createCommentVNode("v-if", true)
      ]),
      (_ctx.skin === 'starship')
        ? (_openBlock(), _createElementBlock("div", {
            key: 0,
            class: _normalizeClass(["ap-vu", { on: _ctx.playing }]),
            "aria-hidden": "true"
          }, _hoisted_35, 2 /* CLASS */))
        : _createCommentVNode("v-if", true),
      _createElementVNode("span", _hoisted_36, _toDisplayString(_ctx.formatTime(_ctx.currentTime)) + " / " + _toDisplayString(_ctx.formatTime(_ctx.duration)), 1 /* TEXT */),
      _createElementVNode("input", {
        class: "ap-progress ap-range",
        type: "range",
        min: "0",
        step: "0.1",
        max: _ctx.duration || 0,
        value: _ctx.currentTime,
        style: _normalizeStyle({ '--ap-fill': _ctx.progressPercent + '%' }),
        onInput: _cache[4] || (_cache[4] = (...args) => (_ctx.onSeek && _ctx.onSeek(...args))),
        "aria-label": "进度"
      }, null, 44 /* STYLE, PROPS, HYDRATE_EVENTS */, _hoisted_37),
      _createElementVNode("span", _hoisted_38, [
        (_openBlock(), _createElementBlock("svg", _hoisted_39, [
          _hoisted_40,
          (_ctx.volume > 0)
            ? (_openBlock(), _createElementBlock("path", _hoisted_41))
            : (_openBlock(), _createElementBlock("path", _hoisted_42))
        ])),
        _createElementVNode("input", {
          class: "ap-volume-range ap-range",
          type: "range",
          min: "0",
          max: "100",
          value: Math.round(_ctx.volume * 100),
          style: _normalizeStyle({ '--ap-fill': Math.round(_ctx.volume * 100) + '%' }),
          onInput: _cache[5] || (_cache[5] = (...args) => (_ctx.onVolume && _ctx.onVolume(...args))),
          "aria-label": "音量"
        }, null, 44 /* STYLE, PROPS, HYDRATE_EVENTS */, _hoisted_43)
      ]),
      _createElementVNode("button", {
        class: "ap-btn ap-btn-plain ap-list-btn",
        onClick: _cache[6] || (_cache[6] = $event => (_ctx.showList = !_ctx.showList)),
        title: _ctx.showList ? '收起列表' : '播放列表',
        "aria-label": _ctx.showList ? '收起列表' : '播放列表',
        "aria-expanded": _ctx.showList
      }, _hoisted_46, 8 /* PROPS */, _hoisted_44),
      _createElementVNode("button", {
        class: "ap-btn ap-btn-plain ap-close-btn",
        onClick: _cache[7] || (_cache[7] = $event => (_ctx.$emit('close'))),
        title: "关闭播放器",
        "aria-label": "关闭播放器"
      }, _hoisted_48),
      _createElementVNode("audio", {
        ref: "audio",
        preload: "auto",
        onTimeupdate: _cache[8] || (_cache[8] = (...args) => (_ctx.onTimeUpdate && _ctx.onTimeUpdate(...args))),
        onLoadedmetadata: _cache[9] || (_cache[9] = (...args) => (_ctx.onLoadedMetadata && _ctx.onLoadedMetadata(...args))),
        onEnded: _cache[10] || (_cache[10] = (...args) => (_ctx.onEnded && _ctx.onEnded(...args))),
        onPlay: _cache[11] || (_cache[11] = $event => (_ctx.playing = true)),
        onPause: _cache[12] || (_cache[12] = $event => (_ctx.playing = false)),
        onError: _cache[13] || (_cache[13] = (...args) => (_ctx.onError && _ctx.onError(...args)))
      }, null, 544 /* HYDRATE_EVENTS, NEED_PATCH */)
    ])
  ]))
}
__sfc__.render = render;

export default __sfc__;
