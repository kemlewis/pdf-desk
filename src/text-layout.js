export const textFonts = {
  Helvetica: { label: 'Helvetica', css: 'Arial, sans-serif', variants: ['Helvetica', 'Helvetica-Bold', 'Helvetica-Oblique', 'Helvetica-BoldOblique'] },
  Times: { label: 'Times', css: '"Times New Roman", serif', variants: ['Times-Roman', 'Times-Bold', 'Times-Italic', 'Times-BoldItalic'] },
  Courier: { label: 'Courier', css: '"Courier New", monospace', variants: ['Courier', 'Courier-Bold', 'Courier-Oblique', 'Courier-BoldOblique'] },
}

export function fontName({ family, bold, italic }) {
  return (textFonts[family] ?? textFonts.Helvetica).variants[Number(Boolean(bold)) + 2 * Number(Boolean(italic))]
}

export function layoutText(annotation, measure) {
  const { value, size, boxWidth, boxHeight, lineSpacing, align, vertical } = annotation
  const rows = []
  const lines = value.split('\n')
  for (let line of lines) {
    while (measure(line) > boxWidth && line.length > 1) {
      let fit = 1
      while (fit < line.length && measure(line.slice(0, fit + 1)) <= boxWidth) fit++
      const space = line.lastIndexOf(' ', fit)
      const end = space > 0 ? space : fit
      rows.push({ value: line.slice(0, end).trimEnd(), wrapped: true })
      line = line.slice(end).trimStart()
    }
    rows.push({ value: line, wrapped: false })
  }
  const height = size + (rows.length - 1) * size * lineSpacing
  const remaining = Math.max(0, boxHeight - height)
  const inset = vertical === 'middle' ? remaining / 2 : vertical === 'bottom' ? remaining : 0
  const runs = rows.flatMap(({ value, wrapped }, index) => {
    const slack = Math.max(0, boxWidth - measure(value))
    const y = inset + index * size * lineSpacing
    const words = value.match(/[^ ]+ */g) ?? []
    if (align === 'justify' && wrapped && words.length > 1) {
      let x = 0
      return words.map((word) => {
        const run = { x, y, value: word.trimEnd() }
        x += measure(word) + slack / (words.length - 1)
        return run
      })
    }
    const x = align === 'right' ? slack : align === 'center' ? slack / 2 : 0
    return [{ x, y, value }]
  })
  return { runs, height, fits: height <= boxHeight && rows.every(({ value }) => measure(value) <= boxWidth) }
}

export function inkColor(hex) {
  return [1, 3, 5].map((offset) => parseInt(hex.slice(offset, offset + 2), 16) / 255)
}
