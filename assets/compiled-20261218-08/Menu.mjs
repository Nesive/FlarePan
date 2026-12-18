// Precompiled from assets/Menu.vue by tools/build-frontend.mjs. Do not edit.
const __sfc__ = {
  __name: 'Menu',
  props: {
  modelValue: Boolean,
  items: {
    type: Array,
    required: true,
  },
},
  emits: ['update:modelValue', 'click'],
  setup(__props, { expose, emit }) {
  expose();





const __returned__ = { emit }
Object.defineProperty(__returned__, '__isScriptSetup', { enumerable: false, value: true })
return __returned__
}

}
import { vShow as _vShow, createElementVNode as _createElementVNode, withDirectives as _withDirectives, Transition as _Transition, withCtx as _withCtx, createVNode as _createVNode, renderList as _renderList, Fragment as _Fragment, openBlock as _openBlock, createElementBlock as _createElementBlock, toDisplayString as _toDisplayString, pushScopeId as _pushScopeId, popScopeId as _popScopeId } from "vue"

const _withScopeId = n => (_pushScopeId("data-v-menu"),n=n(),_popScopeId(),n)
const _hoisted_1 = { class: "menu" }
const _hoisted_2 = { class: "menu-content" }
const _hoisted_3 = ["onClick"]
const _hoisted_4 = ["textContent"]

function render(_ctx, _cache, $props, $setup, $data, $options) {
  return (_openBlock(), _createElementBlock("div", _hoisted_1, [
    _createVNode(_Transition, {
      name: "fade",
      persisted: ""
    }, {
      default: _withCtx(() => [
        _withDirectives(_createElementVNode("div", {
          class: "menu-modal",
          onClick: _cache[0] || (_cache[0] = $event => ($setup.emit('update:modelValue', false)))
        }, null, 512 /* NEED_PATCH */), [
          [_vShow, $props.modelValue]
        ])
      ]),
      _: 1 /* STABLE */
    }),
    _withDirectives(_createElementVNode("div", _hoisted_2, [
      _createElementVNode("ul", null, [
        (_openBlock(true), _createElementBlock(_Fragment, null, _renderList($props.items, (item, index) => {
          return (_openBlock(), _createElementBlock("li", {
            key: index,
            onClick: $event => {
            $setup.emit('update:modelValue', false);
            $setup.emit('click', item.text);
          }
          }, [
            _createElementVNode("span", {
              textContent: _toDisplayString(item.text)
            }, null, 8 /* PROPS */, _hoisted_4)
          ], 8 /* PROPS */, _hoisted_3))
        }), 128 /* KEYED_FRAGMENT */))
      ])
    ], 512 /* NEED_PATCH */), [
      [_vShow, $props.modelValue]
    ])
  ]))
}
__sfc__.render = render;
__sfc__.__scopeId = "data-v-menu";
export default __sfc__;
