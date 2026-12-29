<template>
  <Teleport to="body">
    <div class="wxg" role="dialog" aria-modal="true" aria-label="在浏览器打开下载">
      <div class="wxg-shade" @click="$emit('close')"></div>
      <svg class="wxg-arrow" viewBox="0 0 120 110" aria-hidden="true">
        <path d="M18 102 C30 52 62 26 104 16" />
        <path d="M88 8 L106 14 L98 32" />
      </svg>
      <span class="wxg-pulse" aria-hidden="true"><i></i><b>···</b></span>
      <div class="wxg-card">
        <div class="wxg-file">
          <span class="wxg-badge" :class="{ apk: file.isApk }">{{ file.ext }}</span>
          <span class="wxg-file-text">
            <b :title="file.name">{{ file.name }}</b>
            <small>{{ file.sizeText }}<template v-if="file.isApk"> · Android 安装包</template></small>
          </span>
        </div>
        <h2>{{ file.isIOS ? 'iPhone 无法安装此文件' : '点右上角 ···，选择在浏览器打开即可下载' }}</h2>
        <p v-if="file.isIOS">复制链接发到安卓手机，或在电脑浏览器打开下载。</p>
        <p v-else>微信内不能直接下载{{ file.isApk ? '安装包' : '这个文件' }}，用浏览器打开后会自动开始。</p>
        <div class="wxg-actions">
          <button type="button" class="wxg-primary" @click="copyLink">复制链接</button>
          <button type="button" class="wxg-ghost" @click="$emit('close')">知道了</button>
        </div>
      </div>
    </div>
  </Teleport>
</template>

<script>
// 微信内下载引导层（2026-12-29，原型
// flarepan-wei-xin-yin-dao-yuan-xing）：懒加载组件，样式随组件
// JS 一起注入，首屏零新增请求、零新增 CSS。字体继承网盘
// ZhuZiAWan 分片，不引新字体。动画只用 transform/opacity。
import { copyTextToClipboard, showPanToast } from '/assets/main.mjs';

const CSS = `
.wxg{position:fixed;inset:0;z-index:3000;font-family:inherit}
.wxg-shade{position:absolute;inset:0;background:rgba(8,20,24,.72);animation:wxg-fade .25s ease both}
.wxg-arrow{position:absolute;top:34px;right:52px;width:110px;height:100px;fill:none;stroke:#fff;stroke-width:3;stroke-linecap:round;stroke-linejoin:round;stroke-dasharray:6 7;animation:wxg-fade .4s .1s ease both;pointer-events:none}
.wxg-pulse{position:absolute;top:10px;right:14px;width:44px;height:44px;display:flex;align-items:center;justify-content:center;color:#fff;font-size:22px;font-weight:800;letter-spacing:2px;pointer-events:none}
.wxg-pulse i{position:absolute;inset:0;border:2px solid rgba(255,255,255,.95);border-radius:50%;animation:wxg-pulse 1.6s ease-out infinite}
.wxg-pulse b{transform:translateY(-4px)}
.wxg-card{position:absolute;left:50%;top:24%;width:min(400px,calc(100vw - 40px));box-sizing:border-box;padding:22px;border-radius:24px;background:rgba(255,255,255,.94);color:#173f45;box-shadow:0 24px 60px rgba(0,0,0,.35);transform:translateX(-50%);animation:wxg-rise .38s cubic-bezier(.2,1.4,.4,1) both}
.wxg-file{display:flex;align-items:center;gap:13px;margin-bottom:16px}
.wxg-badge{flex:0 0 auto;width:52px;height:52px;border-radius:16px;display:flex;align-items:center;justify-content:center;background:linear-gradient(145deg,#64748b,#475569);color:#fff;font-size:12px;font-weight:800;letter-spacing:.04em}
.wxg-badge.apk{background:linear-gradient(145deg,#2e9e52,#1f7a3d)}
.wxg-file-text{min-width:0;display:flex;flex-direction:column;gap:3px}
.wxg-file-text b{white-space:nowrap;overflow:hidden;text-overflow:ellipsis;font-size:16px}
.wxg-file-text small{color:#5b7a80;font-size:13px}
.wxg-card h2{margin:0 0 8px;font-size:20px;line-height:1.45}
.wxg-card p{margin:0;color:#41666d;font-size:14px;line-height:1.6}
.wxg-actions{display:flex;gap:10px;margin-top:20px}
.wxg-actions button{flex:1;min-height:48px;border-radius:999px;font:inherit;font-weight:700;cursor:pointer}
.wxg-primary{border:none;background:#2f8b96;color:#fff}
.wxg-ghost{border:1px solid rgba(47,139,150,.4);background:transparent;color:#256b73}
html[data-skin="starship"] .wxg-card{background:rgba(10,18,38,.92);color:#e8f6ff;border:1px solid rgba(0,229,255,.35);box-shadow:0 24px 60px rgba(0,0,0,.55),0 0 32px rgba(0,229,255,.18)}
html[data-skin="starship"] .wxg-card p,html[data-skin="starship"] .wxg-file-text small{color:#9fc6d8}
html[data-skin="starship"] .wxg-primary{background:#00b8cc;color:#02131a}
html[data-skin="starship"] .wxg-ghost{border-color:rgba(0,229,255,.45);color:#7ee7f5}
@keyframes wxg-fade{from{opacity:0}to{opacity:1}}
@keyframes wxg-rise{from{opacity:0;transform:translate(-50%,18px) scale(.97)}to{opacity:1;transform:translate(-50%,0) scale(1)}}
@keyframes wxg-pulse{0%{transform:scale(.72);opacity:1}100%{transform:scale(1.25);opacity:0}}
@media (prefers-reduced-motion:reduce){.wxg-shade,.wxg-arrow,.wxg-card,.wxg-pulse i{animation:none}}
`;

export default {
  name: 'WechatGuide',
  props: {
    file: { type: Object, required: true },
  },
  emits: ['close'],
  created() {
    if (!document.getElementById('wxg-style')) {
      const el = document.createElement('style');
      el.id = 'wxg-style';
      el.textContent = CSS;
      document.head.appendChild(el);
    }
  },
  mounted() {
    this.onKey = (e) => { if (e.key === 'Escape') this.$emit('close'); };
    window.addEventListener('keydown', this.onKey);
  },
  beforeUnmount() {
    window.removeEventListener('keydown', this.onKey);
  },
  methods: {
    async copyLink() {
      const ok = await copyTextToClipboard(this.file.url);
      if (ok) showPanToast('链接已复制');
      else showPanToast('复制失败，请长按链接手动复制', 'error');
    },
  },
};
</script>
