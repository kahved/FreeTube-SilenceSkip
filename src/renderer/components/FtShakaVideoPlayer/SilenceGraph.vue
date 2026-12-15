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
        <g ref="waveform">
          <path
            v-for="(path, index) in bars"
            :key="index"
            :d="path"
            :stroke="colors[index]"
            :stroke-width="index === 0 ? 1.5 : 5"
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
        </g>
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
import { BAR_COUNT, WINDOW_SECONDS } from '../../helpers/silence/timeline.js'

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
const waveform = ref(null)
const unitsPerSecond = 450 / WINDOW_SECONDS
let animation
let lastDraw = -Infinity
let center = 0
let playbackTime

function draw() {
  const frame = props.readTimeline()
  center = frame.center
  playbackTime = frame.playbackTime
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
    const x = Math.max(0, (mark.start - center + WINDOW_SECONDS) * unitsPerSecond)
    const right = Math.min(450 + (frame.now - center) * unitsPerSecond, (mark.end - center + WINDOW_SECONDS) * unitsPerSecond)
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
// Move one SVG group with the media clock. Rebuild paths only on a
// bin transition or a meter refresh, never on every animation frame.
function scrollWaveform(timestamp) {
  animation = requestAnimationFrame(scrollWaveform)
  if (document.hidden) {
    return
  }
  const time = playbackTime?.() ?? 0
  if (timestamp - lastDraw >= 100 || Math.abs(time - center) > WINDOW_SECONDS / BAR_COUNT + 1e-6) {
    refresh()
    lastDraw = timestamp
  }
  const offset = (center - (playbackTime?.() ?? center)) * unitsPerSecond
  waveform.value?.setAttribute('transform', 'translate(' + offset + ' 0)')
}

onMounted(() => { animation = requestAnimationFrame(scrollWaveform) })
onBeforeUnmount(() => cancelAnimationFrame(animation))
</script>

<style scoped src="./SilenceGraph.css" />
