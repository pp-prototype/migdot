import { supabase } from './supabase'
import type { PushKind } from '../../../supabase/functions/_shared/today-push.ts'

/* Web push for the main-page notices: one subscription per device, settings per notice (202612130004_today_push.sql). */

export type { PushKind }
export const pushKey = import.meta.env.VITE_EXECUTION_VAPID_PUBLIC_KEY?.trim() || ''
// The worker keeps its first name: renaming it would orphan devices that already subscribed.
const workerPath = '/execution-reminders-sw.js'

export function pushSupport() {
  const appleMobile = /iPhone|iPad|iPod/.test(navigator.userAgent) ||
    (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)
  const standalone = matchMedia('(display-mode: standalone)').matches ||
    (navigator as Navigator & { standalone?: boolean }).standalone === true
  if (appleMobile && !standalone) return 'install'
  if (!window.isSecureContext || !('serviceWorker' in navigator) || !('PushManager' in window) || !('Notification' in window)) return 'unsupported'
  return 'supported'
}

export async function registerPush() {
  await navigator.serviceWorker.register(workerPath)
  return navigator.serviceWorker.ready
}

export async function pushEnabled(subscription: PushSubscription) {
  const { data, error } = await supabase!.rpc('has_push_subscription', { push_endpoint: subscription.endpoint })
  if (error) throw error
  return data === true
}

export async function enablePush(registration: ServiceWorkerRegistration) {
  // Invoke subscribe directly from the user gesture, including on installed iOS apps.
  const subscription = await registration.pushManager.subscribe({
    userVisibleOnly: true,
    applicationServerKey: pushKey,
  })
  const { keys } = subscription.toJSON()
  const { error } = await supabase!.rpc('enable_push', {
    push_endpoint: subscription.endpoint, encryption_key: keys?.p256dh, browser_secret: keys?.auth,
  })
  if (error) throw error
}

export async function disablePush(subscription: PushSubscription) {
  const [browser, server] = await Promise.allSettled([
    subscription.unsubscribe(),
    supabase!.rpc('disable_push', { push_endpoint: subscription.endpoint }),
  ])
  // Either local unsubscription or removing the backend entry prevents new deliveries.
  if (browser.status === 'fulfilled' || (server.status === 'fulfilled' && !server.value.error)) return
  throw new Error('Unable to disable push')
}

/** On sign-out: stop this device receiving the signed-out account's notices. */
export async function disconnectPush() {
  if (!supabase || !('serviceWorker' in navigator) || !('PushManager' in window)) return
  const registration = await navigator.serviceWorker.getRegistration('/')
  if (!registration?.active || new URL(registration.active.scriptURL).pathname !== workerPath) return
  const subscription = await registration.pushManager.getSubscription()
  if (subscription) await disablePush(subscription)
}

/** One notice's setting; `at` is HH:MM, Seoul time, on a five-minute grid. */
export type PushPreference = { enabled: boolean; at: string }

/** Stored settings; kinds the user never changed are absent and use their defaults. */
export async function loadPushPreferences(): Promise<Partial<Record<PushKind, PushPreference>>> {
  const { data, error } = await supabase!.from('push_preferences').select('kind, enabled, send_at')
  if (error) throw error
  return Object.fromEntries((data as { kind: PushKind; enabled: boolean; send_at: string }[])
    .map(row => [row.kind, { enabled: row.enabled, at: row.send_at.slice(0, 5) }]))
}

export async function savePushPreference(kind: PushKind, preference: PushPreference) {
  const { error } = await supabase!.rpc('set_push_preference', { push_kind: kind, is_enabled: preference.enabled, at_time: `${preference.at}:00` })
  if (error) throw error
}
