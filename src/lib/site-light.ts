/** The light in a photo of a site, so the house can be lit the same way */
export type Sky = "sunny" | "sunset" | "cloudy";
export const SKIES: Record<Sky, string> = { sunny: "Sunny", sunset: "Sunset", cloudy: "Cloudy" };
/** Where the sun is, in degrees: 0 is behind the person taking the photo, 90 to their right, 180 in front of them */
export interface SiteLight { sky: Sky; sun: number }

export const DEFAULT_LIGHT: SiteLight = { sky: "sunny", sun: 310 };

/** An estimate from the colours in the picture. People can change it. */
export const readLight = (picture: CanvasImageSource): SiteLight => {
  const [W, H] = [48, 32];
  const canvas = Object.assign(document.createElement("canvas"), { width: W, height: H });
  const c = canvas.getContext("2d", { willReadFrequently: true });
  if (!c) return DEFAULT_LIGHT;
  c.drawImage(picture, 0, 0, W, H);
  const { data } = c.getImageData(0, 0, W, H);
  // Only the top half: the sky says more about the light than the ground does
  let [red, blue, colour, left, right, peak, peakX] = [0, 0, 0, 0, 0, 0, 0];
  for (let y = 0; y < H / 2; y++) for (let x = 0; x < W; x++) {
    const i = (y * W + x) * 4;
    const [r, g, b] = [data[i], data[i + 1], data[i + 2]];
    const bright = r * 0.3 + g * 0.6 + b * 0.1;
    red += r; blue += b;
    colour += Math.max(r, g, b) - Math.min(r, g, b);
    if (x < W / 2) left += bright; else right += bright;
    if (bright > peak) { peak = bright; peakX = x; }
  }
  const count = (W * H) / 2;
  const mean = (left + right) / count;
  const sky: Sky = red > blue * 1.12 ? "sunset" : colour / count < 22 ? "cloudy" : "sunny";
  // A spot far brighter than the rest is the sun itself, so it is in front of the camera
  if (peak > 235 && peak > mean * 1.35) return { sky, sun: Math.round((180 - (peakX / W - 0.5) * 110) / 5) * 5 };
  return { sky, sun: right > left ? 50 : 310 };
};
