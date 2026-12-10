// Mined sentences are no longer their own review screen (06 §5.6): they are one source of the one review (Recall),
// asked with an audio prompt. What stays here is that prompt's strength (Migaku-style): you HEAR the real recording
// first — the YouTube moment or the imported blob — and only the reading voice when there is no recording.
import { useCallback, useEffect, useRef } from 'react'
import type { State } from '../lib/store'
import { RATE, speak, stopSpeaking } from '../lib/voice'
import Recall from '../review/Recall'
import type { ReviewAudio } from '../review/sources.types'
import { mountYouTube, type Clip } from './youtube'

/** The playback speed of "slower" (a hint on an audio prompt). */
export const SLOW = 0.75

/**
 * Plays one mined sentence from its real source. Attach `yt` to an empty box when `audio.youtube` is set (the player
 * mounts into it). It plays once when ready; `play(slow)` replays it. Everything is released on unmount / a new line.
 */
export function useClip(text: string, audio: ReviewAudio | undefined, autoplay = true) {
  const yt = useRef<HTMLDivElement>(null)
  const clip = useRef<Clip | null>(null)
  const el = useRef<HTMLAudioElement | null>(null)
  const stopAt = useRef<number | null>(null)
  const blob = audio?.blob, video = audio?.youtube, voice = audio?.voice

  const play = useCallback((slow = false) => {
    if (el.current) {
      el.current.currentTime = 0
      el.current.playbackRate = slow ? SLOW : 1
      el.current.play().catch(() => {})
    } else if (clip.current && video) {
      const c = clip.current
      c.speed(slow ? SLOW : 1)
      c.seek(video.start)
      stopAt.current = video.end + 0.25
      c.play()
    } else if (!video) speak(text, { rate: slow ? RATE.slow : undefined, voice }) // normal = the learner's saved speed
  }, [text, video, voice])

  useEffect(() => {
    let gone = false, url = '', timer = 0
    if (blob) {
      url = URL.createObjectURL(blob)
      el.current = new Audio(url)
      if (autoplay) play()
    } else if (video && yt.current) {
      const host = document.createElement('div')
      host.className = 'size-full'
      yt.current.append(host)
      mountYouTube(host, video.id, video.start).then(c => {
        if (gone) return c.destroy()
        clip.current = c
        if (autoplay) play()
        timer = window.setInterval(() => { if (stopAt.current != null && c.now() >= stopAt.current) { c.pause(); stopAt.current = null } }, 80)
      }).catch(() => {})
    } else if (autoplay) play()
    return () => {
      gone = true
      clearInterval(timer)
      el.current?.pause(); el.current = null
      clip.current?.destroy(); clip.current = null
      if (url) URL.revokeObjectURL(url)
      stopSpeaking()
    }
    // One mount per line: `play` is stable for it.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [text, blob, video?.id, video?.start])

  return { yt, play, video: !!video }
}

/** The old entry (the library's «مراجعة الجمل»): now the one review, mined sentences only. */
export default function MinedReview(props: { state: State; onBack: () => void }) {
  return <Recall kinds={['mined']} onExit={props.onBack} />
}
