<script setup>
import { onBeforeUnmount, watch } from 'vue';

const props = defineProps({
  modelValue: Boolean,
  ariaLabel: { type: String, default: '' },
});

const emit = defineEmits(['update:modelValue']);

// Esc 关闭与点遮罩关闭一致；只在打开期间挂监听。
function onKey(e) {
  if (e.key === 'Escape') emit('update:modelValue', false);
}
watch(
  () => props.modelValue,
  (open) => {
    if (open) window.addEventListener('keydown', onKey);
    else window.removeEventListener('keydown', onKey);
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
        class="dialog-container"
        role="dialog"
        aria-modal="true"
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
  animation: dialog-spring 0.5s cubic-bezier(0.22, 1.45, 0.36, 1) both;
}

@keyframes dialog-spring {
  0% { opacity: 0; transform: translateY(20px) scale(0.94); }
  55% { opacity: 1; transform: translateY(-4px) scale(1.015); }
  100% { opacity: 1; transform: translateY(0) scale(1); }
}

html[data-skin="starship"] .dialog-mask {
  background-color: rgba(2, 1, 12, 0.62);
}

@media (prefers-reduced-motion: reduce) {
  .dialog-container { animation: none; }
}
</style>
