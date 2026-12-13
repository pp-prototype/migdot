/* global self, URL */
/** 을/를 after the quoted title, by the last Hangul syllable's final consonant. */
function objectParticle(word) {
  const code = word.charCodeAt(word.length - 1) - 0xac00
  return code >= 0 && code <= 11171 && code % 28 !== 0 ? '을' : '를'
}
function minutesLabel(minutes) {
  const hours = Math.floor(minutes / 60), rest = minutes % 60
  return hours ? (rest ? `${hours}시간 ${rest}분` : `${hours}시간`) : `${rest}분`
}
function clockLabel(ms) {
  const seconds = Math.floor(ms / 1000)
  return `${Math.floor(seconds / 3600)}:${String(Math.floor(seconds / 60) % 60).padStart(2, '0')}:${String(seconds % 60).padStart(2, '0')}`
}

/** Forgotten-timer warning and auto-stop (claim_execution_overrun_batch). One tag per task: the stop replaces the warning. */
function overrunNotice(data) {
  if (typeof data.task_id !== 'string' || !data.task_id || typeof data.title !== 'string' || data.title.length < 1 || data.title.length > 100) return null
  const title = `‘${data.title}’${objectParticle(data.title)}`
  if (data.kind === 'overrun') {
    if (!Number.isSafeInteger(data.minutes) || data.minutes < 1) return null
    return { heading: '익스큐셔너 · 아직 집행 중인가?', body: `${title} ${minutesLabel(data.minutes)}째 집행 중이에요. 계속하려면 앱에서 확인하세요. 30분 뒤 자동으로 멈춥니다.` }
  }
  if (!Number.isSafeInteger(data.elapsed_ms) || data.elapsed_ms < 0) return null
  return { heading: '익스큐셔너 · 타이머를 멈췄어요', body: `${title} 반응이 없어 멈췄어요. 기록된 시간 ${clockLabel(data.elapsed_ms)}` }
}

self.addEventListener('push', event => {
  let data
  try { data = event.data?.json() } catch { return }
  if (data && (data.kind === 'overrun' || data.kind === 'auto_stopped')) {
    const notice = overrunNotice(data)
    if (!notice) return
    event.waitUntil(self.registration.showNotification(notice.heading, {
      body: notice.body,
      icon: '/executioner/icon-192.png',
      data: { kind: 'tasks' },
      tag: `execution-overrun-${data.task_id}`,
    }))
    return
  }
  if (!data || !['tasks', 'routines'].includes(data.kind) || !Number.isSafeInteger(data.count) || data.count <= 0) return
  const tasks = data.kind === 'tasks'
  event.waitUntil(self.registration.showNotification(tasks ? '익스큐셔너 · 미완료 과업' : 'Habit Ninja · 루틴 실천', {
    body: tasks ? `아직 마치지 않은 과업이 ${data.count}개 있어요.` : `오늘 실천 기록이 없는 루틴이 ${data.count}개 있어요.`,
    icon: tasks ? '/executioner/icon-192.png' : '/apple-touch-icon.png',
    data: { kind: data.kind },
    tag: `execution-${data.kind}-${data.day}`,
  }))
})

self.addEventListener('notificationclick', event => {
  event.notification.close()
  event.waitUntil((async () => {
    const target = new URL(event.notification.data?.kind === 'routines' ? '/habit-ninja' : '/execution-tracker', self.location.origin).href
    const windows = await self.clients.matchAll({ type: 'window', includeUncontrolled: true })
    const existing = windows.find(client => client.url === target)
    if (existing) await existing.focus()
    else await self.clients.openWindow(target)
  })())
})
