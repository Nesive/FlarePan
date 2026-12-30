<template>
  <Teleport to="body">
    <div class="wxg" role="dialog" aria-modal="true" aria-label="在浏览器打开下载">
      <div class="wxg-shade" @click="$emit('close')"></div>

      <!-- 微信右上角胶囊菜单还原：··· | 关闭圆圈 -->
      <div class="wxg-capsule" aria-hidden="true">
        <span class="wxg-cap-dots"><i></i><i></i><i></i><em class="wxg-cap-pulse"></em></span>
        <span class="wxg-cap-div"></span>
        <span class="wxg-cap-close">
          <svg viewBox="0 0 20 20"><circle cx="10" cy="10" r="7.2" fill="none" stroke-width="1.8"/><circle cx="10" cy="10" r="2.6"/></svg>
        </span>
      </div>
      <svg class="wxg-arrow" viewBox="0 0 130 120" aria-hidden="true">
        <path class="wxg-arrow-line" d="M16 112 C26 58 58 28 104 18" />
        <path class="wxg-arrow-head" d="M86 9 L107 16 L97 36" />
      </svg>

      <div class="wxg-card">
        <button type="button" class="wxg-x" aria-label="关闭" @click="$emit('close')">
          <svg viewBox="0 0 20 20" aria-hidden="true"><path d="M5 5 L15 15 M15 5 L5 15" /></svg>
        </button>
        <span class="wxg-eyebrow">{{ file.isIOS ? '微信内打开' : '微信内下载' }}</span>
        <h2>{{ file.isIOS ? 'iPhone 装不了这个文件' : '在浏览器打开，就能下载' }}</h2>

        <ol v-if="!file.isIOS" class="wxg-steps">
          <li>
            <span class="wxg-step-n">1</span>
            <span>点右上角胶囊里的
              <span class="wxg-mini-cap" aria-hidden="true"><i></i><i></i><i></i><b></b><u></u></span>
              三个点</span>
          </li>
          <li>
            <span class="wxg-step-n">2</span>
            <span>选择「在浏览器打开」即可自动下载</span>
          </li>
        </ol>
        <p v-else class="wxg-ios-note">复制链接发到安卓手机，或在电脑浏览器打开下载。</p>

        <div class="wxg-file">
          <span class="wxg-badge" :class="{ apk: file.isApk }">{{ file.ext }}</span>
          <span class="wxg-file-text">
            <b :title="file.name">{{ file.name }}</b>
            <small>{{ file.sizeText }}<template v-if="file.isApk"> · Android 安装包</template></small>
          </span>
        </div>

        <div class="wxg-actions">
          <button type="button" class="wxg-primary" @click="copyLink">复制链接</button>
          <button type="button" class="wxg-ghost" @click="$emit('close')">知道了</button>
        </div>
      </div>
    </div>
  </Teleport>
</template>

<script>
// 微信内下载引导层（2026-12-29 重设计）：懒加载组件，样式随组件
// JS 注入，首屏零新增请求。右上角还原微信胶囊菜单（··· | 关闭
// 圆圈），脉冲圈对准胶囊左半的三个点；卡片步骤化文案。字体
// 继承网盘 ZhuZiAWan，不引新字体。动画只用 transform/opacity。
import { copyTextToClipboard, showPanToast } from '/assets/main.mjs';

const CSS = `
.wxg{position:fixed;inset:0;z-index:3000;font-family:inherit}
.wxg-shade{position:absolute;inset:0;background:linear-gradient(180deg,rgba(6,18,22,.78),rgba(6,18,22,.62) 55%,rgba(6,18,22,.74));backdrop-filter:blur(5px) saturate(1.1);-webkit-backdrop-filter:blur(5px) saturate(1.1);animation:wxg-fade .25s ease both}
.wxg-capsule{position:absolute;top:calc(env(safe-area-inset-top,0px) + 10px);right:12px;width:87px;height:32px;border-radius:999px;background:rgba(255,255,255,.94);border:1px solid rgba(0,0,0,.08);box-shadow:0 6px 20px rgba(0,0,0,.28);display:flex;align-items:center;pointer-events:none;animation:wxg-drop .45s cubic-bezier(.2,1.3,.4,1) both}
.wxg-cap-dots{position:relative;flex:1;height:100%;display:flex;align-items:center;justify-content:center;gap:4px}
.wxg-cap-dots i{width:5px;height:5px;border-radius:50%;background:#111}
.wxg-cap-pulse{position:absolute;left:50%;top:50%;width:38px;height:24px;margin:-12px 0 0 -19px;border:2px solid #2fbf9b;border-radius:999px;animation:wxg-pulse 1.7s ease-out infinite}
.wxg-cap-div{width:1px;height:18px;background:rgba(0,0,0,.14);flex:0 0 auto}
.wxg-cap-close{flex:1;height:100%;display:flex;align-items:center;justify-content:center}
.wxg-cap-close svg{width:19px;height:19px;stroke:#111;fill:#111}
.wxg-arrow{position:absolute;top:calc(env(safe-area-inset-top,0px) + 40px);right:64px;width:118px;height:108px;fill:none;stroke:#fff;stroke-width:3;stroke-linecap:round;stroke-linejoin:round;pointer-events:none;filter:drop-shadow(0 2px 6px rgba(0,0,0,.35))}
.wxg-arrow-line{stroke-dasharray:5 7;animation:wxg-dash 1.4s linear infinite}
.wxg-arrow-head{animation:wxg-fade .4s .15s ease both}
.wxg-card{position:absolute;left:50%;bottom:calc(env(safe-area-inset-bottom,0px) + 18px);width:min(420px,calc(100vw - 32px));box-sizing:border-box;padding:24px 22px 20px;border-radius:28px;background:rgba(255,255,255,.96);color:#14363d;box-shadow:0 28px 70px rgba(0,0,0,.38);transform:translateX(-50%);animation:wxg-rise .42s cubic-bezier(.2,1.35,.4,1) both}
@media (min-width:768px){.wxg-card{bottom:auto;top:26%}}
.wxg-x{position:absolute;top:14px;right:14px;width:34px;height:34px;border:none;border-radius:50%;background:rgba(20,54,61,.07);display:flex;align-items:center;justify-content:center;cursor:pointer;padding:0}
.wxg-x svg{width:15px;height:15px;stroke:#41666d;stroke-width:2.2;stroke-linecap:round;fill:none}
.wxg-eyebrow{display:inline-block;padding:4px 11px;border-radius:999px;background:rgba(47,139,150,.12);color:#1f6f79;font-size:12px;font-weight:700;letter-spacing:.06em}
.wxg-card h2{margin:13px 34px 4px 0;font-size:23px;line-height:1.35;letter-spacing:.01em}
.wxg-steps{list-style:none;margin:14px 0 0;padding:0;display:flex;flex-direction:column;gap:11px}
.wxg-steps li{display:flex;align-items:center;gap:11px;font-size:15px;line-height:1.5;color:#2c4f57}
.wxg-step-n{flex:0 0 auto;width:23px;height:23px;border-radius:50%;background:#2f8b96;color:#fff;font-size:13px;font-weight:800;display:flex;align-items:center;justify-content:center}
.wxg-mini-cap{display:inline-flex;align-items:center;gap:2.5px;vertical-align:-4px;margin:0 3px;padding:4px 8px;border-radius:999px;background:#fff;border:1px solid rgba(0,0,0,.16);box-shadow:0 1px 4px rgba(0,0,0,.12)}
.wxg-mini-cap i{width:3.5px;height:3.5px;border-radius:50%;background:#111}
.wxg-mini-cap b{width:1px;height:11px;background:rgba(0,0,0,.16);margin:0 3px}
.wxg-mini-cap u{width:10px;height:10px;border:1.6px solid #111;border-radius:50%;position:relative;text-decoration:none}
.wxg-mini-cap u::after{content:"";position:absolute;inset:2.6px;border-radius:50%;background:#111}
.wxg-ios-note{margin:12px 0 0;color:#41666d;font-size:15px;line-height:1.6}
.wxg-file{display:flex;align-items:center;gap:13px;margin-top:18px;padding:13px 14px;border-radius:18px;background:rgba(20,54,61,.05)}
.wxg-badge{flex:0 0 auto;width:48px;height:48px;border-radius:15px;display:flex;align-items:center;justify-content:center;background:linear-gradient(145deg,#64748b,#475569);color:#fff;font-size:12px;font-weight:800;letter-spacing:.04em;box-shadow:0 6px 14px rgba(71,85,105,.3)}
.wxg-badge.apk{background:linear-gradient(145deg,#34b45e,#1f7a3d);box-shadow:0 6px 14px rgba(31,122,61,.32)}
.wxg-file-text{min-width:0;display:flex;flex-direction:column;gap:2px}
.wxg-file-text b{white-space:nowrap;overflow:hidden;text-overflow:ellipsis;font-size:15.5px}
.wxg-file-text small{color:#5b7a80;font-size:13px}
.wxg-actions{display:flex;gap:10px;margin-top:18px}
.wxg-actions button{flex:1;min-height:50px;border-radius:999px;font:inherit;font-size:15.5px;font-weight:700;cursor:pointer;transition:transform .15s ease,opacity .15s ease}
.wxg-actions button:active{transform:scale(.97)}
.wxg-primary{border:none;background:linear-gradient(145deg,#359aa6,#24707b);color:#fff;box-shadow:0 10px 22px rgba(36,112,123,.32)}
.wxg-ghost{flex:0 0 34%!important;border:1px solid rgba(47,139,150,.38);background:transparent;color:#256b73}
html[data-skin="starship"] .wxg-card{background:rgba(10,18,38,.94);color:#e8f6ff;border:1px solid rgba(0,229,255,.32);box-shadow:0 28px 70px rgba(0,0,0,.55),0 0 36px rgba(0,229,255,.16)}
html[data-skin="starship"] .wxg-eyebrow{background:rgba(0,229,255,.13);color:#7ee7f5}
html[data-skin="starship"] .wxg-steps li{color:#c4e2ee}
html[data-skin="starship"] .wxg-step-n{background:#00b8cc;color:#02131a}
html[data-skin="starship"] .wxg-file{background:rgba(126,231,245,.08)}
html[data-skin="starship"] .wxg-file-text small{color:#9fc6d8}
html[data-skin="starship"] .wxg-ios-note{color:#9fc6d8}
html[data-skin="starship"] .wxg-x{background:rgba(126,231,245,.12)}
html[data-skin="starship"] .wxg-x svg{stroke:#9fc6d8}
html[data-skin="starship"] .wxg-primary{background:linear-gradient(145deg,#00d5e8,#0090a3);color:#02131a;box-shadow:0 10px 22px rgba(0,184,204,.3)}
html[data-skin="starship"] .wxg-ghost{border-color:rgba(0,229,255,.45);color:#7ee7f5}
html[data-skin="starship"] .wxg-cap-pulse{border-color:#00e5ff}
@keyframes wxg-fade{from{opacity:0}to{opacity:1}}
@keyframes wxg-drop{from{opacity:0;transform:translateY(-14px)}to{opacity:1;transform:translateY(0)}}
@keyframes wxg-rise{from{opacity:0;transform:translate(-50%,26px) scale(.97)}to{opacity:1;transform:translate(-50%,0) scale(1)}}
@keyframes wxg-pulse{0%{transform:scale(.8);opacity:1}70%{opacity:.55}100%{transform:scale(1.45);opacity:0}}
@keyframes wxg-dash{to{stroke-dashoffset:-24}}
@media (prefers-reduced-motion:reduce){.wxg-shade,.wxg-arrow-head,.wxg-card,.wxg-capsule,.wxg-cap-pulse,.wxg-arrow-line{animation:none}}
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
    // 样式随版本更新：旧版注入过则替换，避免缓存旧样式。
    const el = document.getElementById('wxg-style');
    if (el && el.textContent !== CSS) el.textContent = CSS;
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
