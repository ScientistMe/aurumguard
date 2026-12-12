import React, { createContext, useContext, useState } from 'react'

const STORAGE_KEY = 'ag_onboarding_done'

interface OnboardingCtx {
  isOpen: boolean
  complete: () => void
  restart: () => void
}

const Ctx = createContext<OnboardingCtx | null>(null)

export const OnboardingProvider = ({ children }: { children: React.ReactNode }) => {
  const [isOpen, setIsOpen] = useState(() => !localStorage.getItem(STORAGE_KEY))

  const complete = () => {
    localStorage.setItem(STORAGE_KEY, '1')
    setIsOpen(false)
  }

  const restart = () => {
    localStorage.removeItem(STORAGE_KEY)
    setIsOpen(true)
  }

  return <Ctx.Provider value={{ isOpen, complete, restart }}>{children}</Ctx.Provider>
}

export const useOnboarding = () => {
  const ctx = useContext(Ctx)
  if (!ctx) throw new Error('useOnboarding must be inside OnboardingProvider')
  return ctx
}
