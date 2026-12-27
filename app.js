import { icon } from './icons.js'
import { restore, persist } from './storage.js'
import { aiRequest, applyChanges, submit, suggestion } from './notes.js'
import {
  canUse, emptySet, exercise, formatSets, hasContent, keyFor, newWorkout, pair,
  references, repeat, saveWorkout, title, ungroup, useLast,
} from './workouts.js'
import { count, date, details, esc, examples, preview, problem, recent, record, referencesHTML } from './views.js'

const $ = selector => document.querySelector(selector)
const dialog = $('dialog')
const entry = $('#entry')
const aiEndpoint = document.documentElement.dataset.aiEndpoint
const lines = $('.lines')
const nameInput = $('#title')
const undo = $('[data-do=undo]')
const backups = []
let state, saveBlocked, typing, toastTimer, pendingAI
try { state = restore() } catch {
  state = { draft: newWorkout(), history: [] }
  saveBlocked = true
}
const draft = () => state.draft
const action = name => $('[data-do=' + name + ']')

for (const el of document.querySelectorAll('[data-icon]')) {
  el.innerHTML = icon(el.dataset.icon)
}

function save() {
  const status = $('#storage')
  try {
    if (saveBlocked) throw Error()
    persist(state)
    status.className = ''
    status.innerHTML = icon('saved', 16) + 'Saved on this device'
    return true
  } catch {
    status.className = 'danger'
    status.textContent = 'Not saved. Check browser storage before leaving.'
    return false
  }
}

function checkpoint() {
  // History is immutable. Only the current draft changes in place.
  backups.push({ ...state, draft: structuredClone(draft()) })
  if (backups.length > 40) backups.shift()
  undo.disabled = false
  typing = null
}

function notify(message) {
  clearTimeout(toastTimer)
  const toast = $('#toast')
  toast.textContent = message
  toast.hidden = false
  toastTimer = setTimeout(() => { toast.hidden = true }, 3400)
}

function show(heading, content) {
  $('#toast').hidden = true
  dialog.innerHTML = `<div class="dialog-title"><h2 id="dialog-title">${esc(heading)}</h2>
    <button data-do="close" aria-label="Close">${icon('close')}</button></div>${content}`
  if (!dialog.open) dialog.showModal()
  dialog.scrollTop = 0
}

function confirm(heading, note, label, callback) {
  show(heading, `<p>${esc(note)}</p><div class="buttons"><button data-do="close">Cancel</button>
    <button class="primary" id="confirm">${label}</button></div>`)
  $('#confirm').onclick = () => { dialog.close(); callback() }
}

function sizeName() {
  $('#measure').textContent = nameInput.value || nameInput.placeholder
}

function validate(edited) {
  $('#count').textContent = count(draft())
  let available = 0
  for (const article of document.querySelectorAll('article')) {
    const item = draft().items[article.dataset.i]
    const use = article.querySelector('[data-do=use]')
    if (edited && article.contains(edited)) {
      const refs = references(state.history, draft(), item.name)
      article.querySelector('.refs').innerHTML = referencesHTML(refs)
      use.hidden = !canUse(item, refs[0])
    }
    if (!use.hidden) available++
    article.querySelector('[data-field=name]').setAttribute('aria-invalid', !item.name.trim())
    for (const row of article.querySelectorAll('.set')) {
      const error = problem(item.sets[row.dataset.j])
      row.querySelector('small').textContent = error
      row.classList.toggle('issue', !!error)
    }
  }
  action('use-all').hidden = !draft().repeated || available < 2
}

function renderRecord() {
  $('#items').innerHTML = record(draft(), state.history)
  validate()
}

function render() {
  const w = draft()
  entry.value = w.text
  nameInput.value = w.name
  sizeName()
  $('time').textContent = date(w.date || Date.now())
  action('cancel').hidden = !w.id
  action('recent').hidden = !!w.id
  $('#finish-text').innerHTML = w.id ? 'Save<span class="wide"> changes</span>' : 'Finish<span class="wide"> workout</span>'
  undo.disabled = !backups.length
  const known = new Map()
  for (const workout of state.history) {
    for (const { name } of workout.items) {
      if (keyFor(name) && !known.has(keyFor(name))) known.set(keyFor(name), name)
    }
  }
  $('#known').innerHTML = [...known.values()].map(n => '<option value="' + esc(n) + '"></option>').join('')
  $('#messages').innerHTML = w.notes.map((note, i) => `<div class="message" data-i="${i}"><div class="raw">${esc(note.raw)}</div>
    ${note.unclear.map((line, j) => `<div class="unclear" data-j="${j}">
      <div>${icon('flag', 16)}Check “${esc(line)}”</div>
      <button data-do="retry">Revise</button><button data-do="keep">Keep as note</button>${aiEndpoint ? '<button data-do="ai">Try AI</button>' : ''}
    </div>`).join('')}</div>`).join('')
  renderRecord()
  // Align to whole rules and leave two lines for the next message.
  const step = parseFloat(getComputedStyle(entry).lineHeight)
  const visible = Math.floor(lines.clientHeight / step)
  lines.scrollTop = entry.offsetTop - (visible - 2) * step
  save()
}

function focusField(selector, select = false) {
  const field = $(selector)
  if (!field) return
  field.focus({ preventScroll: true })
  if (select) field.select()
  field.scrollIntoView({ block: 'nearest' })
}

function update(fn, selector) {
  checkpoint()
  fn()
  render()
  if (selector) focusField(selector)
}

function send() {
  if (!entry.value.trim()) {
    focusField('#entry')
    notify('Type a set or note first.')
    return
  }
  $('#toast').hidden = true
  update(() => submit(draft()), '#entry')
  const unclear = draft().notes.at(-1).unclear
  if (unclear.length) {
    lines.scrollTop = $('.message:last-child .unclear').offsetTop - lines.offsetTop
    notify('Check the highlighted notes.')
  }
}

function finish() {
  if (draft().text.trim()) {
    send()
    notify('Notes submitted. Review the log and finish when ready.')
    return
  }
  const w = draft()
  if (!w.items.length && !w.notes.length) return notify('Add a set or note first.')
  const missing = w.items.findIndex(i => !keyFor(i.name) || i.sets.some(s => problem(s)))
  if (missing !== -1) {
    const article = $('article[data-i="' + missing + '"]')
    const field = article.querySelector('[aria-invalid=true], .issue input')
    field?.focus()
    return notify('Check the exercise name, weight and reps.')
  }
  const warning = w.notes.some(n => n.unclear.length) ? ' Unclear lines will stay in your notes.' : ''
  confirm(w.id ? 'Save changes?' : 'Finish workout?', title(w) + ' · ' + count(w) + '.' + warning,
    w.id ? 'Save changes' : 'Finish', () => {
      checkpoint()
      state = saveWorkout(state)
      if (!save()) {
        state = backups.pop()
        notify('Unable to save. Your draft is still open.')
      } else {
        notify(w.id ? 'Changes saved' : 'Workout saved')
      }
      render()
      window.scrollTo(0, 0)
    })
}

function startRepeat(w) {
  const start = () => {
    update(() => { state.draft = repeat(w) })
    window.scrollTo(0, 0)
    notify('Ready to repeat. Tap Use last or enter new sets.')
  }
  if (hasContent(draft())) confirm('Replace this draft?', 'Repeating will replace your current draft. You can undo this change.', 'Repeat', start)
  else { dialog.close(); start() }
}

async function askAI(i, j) {
  if (!aiEndpoint) return
  const line = draft().notes[i].unclear[j]
  const request = aiRequest(line, draft())
  const controller = new AbortController()
  pendingAI = controller
  show('Reading note…', '<p>Checking this line with OpenAI. Your log is unchanged.</p>')
  try {
    const response = await fetch(aiEndpoint, {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(request), signal: controller.signal,
    })
    if (controller.signal.aborted) return
    if (response.status === 503) return show('AI is off', '<p>No server key is configured. You can revise the line or keep it as a note.</p>')
    if (!response.ok) throw Error()
    const change = suggestion(await response.json(), request, draft())
    if (controller.signal.aborted) return
    if (!change) return show('Couldn’t verify this set', '<p>Your note is unchanged. Revise it or add the set manually.</p>')
    const sets = change.sets.map(s => ({ ...s, weight: s.weight || draft().items.find(item => keyFor(item.name) === keyFor(change.name))?.sets[change.at]?.weight }))
    const prefix = change.at === undefined ? 'Add to ' : 'Change set ' + (change.at + 1) + ' of '
    confirm('Review suggestion', prefix + change.name + ' · ' + formatSets(sets), 'Apply', () => {
      update(() => {
        applyChanges(draft(), [change])
        draft().notes[i].unclear.splice(j, 1)
      })
    })
  } catch {
    if (!controller.signal.aborted) show('AI unavailable', '<p>The note is still on your pad. Revise it or add the set manually.</p>')
  }
}

dialog.addEventListener('close', () => { pendingAI?.abort(); pendingAI = null })
dialog.addEventListener('submit', event => {
  event.preventDefault()
  const item = draft().items[event.target.dataset.i]
  const partner = draft().items[$('#partner').value]
  update(() => {
    if (partner) pair(draft().items, item, partner)
    else ungroup(draft().items, item)
    item.note = $('#item-note').value.trim()
    item.instead = $('#instead').value.trim()
  })
  dialog.close()
})

document.addEventListener('input', ({ target }) => {
  const field = target.dataset.field
  if (target !== entry && target !== nameInput && !field) return
  if (typing !== target) { checkpoint(); typing = target }
  if (target === entry) {
    draft().text = entry.value
    if (entry.scrollHeight > entry.clientHeight || entry.value.endsWith('\n')) lines.scrollTop = lines.scrollHeight
  } else if (target === nameInput) {
    draft().name = nameInput.value
    sizeName()
  } else {
    const item = draft().items[target.closest('article').dataset.i]
    if (field === 'name') item.name = target.value
    else item.sets[target.closest('.set').dataset.j][field] = target.value.trim().replace(',', '.')
    validate(target)
  }
  save()
})

document.addEventListener('focusout', () => { typing = null })

entry.addEventListener('keydown', event => {
  if ((event.ctrlKey || event.metaKey) && event.key === 'Enter') { event.preventDefault(); send() }
})
$('.paper').addEventListener('click', event => {
  if (event.target.matches('.lines, .paper, #messages')) entry.focus()
})

document.addEventListener('click', event => {
  const button = event.target.closest('[data-do]')
  if (!button) return
  const i = Number(button.closest('[data-i]')?.dataset.i)
  const j = Number(button.closest('[data-j]')?.dataset.j)
  const w = draft()
  const item = w.items[i]
  const set = item?.sets[j]
  const past = state.history[i]
  const field = (k, name) => `article[data-i="${k}"] [data-field="${name}"]`
  switch (button.dataset.do) {
    case 'send': send(); break
    case 'finish': finish(); break
    case 'undo':
      if (backups.length) { state = backups.pop(); render(); notify('Undone') }
      break
    case 'close': dialog.close(); break
    case 'help': show('Logging examples', examples); break
    case 'recent': show('Recent workouts', recent(state.history)); break
    case 'open': show(title(past), preview(past, state.history, i)); break
    case 'repeat': startRepeat(past); break
    case 'edit':
      dialog.close()
      update(() => { state.parked = w; state.draft = structuredClone(past) })
      window.scrollTo(0, 0)
      break
    case 'cancel':
      update(() => { state.draft = state.parked; delete state.parked })
      break
    case 'add':
      update(() => w.items.push({ ...exercise(), sets: [emptySet()] }), field(w.items.length, 'name'))
      break
    case 'add-set':
      update(() => item.sets.push(emptySet()), `article[data-i="${i}"] .set:last-child [data-field="weight"]`)
      break
    case 'remove-set': update(() => item.sets.splice(j, 1)); break
    case 'bw': update(() => { set.weight = set.weight === 'BW' ? '' : 'BW' }); break
    case 'drop': update(() => { set.drop = !set.drop }); break
    case 'details': show(item.name || 'Exercise details', details(w.items, i)); break
    case 'remove':
      dialog.close()
      update(() => { ungroup(w.items, item); w.items.splice(i, 1) })
      break
    case 'use': {
      const [last] = references(state.history, w, item.name)
      if (last) update(() => useLast(item, last.sets))
      break
    }
    case 'use-all':
      update(() => {
        for (const exercise of w.items) {
          const [last] = references(state.history, w, exercise.name)
          if (last) useLast(exercise, last.sets)
        }
      })
      break
    case 'keep': update(() => w.notes[i].unclear.splice(j, 1)); break
    case 'retry':
      update(() => {
        const [raw] = w.notes[i].unclear.splice(j, 1)
        w.text = [w.text, raw].filter(Boolean).join('\n')
      }, '#entry')
      break
    case 'ai': askAI(i, j); break
  }
})

render()
