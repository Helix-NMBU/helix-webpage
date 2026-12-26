import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './global.css'
import App from './App'
import { startMemberPerformance } from './features/MemberPlatform/performance'
import { cachedPerformanceToken } from './features/MemberCV/session'
import { isPhoneDevice, MIN_MEMBER_VIEWPORT_WIDTH } from './features/MemberPlatform/MemberViewportGate'
import { guardMemberDrafts } from './features/MemberPlatform/member-recovery'
import { isMemberPlatform } from './features/MemberPlatform/routes'

if (isMemberPlatform()) {
  guardMemberDrafts()
  if (import.meta.env.PROD && window.innerWidth >= MIN_MEMBER_VIEWPORT_WIDTH && !isPhoneDevice()) {
    startMemberPerformance(import.meta.env.MEMBER_PERFORMANCE_RELEASE, cachedPerformanceToken)
  }
  document.querySelector<HTMLLinkElement>('link[rel="icon"][sizes="32x32"]')!.href = '/member-icon-32.png'
  document.querySelector<HTMLLinkElement>('link[rel="icon"][sizes="16x16"]')!.href = '/member-icon-16.png'
  document.querySelector<HTMLLinkElement>('link[rel="shortcut icon"]')!.remove()
  document.querySelector<HTMLLinkElement>('link[rel="apple-touch-icon"]')!.href = '/member-icon-180.png'
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
