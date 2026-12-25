import { useEffect, useState } from 'react'
import { useRegisterSW } from 'virtual:pwa-register/react'

/** Downloads new versions in the background. One applies on request, or at the next full restart. */
export function useAppUpdate() {
  const [registration, setRegistration] = useState<ServiceWorkerRegistration>()
  const {
    needRefresh: [ready],
    updateServiceWorker,
  } = useRegisterSW({ onRegisteredSW: (_url, registered) => setRegistration(registered) })

  // The phone can keep the app open for days, so a restart alone would find new versions too late.
  useEffect(() => {
    if (!registration) return
    const check = () => {
      // Fails with no connection. The next return tries again.
      if (document.visibilityState === 'visible') registration.update().catch(() => {})
    }
    document.addEventListener('visibilitychange', check)
    return () => document.removeEventListener('visibilitychange', check)
  }, [registration])

  return { ready, apply: () => void updateServiceWorker() }
}
