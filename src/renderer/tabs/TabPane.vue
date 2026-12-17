<template>
  <RouterView class="routerView" />
</template>

<script setup>
import { computed, provide, shallowReactive } from 'vue'
import { routeLocationKey, routerKey, routerViewLocationKey } from 'vue-router'

const props = defineProps({
  router: { type: Object, required: true },
  active: Boolean
})
const emit = defineEmits(['title'])
provide('tabTitle', title => emit('title', title))
provide('tabActive', computed(() => props.active))

// Give descendants the same reactive route shape Vue Router installs at app level.
const route = {}
for (const key of Object.keys(props.router.currentRoute.value)) {
  Object.defineProperty(route, key, {
    enumerable: true,
    get: () => props.router.currentRoute.value[key]
  })
}
provide(routerKey, props.router)
provide(routeLocationKey, shallowReactive(route))
provide(routerViewLocationKey, props.router.currentRoute)
</script>
