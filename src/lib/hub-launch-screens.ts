/** CSS screen dimensions, then native pixel density for the iOS launch PNG. */
export const launchScreens = [
  { id: "se", width: 375, height: 667, density: 2 },
  { id: "mini", width: 375, height: 812, density: 3 },
  { id: "classic", width: 390, height: 844, density: 3 },
  { id: "dynamic", width: 393, height: 852, density: 3 },
  { id: "pro", width: 402, height: 874, density: 3 },
  { id: "plus", width: 428, height: 926, density: 3 },
  { id: "max", width: 430, height: 932, density: 3 },
  { id: "large", width: 440, height: 956, density: 3 },
] as const;
