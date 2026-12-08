export const textLineSpacing = 1.2
export const commentSize = 18

export function signatureOrigin({ x, y, width, aspect, angle }) {
  const radians = angle * Math.PI / 180
  const height = width * aspect
  return { x: x + height * Math.sin(radians), y: y - height * Math.cos(radians), width, height }
}

export function sizeForSignature({ width, aspect }) {
  return { width, height: width * aspect }
}
