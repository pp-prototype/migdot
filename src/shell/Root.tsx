import { lazy, Suspense } from 'react'
import { Route, Routes } from 'react-router-dom'
import App from './App'
import AuthProvider from '../shared/auth/AuthProvider'

// The autumn letter is a standalone public page with heavy art and sound; load it only on its own route.
const AutumnEntry = lazy(() => import('../modules/autumn-letter/AutumnEntry'))

export default function Root() {
  return <Routes><Route path="/autumn-letter" element={<Suspense fallback={null}><AutumnEntry /></Suspense>} /><Route path="*" element={<AuthProvider><App /></AuthProvider>} /></Routes>
}
