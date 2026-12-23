<script setup>
import { nextTick, onBeforeUnmount, ref, watch } from 'vue';

const props = defineProps({
  modelValue: Boolean,
  ariaLabel: { type: String, default: '' },
});

const emit = defineEmits(['update:modelValue']);
const container = ref(null);
let returnFocusTo = null;

const FOCUSABLE = 'a[href], button:not([disabled]), '
  + 'input:not([disabled]), select:not([disabled]), '
  + 'textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

function focusables() {
  if (!container.value) return [];
  return [...container.value.querySelectorAll(FOCUSABLE)]
    .filter((el) => el.offsetParent !== null
      || el === document.activeElement);
}

// Esc 关闭；Tab 在弹窗内循环（焦点陷阱）；打开时记住触发元素、
// 焦点进弹窗（优先 autofocus / 首个输入框 / 首个可聚焦元素），
// 关闭后焦点归还触发元素。
function onKey(e) {
  if (e.key === 'Escape') {
    emit('update:modelValue', false);
    return;
  }
  if (e.key !== 'Tab') return;
  const items = focusables();
  if (!items.length) {
    e.preventDefault();
    return;
  }
  const first = items[0];
  const last = items[items.length - 1];
  if (e.shiftKey && document.activeElement === first) {
    e.preventDefault();
    last.focus();
  } else if (!e.shiftKey && document.activeElement === last) {
    e.preventDefault();
    first.focus();
  } else if (!container.value.contains(document.activeElement)) {
    e.preventDefault();
    first.focus();
  }
}

watch(
  () => props.modelValue,
  async (open) => {
    if (open) {
      returnFocusTo = document.activeElement;
      window.addEventListener('keydown', onKey);
      await nextTick();
      if (!container.value) return;
      const target = container.value.querySelector('[autofocus]')
        || container.value.querySelector(
          'input:not([type="hidden"]):not([disabled]), textarea, select')
        || focusables()[0]
        || container.value;
      target.focus();
      if (target.select && target.tagName === 'INPUT'
          && target.type === 'text') {
        try { target.select(); } catch (e) {}
      }
    } else {
      window.removeEventListener('keydown', onKey);
      if (returnFocusTo && returnFocusTo.isConnected
          && returnFocusTo.focus) {
        returnFocusTo.focus();
      }
      returnFocusTo = null;
    }
  },
  { immediate: true }
);
onBeforeUnmount(() => window.removeEventListener('keydown', onKey));
</script>

<template>
  <Transition name="fade">
    <div
      v-if="modelValue"
      class="dialog-mask"
      @click.self="emit('update:modelValue', false)"
    >
      <div
        ref="container"
        class="dialog-container"
        role="dialog"
        aria-modal="true"
        tabindex="-1"
        :aria-label="ariaLabel || undefined"
        @click.stop>
        <slot></slot>
      </div>
    </div>
  </Transition>
</template>

<style>
/* 弹窗本体双皮肤：original 白/液态玻璃，starship 深空玻璃+辉光
   （starship 容器色在 skin-starship.css，此处只补遮罩与入场）。
   容器内文字颜色必须随皮肤走，组件不得写死另一皮肤的色值。 */
.dialog-mask {
  position: fixed;
  top: 0;
  left: 0;
  width: 100%;
  height: 100%;
  z-index: 9998;
  background-color: rgba(18, 38, 44, 0.45);
  -webkit-backdrop-filter: blur(6px) saturate(1.2);
  backdrop-filter: blur(6px) saturate(1.2);
  display: flex;
  justify-content: center;
  align-items: center;
  padding: 16px;
  box-sizing: border-box;
}

.dialog-container {
  background: linear-gradient(160deg, rgba(255, 255, 255, 0.96), rgba(238, 247, 247, 0.94));
  border: 1px solid rgba(57, 144, 155, 0.25);
  border-radius: 20px;
  box-shadow: 0 24px 56px rgba(18, 60, 68, 0.30), inset 0 1px 0 rgba(255, 255, 255, 0.9);
  color: #173f45;
  overflow: hidden;
  padding: 10px;
  max-width: 100%;
  max-height: calc(100dvh - 32px);
  overflow-y: auto;
  animation: dialog-spring 0.28s cubic-bezier(0.22, 1.2, 0.36, 1) both;
}
.dialog-container:focus {
  outline: none;
}

@keyframes dialog-spring {
  0% { opacity: 0.35; transform: translateY(10px) scale(0.97); }
  60% { opacity: 1; transform: translateY(-2px) scale(1.006); }
  100% { opacity: 1; transform: translateY(0) scale(1); }
}

html[data-skin="starship"] .dialog-mask {
  background-color: rgba(2, 1, 12, 0.62);
}

@media (prefers-reduced-motion: reduce) {
  .dialog-container { animation: none; }
}
</style>
