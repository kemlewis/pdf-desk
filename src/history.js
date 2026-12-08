const historyLimit = 100

export function createHistory(blocks = [], sources = [], activeId = null) {
  return { past: [], current: { blocks, sources, activeId }, future: [] }
}

export function recordEdit(history, label, changes) {
  return {
    past: [...history.past.slice(1 - historyLimit), history.current],
    current: { ...history.current, ...changes, label },
    future: [],
  }
}

export function stepHistory(history, direction) {
  const { past, current, future } = history
  if (direction === 'undo' && past.length) {
    return { past: past.slice(0, -1), current: past.at(-1), future: [...future, current] }
  }
  if (direction === 'redo' && future.length) {
    return { past: [...past, current], current: future.at(-1), future: future.slice(0, -1) }
  }
  return history
}
