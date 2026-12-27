import { exercise, findExercise, isEmpty, keyFor, pair, validReps, validWeight } from './workouts.js'

const setPattern = /(?:^|\s)(body\s*weight|bw|\d+(?:\.\d+)?\s*(?:kg)?)(?:\s*[x×*]\s*|\s+for\s+)(\d+(?:\s*,\s*\d+)*)(?=$|[\s,.;])/gi
const normWeight = value => /^b/i.test(value) ? 'BW' : value.replace(/\s*kg$/i, '').trim()
const clean = value => value.trim().replace(/\s+/g, ' ')
const latest = workout => workout.last ? findExercise(workout, workout.last) : workout.items.at(-1)
const correction = /^(?:(?:actually|correction|oops)[,:]?\s+)?(?:the )?(?:(last|first|\d+)(?:st|nd|rd|th)? set(?: (?:of|on|for) (.+?))?|(.+?)? ?set (last|first|\d+)) (?:was|is|should be|to|=) (?:(\d+(?:\.\d+)?\s*(?:kg)?|bw)\s*[x×]\s*)?(\d+)(?: reps?)?\.?$/i

function parseCorrection(line, workout) {
  const match = correction.exec(line.replace(/^(.+?) (last|first) set (was|is|should be) /i,
    (original, name, which, verb) => findExercise(workout, name) ? which + ' set of ' + name + ' ' + verb + ' ' : original))
  if (!match) return
  const [, ordinal, name, altName, altOrdinal, load, reps] = match
  const item = name || altName ? findExercise(workout, name || altName) : latest(workout)
  if (!item || !validReps(reps)) return
  const index = (ordinal || altOrdinal).toLowerCase()
  const at = index === 'last' ? item.sets.findLastIndex(s => !isEmpty(s)) : index === 'first' ? 0 : Number(index) - 1
  if (!item.sets[at] || isEmpty(item.sets[at])) return
  return { name: item.name, at, sets: [{ weight: load ? normWeight(load) : '', reps }] }
}

function parseExercise(line, workout) {
  const [main, instead, extra] = line.split(/\s+instead of\s+/i)
  if (extra || (instead && /[x×]\s*\d/i.test(instead))) return
  const parts = [...main.matchAll(setPattern)]
  if (!parts.length) return
  const prefix = main.slice(0, parts[0].index).trim().replace(/:$/, '')
  const name = prefix || latest(workout)?.name
  if (!name || /\d+\s*[x×*]|\b(?:actually|correction|instead of|superset)\b|[-.,+]$/i.test(prefix)) return
  const sets = []
  let note = ''
  for (const [i, match] of parts.entries()) {
    const weight = normWeight(match[1])
    const between = main.slice(match.index + match[0].length, parts[i + 1]?.index).trim()
    const reps = match[2].split(/\s*,\s*/)
    if (!validWeight(weight) || reps.some(r => !validReps(r))) return
    const before = i ? main.slice(parts[i-1].index + parts[i-1][0].length, match.index) : ''
    reps.forEach((r, j) => sets.push({ weight, reps: r, drop: !j && /drop|↓/i.test(before) }))
    if (i < parts.length - 1) {
      if (!/^(?:,|;|then|drop(?:\s*(?:set|to))?|↓)?$/i.test(between)) return
    } else if (between && between !== '.') {
      if (/[?\d×]|\b(?:drop|superset|or|maybe|lbs?)\b/i.test(between)) return
      note = between.replace(/^[-–—,;:#\s]+/, '')
    }
  }
  return { name, sets, note, instead }
}

// Each line is atomic. Ambiguous parts never leave half a superset in the record.
export function interpret(raw, workout) {
  const line = clean(raw)
  if (/^(?:note\s*:|#)/i.test(line)) return []
  if (/\?|\b(?:maybe|about|either|roughly|lbs?|pounds?)\b/i.test(line)) return
  const fix = parseCorrection(line, workout)
  if (fix) return [fix]
  if (/\b(?:last|first|\d+(?:st|nd|rd|th)) set\b|\bset \d+ (?:was|is)\b/i.test(line)) return
  const parts = line.replace(/\b(bw|body\s*weight)\s+(?=\d)/gi, '$1 x ')
    .split(/\s+(?:superset(?:\s+with)?|ss with|\+)\s+/i)
  const changes = parts.map(p => parseExercise(p, workout))
  if (changes.some(c => !c) || new Set(changes.map(c => keyFor(c.name))).size !== parts.length) return
  return changes
}

export function applyChanges(workout, changes) {
  const items = changes.map(change => {
    let item = findExercise(workout, change.name)
    if (change.at !== undefined) {
      const set = item.sets[change.at]
      set.reps = change.sets[0].reps
      if (change.sets[0].weight) set.weight = change.sets[0].weight
      return item
    }
    if (!item) {
      item = exercise(change.name)
      workout.items.push(item)
    }
    for (const s of change.sets) {
      const open = item.sets.find(isEmpty)
      if (open) Object.assign(open, s, { drop: open.drop || s.drop })
      else item.sets.push({ ...s })
    }
    if (change.note) item.note = [item.note, change.note].filter(Boolean).join(' · ')
    if (change.instead) item.instead = change.instead
    return item
  })
  for (const item of items.slice(1)) pair(workout.items, item, items[0])
  if (items.length) workout.last = items.at(-1).name
}

export function submit(workout) {
  if (!workout.text.trim()) return
  const message = { raw: workout.text, unclear: [] }
  for (const line of workout.text.split(/\r?\n/)) {
    if (!line.trim()) continue
    const changes = interpret(line, workout)
    if (changes) applyChanges(workout, changes)
    else message.unclear.push(line)
  }
  workout.notes.push(message)
  workout.text = ''
}

// Only send the specific unclear line. Include a target for a correction, never the history.
export function aiRequest(line, workout) {
  const request = { line }
  if (/\b(actually|correct|change|meant|last set|instead|was)\b/i.test(line)) {
    const targets = workout.items.filter(i => keyFor(i.name) && keyFor(line).includes(keyFor(i.name)))
    const item = targets.length === 1 ? targets[0] : !targets.length ? latest(workout) : null
    if (item) request.target = { name: item.name, count: item.sets.length }
  }
  return request
}

// A suggestion can append one exercise or correct one existing set after review.
export function suggestion(result, request, workout) {
  const { line, target } = request
  if (!result || typeof result.name !== 'string' || !result.name.trim() ||
      !Array.isArray(result.sets) || !result.sets.length || result.sets.length > 40) return
  const { name, sets, setNumber } = result
  if (/\b(?:lbs?|pounds?)\b/i.test(line) || /-\d/.test(line)) return
  const numbers = line.match(/\d+(?:\.\d+)?/g) || []
  const fix = setNumber !== null
  if (fix) {
    if (!target || !Number.isInteger(setNumber) || setNumber < 1 || setNumber > target.count ||
        keyFor(name) !== keyFor(target.name) || sets.length !== 1 ||
        !findExercise(workout, name)?.sets[setNumber - 1] ||
        isEmpty(findExercise(workout, name).sets[setNumber - 1])) return
  } else if (!keyFor(line).includes(keyFor(name))) return

  for (const s of sets) {
    if (!s || typeof s.reps !== 'string' || typeof s.weight !== 'string' || typeof s.drop !== 'boolean') return
    if (!validReps(s.reps) || (!validWeight(s.weight) && !(fix && !s.weight))) return
    if (s.weight === 'BW' && !/\b(bw|body\s*weight)\b/i.test(line)) return
    for (const n of [s.reps, s.weight]) {
      if (!n || n === 'BW') continue
      const index = numbers.indexOf(n)
      if (index < 0) return
      numbers.splice(index, 1)
    }
  }
  return { name: clean(name), sets, ...(fix && { at: setNumber - 1 }) }
}
