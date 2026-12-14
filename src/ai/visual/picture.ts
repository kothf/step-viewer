// Pictures dropped on the model for the assistant (docs/FRS-ai.md 7.14, AIV7): a photo or a hand sketch put on a
// face as a reference for the request ("make this bracket", "a logo like this here"). The file is read in the page,
// scaled to at most PICTURE_SIDE px on its longest side and sent as a JPEG with the request; nothing is uploaded
// anywhere else and the picture is not kept in the part file.

/** Longest side of a picture sent with a request (px). */
export const PICTURE_SIDE = 1024;
/** Larger files are refused before they are read (bytes). */
export const PICTURE_MAX_BYTES = 20 * 1024 * 1024;

const EXT = /\.(png|jpe?g|webp|gif|bmp)$/i;

/** Is this file a picture the assistant can take (by type, else by name)? */
export function isPictureFile(name: string, type: string): boolean {
  if (type) return /^image\/(png|jpeg|webp|gif|bmp)$/i.test(type);
  return EXT.test(name);
}

/** The size a w × h picture is sent at: scaled down so its longest side is at most `max`, never up. */
export function pictureSize(w: number, h: number, max = PICTURE_SIDE): { w: number; h: number } {
  if (!(w > 0 && h > 0)) return { w: 0, h: 0 };
  const k = Math.min(1, max / Math.max(w, h));
  return { w: Math.max(1, Math.round(w * k)), h: Math.max(1, Math.round(h * k)) };
}

export interface Picture { url: string; name: string; w: number; h: number }

/** Why a file cannot be a picture for the assistant (an English key for t()), or null. */
export function pictureProblem(name: string, type: string, bytes: number): string | null {
  if (!isPictureFile(name, type)) return "Only pictures can go on the model: PNG, JPG, WebP, GIF or BMP";
  if (bytes > PICTURE_MAX_BYTES) return "That picture is larger than 20 MB. Save a smaller copy and drop that";
  return null;
}

/** Reads a picture file into a JPEG data URL of at most PICTURE_SIDE px (white behind see-through parts). */
export async function loadPicture(file: File): Promise<Picture> {
  const bad = pictureProblem(file.name, file.type, file.size);
  if (bad) throw new Error(bad);
  let bmp: ImageBitmap;
  try { bmp = await createImageBitmap(file); }
  catch { throw new Error("That picture could not be read. Try saving it as PNG or JPG"); }
  const s = pictureSize(bmp.width, bmp.height);
  const c = document.createElement("canvas");
  c.width = s.w; c.height = s.h;
  const g = c.getContext("2d");
  if (!g || !s.w) { bmp.close(); throw new Error("That picture could not be read. Try saving it as PNG or JPG"); }
  g.fillStyle = "#fff";
  g.fillRect(0, 0, s.w, s.h);
  g.imageSmoothingQuality = "high";
  g.drawImage(bmp, 0, 0, s.w, s.h);
  bmp.close();
  return { url: c.toDataURL("image/jpeg", 0.85), name: file.name || "picture", w: s.w, h: s.h };
}
