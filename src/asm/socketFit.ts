// Which Toolbox sockets take a tube: its pins are laid over each socket's contacts, so a new tube or socket needs no list. Pure.
import { fastenerInfo, type FastenerKind } from "./fasteners";
import { IDENTITY, compose } from "./math";
import { isIndicatorKind } from "./indicators";
import { isPanelKind, panelSteps } from "./panelParts";
import { pinDia } from "./panelSteps";
import { SOCKET_KINDS, SOCKET_TABLES, SOCKETS_BELOW, isSocketKind, socketBase, socketFace, type SocketKind } from "./sockets";
import { isTubeKind } from "./tubes";
import type { Tf } from "./types";

/** Thin wires longer than this (mm) are leads for soldering. */
const LEAD = 14;
interface Plug { pins: { x: number; y: number; d: number }[]; key: number }
/** A tube's pins and the thickest thing between them, or null when it is no tube or has leads. */
export function plugOf(kind: FastenerKind, size: string): Plug | null {
  // A neon lamp's wires are soldered however short they are cut.
  if (kind === "neon" || !(isTubeKind(kind) || isIndicatorKind(kind)) || !isPanelKind(kind)) return null;
  const x = fastenerInfo(kind).table[size]?.x;
  if (!x) return null;
  const below = panelSteps(kind, x).filter(s => !s.off && !s.neg && s.z.v < -1e-6), sets = below.filter(s => s.name === "Pins");
  if (!sets.length || x.LeadL || sets.some(s => s.l.v >= LEAD && pinDia(s.pins!.d).v < 1.1)) return null;
  return { pins: sets.flatMap(s => s.pins!.at.map(([a, b]) => ({ x: a, y: b, d: pinDia(s.pins!.d).v }))), key: Math.max(0, ...below.filter(s => s.c && !s.at).map(s => s.c!.v)) };
}

/** How far (rad) a tube is turned in a socket for every pin to meet a contact, or null when it does not go in. */
function turnIn(p: Plug, kind: SocketKind): number | null {
  const B = socketBase(kind);
  // Thick pins do not go in, thin ones make no contact; UX4 and UX6 bases have two thicker pins.
  if (p.pins.length > B.at.length || 2 * p.pins.length < B.at.length || p.pins.some(q => q.d > 1.3 * B.pin || q.d < 0.75 * B.pin) || p.key > B.mid + 0.05) return null;
  const far = p.pins.reduce((a, b) => (Math.hypot(b.x, b.y) > Math.hypot(a.x, a.y) ? b : a)), a0 = Math.atan2(far.y, far.x);
  const turns = B.at.map(([x, y]) => Math.atan2(y, x) - a0).map(a => a - 2 * Math.PI * Math.round(a / (2 * Math.PI))).sort((a, b) => Math.abs(a) - Math.abs(b));
  const tol = 0.2 * B.pin + 0.08;
  for (const t of turns) {
    const c = Math.cos(t), s = Math.sin(t);
    if (p.pins.every(q => B.at.some(([x, y]) => Math.hypot(c * q.x - s * q.y - x, s * q.x + c * q.y - y) < tol))) return Math.abs(t) < 1e-3 ? 0 : t;
  }
  return null;
}

const cache = new Map<string, SocketKind[]>();
/** The socket cards that take the tube, best first: drawn from a maker's sheet before measured ones, on two screws before the rest. */
export function socketsFor(kind: FastenerKind, size: string): SocketKind[] {
  const id = `${kind}|${size}`, plug = cache.has(id) ? null : plugOf(kind, size);
  if (!cache.has(id)) cache.set(id, plug ? SOCKET_KINDS.map(s => s[0]).filter(s => turnIn(plug, s) !== null) : []);
  return cache.get(id)!;
}
export const socketTakes = (socket: FastenerKind, kind: FastenerKind, size: string) => isSocketKind(socket) && socketsFor(kind, size).includes(socket);

/** Where the tube stands in the socket's own coordinates: its seat on the socket's face, its pins in the contacts. */
export function tubeInSocket(socket: SocketKind, model: string, kind: FastenerKind, size: string): Tf {
  const plug = plugOf(kind, size), t = (plug && turnIn(plug, socket)) ?? 0, c = Math.cos(t), s = Math.sin(t), h = socketFace(socket, SOCKET_TABLES[socket][model].x);
  const turned: Tf = [c, -s, 0, 0, s, c, 0, 0, 0, 0, 1, h];
  // A socket put in from below has its tube side down in its own coordinates: turned over about Y.
  return compose(SOCKETS_BELOW.includes(socket) ? [-1, 0, 0, 0, 0, 1, 0, 0, 0, 0, -1, 0] : IDENTITY, turned);
}
