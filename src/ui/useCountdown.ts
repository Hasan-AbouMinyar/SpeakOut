import { useEffect, useRef, useState } from 'react'

/**
 * Seconds left of a countdown that runs from `seconds` each time `running` turns on (it holds its value when stopped,
 * and resets when `seconds` changes). `onEnd` fires once at zero.
 * Shared by Countdown (the bar) and MicOrb (the timer ring, the thinking arc).
 */
export function useCountdown(seconds: number, running: boolean, onEnd?: () => void) {
  const [left, setLeft] = useState(seconds)
  const [prev, setPrev] = useState(seconds)
  if (prev !== seconds) { setPrev(seconds); setLeft(seconds) } // a new length: start full (adjusting state while rendering)
  const endRef = useRef(onEnd)
  useEffect(() => { endRef.current = onEnd })
  useEffect(() => {
    if (!running) return
    const start = Date.now()
    const id = setInterval(() => {
      const l = Math.max(0, seconds - (Date.now() - start) / 1000)
      setLeft(l)
      if (l <= 0) { clearInterval(id); endRef.current?.() }
    }, 100)
    return () => clearInterval(id)
  }, [running, seconds])
  return left
}
