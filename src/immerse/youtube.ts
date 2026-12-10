// The official YouTube IFrame player (privacy-enhanced host), loaded once on demand.
// We only need: play a moment, pause, read the time, change speed.

type YTPlayer = {
  playVideo(): void; pauseVideo(): void; seekTo(s: number, allowSeekAhead: boolean): void
  getCurrentTime(): number; getPlayerState(): number; setPlaybackRate(r: number): void; destroy(): void
}
type YTNamespace = { Player: new (el: HTMLElement, opts: Record<string, unknown>) => YTPlayer; PlayerState: { PLAYING: number } }
declare global { interface Window { YT?: YTNamespace; onYouTubeIframeAPIReady?: () => void } }

let api: Promise<YTNamespace> | null = null
function loadApi(): Promise<YTNamespace> {
  return (api ??= new Promise((resolve, reject) => {
    if (window.YT?.Player) return resolve(window.YT)
    const prev = window.onYouTubeIframeAPIReady
    window.onYouTubeIframeAPIReady = () => { prev?.(); resolve(window.YT!) }
    const s = document.createElement('script')
    s.src = 'https://www.youtube.com/iframe_api'
    s.onerror = () => { api = null; reject(new Error('youtube blocked')) }
    document.head.append(s)
  }))
}

export type Clip = { play(): void; pause(): void; seek(t: number): void; now(): number; playing(): boolean; speed(r: number): void; destroy(): void }

/** Mount a player into `el`. Resolves when it can be controlled. */
export async function mountYouTube(el: HTMLElement, videoId: string, start = 0): Promise<Clip> {
  const YT = await loadApi()
  return new Promise(resolve => {
    const p: YTPlayer = new YT.Player(el, {
      videoId, host: 'https://www.youtube-nocookie.com', width: '100%', height: '100%',
      playerVars: { start: Math.floor(start), rel: 0, modestbranding: 1, playsinline: 1, cc_load_policy: 0 },
      events: {
        onReady: () => resolve({
          play: () => p.playVideo(),
          pause: () => p.pauseVideo(),
          seek: t => p.seekTo(t, true),
          now: () => p.getCurrentTime?.() ?? 0,
          playing: () => p.getPlayerState?.() === YT.PlayerState.PLAYING,
          speed: r => p.setPlaybackRate(r),
          destroy: () => p.destroy(),
        }),
      },
    })
  })
}

/** Same controls over a plain audio element (imported files and saved clips). */
export function audioClip(el: HTMLAudioElement): Clip {
  return {
    play: () => { el.play().catch(() => {}) },
    pause: () => el.pause(),
    seek: t => { el.currentTime = t },
    now: () => el.currentTime,
    playing: () => !el.paused,
    speed: r => { el.playbackRate = r },
    destroy: () => el.pause(),
  }
}
