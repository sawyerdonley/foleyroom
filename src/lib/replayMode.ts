export function isReplayMode() {
  return import.meta.env.MODE === 'replay' || new URLSearchParams(window.location.search).get('demo') === '1'
}
