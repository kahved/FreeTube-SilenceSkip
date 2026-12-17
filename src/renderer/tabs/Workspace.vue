<template>
  <div
    class="tabDock"
    @keydown.esc="menu = null"
  >
    <div
      class="tabRail"
      @wheel="wheel"
    >
      <div
        v-for="tab in tabs"
        :id="'strip-' + tab.id"
        :key="tab.id"
        class="tabItem"
        :class="{ chosen: tab.id === selected, target: hover === tab.id }"
        draggable="true"
        @dragstart.stop="drag = tab.id"
        @dragover.prevent="hover = tab.id"
        @drop.prevent="run('move', tab, { id: drag })"
        @dragend="drag = hover = ''"
        @contextmenu.stop.prevent="showMenu($event, tab)"
        @auxclick.middle.prevent="run('close', tab)"
      >
        <button
          class="tabName"
          :aria-pressed="tab.id === selected"
          :title="label(tab)"
          @click="run('select', tab)"
        >
          <span
            v-if="tab.playing"
            aria-hidden="true"
          >{{ symbols.audio }}</span>
          {{ label(tab) }}
        </button>
        <button
          :title="tr('Close tab', 'Sekmeyi kapat') + ' (Ctrl+W)'"
          @click="run('close', tab)"
        >
          {{ symbols.close }}
        </button>
      </div>
    </div>
    <button
      class="addTab"
      :title="tr('New tab', 'Yeni sekme') + ' (Ctrl+T)'"
      @click="run('open')"
      @contextmenu.prevent.stop="run('reopen')"
    >
      {{ symbols.add }}
    </button>
    <div
      v-if="menu"
      class="tabMenu"
      :style="{ left: menu.x + 'px', top: menu.y + 'px' }"
    >
      <button
        v-for="[action, en, turkish] in choices"
        :key="action"
        @click="run(action, menu.tab); menu = null"
      >
        {{ tr(en, turkish) }}
      </button>
    </div>
  </div>
  <div
    v-for="tab in mounted"
    v-show="tab.id === selected"
    :id="tab.id"
    :key="tab.id"
    data-tab-pane
    :inert="tab.id !== selected"
    @play.capture="mediaEvent"
    @pause.capture="mediaEvent"
    @ended.capture="mediaEvent"
  >
    <TabPane
      :router="tab.router"
      :active="tab.id === selected"
      @title="titleFor(tab, $event)"
    />
  </div>
</template>

<script setup>
import { onBeforeUnmount, onMounted, ref, shallowRef } from 'vue'
import { useI18n } from 'vue-i18n'
import TabPane from './TabPane.vue'
import { useWorkspace } from './workspace'

const { locale } = useI18n()
const tr = (en, turkish) => locale.value.startsWith('tr') ? turkish : en
const { tabs, mounted, selected, label, run, mediaEvent, titleFor } = useWorkspace(tr)
const menu = shallowRef(null)
const drag = ref('')
const hover = ref('')
const symbols = { audio: '♫', close: '×', add: '+' }
const choices = [
  ['refresh', 'Reload', 'Yenile'],
  ['duplicate', 'Duplicate', 'Sekmeyi çoğalt'],
  ['others', 'Close other tabs', 'Diğer sekmeleri kapat'],
  ['right', 'Close tabs to the right', 'Sağdaki sekmeleri kapat'],
  ['reopen', 'Reopen closed tab', 'Kapatılan sekmeyi aç'],
  ['close', 'Close tab', 'Sekmeyi kapat']
]

function wheel(event) {
  if (event.currentTarget.scrollWidth > event.currentTarget.clientWidth && event.deltaY) {
    event.preventDefault()
    event.currentTarget.scrollLeft += event.deltaY
  }
}

function showMenu(event, tab) {
  menu.value = { tab, x: Math.min(event.clientX, innerWidth - 230), y: Math.max(0, Math.min(event.clientY, innerHeight - 245)) }
}
function dismiss(event) {
  if (!event.target.closest('.tabMenu')) menu.value = null
}
onMounted(() => document.addEventListener('pointerdown', dismiss, true))
onBeforeUnmount(() => document.removeEventListener('pointerdown', dismiss, true))
</script>

<style scoped src="./Workspace.css" />
