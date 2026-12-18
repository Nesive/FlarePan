// Precompiled from assets/MimeIcon.vue by tools/build-frontend.mjs. Do not edit.
import { computed } from 'vue';


const __sfc__ = {
  __name: 'MimeIcon',
  props: {
  contentType: {
    type: String,
    default: '',
  },
  thumbnail: {
    type: String,
    default: '',
  },
  size: {
    type: Number,
    default: 36,
  },
},
  setup(__props, { expose }) {
  expose();

const props = __props



// 图标底色块：只按类型分色，不碰任何行为逻辑。
// Google 原生文档（无二进制、导出后打开）：文档/表格/演示文稿/
// 表单 → tile-doc，绘图 → tile-image（导出 PNG 后按图片打开）。
const tileClass = computed(() => {
  const ct = props.contentType || '';
  if (['application/gzip', 'application/vnd.rar', 'application/zip'].includes(ct)) return 'tile-zip';
  if (ct === 'application/pdf') return 'tile-pdf';
  if (ct.startsWith('video/')) return 'tile-video';
  if (ct.startsWith('audio/')) return 'tile-audio';
  if (ct.startsWith('image/')) return 'tile-image';
  if (ct === 'application/vnd.google-apps.drawing') return 'tile-image';
  if ([
    'application/vnd.google-apps.document',
    'application/vnd.google-apps.spreadsheet',
    'application/vnd.google-apps.presentation',
    'application/vnd.google-apps.form',
  ].includes(ct)) return 'tile-doc';
  if (ct.startsWith('text/') || ct.includes('json') || ct.includes('xml') || ct.includes('javascript')) return 'tile-doc';
  return 'tile-other';
});

const __returned__ = { props, tileClass, computed }
Object.defineProperty(__returned__, '__isScriptSetup', { enumerable: false, value: true })
return __returned__
}

}
import { openBlock as _openBlock, createElementBlock as _createElementBlock, createCommentVNode as _createCommentVNode, normalizeClass as _normalizeClass } from "vue"

const _hoisted_1 = ["src", "width", "height"]
const _hoisted_2 = ["width", "height"]
const _hoisted_3 = {
  key: 0,
  d: "M64 464c-8.8 0-16-7.2-16-16L48 64c0-8.8 7.2-16 16-16l48 0c0 8.8 7.2 16 16 16l32 0c8.8 0 16-7.2 16-16l48 0 0 80c0 17.7 14.3 32 32 32l80 0 0 288c0 8.8-7.2 16-16 16L64 464zM64 0C28.7 0 0 28.7 0 64L0 448c0 35.3 28.7 64 64 64l256 0c35.3 0 64-28.7 64-64l0-293.5c0-17-6.7-33.3-18.7-45.3L274.7 18.7C262.7 6.7 246.5 0 229.5 0L64 0zm48 112c0 8.8 7.2 16 16 16l32 0c8.8 0 16-7.2 16-16s-7.2-16-16-16l-32 0c-8.8 0-16 7.2-16 16zm0 64c0 8.8 7.2 16 16 16l32 0c8.8 0 16-7.2 16-16s-7.2-16-16-16l-32 0c-8.8 0-16 7.2-16 16zm-6.3 71.8L82.1 335.9c-1.4 5.4-2.1 10.9-2.1 16.4c0 35.2 28.8 63.7 64 63.7s64-28.5 64-63.7c0-5.5-.7-11.1-2.1-16.4l-23.5-88.2c-3.7-14-16.4-23.8-30.9-23.8l-14.8 0c-14.5 0-27.2 9.7-30.9 23.8zM128 336l32 0c8.8 0 16 7.2 16 16s-7.2 16-16 16l-32 0c-8.8 0-16-7.2-16-16s7.2-16 16-16z"
}
const _hoisted_4 = {
  key: 1,
  d: "M64 464l48 0 0 48-48 0c-35.3 0-64-28.7-64-64L0 64C0 28.7 28.7 0 64 0L229.5 0c17 0 33.3 6.7 45.3 18.7l90.5 90.5c12 12 18.7 28.3 18.7 45.3L384 304l-48 0 0-144-80 0c-17.7 0-32-14.3-32-32l0-80L64 48c-8.8 0-16 7.2-16 16l0 384c0 8.8 7.2 16 16 16zM176 352l32 0c30.9 0 56 25.1 56 56s-25.1 56-56 56l-16 0 0 32c0 8.8-7.2 16-16 16s-16-7.2-16-16l0-48 0-80c0-8.8 7.2-16 16-16zm32 80c13.3 0 24-10.7 24-24s-10.7-24-24-24l-16 0 0 48 16 0zm96-80l32 0c26.5 0 48 21.5 48 48l0 64c0 26.5-21.5 48-48 48l-32 0c-8.8 0-16-7.2-16-16l0-128c0-8.8 7.2-16 16-16zm32 128c8.8 0 16-7.2 16-16l0-64c0-8.8-7.2-16-16-16l-16 0 0 96 16 0zm80-112c0-8.8 7.2-16 16-16l48 0c8.8 0 16 7.2 16 16s-7.2 16-16 16l-32 0 0 32 32 0c8.8 0 16 7.2 16 16s-7.2 16-16 16l-32 0 0 48c0 8.8-7.2 16-16 16s-16-7.2-16-16l0-64 0-64z"
}
const _hoisted_5 = {
  key: 2,
  d: "M320 464c8.8 0 16-7.2 16-16l0-288-80 0c-17.7 0-32-14.3-32-32l0-80L64 48c-8.8 0-16 7.2-16 16l0 384c0 8.8 7.2 16 16 16l256 0zM0 64C0 28.7 28.7 0 64 0L229.5 0c17 0 33.3 6.7 45.3 18.7l90.5 90.5c12 12 18.7 28.3 18.7 45.3L384 448c0 35.3-28.7 64-64 64L64 512c-35.3 0-64-28.7-64-64L0 64zM80 288c0-17.7 14.3-32 32-32l96 0c17.7 0 32 14.3 32 32l0 16 44.9-29.9c2-1.3 4.4-2.1 6.8-2.1c6.8 0 12.3 5.5 12.3 12.3l0 103.4c0 6.8-5.5 12.3-12.3 12.3c-2.4 0-4.8-.7-6.8-2.1L240 368l0 16c0 17.7-14.3 32-32 32l-96 0c-17.7 0-32-14.3-32-32l0-96z"
}
const _hoisted_6 = {
  key: 3,
  d: "M64 464l256 0c8.8 0 16-7.2 16-16l0-288-80 0c-17.7 0-32-14.3-32-32l0-80L64 48c-8.8 0-16 7.2-16 16l0 384c0 8.8 7.2 16 16 16zM0 64C0 28.7 28.7 0 64 0L229.5 0c17 0 33.3 6.7 45.3 18.7l90.5 90.5c12 12 18.7 28.3 18.7 45.3L384 448c0 35.3-28.7 64-64 64L64 512c-35.3 0-64-28.7-64-64L0 64zM192 272l0 128c0 6.5-3.9 12.3-9.9 14.8s-12.9 1.1-17.4-3.5L129.4 376 112 376c-8.8 0-16-7.2-16-16l0-48c0-8.8 7.2-16 16-16l17.4 0 35.3-35.3c4.6-4.6 11.5-5.9 17.4-3.5s9.9 8.3 9.9 14.8zm85.8-4c11.6 20 18.2 43.3 18.2 68s-6.6 48-18.2 68c-6.6 11.5-21.3 15.4-32.8 8.8s-15.4-21.3-8.8-32.8c7.5-12.9 11.8-27.9 11.8-44s-4.3-31.1-11.8-44c-6.6-11.5-2.7-26.2 8.8-32.8s26.2-2.7 32.8 8.8z"
}
const _hoisted_7 = {
  key: 4,
  d: "M64 464c-8.8 0-16-7.2-16-16L48 64c0-8.8 7.2-16 16-16l160 0 0 80c0 17.7 14.3 32 32 32l80 0 0 288c0 8.8-7.2 16-16 16L64 464zM64 0C28.7 0 0 28.7 0 64L0 448c0 35.3 28.7 64 64 64l256 0c35.3 0 64-28.7 64-64l0-293.5c0-17-6.7-33.3-18.7-45.3L274.7 18.7C262.7 6.7 246.5 0 229.5 0L64 0zm56 256c-13.3 0-24 10.7-24 24s10.7 24 24 24l144 0c13.3 0 24-10.7 24-24s-10.7-24-24-24l-144 0zm0 96c-13.3 0-24 10.7-24 24s10.7 24 24 24l144 0c13.3 0 24-10.7 24-24s-10.7-24-24-24l-144 0z"
}

function render(_ctx, _cache, $props, $setup, $data, $options) {
  return (_openBlock(), _createElementBlock("div", {
    class: _normalizeClass(["file-icon", $setup.tileClass])
  }, [
    ($props.thumbnail && $props.contentType.startsWith('image/') && $props.contentType !== 'image/svg+xml')
      ? (_openBlock(), _createElementBlock("img", {
          key: 0,
          src: $props.thumbnail,
          width: $props.size,
          height: $props.size,
          alt: "Image",
          loading: "lazy",
          decoding: "async"
        }, null, 8 /* PROPS */, _hoisted_1))
      : (_openBlock(), _createElementBlock("svg", {
          key: 1,
          xmlns: "http://www.w3.org/2000/svg",
          viewBox: "0 0 384 512",
          width: $props.size,
          height: $props.size
        }, [
          (
          [
            'application/gzip',
            'application/vnd.rar',
            'application/zip',
          ].includes($props.contentType)
        )
            ? (_openBlock(), _createElementBlock("path", _hoisted_3))
            : ($props.contentType === 'application/pdf')
              ? (_openBlock(), _createElementBlock("path", _hoisted_4))
              : ($props.contentType.startsWith('video/'))
                ? (_openBlock(), _createElementBlock("path", _hoisted_5))
                : ($props.contentType.startsWith('audio/'))
                  ? (_openBlock(), _createElementBlock("path", _hoisted_6))
                  : (_openBlock(), _createElementBlock("path", _hoisted_7))
        ], 8 /* PROPS */, _hoisted_2))
  ], 2 /* CLASS */))
}
__sfc__.render = render;

export default __sfc__;
