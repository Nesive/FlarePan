<template>
  <div class="audio-player">
    <div v-if="showList" class="ap-list">
      <div
        v-for="(t, i) in queue"
        :key="t.key"
        class="ap-list-item"
        :class="{ active: i === currentIndex }"
        @click="playIndex(i)"
      >
        <span class="ap-list-state" aria-hidden="true">
          <svg v-if="i === currentIndex && playing" class="ap-eq" viewBox="0 0 24 24" fill="currentColor"><rect x="4" y="10" width="3.4" height="9" rx="1.7"/><rect x="10.3" y="5" width="3.4" height="14" rx="1.7"/><rect x="16.6" y="8" width="3.4" height="11" rx="1.7"/></svg>
          <svg v-else-if="i === currentIndex" viewBox="0 0 24 24" fill="currentColor"><rect x="6.5" y="5.5" width="3.6" height="13" rx="1.8"/><rect x="13.9" y="5.5" width="3.6" height="13" rx="1.8"/></svg>
        </span>
        <span class="ap-list-name" :title="t.name">{{ t.name }}</span>
      </div>
    </div>
    <div class="ap-bar">
      <button class="ap-btn ap-prev" @click="prev" title="上一首" aria-label="上一首">
        <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><rect x="4.6" y="5.6" width="2.9" height="12.8" rx="1.45"/><path d="M19.2 6.1v11.8c0 .9-1 1.5-1.8 1L9.6 13c-.7-.5-.7-1.5 0-2l7.8-5.9c.8-.5 1.8.1 1.8 1z"/></svg>
      </button>
      <button class="ap-btn ap-play" @click="togglePlay" :title="playing ? '暂停' : '播放'" :aria-label="playing ? '暂停' : '播放'">
        <svg v-if="playing" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><rect x="6.4" y="5.2" width="3.9" height="13.6" rx="1.95"/><rect x="13.7" y="5.2" width="3.9" height="13.6" rx="1.95"/></svg>
        <svg v-else class="ap-play-tri" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M8.6 5.4v13.2c0 .9 1 1.5 1.8 1l10-6.6c.7-.5.7-1.5 0-2l-10-6.6c-.8-.5-1.8.1-1.8 1z"/></svg>
      </button>
      <button class="ap-btn ap-next" @click="next" title="下一首" aria-label="下一首" :disabled="!hasNext">
        <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><rect x="16.5" y="5.6" width="2.9" height="12.8" rx="1.45"/><path d="M4.8 6.1v11.8c0 .9 1 1.5 1.8 1l7.8-5.9c.7-.5.7-1.5 0-2L6.6 5.1c-.8-.5-1.8.1-1.8 1z"/></svg>
      </button>
      <div class="ap-track" @click="showList = !showList" title="播放列表">
        <span class="ap-name" :title="current ? current.name : ''">{{ current ? current.name : '' }}</span>
        <span class="ap-count" v-if="queue.length > 1">{{ currentIndex + 1 }} / {{ queue.length }}</span>
      </div>
      <div v-if="skin === 'starship'" class="ap-vu" :class="{ on: playing }" aria-hidden="true"><i></i><i></i><i></i><i></i></div>
      <span class="ap-time">{{ formatTime(currentTime) }} / {{ formatTime(duration) }}</span>
      <input
        class="ap-progress ap-range"
        type="range"
        min="0"
        step="0.1"
        :max="duration || 0"
        :value="currentTime"
        :style="{ '--ap-fill': progressPercent + '%' }"
        @input="onSeek"
        aria-label="进度"
      />
      <span class="ap-volume">
        <svg class="ap-vol-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" aria-hidden="true"><path d="M11 5.2 6.4 9H3.4v6h3l4.6 3.8z" fill="currentColor" stroke="none"/><path v-if="volume > 0" d="M15.2 9.2a4.2 4.2 0 0 1 0 5.6M17.8 6.8a7.6 7.6 0 0 1 0 10.4"/><path v-else d="m15.5 9.8 5 4.4m0-4.4-5 4.4"/></svg>
        <input
          class="ap-volume-range ap-range"
          type="range"
          min="0"
          max="100"
          :value="Math.round(volume * 100)"
          :style="{ '--ap-fill': Math.round(volume * 100) + '%' }"
          @input="onVolume"
          aria-label="音量"
        />
      </span>
      <button class="ap-btn ap-btn-plain ap-list-btn" @click="showList = !showList" :title="showList ? '收起列表' : '播放列表'" :aria-label="showList ? '收起列表' : '播放列表'" :aria-expanded="showList">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round" aria-hidden="true"><path d="M8.5 6h11M8.5 12h11M8.5 18h11"/><circle cx="4.4" cy="6" r="1.35" fill="currentColor" stroke="none"/><circle cx="4.4" cy="12" r="1.35" fill="currentColor" stroke="none"/><circle cx="4.4" cy="18" r="1.35" fill="currentColor" stroke="none"/></svg>
      </button>
      <button class="ap-btn ap-btn-plain ap-close-btn" @click="$emit('close')" title="关闭播放器" aria-label="关闭播放器">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" aria-hidden="true"><path d="m6.5 6.5 11 11m0-11-11 11"/></svg>
      </button>
      <audio
        ref="audio"
        preload="auto"
        @timeupdate="onTimeUpdate"
        @loadedmetadata="onLoadedMetadata"
        @ended="onEnded"
        @play="playing = true"
        @pause="playing = false"
        @error="onError"
      ></audio>
    </div>
  </div>
</template>

<script>
export default {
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
</script>

<style>
.audio-player {
  position: fixed;
  left: 0;
  right: 0;
  bottom: 0;
  z-index: 100;
  font-family: 'ZhuZiAWan', -apple-system, BlinkMacSystemFont, 'Segoe UI Adjusted',
    'Segoe UI', 'Liberation Sans', sans-serif;
}

.ap-list {
  max-height: 40vh;
  overflow-y: auto;
  background: rgba(255, 255, 255, 0.92);
  backdrop-filter: blur(10px);
  border-top: 1px solid rgba(57, 144, 155, 0.25);
  box-shadow: 0 -2px 12px rgba(0, 0, 0, 0.08);
}

.ap-list-item {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 10px 16px;
  cursor: pointer;
  font-size: 14px;
  border-bottom: 1px solid rgba(0, 0, 0, 0.05);
}

.ap-list-item.active {
  color: rgb(57, 144, 155);
  font-weight: 600;
}

.ap-list-state {
  flex: none;
  width: 20px;
  height: 20px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
}

.ap-list-state svg {
  width: 16px;
  height: 16px;
  display: block;
}

.ap-eq rect {
  transform-origin: center bottom;
  animation: ap-eq-bounce 0.9s ease-in-out infinite;
}

.ap-eq rect:nth-child(2) { animation-delay: 0.18s; }
.ap-eq rect:nth-child(3) { animation-delay: 0.36s; }

@keyframes ap-eq-bounce {
  0%, 100% { transform: scaleY(0.55); }
  50% { transform: scaleY(1); }
}

@media (prefers-reduced-motion: reduce) {
  .ap-eq rect { animation: none; }
}

.ap-list-name {
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.ap-bar {
  display: flex;
  align-items: center;
  gap: 8px;
  min-height: 64px;
  box-sizing: border-box;
  padding: 8px 12px calc(8px + env(safe-area-inset-bottom, 0px));
  background: rgba(255, 255, 255, 0.92);
  backdrop-filter: blur(10px);
  border-top: 1px solid rgba(57, 144, 155, 0.3);
  box-shadow: 0 -2px 12px rgba(0, 0, 0, 0.1);
}

/* 控制键成套：同圆角语言的扁平 SVG（currentColor 随皮肤变色），
   热区 40px、播放键 48px，图标光学居中。 */
.ap-btn {
  flex: none;
  width: 40px;
  height: 40px;
  padding: 0;
  border: none;
  border-radius: 50%;
  background: rgba(57, 144, 155, 0.12);
  color: #2c7d86;
  cursor: pointer;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  -webkit-tap-highlight-color: transparent;
  transition: background 0.15s ease, transform 0.12s ease, opacity 0.15s ease;
}

.ap-btn svg {
  width: 21px;
  height: 21px;
  display: block;
  pointer-events: none;
}

.ap-btn:hover:not(:disabled) {
  background: rgba(57, 144, 155, 0.22);
}

.ap-btn:active:not(:disabled) {
  transform: scale(0.92);
}

.ap-btn:focus-visible {
  outline: 2px solid rgb(57, 144, 155);
  outline-offset: 2px;
}

.ap-btn:disabled {
  opacity: 0.32;
  cursor: default;
}

.ap-play {
  width: 48px;
  height: 48px;
  background: linear-gradient(145deg, #3a9aa6, #2c7d86);
  color: #fff;
  box-shadow: 0 4px 14px rgba(44, 125, 134, 0.35);
}

.ap-play svg {
  width: 25px;
  height: 25px;
}

/* 播放三角光学右移 1px，视觉居中。 */
.ap-play .ap-play-tri {
  transform: translateX(1.5px);
}

.ap-play:hover:not(:disabled) {
  background: linear-gradient(145deg, #43a8b5, #327f89);
}

.ap-btn-plain {
  background: transparent;
  color: #3d5a5e;
}

.ap-btn-plain svg {
  width: 20px;
  height: 20px;
}

.ap-track {
  flex: none;
  min-width: 0;
  max-width: 32%;
  cursor: pointer;
}

.ap-name {
  display: block;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  font-size: 14px;
}

.ap-count {
  font-size: 12px;
  color: #5f6b72;
}

.ap-time {
  flex: none;
  font-size: 12px;
  color: #666;
  white-space: nowrap;
  font-variant-numeric: tabular-nums;
}

/* 自定义轨道/滑块（与 starship 同构）：iOS 不再是巨大白药丸，
   已播段青绿填充（--ap-fill 由组件按进度/音量写入）。 */
.ap-range {
  -webkit-appearance: none;
  appearance: none;
  height: 6px;
  border-radius: 3px;
  background: linear-gradient(90deg, rgb(57, 144, 155) var(--ap-fill, 0%),
    rgba(57, 144, 155, 0.18) var(--ap-fill, 0%));
  outline: none;
  cursor: pointer;
}

.ap-range::-webkit-slider-runnable-track {
  height: 6px;
  border-radius: 3px;
  background: transparent;
}

.ap-range::-webkit-slider-thumb {
  -webkit-appearance: none;
  width: 16px;
  height: 16px;
  margin-top: -5px;
  border-radius: 50%;
  background: #fff;
  border: 2px solid rgb(57, 144, 155);
  box-shadow: 0 1px 5px rgba(44, 125, 134, 0.4);
  cursor: pointer;
}

.ap-range::-moz-range-track {
  height: 6px;
  border-radius: 3px;
  background: rgba(57, 144, 155, 0.18);
}

.ap-range::-moz-range-progress {
  height: 6px;
  border-radius: 3px;
  background: rgb(57, 144, 155);
}

.ap-range::-moz-range-thumb {
  width: 12px;
  height: 12px;
  border-radius: 50%;
  background: #fff;
  border: 2px solid rgb(57, 144, 155);
  box-shadow: 0 1px 5px rgba(44, 125, 134, 0.4);
  cursor: pointer;
}

.ap-range:focus-visible {
  outline: 2px solid rgb(57, 144, 155);
  outline-offset: 4px;
}

.ap-progress {
  flex: 1;
  min-width: 60px;
}

.ap-volume {
  flex: none;
  display: flex;
  align-items: center;
  gap: 5px;
  color: #2c7d86;
}

.ap-vol-icon {
  width: 19px;
  height: 19px;
  display: block;
  flex: none;
}

.ap-volume-range {
  width: 80px;
}

@media (max-width: 480px) {
  .ap-volume,
  .ap-time,
  .ap-vu {
    display: none;
  }

  /* 手机双行：上行曲名 + 列表/关闭，下行控制键 + 进度条，
     单行塞不下会把关闭键挤出屏幕（旧版实证）。 */
  .ap-bar,
  html[data-skin="starship"] .ap-bar {
    display: grid;
    grid-template-columns: 40px 48px 40px 1fr 40px 40px;
    grid-template-areas:
      "track track track track list close"
      "prev play next progress progress progress";
    column-gap: 5px;
    row-gap: 2px;
    padding-left: 8px;
    padding-right: 8px;
  }

  .ap-track {
    grid-area: track;
    max-width: none;
    align-self: center;
    padding-left: 4px;
  }

  .ap-name {
    display: inline;
    font-size: 13.5px;
  }

  .ap-count {
    margin-left: 8px;
    white-space: nowrap;
  }

  .ap-list-btn { grid-area: list; }
  .ap-close-btn { grid-area: close; }
  .ap-prev { grid-area: prev; }
  .ap-play { grid-area: play; }
  .ap-next { grid-area: next; }

  .ap-progress {
    grid-area: progress;
    align-self: center;
    min-width: 0;
    margin: 0 6px;
  }
}
</style>
