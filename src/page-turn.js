export function wheelPageTurn(gesture, delta, time, threshold) {
  const direction = Math.sign(delta)
  if (time - gesture.lastEvent > 180 || direction !== gesture.direction) gesture.distance = 0
  gesture.direction = direction
  gesture.lastEvent = time
  gesture.distance += Math.abs(delta)
  if (gesture.distance < threshold || (gesture.lastTurnDirection === direction && time - gesture.lastTurn < 130)) return 0
  gesture.distance = 0
  gesture.lastTurn = time
  gesture.lastTurnDirection = direction
  return direction
}
