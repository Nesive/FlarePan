// Precompiled from assets/Dialog.vue by tools/build-frontend.mjs. Do not edit.
import { onBeforeUnmount, watch } from 'vue';


const __sfc__ = {
  __name: 'Dialog',
  props: {
  modelValue: Boolean,
  ariaLabel: { type: String, default: '' },
},
  emits: ['update:modelValue'],
  setup(__props, { expose, emit }) {
  expose();

const props = __props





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

const __returned__ = { props, emit, onKey, onBeforeUnmount, watch }
Object.defineProperty(__returned__, '__isScriptSetup', { enumerable: false, value: true })
return __returned__
}

}
import { renderSlot as _renderSlot, withModifiers as _withModifiers, createElementVNode as _createElementVNode, openBlock as _openBlock, createElementBlock as _createElementBlock, createCommentVNode as _createCommentVNode, Transition as _Transition, withCtx as _withCtx, createBlock as _createBlock } from "vue"

const _hoisted_1 = ["aria-label"]

function render(_ctx, _cache, $props, $setup, $data, $options) {
  return (_openBlock(), _createBlock(_Transition, { name: "fade" }, {
    default: _withCtx(() => [
      ($props.modelValue)
        ? (_openBlock(), _createElementBlock("div", {
            key: 0,
            class: "dialog-mask",
            onClick: _cache[1] || (_cache[1] = _withModifiers($event => ($setup.emit('update:modelValue', false)), ["self"]))
          }, [
            _createElementVNode("div", {
              class: "dialog-container",
              role: "dialog",
              "aria-modal": "true",
              "aria-label": $props.ariaLabel || undefined,
              onClick: _cache[0] || (_cache[0] = _withModifiers(() => {}, ["stop"]))
            }, [
              _renderSlot(_ctx.$slots, "default")
            ], 8 /* PROPS */, _hoisted_1)
          ]))
        : _createCommentVNode("v-if", true)
    ]),
    _: 3 /* FORWARDED */
  }))
}
__sfc__.render = render;

export default __sfc__;
