// «اسمع واقرأ» (R4.1, 06 §5.5): the surface that merges Stories and Immersion. One shelf (read/Library) of every
// source — built-in stories, your own stories, imports, the mirror — and one player (immerse/Player) for all of them.
// The name and the `View` type stay so the app's existing entry points keep working.
import { useLiveQuery } from 'dexie-react-hooks'
import { STORIES } from '../content/stories'
import { useMemo, useState } from 'react'
import Player from '../immerse/Player'
import { db } from '../lib/db'
import { mirrorItem, sourceItem, storyItem } from '../lib/immersion'
import { personalStories } from '../lib/storymaker'
import type { State } from '../lib/store'
import Recall from '../review/Recall'
import { useLevel } from '../ui'
import Library, { type Shelf, type Target } from './Library'

export type View =
  | { name: 'library'; shelf?: Shelf }
  | { name: 'story'; id: string }
  | { name: 'source'; id: number }
  | { name: 'mirror' }
  | { name: 'review' }

export default function Stories({ state, onExit, initial }: { state: State; onExit: () => void; initial?: View }) {
  const [view, setView] = useState<View>(initial ?? { name: 'library' })
  const [shelf, setShelf] = useState<Shelf | undefined>(initial?.name === 'library' ? initial.shelf : undefined)
  const lv = useLevel()
  const mine = useLiveQuery(personalStories, [])
  // Wrapped so "still loading" (undefined) and "deleted" ({ row: undefined }) are not the same thing.
  const found = useLiveQuery(async () => (view.name === 'source' ? { row: await db.sources.get(view.id) } : null), [view])
  const src = found?.row ?? undefined
  const toLib = () => setView({ name: 'library', shelf })
  const open = (t: Target) => setView(t.kind === 'story' ? { name: 'story', id: t.id } : t.kind === 'source' ? { name: 'source', id: t.id } : { name: 'mirror' })

  const story = view.name === 'story' ? STORIES.find(s => s.id === view.id) ?? mine?.find(s => s.id === view.id) : undefined
  const item = useMemo(() => {
    if (view.name === 'story' && story) return storyItem(story, !STORIES.includes(story))
    if (view.name === 'source' && src) return sourceItem(src)
    if (view.name === 'mirror' && state.mirror?.length) return mirrorItem(state.mirror)
    return null
  }, [view, story, src, state.mirror])

  const shelfView = <Library state={state} initialShelf={view.name === 'library' ? view.shelf ?? shelf : shelf} onShelf={setShelf} onOpen={open} onReview={() => setView({ name: 'review' })} onExit={onExit} />

  // The one review (ADR-007): words, phrases and saved sentences, produced from their meaning.
  if (view.name === 'review') return <Recall onExit={toLib} />
  if (view.name !== 'library') {
    // Still loading (personal stories, the source, the level): wait. Gone for good: back to the shelf.
    if (!lv || (view.name === 'story' && !story && mine === undefined) || (view.name === 'source' && found === undefined)) return null
    if (!item || !item.lines.length) return shelfView
    const i = story ? STORIES.indexOf(story) : -1
    const nextStory = i >= 0 ? STORIES.slice(i + 1).find(s => s.level === story!.level) ?? STORIES[i + 1] : undefined
    return (
      <Player key={item.key} item={item} story={story} src={view.name === 'source' ? src : undefined} state={state} level={lv.content}
        onBack={toLib} onNext={nextStory ? () => setView({ name: 'story', id: nextStory.id }) : undefined} />
    )
  }
  return shelfView
}
