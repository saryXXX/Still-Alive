/** Which drawing each thing belongs to. Every number is used once: two that are equal would draw things over each other. */
export const LAYERS = {
  /** What everybody sees. */ world: 0,
  /** What throws shadows outside. */ casts: 4,
  /** People, who only throw shadows when the computer is quick. */ castsLiving: 5,
  /** Solid things seen from one side, for finding out what hides what. */ oneSided: 6,
  /** The same for things seen from both sides. */ twoSided: 7,
  /** The player's own hands and what is in them, drawn last. */ hands: 8,
  /** Things posing for their small picture in the inventory. */ icons: 9,
  /** Sent to the graphics card before anybody sees it. */ warm: 10,
} as const;
