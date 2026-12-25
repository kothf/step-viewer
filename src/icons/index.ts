/**
 * The app's icons: `icon("extrude")` is an inline SVG that shows the picture once kept in the page's sprite, so a
 * tree of a thousand rows holds each drawing once; `iconFile(name)` is a complete SVG file, for menus outside the
 * page and for CSS. Sizes in bars, menus and trees come from CSS (`svg.i3`), `size` is the size elsewhere.
 */
import { draw } from "./draw";
import { ICONS3D, type IconName } from "./set";

export type { IconName };
export const ICON_NAMES = Object.keys(ICONS3D) as IconName[];
export const isIcon = (n: string): n is IconName => Object.hasOwn(ICONS3D, n);

const bodies = new Map<IconName, string>();
/** The picture's SVG elements in a 24 × 24 box. */
export function iconBody(name: IconName): string {
  let b = bodies.get(name);
  if (b === undefined) bodies.set(name, b = draw(ICONS3D[name]));
  return b;
}

const NS = "http://www.w3.org/2000/svg";
let sprite: SVGSVGElement | null = null;
const placed = new Set<IconName>();
function place(name: IconName) {
  if (placed.has(name) || typeof document === "undefined" || !document.body) return;
  if (!sprite) {
    sprite = document.createElementNS(NS, "svg");
    sprite.id = "i3-sprite";
    sprite.setAttribute("aria-hidden", "true");
    sprite.setAttribute("style", "position:absolute;width:0;height:0;overflow:hidden;pointer-events:none");
    document.body.append(sprite);
  }
  const s = document.createElementNS(NS, "symbol");
  s.id = `i3-${name}`;
  s.setAttribute("viewBox", "0 0 24 24");
  s.innerHTML = iconBody(name);
  sprite.append(s);
  placed.add(name);
}

/** The icon as inline SVG; hidden from screen readers, so its button or row needs a name of its own. */
export function icon(name: IconName, size = 18, cls = ""): string {
  place(name);
  return `<svg class="i3${cls ? ` ${cls}` : ""}" data-i3="${name}" viewBox="0 0 24 24" width="${size}" height="${size}" aria-hidden="true" focusable="false" stroke-linejoin="round"><use href="#i3-${name}"/></svg>`;
}
/** The icon as a file of its own. */
export function iconFile(name: IconName, size = 24): string {
  return `<svg xmlns="${NS}" class="i3" viewBox="0 0 24 24" width="${size}" height="${size}" aria-hidden="true" focusable="false" stroke-linejoin="round">${iconBody(name)}</svg>`;
}
/** Icon names by command as markup by command. */
export const iconSet = <K extends string>(m: Record<K, IconName>, size = 18): Record<K, string> =>
  Object.fromEntries(Object.entries<IconName>(m).map(([k, n]) => [k, icon(n, size)])) as Record<K, string>;
/** A set whose commands carry their pictures' names. */
export const same = <K extends IconName>(...names: K[]): Record<K, K> => Object.fromEntries(names.map(n => [n, n])) as Record<K, K>;

/** The pictures CSS draws on buttons whose text is a sign (✓ and ✕ of the panels). */
export function iconVars() {
  const url = (n: IconName) => `url("data:image/svg+xml,${encodeURIComponent(iconFile(n))}")`;
  for (const n of ["ok", "cancel"] as const) document.documentElement.style.setProperty(`--i3-${n}`, url(n));
}

/** The one arrow of the app: opens a menu (down) or shows whether a row or group is folded (right = folded). */
export const chev = (d: "down" | "right" | "up"): string => `<i class="chev" data-d="${d}" aria-hidden="true"></i>`;
