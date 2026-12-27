import { newWorkout } from './workouts.js'

const key = 'gypsy-gym.v1'

export function restore() {
  const saved = localStorage.getItem(key)
  if (!saved) return { draft: newWorkout(), history: [] }
  const state = JSON.parse(saved)
  if (!Array.isArray(state.history) || !Array.isArray(state.draft?.items) || !Array.isArray(state.draft.notes)) {
    throw new Error('Unrecognized workout data')
  }
  return state
}

export function persist(state) {
  localStorage.setItem(key, JSON.stringify(state))
}
