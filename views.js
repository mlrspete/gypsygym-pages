import { icon } from './icons.js'
import { ago, canUse, complete, countSets, formatSets, isEmpty, references, title, validReps, validWeight } from './workouts.js'

export const esc = text => String(text).replaceAll('&', '&amp;').replaceAll('<', '&lt;')
  .replaceAll('>', '&gt;').replaceAll('"', '&quot;')
export const date = ms => new Date(ms).toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' })
export const count = w => countSets(w) + (countSets(w) === 1 ? ' set' : ' sets')
const value = str => 'value="' + esc(str) + '"'
const add = `<button data-do="add" class="outline">${icon('plus', 18)}Add exercise</button>`

export function record(draft, history) {
  if (!draft.items.length) return `
    <div class="empty">
      <img width="154" src="./dumbbell.svg" alt="">
      <h3>No sets yet</h3>
      <p>Send a note to see your sets here.</p>
      ${add}
    </div>`
  return draft.items.map((item, i) => {
    const { name, group, sets, instead, note } = item
    const refs = references(history, draft, name)
    return `<article data-i="${i}">
      <div class="exercise-title">
        <input data-field="name" list="known" aria-label="Exercise ${i+1} name" placeholder="Exercise name" ${value(name)} autocomplete="off">
        <button data-do="details" aria-label="Edit grouping and notes for ${esc(name)}" title="Grouping and notes">${icon('more')}</button>
      </div>
      ${group || instead || note ? `<button data-do="details" class="details">
        ${group ? `<span>${icon('link', 15)}Superset ${group}</span>` : ''}
        ${instead ? '<span>Instead of ' + esc(instead) + '</span>' : ''}
        ${note ? '<span>' + esc(note) + '</span>' : ''}</button>` : ''}
      <div class="refs">${referencesHTML(refs)}</div>
      <div class="set-list">${sets.map((s, j) => {
        const label = esc(name) + ' set ' + (j + 1)
        return `<div class="set" data-j="${j}">
          <button data-do="drop" title="Toggle drop set" aria-label="Drop set ${j+1}" aria-pressed="${s.drop}">${s.drop ? icon('drop', 18) : j + 1}</button>
          <div class="load"><input data-field="weight" inputmode="decimal" aria-label="${label} weight" placeholder="–" ${value(s.weight)} ${s.weight === 'BW' ? 'readonly' : ''}>
            <button data-do="bw" title="Switch between kg and bodyweight" aria-label="Bodyweight set ${j+1}" aria-pressed="${s.weight === 'BW'}">${s.weight === 'BW' ? 'BW' : 'kg'}</button>
          </div>
          <span>×</span>
          <label class="reps"><input data-field="reps" inputmode="numeric" aria-label="${label} reps" placeholder="–" ${value(s.reps)}>reps</label>
          <button data-do="remove-set" aria-label="Remove ${label}">${icon('close', 17)}</button>
          <small></small>
        </div>`
      }).join('')}</div>
      <div class="row-actions">
        <button data-do="add-set">${icon('plus', 16)}Add set</button>
        <button data-do="use" ${canUse(item, refs[0]) ? '' : 'hidden'}>${icon('repeat', 16)}Use last</button>
      </div>
    </article>`
  }).join('') + `<div class="add">${add}</div>`
}

export function problem(s) {
  if (isEmpty(s) || complete(s)) return ''
  if (!s.weight) return 'Add weight or tap kg for bodyweight.'
  if (!validWeight(s.weight)) return 'Use kg, such as 12.5, or tap kg for bodyweight.'
  return validReps(s.reps) ? '' : 'Enter a whole number of reps.'
}

export function referencesHTML(refs) {
  return refs.map((r, i) => `<div class="reference"><b>${i ? 'First' : 'Last'}</b>
    <span>${esc(formatSets(r.sets))}</span><span>${ago(r.date)}</span></div>`).join('')
}

export function recent(history) {
  return history.slice(0, 8).map((w, i) => `<div class="past" data-i="${i}">
    <button data-do="open" aria-label="Reopen ${esc(title(w))}"><strong>${esc(title(w))}</strong>
      <span>${date(w.date)} · ${count(w)}</span></button>
    <button data-do="repeat" class="outline">${icon('repeat', 17)}Repeat</button>
  </div>`).join('') || '<p>Finish your first workout to reopen or repeat it here.</p>'
}

export function preview(w, history, i) {
  return `<div class="preview"><p>${date(w.date)} · ${count(w)}</p>
    ${w.items.map(item => `<div class="summary">
      <strong>${esc(item.name || 'Unnamed exercise')}</strong>
      ${item.group ? ' · Superset ' + item.group : ''}
      <div>${esc(formatSets(item.sets.filter(s => !isEmpty(s))) || 'No sets recorded')}</div>
      ${item.instead ? '<div>Instead of ' + esc(item.instead) + '</div>' : ''}
      ${item.note ? '<div>' + esc(item.note) + '</div>' : ''}
      ${referencesHTML(references(history, w, item.name))}
    </div>`).join('')}
    ${w.notes.length ? '<h3>Original notes</h3>' + w.notes.map(m => '<p class="raw">' + esc(m.raw) + '</p>').join('') : ''}
    </div><div class="buttons" data-i="${i}"><button data-do="edit" class="outline">${icon('edit', 17)}Edit</button>
      <button data-do="repeat" class="primary">${icon('repeat', 17)}Repeat</button></div>`
}

export function details(items, i) {
  const item = items[i]
  return `<form data-i="${i}">
    <label>Superset with<select id="partner"><option value="">None</option>
      ${items.map((other, k) => k === i ? '' : `<option value="${k}" ${item.group && other.group === item.group ? 'selected' : ''}>${esc(other.name || 'Exercise ' + (k+1))}</option>`).join('')}
    </select></label>
    <label>Instead of<input id="instead" list="known" placeholder="Original exercise" ${value(item.instead)}></label>
    <label>Note<input id="item-note" placeholder="Add a note" ${value(item.note)}></label>
    <div class="buttons"><button type="button" class="danger" data-do="remove">Remove exercise</button>
      <button type="submit" class="primary">Done</button></div></form>`
}

export const examples = `<div class="examples">
  <p>Write one exercise per line. Weights are in kg.</p>
  <strong>Sets and bodyweight</strong><p>Bench 80x8,8,7<br>Pull-ups BW x 6</p>
  <strong>Drop sets and supersets</strong><p>Incline DB 30x10 drop 20x8<br>Cable fly 15x12 superset with rope pushdown 25x12</p>
  <strong>Substitution</strong><p>Red row upstairs 60x10 instead of barbell row</p>
  <strong>Correction</strong><p>Actually the last set of bench was 6.</p>
  <strong>Just a note</strong><p>Note: Longer rests today</p>
  <p>Tap a set number to mark a drop, kg to switch to bodyweight, or the three dots to group exercises.</p>
  </div>`
