// Round sprites for particles and atoms, shared by the Atom Builder, the Molecule Builder and the 3D viewer.
// Colours are passed in and set as CSS variables, so themes restyle every sprite in one place (styles.css, "Sprites").

export interface Ball {
  r: number;
  /** Any CSS colour, including var(--pp). */
  color: string;
  ink: string;
  label?: string;
  fontSize?: number;
  /** Id of the gradient that shades the sphere. */
  shade: string;
}

const n = (x: number) => +x.toFixed(1);

export function ball(b: Ball): string {
  const label = b.label
    ? `<text class="lbl" y="${n((b.fontSize ?? b.r) * 0.34)}" text-anchor="middle" font-size="${n(b.fontSize ?? b.r)}">${b.label}</text>`
    : '';
  return `<g class="ball" style="--c:${b.color};--ci:${b.ink}"><circle class="body" r="${n(b.r)}"/><circle class="sh" r="${n(b.r)}" fill="url(#${b.shade})"/>${label}</g>`;
}

/** A gradient that makes a flat circle look like a sphere. */
export const shadeGradient = (id: string): string =>
  `<radialGradient id="${id}" cx=".35" cy=".3" r=".8"><stop offset="0" stop-color="#fff" stop-opacity=".65"/><stop offset=".45" stop-color="#fff" stop-opacity="0"/><stop offset="1" stop-color="#17323a" stop-opacity=".45"/></radialGradient>`;
