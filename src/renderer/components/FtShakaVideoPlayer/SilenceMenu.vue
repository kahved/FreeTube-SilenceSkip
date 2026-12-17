<template>
  <Teleport :to="host">
    <button
      ref="trigger"
      type="button"
      class="silenceButton shaka-tooltip"
      :class="{ enabled: store.getters.getSkipSilence, boosting: !!speed }"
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
        <path d="M2 10v4 M5.5 6v12 M9 3v18 M12.5 8v8 M16 8l4 4-4 4 M22 7v10" />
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
    <button
      ref="enable"
      class="switchRow mainToggle"
      type="button"
      role="switch"
      :aria-checked="store.getters.getSkipSilence"
      @click="store.dispatch('updateSkipSilence', !store.getters.getSkipSilence)"
    >
      {{ title }}
    </button>
    <fieldset
      class="silenceControls"
      :disabled="!store.getters.getSkipSilence"
      :aria-label="title"
    >
      <SilenceGraph
        :read-timeline="readPanel"
        :threshold="threshold"
        :duration="values.Duration"
      />
      <div class="savings">
        <span>{{ t('Settings.Player Settings.Saved Video') }} <b>{{ formatSaved(saved.video) }}</b></span>
        <span>{{ t('Settings.Player Settings.Saved Total') }} <b>{{ formatSaved(saved.total) }}</b></span>
      </div>
      <button
        class="switchRow"
        type="button"
        role="switch"
        :aria-checked="auto"
        @click="store.dispatch('updateSilenceAuto', !auto)"
      >
        {{ t('Settings.Player Settings.Silence Auto') }}
      </button>
      <label
        v-for="field in fields"
        v-show="field.key !== 'Threshold' || !auto"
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
      <div class="silenceOptions">
        <button
          class="switchRow"
          type="button"
          role="switch"
          :title="t('Settings.Player Settings.Silence Instant')"
          :aria-label="t('Settings.Player Settings.Silence Instant')"
          :aria-checked="store.getters.getSilenceInstant"
          @click="store.dispatch('updateSilenceInstant', !store.getters.getSilenceInstant)"
        >
          {{ t('Settings.Player Settings.Silence Jump Short') }}
        </button>
        <button
          class="switchRow"
          type="button"
          role="switch"
          :aria-checked="store.getters.getSilenceMute"
          @click="store.dispatch('updateSilenceMute', !store.getters.getSilenceMute)"
        >
          {{ t('Settings.Player Settings.Silence Mute') }}
        </button>
      </div>
    </fieldset>
  </section>
</template>

<script setup>
import { computed, nextTick, onBeforeUnmount, reactive, ref, useTemplateRef } from 'vue'
import { useI18n } from 'vue-i18n'
import { formatSaved } from '../../helpers/silence/metrics.js'
import SilenceGraph from './SilenceGraph.vue'
import store from '../../store/index'

const props = defineProps({
  speed: { type: Number, default: null },
  automaticThreshold: { type: Number, default: null },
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
const auto = computed(() => store.getters.getSilenceAuto)
const threshold = computed(() => auto.value ? props.automaticThreshold ?? values.Threshold : values.Threshold)
const saved = reactive({ video: 0, total: 0 })
function readPanel() {
  const frame = props.readTimeline()
  Object.assign(saved, frame.saved)
  return frame
}
const fields = computed(() => [
  { key: 'Threshold', label: t('Settings.Player Settings.Silence Threshold'), min: -65, max: -15, step: 1, unit: ' dBFS' },
  { key: 'Duration', label: t('Settings.Player Settings.Silence Duration'), min: 150, max: 1500, step: 50, unit: ' ms' },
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
