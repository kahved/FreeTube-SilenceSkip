import { shallowRef } from 'vue'

export const tabHistory = shallowRef(null)
export function tabCommand(detail) {
  window.dispatchEvent(new CustomEvent('ft-tab-command', { detail }))
}
