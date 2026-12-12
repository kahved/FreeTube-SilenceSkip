<template>
  <div class="soundGraph">
    <div class="readouts">
      <span>{{ t('Settings.Player Settings.Silence Graph.Level') }} <b>{{ level }}</b></span>
      <span>{{ t('Settings.Player Settings.Silence Graph.Threshold') }} <b>{{ threshold + ' dBFS' }}</b></span>
    </div>
    <canvas
      ref="plot"
      width="900"
      height="216"
      :aria-label="level"
    />
    <div class="scale">
      <span>{{ '−1 ' + seconds }}</span>
      <span>{{ t('Settings.Player Settings.Silence Graph.Now') }}</span>
      <span>{{ '+1 ' + seconds }}</span>
      <span>{{ '+2 ' + seconds }}</span>
    </div>
    <div class="legend">
      <span class="jump">{{ t('Settings.Player Settings.Silence Graph.Skipped') }}{{ jump }}</span>
      <span class="fast">{{ t('Settings.Player Settings.Silence Graph.Faster') }}</span>
      <span class="missing">{{ t('Settings.Player Settings.Silence Graph.Missing') }}</span>
    </div>
  </div>
</template>

<script setup>
import { computed, onBeforeUnmount, onMounted, ref, useTemplateRef, watch } from 'vue'
import { useI18n } from 'vue-i18n'

const props = defineProps({
  readTimeline: { type: Function, required: true },
  threshold: { type: Number, required: true }
})
const { t } = useI18n()
const seconds = computed(() => t('Settings.Player Settings.Silence Graph.Seconds'))
const plot = useTemplateRef('plot')
const level = ref('')
const jump = ref('')
let timer

function draw() {
  if (!plot.value) {
    return
  }
  const ctx = plot.value.getContext('2d')
  const frame = props.readTimeline()
  const current = frame.levels[50] ?? frame.levels[49]
  level.value = current == null ? '—' : (current === -Infinity ? '−∞' : current.toFixed(1)) + ' dBFS'
  jump.value = frame.jump ? ' · ' + (frame.jump.end - frame.jump.start).toFixed(2) + ' ' + seconds.value : ''
  const y = db => Math.min(198, Math.max(0, -db * 200 / 80))
  ctx.fillStyle = '#0b1017'
  ctx.fillRect(0, 0, 900, 216)
  ctx.fillStyle = '#223040'
  for (const db of [-20, -40, -60]) {
    ctx.fillRect(0, y(db), 900, 2)
  }
  for (let i = 0; i < frame.levels.length; i++) {
    const db = frame.levels[i]
    if (db == null) {
      ctx.fillStyle = '#29313d'
      ctx.fillRect(i * 6, 0, 4, 200)
    } else {
      ctx.fillStyle = db < props.threshold ? '#57839b' : '#65e2c1'
      ctx.fillRect(i * 6, y(db), 5, 202 - y(db))
    }
  }
  for (const mark of frame.marks) {
    const left = Math.max(0, (mark.start - frame.now + 1) * 300)
    const right = Math.min(300, (mark.end - frame.now + 1) * 300)
    ctx.fillStyle = mark.kind === 'jump' ? '#f69358' : '#bc9bff'
    ctx.fillRect(left, 201, right - left, 15)
  }
  ctx.fillStyle = '#ffd36b'
  ctx.fillRect(0, y(props.threshold), 900, 4)
  ctx.fillStyle = '#ffffff'
  ctx.fillRect(298, 0, 4, 216)
}

watch(() => props.threshold, draw)
onMounted(() => {
  draw()
  timer = setInterval(draw, 50)
})
onBeforeUnmount(() => clearInterval(timer))
</script>

<style scoped src="./SilenceGraph.css" />
