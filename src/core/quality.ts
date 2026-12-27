/** How much the graphics chip is asked to do. Never changes what can be seen or how far: fog, darkness and shadows hide the same things on every level. */
export const LEVELS_OF_QUALITY = ['low', 'medium', 'high'] as const;
export type QualityLevel = (typeof LEVELS_OF_QUALITY)[number];
export type QualityChoice = 'auto' | QualityLevel;

export interface Quality {
  /** Pixels across the picture in which the sun looks for shadows. */ sunMap: number;
  /** Softer edges of these shadows. */ soft: boolean;
  /** Real seconds between two looks of the sun. 0 is every picture, so that people cast shadows as well. */ sunEvery: number;
  /** Darker corners, and the mood of the hour and the weather. */ finish: boolean;
  /** Looks at each edge, or 0 to smooth it afterwards. */ samples: number;
  /** Most pixels drawn for one of the page. */ sharpest: number;
}
export const QUALITY: Record<QualityLevel, Quality> = {
  low: { sunMap: 1024, soft: false, sunEvery: 3, finish: false, samples: 0, sharpest: 1 },
  medium: { sunMap: 2048, soft: true, sunEvery: 1.5, finish: true, samples: 0, sharpest: 1.5 },
  high: { sunMap: 4096, soft: true, sunEvery: 0, finish: true, samples: 4, sharpest: 2 },
};

/** Name of the graphics chip without the technical words around it. */
export function chipName(renderer: string): string {
  const inside = /^ANGLE \([^,]*, (.*?)(?: Direct3D| \(0x|, | OpenGL|\)$)/.exec(renderer)?.[1] ?? renderer;
  return inside.replace(/^ANGLE Metal Renderer: /, '').replace(/\((R|TM)\)/gi, '').replace(/\s*\(0x[0-9a-f]+\)/i, '').replace(/\s+/g, ' ').trim();
}

/** Built into the processor. Such computers often have a second, faster chip that the browser does not use by itself. */
export const isBuiltIn = (chip: string): boolean => /intel(?!.*\barc\b)|\buhd\b|\biris\b|radeon graphics|\bvega\b|swiftshader|basic render|llvmpipe|mali|adreno/i.test(chip);

/** Where to begin. How fast the picture really comes decides afterwards. */
export function levelFor(chip: string): QualityLevel {
  if (isBuiltIn(chip)) return 'low';
  return /\brtx\b|\brx [5-9]\d{3}|apple m\d|\barc\b/i.test(chip) ? 'high' : 'medium';
}

export const below = (level: QualityLevel): QualityLevel => LEVELS_OF_QUALITY[Math.max(0, LEVELS_OF_QUALITY.indexOf(level) - 1)]!;
