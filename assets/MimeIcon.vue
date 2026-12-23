<script setup>
import { computed } from 'vue';

const props = defineProps({
  contentType: {
    type: String,
    default: '',
  },
  thumbnail: {
    type: String,
    default: '',
  },
  // 文件夹与文件类型共用同一徽章组件：folder 时渲染 tile-folder，
  // 图形为白色实心文件夹（徽章场景）/ 同形实心图形（列表场景）。
  folder: {
    type: Boolean,
    default: false,
  },
  size: {
    type: Number,
    default: 36,
  },
});

// 图标底色块：只按类型分色，不碰任何行为逻辑。
// Google 原生文档（无二进制、导出后打开）：文档/表格/演示文稿/
// 表单 → tile-doc，绘图 → tile-image（导出 PNG 后按图片打开）。
const tileClass = computed(() => {
  if (props.folder) return 'tile-folder';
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
  if (ct === 'application/vnd.android.package-archive') return 'tile-apk';
  if (ct.includes('javascript') || ct.includes('typescript')
      || ct === 'text/html' || ct === 'text/css'
      || ct.includes('x-python') || ct.includes('x-java')
      || ct.includes('x-c') || ct.includes('x-sh')) return 'tile-code';
  if (ct.startsWith('text/') || ct.includes('json') || ct.includes('xml')) return 'tile-doc';
  return 'tile-other';
});

// 图形种类：image/apk/code 各有专属图形，不再与文档形混同。
const kind = computed(() => {
  if (props.folder) return 'folder';
  const ct = props.contentType || '';
  if (['application/gzip', 'application/vnd.rar', 'application/zip'].includes(ct)) return 'zip';
  if (ct === 'application/pdf') return 'pdf';
  if (ct.startsWith('video/')) return 'video';
  if (ct.startsWith('audio/')) return 'audio';
  if (ct.startsWith('image/') || ct === 'application/vnd.google-apps.drawing') return 'image';
  if (ct === 'application/vnd.android.package-archive') return 'apk';
  if (tileClass.value === 'tile-code') return 'code';
  return 'doc';
});
</script>

<template>
  <div class="file-icon" :class="tileClass">
    <img
      v-if="!folder && thumbnail && contentType.startsWith('image/') && contentType !== 'image/svg+xml'"
      :src="thumbnail"
      :width="size"
      :height="size"
      alt="Image"
      loading="lazy"
      decoding="async"
    />
    <svg
      v-else-if="kind === 'folder'"
      class="folder-glyph"
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 576 512"
      :width="size"
      :height="size"
      aria-hidden="true"
    >
      <path d="M384 480l48 0c11.4 0 21.9-6 27.6-15.9l112-192c5.8-9.9 5.8-22.1 .1-32.1S555.5 224 544 224l-400 0c-11.4 0-21.9 6-27.6 15.9L48 357.1 48 96c0-8.8 7.2-16 16-16l117.5 0c4.2 0 8.3 1.7 11.3 4.7l26.5 26.5c21 21 49.5 32.8 79.2 32.8L416 144c8.8 0 16 7.2 16 16l0 32 48 0 0-32c0-35.3-28.7-64-64-64L298.5 96c-17 0-33.3-6.7-45.3-18.7L226.7 50.7c-12-12-28.3-18.7-45.3-18.7L64 32C28.7 32 0 60.7 0 96L0 416c0 35.3 28.7 64 64 64l23.7 0L384 480z" />
    </svg>
    <svg
      v-else
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 384 512"
      :width="size"
      :height="size"
    >
      <path
        v-if="kind === 'zip'"
        d="M64 464c-8.8 0-16-7.2-16-16L48 64c0-8.8 7.2-16 16-16l48 0c0 8.8 7.2 16 16 16l32 0c8.8 0 16-7.2 16-16l48 0 0 80c0 17.7 14.3 32 32 32l80 0 0 288c0 8.8-7.2 16-16 16L64 464zM64 0C28.7 0 0 28.7 0 64L0 448c0 35.3 28.7 64 64 64l256 0c35.3 0 64-28.7 64-64l0-293.5c0-17-6.7-33.3-18.7-45.3L274.7 18.7C262.7 6.7 246.5 0 229.5 0L64 0zm48 112c0 8.8 7.2 16 16 16l32 0c8.8 0 16-7.2 16-16s-7.2-16-16-16l-32 0c-8.8 0-16 7.2-16 16zm0 64c0 8.8 7.2 16 16 16l32 0c8.8 0 16-7.2 16-16s-7.2-16-16-16l-32 0c-8.8 0-16 7.2-16 16zm-6.3 71.8L82.1 335.9c-1.4 5.4-2.1 10.9-2.1 16.4c0 35.2 28.8 63.7 64 63.7s64-28.5 64-63.7c0-5.5-.7-11.1-2.1-16.4l-23.5-88.2c-3.7-14-16.4-23.8-30.9-23.8l-14.8 0c-14.5 0-27.2 9.7-30.9 23.8zM128 336l32 0c8.8 0 16 7.2 16 16s-7.2 16-16 16l-32 0c-8.8 0-16-7.2-16-16s7.2-16 16-16z"
      />
      <path
        v-else-if="kind === 'pdf'"
        d="M64 464l48 0 0 48-48 0c-35.3 0-64-28.7-64-64L0 64C0 28.7 28.7 0 64 0L229.5 0c17 0 33.3 6.7 45.3 18.7l90.5 90.5c12 12 18.7 28.3 18.7 45.3L384 304l-48 0 0-144-80 0c-17.7 0-32-14.3-32-32l0-80L64 48c-8.8 0-16 7.2-16 16l0 384c0 8.8 7.2 16 16 16zM176 352l32 0c30.9 0 56 25.1 56 56s-25.1 56-56 56l-16 0 0 32c0 8.8-7.2 16-16 16s-16-7.2-16-16l0-48 0-80c0-8.8 7.2-16 16-16zm32 80c13.3 0 24-10.7 24-24s-10.7-24-24-24l-16 0 0 48 16 0zm96-80l32 0c26.5 0 48 21.5 48 48l0 64c0 26.5-21.5 48-48 48l-32 0c-8.8 0-16-7.2-16-16l0-128c0-8.8 7.2-16 16-16zm32 128c8.8 0 16-7.2 16-16l0-64c0-8.8-7.2-16-16-16l-16 0 0 96 16 0zm80-112c0-8.8 7.2-16 16-16l48 0c8.8 0 16 7.2 16 16s-7.2 16-16 16l-32 0 0 32 32 0c8.8 0 16 7.2 16 16s-7.2 16-16 16l-32 0 0 48c0 8.8-7.2 16-16 16s-16-7.2-16-16l0-64 0-64z"
      />
      <path
        v-else-if="kind === 'video'"
        d="M320 464c8.8 0 16-7.2 16-16l0-288-80 0c-17.7 0-32-14.3-32-32l0-80L64 48c-8.8 0-16 7.2-16 16l0 384c0 8.8 7.2 16 16 16l256 0zM0 64C0 28.7 28.7 0 64 0L229.5 0c17 0 33.3 6.7 45.3 18.7l90.5 90.5c12 12 18.7 28.3 18.7 45.3L384 448c0 35.3-28.7 64-64 64L64 512c-35.3 0-64-28.7-64-64L0 64zM80 288c0-17.7 14.3-32 32-32l96 0c17.7 0 32 14.3 32 32l0 16 44.9-29.9c2-1.3 4.4-2.1 6.8-2.1c6.8 0 12.3 5.5 12.3 12.3l0 103.4c0 6.8-5.5 12.3-12.3 12.3c-2.4 0-4.8-.7-6.8-2.1L240 368l0 16c0 17.7-14.3 32-32 32l-96 0c-17.7 0-32-14.3-32-32l0-96z"
      />
      <path
        v-else-if="kind === 'audio'"
        d="M64 464l256 0c8.8 0 16-7.2 16-16l0-288-80 0c-17.7 0-32-14.3-32-32l0-80L64 48c-8.8 0-16 7.2-16 16l0 384c0 8.8 7.2 16 16 16zM0 64C0 28.7 28.7 0 64 0L229.5 0c17 0 33.3 6.7 45.3 18.7l90.5 90.5c12 12 18.7 28.3 18.7 45.3L384 448c0 35.3-28.7 64-64 64L64 512c-35.3 0-64-28.7-64-64L0 64zM192 272l0 128c0 6.5-3.9 12.3-9.9 14.8s-12.9 1.1-17.4-3.5L129.4 376 112 376c-8.8 0-16-7.2-16-16l0-48c0-8.8 7.2-16 16-16l17.4 0 35.3-35.3c4.6-4.6 11.5-5.9 17.4-3.5s9.9 8.3 9.9 14.8zm85.8-4c11.6 20 18.2 43.3 18.2 68s-6.6 48-18.2 68c-6.6 11.5-21.3 15.4-32.8 8.8s-15.4-21.3-8.8-32.8c7.5-12.9 11.8-27.9 11.8-44s-4.3-31.1-11.8-44c-6.6-11.5-2.7-26.2 8.8-32.8s26.2-2.7 32.8 8.8z"
      />
      <g v-else-if="kind === 'image'">
        <path fill-rule="evenodd" d="M48 96a32 32 0 0 1 32-32h224a32 32 0 0 1 32 32v320a32 32 0 0 1-32 32H80a32 32 0 0 1-32-32zM96 400l88-112 56 64 40-48 56 96z" />
        <circle cx="248" cy="160" r="36" />
      </g>
      <g v-else-if="kind === 'apk'">
        <path d="M112 64l36 52a176 176 0 0 1 88 0l36-52 28 20-38 54c22 16 36 40 38 68l4 226a32 32 0 0 1-32 32H112a32 32 0 0 1-32-32l4-226c2-28 16-52 38-68L84 84z" />
        <circle cx="140" cy="300" r="20" fill="#fff" />
        <circle cx="244" cy="300" r="20" fill="#fff" />
      </g>
      <path
        v-else-if="kind === 'code'"
        d="M150 128L54 224a32 32 0 0 0 0 64l96 96 40-40-72-72 72-72zM234 128l-40 40 72 72-72 72 40 40 96-96a32 32 0 0 0 0-64zM222 64l-84 384h-52l84-384z"
      />
      <path
        v-else
        d="M64 464c-8.8 0-16-7.2-16-16L48 64c0-8.8 7.2-16 16-16l160 0 0 80c0 17.7 14.3 32 32 32l80 0 0 288c0 8.8-7.2 16-16 16L64 464zM64 0C28.7 0 0 28.7 0 64L0 448c0 35.3 28.7 64 64 64l256 0c35.3 0 64-28.7 64-64l0-293.5c0-17-6.7-33.3-18.7-45.3L274.7 18.7C262.7 6.7 246.5 0 229.5 0L64 0zm56 256c-13.3 0-24 10.7-24 24s10.7 24 24 24l144 0c13.3 0 24-10.7 24-24s-10.7-24-24-24l-144 0zm0 96c-13.3 0-24 10.7-24 24s10.7 24 24 24l144 0c13.3 0 24-10.7 24-24s-10.7-24-24-24l-144 0z"
      />
    </svg>
  </div>
</template>
