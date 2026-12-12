<template>
  <Teleport :to="host">
    <button
      ref="trigger"
      type="button"
      class="silenceButton shaka-tooltip"
      :class="{ enabled: store.getters.getSkipSilence }"
      :aria-label="title"
      :title="title"
      :aria-expanded="open"
      @click.stop="toggle"
      @keydown.stop
    >
      <svg
        viewBox="0 0 24 24"
        width="24"
        height="24"
        aria-hidden="true"
        fill="none"
        stroke="currentColor"
        stroke-width="2"
        stroke-linecap="round"
        stroke-linejoin="round"
      >
        <path d="M3 10v4 M7 5v14 M11 8v8 M15 8l4 4-4 4 M22 7v10" />
      </svg>
    </button>
  </Teleport>
  <section
    v-if="open"
    ref="panel"
    :class="{ tall: tallPanel }"
    class="silenceMenu"
    :aria-label="title"
    @keydown.stop="handleKey"
    @click.stop
    @dblclick.stop
    @wheel.stop
  >
    <SilenceGraph
      :read-timeline="readTimeline"
      :threshold="values.Threshold"
      :duration="values.Duration"
    />
    <label class="mainToggle">
      {{ title }}
      <input
        ref="enable"
        type="checkbox"
        :checked="store.getters.getSkipSilence"
        @change="store.dispatch('updateSkipSilence', $event.target.checked)"
      >
    </label>
    <label
      v-for="field in fields"
      :key="field.key"
      class="setting"
    >
      <span>
        {{ field.label }}
        <output>{{ values[field.key] }}{{ field.unit }}</output>
      </span>
      <input
        v-model.number="values[field.key]"
        type="range"
        :min="field.min"
        :max="field.max"
        :step="field.step"
        @change="store.dispatch('updateSilence' + field.key, values[field.key])"
      >
    </label>
    <label
      v-if="legacy"
      class="instantToggle"
    >
      {{ t('Settings.Player Settings.Silence Legacy') }}
      <input
        type="checkbox"
        :checked="store.getters.getSilenceLegacy"
        @change="store.dispatch('updateSilenceLegacy', $event.target.checked)"
      >
    </label>
    <label class="instantToggle">
      {{ t('Settings.Player Settings.Silence Instant') }}
      <input
        type="checkbox"
        :checked="store.getters.getSilenceInstant"
        @change="store.dispatch('updateSilenceInstant', $event.target.checked)"
      >
    </label>
  </section>
</template>

<script setup>
import { computed, nextTick, onBeforeUnmount, reactive, ref, useTemplateRef } from 'vue'
import { useI18n } from 'vue-i18n'
import SilenceGraph from './SilenceGraph.vue'
import store from '../../store/index'

const props = defineProps({
  legacy: Boolean,
  host: { type: HTMLElement, required: true },
  readTimeline: { type: Function, required: true }
})
const emit = defineEmits(['visibility'])
const { t } = useI18n()
const title = computed(() => t('Settings.Player Settings.Skip Silence'))
const open = ref(false)
const panel = useTemplateRef('panel')
const tallPanel = ref(false)
const panelObserver = new ResizeObserver(([entry]) => {
  tallPanel.value = entry.contentRect.height > 255
})
const trigger = useTemplateRef('trigger')
const enable = useTemplateRef('enable')
const values = reactive({})
const fields = computed(() => [
  { key: 'Threshold', label: t('Settings.Player Settings.Silence Threshold'), min: -65, max: -15, step: 1, unit: ' dBFS' },
  { key: 'Duration', label: t('Settings.Player Settings.Silence Duration'), min: 150, max: 1500, step: 50, unit: ' ms' },
  { key: 'AfterSpeech', label: t('Settings.Player Settings.Silence After'), min: 0, max: 500, step: 25, unit: ' ms' },
  { key: 'BeforeSpeech', label: t('Settings.Player Settings.Silence Before'), min: 0, max: 500, step: 25, unit: ' ms' },
  { key: 'Speed', label: t('Settings.Player Settings.Silence Speed'), min: 2, max: 5, step: 0.5, unit: '×' }
])

function close() {
  panelObserver.disconnect()
  open.value = false
  emit('visibility', false)
  document.removeEventListener('pointerdown', outside, true)
  document.removeEventListener('focusin', outside, true)
}

function outside(event) {
  if (!panel.value?.contains(event.target) && !props.host.contains(event.target)) {
    close()
  }
}

function handleKey(event) {
  if (event.key === 'Escape') {
    event.preventDefault()
    close()
    trigger.value?.focus()
  }
}

function toggle() {
  if (open.value) {
    close()
    return
  }
  for (const { key } of fields.value) {
    values[key] = store.getters['getSilence' + key]
  }
  open.value = true
  emit('visibility', true)
  document.addEventListener('pointerdown', outside, true)
  document.addEventListener('focusin', outside, true)
  nextTick(() => {
    if (panel.value) {
      panelObserver.observe(panel.value)
      enable.value?.focus({ preventScroll: true })
    }
  })
}

onBeforeUnmount(close)
</script>

<style scoped src="./SilenceMenu.css" />
