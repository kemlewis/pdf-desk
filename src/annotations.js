export const textLineSpacing = 1.2
export const commentSize = 18

export function signatureOrigin(signature) {
  const { x, y, angle } = signature
  const { width, height } = sizeForSignature(signature)
  const radians = angle * Math.PI / 180
  return { x: x + height * Math.sin(radians), y: y - height * Math.cos(radians), width, height }
}

export function sizeForSignature({ width, height, aspect }) {
  return { width, height: height ?? width * aspect }
}

export function resizeSignature(signature, handle, dx, dy, proportional) {
  const { width, height } = sizeForSignature(signature)
  const horizontal = Number(handle.includes('e')) - Number(handle.includes('w'))
  const vertical = Number(handle.includes('s')) - Number(handle.includes('n'))
  let nextWidth = Math.max(4, width + dx * horizontal)
  let nextHeight = Math.max(4, height + dy * vertical)
  if (proportional) {
    const wx = nextWidth / width
    const hy = nextHeight / height
    const factor = horizontal && vertical ? (Math.abs(wx - 1) >= Math.abs(hy - 1) ? wx : hy) : horizontal ? wx : hy
    nextWidth = width * factor
    nextHeight = height * factor
  }
  const left = (width - nextWidth) * (horizontal < 0 ? 1 : horizontal === 0 ? .5 : 0)
  const top = (height - nextHeight) * (vertical < 0 ? 1 : vertical === 0 ? .5 : 0)
  const angle = signature.angle * Math.PI / 180
  return {
    x: signature.x + left * Math.cos(angle) + top * Math.sin(angle),
    y: signature.y + left * Math.sin(angle) - top * Math.cos(angle),
    width: nextWidth, height: nextHeight,
  }
}
