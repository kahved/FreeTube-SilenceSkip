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
          stroke-width="10"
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
      <span>{{ '−3 ' + seconds }}</span>
      <span>{{ t('Settings.Player Settings.Silence Graph.Now') }}</span>
      <span>{{ '+3 ' + seconds }}</span>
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
      <span class="played">{{ t('Settings.Player Settings.Silence Graph.Played') }}</span>
    </div>
  </div>
</template>

<script setup>
import { computed, onBeforeUnmount, onMounted, ref, shallowRef } from 'vue'
import { useI18n } from 'vue-i18n'

const props = defineProps({
  readTimeline: { type: Function, required: true },
  threshold: { type: Number, required: true },
  duration: { type: Number, required: true }
})
const { t } = useI18n()
const seconds = computed(() => t('Settings.Player Settings.Silence Graph.Seconds'))
const colors = ['#1677ff', '#949eab']
const bars = shallowRef([])
const level = ref('—')
const notice = ref(t('Settings.Player Settings.Silence Graph.Waiting'))
const jump = ref('')
const quietMs = ref(null)
let timer

const reasons = computed(() => ({
  disabled: t('Settings.Player Settings.Silence Graph.Disabled'),
  range: t('Settings.Player Settings.Silence Graph.Range'),
  pending: t('Settings.Player Settings.Silence Graph.Pending'),
  track: t('Settings.Player Settings.Silence Graph.Track'),
  format: t('Settings.Player Settings.Silence Graph.Format'),
  worker: t('Settings.Player Settings.Silence Graph.Worker'),
  limit: t('Settings.Player Settings.Silence Graph.Limit'),
  timing: t('Settings.Player Settings.Silence Graph.Timing'),
  decode: t('Settings.Player Settings.Silence Graph.Decode'),
  buffer: t('Settings.Player Settings.Silence Graph.Buffer')
}))

function draw() {
  const frame = props.readTimeline()
  quietMs.value = frame.quietMs
  const current = frame.current
  level.value = current == null ? '—' : (current === -Infinity ? '−∞' : current.toFixed(1)) + ' dBFS'
  jump.value = frame.jump ? ' · ' + (frame.jump.end - frame.jump.start).toFixed(2) + ' ' + seconds.value : ''
  const paths = ['', '']
  frame.levels.forEach((db, i) => {
    if (db == null) {
      return
    }
    const top = Math.round(Math.min(181, Math.max(0, -db * 2.5)))
    paths[frame.skipped.has(i) ? 1 : 0] += 'M' + (i * 15 + 7.5) + ' ' + top + 'V199'
  })
  bars.value = paths
  notice.value = ''
  if (current == null) {
    if (frame.paused) {
      notice.value = t('Settings.Player Settings.Silence Graph.Paused')
    } else if (frame.muted) {
      notice.value = t('Settings.Player Settings.Silence Graph.Muted')
    } else {
      notice.value = t('Settings.Player Settings.Silence Graph.Waiting')
    }
  } else if (!frame.levels.some((value, index) => index >= 30 && value != null)) {
    notice.value = frame.source + ' · ' + (reasons.value[frame.preview] ?? t('Settings.Player Settings.Silence Graph.Realtime'))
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
    jump.value = ''
    notice.value = t('Settings.Player Settings.Silence Graph.Retry')
    if (!reported) {
      console.warn('Silence graph read failed', error)
      reported = true
    }
  }
}

onMounted(() => {
  timer = setInterval(refresh, 100)
  refresh()
})
onBeforeUnmount(() => clearInterval(timer))
</script>

<style scoped src="./SilenceGraph.css" />
