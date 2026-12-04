const DEFAULT_COLOR = '#1f2937';
export const DARK = '#111827';
export const LIGHT = '#ffffff';

function luminance(hex: string): number {
  const [red = 0, green = 0, blue = 0] = [1, 3, 5].map((start) => {
    const channel = parseInt(hex.slice(start, start + 2), 16) / 255;
    return channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * red + 0.7152 * green + 0.0722 * blue;
}

/** Razón de contraste WCAG entre dos colores `#rrggbb`. */
export function contrast(a: string, b: string): number {
  const [high = 0, low = 0] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (high + 0.05) / (low + 0.05);
}

/** Colores derivados del color principal, legibles sea cual sea. */
export function palette(primary: string) {
  const color = /^#[0-9a-f]{6}$/i.test(primary) ? primary : DEFAULT_COLOR;
  // Blanco y negro puros: uno de los dos siempre supera 4,5:1.
  const onPrimary = contrast(color, LIGHT) >= contrast(color, '#000000') ? LIGHT : '#000000';
  // Si el color casi no se distingue del fondo blanco, los controles necesitan otro borde.
  const edge = contrast(color, LIGHT) >= 3 ? color : DARK;

  return { primary: color, onPrimary, edge };
}
