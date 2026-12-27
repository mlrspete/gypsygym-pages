// Empty strings mean unrecorded. Keep typed values as strings during editing.
export const keyFor = name => name.trim().replace(/\s+/g, ' ').toLowerCase()
export const emptySet = (drop = false) => ({ weight: '', reps: '', drop })
export const isEmpty = s => !s.weight && !s.reps
export const validWeight = w => /^(?:BW|\d+(?:\.\d+)?)$/.test(w) && (w === 'BW' || Number.isFinite(+w))
export const validReps = r => /^\d+$/.test(r) && Number.isSafeInteger(+r)
export const complete = s => validWeight(s.weight) && validReps(s.reps)
export const countSets = w => w.items.reduce((n, item) => n + item.sets.filter(complete).length, 0)
export const findExercise = (w, name) => w.items.find(i => keyFor(i.name) === keyFor(name))
export const title = w => w.name.trim() || 'Untitled workout'
export const hasContent = w => Boolean(w.name.trim() || w.text.trim() || w.notes.length || w.items.length)

export function newWorkout() {
  return { name: '', text: '', notes: [], items: [] }
}

export function exercise(name = '') {
  return { name, sets: [], group: '', instead: '', note: '' }
}

export function repeat(workout) {
  return {
    ...newWorkout(),
    repeated: true,
    name: workout.name,
    items: workout.items.map(({ name, group, instead, sets }) => ({
      ...exercise(name), group, instead,
      sets: sets.length ? sets.map(s => emptySet(s.drop)) : [emptySet()],
    })),
  }
}

export function saveWorkout(state, now = Date.now()) {
  const { draft, history } = state
  const saved = structuredClone(draft)
  delete saved.repeated
  delete saved.last
  for (const item of saved.items) item.sets = item.sets.filter(s => !isEmpty(s))
  if (saved.id) {
    return { history: history.map(w => w.id === saved.id ? saved : w), draft: state.parked }
  }
  saved.date = now
  saved.id = String(Math.max(now, Number(history[0]?.id || 0) + 1))
  return { history: [saved, ...history], draft: newWorkout() }
}

// History is newest first. An edited workout keeps its original date and position.
export function references(history, current, name) {
  const matches = []
  if (!keyFor(name)) return matches
  for (const w of history.slice(history.findIndex(h => h.id === current.id) + 1)) {
    const sets = w.items.filter(i => keyFor(i.name) === keyFor(name))
      .flatMap(i => i.sets).filter(s => !isEmpty(s))
    if (sets.length) matches.push({ date: w.date, sets })
  }
  if (matches.length < 2) return matches
  return [matches[0], matches.at(-1)]
}

export function useLast(item, last) {
  last.forEach((s, j) => {
    if (complete(s) && (!item.sets[j] || isEmpty(item.sets[j]))) {
      while (item.sets.length < j) item.sets.push(emptySet())
      const drop = item.sets[j]?.drop ?? s.drop
      item.sets[j] = { ...s, drop }
    }
  })
}

export function canUse(item, last) {
  return last?.sets.some((s, j) => complete(s) && (!item.sets[j] || isEmpty(item.sets[j])))
}

export function formatSets(sets) {
  let prev
  return sets.map(({ weight, reps, drop }, i) => {
    const same = weight && prev === weight && !drop
    const load = weight === 'BW' ? weight : (weight || '?') + ' kg'
    prev = weight
    const sep = !i ? '' : drop ? ' ↓ ' : same ? ', ' : ' · '
    return sep + (same ? '' : load + ' × ') + (reps || '?')
  }).join('')
}

export function ago(timestamp, now = Date.now()) {
  const day = ms => {
    const d = new Date(ms)
    return Date.UTC(d.getFullYear(), d.getMonth(), d.getDate())
  }
  const days = Math.round((day(now) - day(timestamp)) / 86400000)
  if (days < 1) return 'today'
  if (days === 1) return 'yesterday'
  if (days < 7) return days + ' days ago'
  const weeks = Math.floor(days / 7)
  return weeks + (weeks === 1 ? ' week ago' : ' weeks ago')
}

export function ungroup(items, item) {
  const old = item.group
  if (!old) return
  item.group = ''
  const others = items.filter(i => i.group === old)
  if (others.length === 1) others[0].group = ''
}

export function pair(items, a, b) {
  if (a === b) return
  ungroup(items, a)
  b.group ||= String(Math.max(0, ...items.map(i => Number(i.group))) + 1)
  a.group = b.group
}
