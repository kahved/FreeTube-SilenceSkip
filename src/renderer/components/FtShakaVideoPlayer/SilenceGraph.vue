<template>
  <div class="soundGraph">
    <div class="readouts">
      <span>{{ t('Settings.Player Settings.Silence Graph.Level') }} <b>{{ level }}</b></span>
      <span>{{ t('Settings.Player Settings.Silence Graph.Threshold') }} <b>{{ threshold + ' dBFS' }}</b></span>
    </div>
    <div class="levelPlot">
      <svg
        viewBox="0 0 900 216"
        preserveAspectRatio="none"
        :aria-label="level"
        role="img"
      >
        <path
          d="M0 50H900 M0 100H900 M0 150H900"
          stroke="#36485c"
          stroke-width="2"
        />
        <path
          v-for="(path, index) in bars"
          :key="index"
          :d="path"
          :stroke="colors[index]"
          :stroke-width="index === 0 ? 3 : 10"
        />
        <rect
          v-for="(mark, index) in actions"
          :key="mark.kind + index"
          :x="mark.x"
          y="200"
          :width="mark.width"
          height="16"
          :fill="mark.kind === 'jump' ? '#f69358' : '#bc9bff'"
        />
      </svg>
      <i
        class="thresholdLine"
        :style="{ top: (-threshold / 86.4 * 100) + '%' }"
      />
      <i class="nowLine" />
    </div>
    <div
      v-if="notice"
      class="signalNotice"
    >
      {{ notice }}
    </div>
    <div class="scale">
      <span>{{ '−' + WINDOW_SECONDS + ' ' + seconds }}</span>
      <span>{{ t('Settings.Player Settings.Silence Graph.Now') }}</span>
      <span>{{ '+' + WINDOW_SECONDS + ' ' + seconds }}</span>
    </div>
    <div
      v-if="quietMs != null"
      class="quietTime"
    >
      <span>{{ t('Settings.Player Settings.Silence Graph.Quiet') }}</span>
      <progress
        :aria-label="t('Settings.Player Settings.Silence Graph.Quiet')"
        :value="quietMs"
        :max="duration"
      />
      <b>{{ quietMs + ' / ' + duration + ' ms' }}</b>
    </div>
    <div class="legend">
      <span class="jump">{{ t('Settings.Player Settings.Silence Graph.Skipped') }}{{ jump }}</span>
      <span class="fast">{{ t('Settings.Player Settings.Silence Graph.Faster') }}</span>
      <span class="missing">{{ t('Settings.Player Settings.Silence Graph.Missing') }}</span>
    </div>
  </div>
</template>

<script setup>
import { computed, onBeforeUnmount, onMounted, ref, shallowRef, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { WINDOW_SECONDS } from '../../helpers/silence/timeline.js'

const props = defineProps({
  readTimeline: { type: Function, required: true },
  threshold: { type: Number, required: true },
  duration: { type: Number, required: true }
})
const { t } = useI18n()
const seconds = computed(() => t('Settings.Player Settings.Silence Graph.Seconds'))
const colors = ['#374658', '#85b7e6', '#65e2c1']
const bars = shallowRef([])
const actions = shallowRef([])
const level = ref('—')
const notice = ref(t('Settings.Player Settings.Silence Graph.Waiting'))
const jump = ref('')
const quietMs = ref(null)
let timer

function draw() {
  const frame = props.readTimeline()
  quietMs.value = frame.quietMs
  const current = frame.current
  const spacing = 900 / frame.levels.length
  level.value = current == null ? '—' : (current === -Infinity ? '−∞' : current.toFixed(1)) + ' dBFS'
  jump.value = frame.jump ? ' · ' + (frame.jump.end - frame.jump.start).toFixed(2) + ' ' + seconds.value : ''
  const paths = ['', '', '']
  frame.levels.forEach((db, i) => {
    const group = db == null ? 0 : db < props.threshold ? 1 : 2
    const top = db == null ? 0 : Math.round(Math.min(193, Math.max(0, -db * 2.5)))
    paths[group] += 'M' + ((i + 0.5) * spacing) + ' ' + top + 'V199'
  })
  bars.value = paths
  actions.value = frame.marks.map(mark => {
    const x = Math.max(0, (mark.start - frame.now + WINDOW_SECONDS) * 450 / WINDOW_SECONDS)
    const right = Math.min(450, (mark.end - frame.now + WINDOW_SECONDS) * 450 / WINDOW_SECONDS)
    return { x, width: Math.max(0, right - x), kind: mark.kind }
  })
  notice.value = ''
  if (current == null) {
    if (frame.paused) {
      notice.value = t('Settings.Player Settings.Silence Graph.Paused')
    } else if (frame.muted) {
      notice.value = t('Settings.Player Settings.Silence Graph.Muted')
    } else {
      notice.value = t('Settings.Player Settings.Silence Graph.Waiting')
    }
  } else if (!frame.levels.slice(frame.levels.length / 2).some(value => value != null)) {
    notice.value = t('Settings.Player Settings.Silence Graph.Realtime')
  }
}

let reported = false
function refresh() {
  if (document.hidden) {
    return
  }
  try {
    draw()
    reported = false
  } catch (error) {
    level.value = '—'
    bars.value = []
    actions.value = []
    jump.value = ''
    notice.value = t('Settings.Player Settings.Silence Graph.Retry')
    if (!reported) {
      console.warn('Silence graph read failed', error)
      reported = true
    }
  }
}

watch(() => props.threshold, refresh)
onMounted(() => {
  timer = setInterval(refresh, 100)
  refresh()
})
onBeforeUnmount(() => clearInterval(timer))
</script>

<style scoped src="./SilenceGraph.css" />
