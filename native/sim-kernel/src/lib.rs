//! Structural and thermal analysis: the loops that sum element matrices over quadrature points, in WebAssembly with
//! 128-bit SIMD. Built by `npm run build:simwasm` into src/sim/simKernel.wasm.ts.
//!
//! Every number is made with the same operations in the same order as the TypeScript loops it replaces (src/sim/
//! static.ts, basis.ts): SIMD lanes only ever hold two different entries of a matrix, never two parts of one sum,
//! and Rust does not fuse a multiply and an add. So the results are the same bit for bit.
#![no_std]
use core::arch::wasm32::*;

#[panic_handler]
fn panic(_: &core::panic::PanicInfo) -> ! { core::arch::wasm32::unreachable() }

/// Room for the module's own numbers: grows on request (`room`), never shrinks.
static mut HEAP: usize = 0;
static mut CAP: usize = 0;

/// A place of at least `bytes` bytes in this module's memory (the same place each call while it fits; growing may
/// move JavaScript's view of the memory, so it makes its views after this call).
#[unsafe(export_name = "room")]
pub extern "C" fn room(bytes: usize) -> usize {
    unsafe {
        if HEAP == 0 || CAP < bytes {
            let pages = (bytes + 65535) / 65536;
            let at = memory_grow(0, pages);
            if at == usize::MAX { return 0; }
            HEAP = at * 65536;
            CAP = pages * 65536;
        }
        HEAP
    }
}

/// Legendre polynomials and their derivatives as basis.ts `legendre`: out[2k] = P_k, out[2k + 1] = P_k'.
#[inline(always)]
fn legendre(n: usize, x: f64, out: &mut [f64; 18]) {
    out[0] = 1.0; out[1] = 0.0;
    if n == 0 { return; }
    out[2] = x; out[3] = 1.0;
    for k in 2..=n {
        let kf = k as f64;
        let p1 = out[2 * k - 2]; let p2 = out[2 * k - 4];
        let d1 = out[2 * k - 1]; let d2 = out[2 * k - 3];
        out[2 * k] = ((2.0 * kf - 1.0) * x * p1 - (kf - 1.0) * p2) / kf;
        out[2 * k + 1] = ((2.0 * kf - 1.0) * (p1 + x * d1) - (kf - 1.0) * d2) / kf;
    }
}

const MAXN: usize = 120; // basis size at degree 7

/// The exponents of each function as basis.ts `monomials`, lowest degree first.
fn exponents(p: usize, ex: &mut [[u8; 3]; MAXN]) -> usize {
    let mut n = 0;
    for d in 0..=p { let mut i = d as i32; while i >= 0 { let mut j = d as i32 - i; while j >= 0 { ex[n] = [i as u8, j as u8, (d as i32 - i - j) as u8]; n += 1; j -= 1; } i -= 1; } }
    n
}

/// Gradients of the first n functions at (x, y, z) as `Basis.eval`, one array per direction.
#[inline(always)]
fn gradients(p: usize, ex: &[[u8; 3]; MAXN], n: usize, x: f64, y: f64, z: f64, c: [f64; 3], s: f64, gx: &mut [f64; MAXN], gy: &mut [f64; MAXN], gz: &mut [f64; MAXN]) {
    let mut lx = [0.0; 18]; let mut ly = [0.0; 18]; let mut lz = [0.0; 18];
    legendre(p, (x - c[0]) / s, &mut lx);
    legendre(p, (y - c[1]) / s, &mut ly);
    legendre(p, (z - c[2]) / s, &mut lz);
    let inv = 1.0 / s;
    for b in 0..n {
        let [i, j, k] = ex[b];
        let (i, j, k) = (i as usize, j as usize, k as usize);
        let (xx, yy, zz) = (lx[2 * i], ly[2 * j], lz[2 * k]);
        gx[b] = lx[2 * i + 1] * yy * zz * inv;
        gy[b] = xx * ly[2 * j + 1] * zz * inv;
        gz[b] = xx * yy * lz[2 * k + 1] * inv;
    }
}

/// An element's stiffness from its cells' quadrature points (static.ts `volumeCell` over every cell, then
/// `mirrorBlocks`): `pts` = n points (x, y, z, w) in the cells' order, `out` = the full 3nb × 3nb block, made from zero.
/// `scratch` holds 9 nb × nb sums (one per pair of directions), so the pairs b, b + 1 sit side by side in the lanes.
#[unsafe(export_name = "volume")]
pub unsafe extern "C" fn volume(pts: *const f64, n: usize, cx: f64, cy: f64, cz: f64, s: f64, p: usize, nb: usize, lam: f64, mu: f64, out: *mut f64, scratch: *mut f64) {
    let mut ex = [[0u8; 3]; MAXN];
    exponents(p, &mut ex);
    let mut gx = [0.0; MAXN]; let mut gy = [0.0; MAXN]; let mut gz = [0.0; MAXN];
    let nn = nb * nb;
    let sc = unsafe { core::slice::from_raw_parts_mut(scratch, 9 * nn) };
    sc.fill(0.0);
    let lm = lam + mu;
    let (vlam, vmu, vlm) = (f64x2_splat(lam), f64x2_splat(mu), f64x2_splat(lm));
    let c = [cx, cy, cz];
    for k in 0..n {
        let (x, y, z, w) = unsafe { (*pts.add(4 * k), *pts.add(4 * k + 1), *pts.add(4 * k + 2), *pts.add(4 * k + 3)) };
        gradients(p, &ex, nb, x, y, z, c, s, &mut gx, &mut gy, &mut gz);
        for a in 0..nb {
            let ax = gx[a] * w; let ay = gy[a] * w; let az = gz[a] * w;
            let (vax, vay, vaz) = (f64x2_splat(ax), f64x2_splat(ay), f64x2_splat(az));
            let row = a * nb;
            let mut b = a;
            while b + 1 < nb {
                unsafe {
                    let bx = v128_load(gx.as_ptr().add(b) as *const v128);
                    let by = v128_load(gy.as_ptr().add(b) as *const v128);
                    let bz = v128_load(gz.as_ptr().add(b) as *const v128);
                    // md = mu * (ax bx + ay by + az bz)
                    let md = f64x2_mul(vmu, f64x2_add(f64x2_add(f64x2_mul(vax, bx), f64x2_mul(vay, by)), f64x2_mul(vaz, bz)));
                    let t = |m: usize, v: v128| { let q = sc.as_ptr().add(m * nn + row + b) as *mut v128; v128_store(q, f64x2_add(v128_load(q), v)); };
                    let lax = f64x2_mul(vlam, vax); let lay = f64x2_mul(vlam, vay); let laz = f64x2_mul(vlam, vaz);
                    let max = f64x2_mul(vmu, vax); let may = f64x2_mul(vmu, vay); let maz = f64x2_mul(vmu, vaz);
                    t(0, f64x2_add(f64x2_mul(f64x2_mul(vlm, vax), bx), md));
                    t(1, f64x2_add(f64x2_mul(lax, by), f64x2_mul(may, bx)));
                    t(2, f64x2_add(f64x2_mul(lax, bz), f64x2_mul(maz, bx)));
                    t(3, f64x2_add(f64x2_mul(lay, bx), f64x2_mul(max, by)));
                    t(4, f64x2_add(f64x2_mul(f64x2_mul(vlm, vay), by), md));
                    t(5, f64x2_add(f64x2_mul(lay, bz), f64x2_mul(maz, by)));
                    t(6, f64x2_add(f64x2_mul(laz, bx), f64x2_mul(max, bz)));
                    t(7, f64x2_add(f64x2_mul(laz, by), f64x2_mul(may, bz)));
                    t(8, f64x2_add(f64x2_mul(f64x2_mul(vlm, vaz), bz), md));
                }
                b += 2;
            }
            if b < nb {
                let (bx, by, bz) = (gx[b], gy[b], gz[b]);
                let md = mu * (ax * bx + ay * by + az * bz);
                let o = row + b;
                sc[o] += lm * ax * bx + md; sc[nn + o] += lam * ax * by + mu * ay * bx; sc[2 * nn + o] += lam * ax * bz + mu * az * bx;
                sc[3 * nn + o] += lam * ay * bx + mu * ax * by; sc[4 * nn + o] += lm * ay * by + md; sc[5 * nn + o] += lam * ay * bz + mu * az * by;
                sc[6 * nn + o] += lam * az * bx + mu * ax * bz; sc[7 * nn + o] += lam * az * by + mu * ay * bz; sc[8 * nn + o] += lm * az * bz + md;
            }
        }
    }
    let m = 3 * nb;
    let k = unsafe { core::slice::from_raw_parts_mut(out, m * m) };
    for a in 0..nb { for b in a..nb { for cc in 0..3 { for d in 0..3 {
        let v = sc[(3 * cc + d) * nn + a * nb + b];
        k[(3 * a + cc) * m + 3 * b + d] = v;
        if b > a { k[(3 * b + d) * m + 3 * a + cc] = v; }
    } } } }
}

/// Values and gradients of the first n functions as `Basis.eval`.
#[inline(always)]
fn eval(p: usize, ex: &[[u8; 3]; MAXN], n: usize, x: f64, y: f64, z: f64, c: [f64; 3], s: f64, v: &mut [f64; MAXN], g: &mut [[f64; MAXN]; 3]) {
    let mut lx = [0.0; 18]; let mut ly = [0.0; 18]; let mut lz = [0.0; 18];
    legendre(p, (x - c[0]) / s, &mut lx);
    legendre(p, (y - c[1]) / s, &mut ly);
    legendre(p, (z - c[2]) / s, &mut lz);
    let inv = 1.0 / s;
    for b in 0..n {
        let [i, j, k] = ex[b];
        let (i, j, k) = (i as usize, j as usize, k as usize);
        let (xx, yy, zz) = (lx[2 * i], ly[2 * j], lz[2 * k]);
        v[b] = xx * yy * zz;
        g[0][b] = lx[2 * i + 1] * yy * zz * inv;
        g[1][b] = xx * ly[2 * j + 1] * zz * inv;
        g[2][b] = xx * yy * lz[2 * k + 1] * inv;
    }
}

/// static.ts `traction` for the first n functions: M[ci·3 + cj][b], the traction along ci of function b moving along cj.
#[inline(always)]
fn traction(g: &[[f64; MAXN]; 3], nrm: [f64; 3], lam: f64, mu: f64, n: usize, m: &mut [[f64; MAXN]; 9]) {
    for b in 0..n {
        let gg = [g[0][b], g[1][b], g[2][b]];
        let gn = gg[0] * nrm[0] + gg[1] * nrm[1] + gg[2] * nrm[2];
        for ci in 0..3 { for cj in 0..3 {
            m[ci * 3 + cj][b] = lam * gg[cj] * nrm[ci] + (if ci == cj { mu * gn } else { 0.0 }) + mu * nrm[cj] * gg[ci];
        } }
    }
}

#[inline(always)]
unsafe fn ld(p: *const f64) -> v128 { unsafe { v128_load(p as *const v128) } }
#[inline(always)]
unsafe fn acc(p: *mut f64, v: v128) { unsafe { v128_store(p as *mut v128, f64x2_add(v128_load(p as *const v128), v)); } }
#[inline(always)]
unsafe fn dec(p: *mut f64, v: v128) { unsafe { v128_store(p as *mut v128, f64x2_sub(v128_load(p as *const v128), v)); } }

/// One point of static.ts `facePair` into 9 sums of ni × nj (one per pair of directions c, d), so that b, b + 1 share
/// a vector: −½ s_i N_i M_j − ½ s_j N_j M_iᵀ + γ s_i s_j N_i N_j I; `upper` = only b ≥ a.
#[inline(always)]
fn face_pair(sc: &mut [f64], ni: usize, vi: &[f64; MAXN], mi: &[[f64; MAXN]; 9], si: f64, nj: usize, vj: &[f64; MAXN], mj: &[[f64; MAXN]; 9], sj: f64, w: f64, gamma: f64, upper: bool) {
    let nn = ni * nj;
    let hw = 0.5 * w; let gw = gamma * w * si * sj;
    let (vsj, vhw) = (f64x2_splat(sj), f64x2_splat(hw));
    let base = sc.as_mut_ptr();
    for a in 0..ni {
        let na = vi[a] * si * hw; let pa = gw * vi[a];
        let ia = [mi[0][a], mi[1][a], mi[2][a], mi[3][a], mi[4][a], mi[5][a], mi[6][a], mi[7][a], mi[8][a]];
        let (vna, vpa) = (f64x2_splat(na), f64x2_splat(pa));
        let vi_ = ia.map(|x| f64x2_splat(x));
        let row = a * nj;
        let mut b = if upper { a } else { 0 };
        while b + 1 < nj {
            unsafe {
                let nbv = f64x2_mul(f64x2_mul(ld(vj.as_ptr().add(b)), vsj), vhw);
                let pen = f64x2_mul(vpa, ld(vj.as_ptr().add(b)));
                let mjb = |t: usize| ld(mj[t].as_ptr().add(b));
                let o = |t: usize| base.add(t * nn + row + b);
                // K[r] += pen − na Mj0 − nbv i0, K[r + 1] −= na Mj1 + nbv i3, …
                acc(o(0), f64x2_sub(f64x2_sub(pen, f64x2_mul(vna, mjb(0))), f64x2_mul(vi_[0], nbv)));
                dec(o(1), f64x2_add(f64x2_mul(vna, mjb(1)), f64x2_mul(nbv, vi_[3])));
                dec(o(2), f64x2_add(f64x2_mul(vna, mjb(2)), f64x2_mul(nbv, vi_[6])));
                dec(o(3), f64x2_add(f64x2_mul(vna, mjb(3)), f64x2_mul(nbv, vi_[1])));
                acc(o(4), f64x2_sub(f64x2_sub(pen, f64x2_mul(vna, mjb(4))), f64x2_mul(nbv, vi_[4])));
                dec(o(5), f64x2_add(f64x2_mul(vna, mjb(5)), f64x2_mul(nbv, vi_[7])));
                dec(o(6), f64x2_add(f64x2_mul(vna, mjb(6)), f64x2_mul(nbv, vi_[2])));
                dec(o(7), f64x2_add(f64x2_mul(vna, mjb(7)), f64x2_mul(nbv, vi_[5])));
                acc(o(8), f64x2_sub(f64x2_sub(pen, f64x2_mul(vna, mjb(8))), f64x2_mul(nbv, vi_[8])));
            }
            b += 2;
        }
        if b < nj {
            let nbv = vj[b] * sj * hw; let pen = pa * vj[b];
            let s = &mut sc[row + b..];
            s[0] += pen - na * mj[0][b] - nbv * ia[0]; s[nn] -= na * mj[1][b] + nbv * ia[3]; s[2 * nn] -= na * mj[2][b] + nbv * ia[6];
            s[3 * nn] -= na * mj[3][b] + nbv * ia[1]; s[4 * nn] += pen - na * mj[4][b] - nbv * ia[4]; s[5 * nn] -= na * mj[5][b] + nbv * ia[7];
            s[6 * nn] -= na * mj[6][b] + nbv * ia[2]; s[7 * nn] -= na * mj[7][b] + nbv * ia[5]; s[8 * nn] += pen - na * mj[8][b] - nbv * ia[8];
        }
    }
}

/// The 9 sums of ni × nj into the 3ni × 3nj row-major block at `out` (b ≥ a only when `upper`; the rest left as it is).
fn spread(sc: &[f64], ni: usize, nj: usize, upper: bool, out: *mut f64) {
    let (nn, m) = (ni * nj, 3 * nj);
    let k = unsafe { core::slice::from_raw_parts_mut(out, 9 * nn) };
    k.fill(0.0);
    for a in 0..ni { for b in (if upper { a } else { 0 })..nj { for c in 0..3 { for d in 0..3 {
        k[(3 * a + c) * m + 3 * b + d] = sc[(3 * c + d) * nn + a * nj + b];
    } } } }
}

/// The terms of one face between two elements (static.ts `face`, the loop over its points): Saa and Sbb summed for
/// the blocks b ≥ a, Sab in full, all from zero, as the TypeScript loop leaves them in its scratch.
#[unsafe(export_name = "face")]
pub unsafe extern "C" fn face(pts: *const f64, n: usize, axis: usize, cax: f64, cay: f64, caz: f64, sa: f64, cbx: f64, cby: f64, cbz: f64, sb: f64,
    p: usize, na: usize, nc: usize, lam: f64, mu: f64, gamma: f64, saa: *mut f64, sab: *mut f64, sbb: *mut f64, scratch: *mut f64) {
    let mut ex = [[0u8; 3]; MAXN];
    exponents(p, &mut ex);
    let nf = if na > nc { na } else { nc };
    let mut nrm = [0.0; 3]; nrm[axis] = 1.0;
    let (ca, cb) = ([cax, cay, caz], [cbx, cby, cbz]);
    let (l1, l2, l3) = (9 * na * na, 9 * na * nc, 9 * nc * nc);
    let sc = unsafe { core::slice::from_raw_parts_mut(scratch, l1 + l2 + l3) };
    sc.fill(0.0);
    let (s1, rest) = sc.split_at_mut(l1);
    let (s2, s3) = rest.split_at_mut(l2);
    let mut va = [0.0; MAXN]; let mut vb = [0.0; MAXN];
    let mut ga = [[0.0; MAXN]; 3]; let mut gb = [[0.0; MAXN]; 3];
    let mut ma = [[0.0; MAXN]; 9]; let mut mb = [[0.0; MAXN]; 9];
    for k in 0..n {
        let (x, y, z, w) = unsafe { (*pts.add(4 * k), *pts.add(4 * k + 1), *pts.add(4 * k + 2), *pts.add(4 * k + 3)) };
        eval(p, &ex, nf, x, y, z, ca, sa, &mut va, &mut ga);
        eval(p, &ex, nf, x, y, z, cb, sb, &mut vb, &mut gb);
        traction(&ga, nrm, lam, mu, na, &mut ma);
        traction(&gb, nrm, lam, mu, nc, &mut mb);
        face_pair(s1, na, &va, &ma, 1.0, na, &va, &ma, 1.0, w, gamma, true);
        face_pair(s2, na, &va, &ma, 1.0, nc, &vb, &mb, -1.0, w, gamma, false);
        face_pair(s3, nc, &vb, &mb, -1.0, nc, &vb, &mb, -1.0, w, gamma, true);
    }
    spread(s1, na, na, true, saa);
    spread(s2, na, nc, false, sab);
    spread(s3, nc, nc, true, sbb);
}

/// T = Σ w (σ n)ᵀ(σ n) over an element's samples (static.ts `measureCell` before its eigenvalue): `sam` = n samples of
/// 7 numbers (x, y, z, w, normal), the first nf functions; `out` = the full 3nf × 3nf matrix.
#[unsafe(export_name = "measure")]
pub unsafe extern "C" fn measure(sam: *const f64, n: usize, cx: f64, cy: f64, cz: f64, s: f64, p: usize, nf: usize, lam: f64, mu: f64, out: *mut f64, scratch: *mut f64) {
    let mut ex = [[0u8; 3]; MAXN];
    exponents(p, &mut ex);
    let nn = nf * nf;
    let sc = unsafe { core::slice::from_raw_parts_mut(scratch, 9 * nn) };
    sc.fill(0.0);
    let base = sc.as_mut_ptr();
    let c = [cx, cy, cz];
    let mut v = [0.0; MAXN]; let mut g = [[0.0; MAXN]; 3]; let mut mm = [[0.0; MAXN]; 9];
    for q in 0..n {
        let e = unsafe { core::slice::from_raw_parts(sam.add(7 * q), 7) };
        let w = e[3];
        eval(p, &ex, nf, e[0], e[1], e[2], c, s, &mut v, &mut g);
        traction(&g, [e[4], e[5], e[6]], lam, mu, nf, &mut mm);
        for a in 0..nf { for cc in 0..3 {
            // s0 = w M[a][c], s1 = w M[a][3 + c], s2 = w M[a][6 + c]; T[(a, c), (b, d)] += s0 M[b][d] + s1 M[b][3 + d] + s2 M[b][6 + d], b ≤ a
            let s0 = w * mm[cc][a]; let s1 = w * mm[3 + cc][a]; let s2 = w * mm[6 + cc][a];
            let (v0, v1, v2) = (f64x2_splat(s0), f64x2_splat(s1), f64x2_splat(s2));
            let row = a * nf;
            let mut b = 0;
            while b + 1 <= a {
                for d in 0..3 { unsafe {
                    let t = f64x2_add(f64x2_add(f64x2_mul(v0, ld(mm[d].as_ptr().add(b))), f64x2_mul(v1, ld(mm[3 + d].as_ptr().add(b)))), f64x2_mul(v2, ld(mm[6 + d].as_ptr().add(b))));
                    acc(base.add((3 * cc + d) * nn + row + b), t);
                } }
                b += 2;
            }
            if b <= a {
                for d in 0..3 { sc[(3 * cc + d) * nn + row + b] += s0 * mm[d][b] + s1 * mm[3 + d][b] + s2 * mm[6 + d][b]; }
            }
        } }
    }
    let m = 3 * nf;
    let t = unsafe { core::slice::from_raw_parts_mut(out, m * m) };
    for a in 0..nf { for b in 0..=a { for cc in 0..3 { for d in 0..3 {
        t[(3 * a + cc) * m + 3 * b + d] = sc[(3 * cc + d) * nn + a * nf + b];
    } } } }
    // the upper triangle mirrored from the lower, as measureCell does
    for r in 0..m { for cc in 0..r { t[cc * m + r] = t[r * m + cc]; } }
}

/// Legendre values alone as quad.ts `legendre`: out[k] = P_k(x), k ≤ deg.
#[inline(always)]
fn legendre_values(deg: usize, x: f64, out: &mut [f64; 16]) {
    out[0] = 1.0;
    if deg == 0 { return; }
    out[1] = x;
    for k in 2..=deg { let kf = k as f64; out[k] = ((2.0 * kf - 1.0) * x * out[k - 1] - (kf - 1.0) * out[k - 2]) / kf; }
}

const MOM_CAP: usize = 13;

/// quad.ts `fitMoments`: adds to `mom` (MOM_SIZE numbers, at MOM_BASE[i · MOM_CAP + j] + k) the moments Σ w L_i L_j L_k
/// of n points (x, y, z, w) for have ≤ i + j + k < q, box centre c and half sizes h; a line of points that share two
/// coordinates is summed along its free direction first. q ≤ MOM_CAP.
#[unsafe(export_name = "moments")]
pub unsafe extern "C" fn moments(pts: *const f64, n: usize, cx: f64, cy: f64, cz: f64, hx: f64, hy: f64, hz: f64, q: usize, mom: *mut f64, have: usize) {
    if have >= q || q > MOM_CAP { return; }
    let mut base = [0usize; MOM_CAP * MOM_CAP];
    let mut nb = 0;
    for i in 0..MOM_CAP { for j in 0..MOM_CAP - i { base[i * MOM_CAP + j] = nb; nb += MOM_CAP - i - j; } }
    let a = unsafe { core::slice::from_raw_parts(pts, 4 * n) };
    let deg = q - 1;
    let (c, h) = ([cx, cy, cz], [hx, hy, hz]);
    let mut ls = [[0.0f64; 16]; 3];
    let mut tmp = [0.0f64; 16];
    let mut t = 0;
    while t < n {
        let o = 4 * t; let (x, y, z) = (a[o], a[o + 1], a[o + 2]);
        let mut v = 2usize; let mut end = t + 1;
        if end < n {
            let p = o + 4; let (ex, ey, ez) = (a[p] == x, a[p + 1] == y, a[p + 2] == z);
            let vv: i32 = if ex && ey { 2 } else if ex && ez { 1 } else if ey && ez { 0 } else { -1 };
            if vv >= 0 {
                v = vv as usize;
                let f1 = if v == 0 { 1 } else { 0 }; let f2 = if v == 2 { 1 } else { 2 };
                let (c1, c2) = (a[o + f1], a[o + f2]);
                end += 1;
                while end < n && a[4 * end + f1] == c1 && a[4 * end + f2] == c2 { end += 1; }
            }
        }
        legendre_values(deg, (x - c[0]) / h[0], &mut ls[0]);
        legendre_values(deg, (y - c[1]) / h[1], &mut ls[1]);
        legendre_values(deg, (z - c[2]) / h[2], &mut ls[2]);
        let w0 = a[o + 3]; let (cv, hv) = (c[v], h[v]);
        for k in 0..q { ls[v][k] *= w0; }
        for u in t + 1..end {
            let w = a[4 * u + 3];
            legendre_values(deg, (a[4 * u + v] - cv) / hv, &mut tmp);
            let vw = f64x2_splat(w);
            let s = ls[v].as_mut_ptr();
            let mut k = 0;
            while k + 1 < q { unsafe { acc(s.add(k), f64x2_mul(vw, ld(tmp.as_ptr().add(k)))); } k += 2; }
            if k < q { ls[v][k] += w * tmp[k]; }
        }
        let (lx, ly, lz) = (ls[0], ls[1], ls[2]);
        for i in 0..q {
            let xx = lx[i];
            for j in 0..q - i {
                let xy = xx * ly[j]; let b = base[i * MOM_CAP + j]; let kn = q - i - j;
                let mut k = if have > i + j { have - i - j } else { 0 };
                let vxy = f64x2_splat(xy);
                while k + 1 < kn { unsafe { acc(mom.add(b + k), f64x2_mul(vxy, ld(lz.as_ptr().add(k)))); } k += 2; }
                if k < kn { unsafe { *mom.add(b + k) += xy * lz[k]; } }
            }
        }
        t = end;
    }
}

/// `row[b] += s·x[b] + t·y[b]` (sub: `−=`) for b < n, two entries per vector.
#[inline(always)]
unsafe fn axpy2(row: *mut f64, n: usize, s: f64, x: *const f64, t: f64, y: *const f64, sub: bool) {
    let (vs, vt) = (f64x2_splat(s), f64x2_splat(t));
    let mut b = 0;
    unsafe {
        while b + 1 < n {
            let v = f64x2_add(f64x2_mul(vs, ld(x.add(b))), f64x2_mul(vt, ld(y.add(b))));
            if sub { dec(row.add(b), v) } else { acc(row.add(b), v) }
            b += 2;
        }
        if b < n { let v = s * *x.add(b) + t * *y.add(b); if sub { *row.add(b) -= v } else { *row.add(b) += v } }
    }
}

/// thermal.ts `faceBlocks`: one face between two elements, its four blocks summed from zero over n points into
/// `out` = Saa (ma × ma), Sab (ma × mb), Sba (mb × ma), Sbb (mb × mb), one after the other.
#[unsafe(export_name = "tface")]
pub unsafe extern "C" fn tface(pts: *const f64, n: usize, axis: usize, k: f64, gamma: f64, cax: f64, cay: f64, caz: f64, sa: f64, cbx: f64, cby: f64, cbz: f64, sb: f64,
    p: usize, ma: usize, mb: usize, out: *mut f64) {
    let mut ex = [[0u8; 3]; MAXN];
    exponents(p, &mut ex);
    let (l1, l2) = (ma * ma, ma * mb);
    let s = unsafe { core::slice::from_raw_parts_mut(out, l1 + 2 * l2 + mb * mb) };
    s.fill(0.0);
    let (saa, sab, sba, sbb) = (s.as_mut_ptr(), unsafe { s.as_mut_ptr().add(l1) }, unsafe { s.as_mut_ptr().add(l1 + l2) }, unsafe { s.as_mut_ptr().add(l1 + 2 * l2) });
    let (ca, cb) = ([cax, cay, caz], [cbx, cby, cbz]);
    let mut na = [0.0; MAXN]; let mut nb = [0.0; MAXN];
    let mut ga = [[0.0; MAXN]; 3]; let mut gb = [[0.0; MAXN]; 3];
    let mut a_ = [0.0; MAXN]; let mut b_ = [0.0; MAXN];
    for i in 0..n {
        let (x, y, z, w) = unsafe { (*pts.add(4 * i), *pts.add(4 * i + 1), *pts.add(4 * i + 2), *pts.add(4 * i + 3)) };
        eval(p, &ex, ma, x, y, z, ca, sa, &mut na, &mut ga);
        eval(p, &ex, mb, x, y, z, cb, sb, &mut nb, &mut gb);
        let hw = 0.5 * w * k; let gh = 0.5 * gamma * w;
        for b in 0..ma { a_[b] = gh * na[b] - hw * ga[axis][b]; }
        for b in 0..mb { b_[b] = gh * nb[b] + hw * gb[axis][b]; }
        for r in 0..ma { unsafe {
            axpy2(saa.add(r * ma), r + 1, na[r], a_.as_ptr(), a_[r], na.as_ptr(), false);
            axpy2(sab.add(r * mb), mb, na[r], b_.as_ptr(), a_[r], nb.as_ptr(), true);
        } }
        for r in 0..mb { unsafe { axpy2(sbb.add(r * mb), r + 1, nb[r], b_.as_ptr(), b_[r], nb.as_ptr(), false); } }
    }
    unsafe {
        for r in 0..ma { for b in 0..r { *saa.add(b * ma + r) = *saa.add(r * ma + b); } }
        for r in 0..mb { for b in 0..r { *sbb.add(b * mb + r) = *sbb.add(r * mb + b); } }
        for r in 0..ma { for b in 0..mb { *sba.add(b * ma + r) = *sab.add(r * mb + b); } }
    }
}

/// T of thermal.ts `measureCell`: Σ w (k ∂N/∂n)² over n samples (7 numbers each), nb functions, full nb × nb.
#[unsafe(export_name = "tmeasure")]
pub unsafe extern "C" fn tmeasure(sam: *const f64, n: usize, cx: f64, cy: f64, cz: f64, s: f64, p: usize, nb: usize, kx: f64, ky: f64, kz: f64, out: *mut f64) {
    let mut ex = [[0u8; 3]; MAXN];
    exponents(p, &mut ex);
    let t = unsafe { core::slice::from_raw_parts_mut(out, nb * nb) };
    t.fill(0.0);
    let tp = t.as_mut_ptr();
    let c = [cx, cy, cz];
    let mut v = [0.0; MAXN]; let mut g = [[0.0; MAXN]; 3]; let mut m = [0.0; MAXN];
    for q in 0..n {
        let e = unsafe { core::slice::from_raw_parts(sam.add(7 * q), 7) };
        let w = e[3];
        eval(p, &ex, nb, e[0], e[1], e[2], c, s, &mut v, &mut g);
        let (ax, ay, az) = (kx * e[4], ky * e[5], kz * e[6]);
        for a in 0..nb { m[a] = g[0][a] * ax + g[1][a] * ay + g[2][a] * az; }
        for a in 0..nb {
            let ma = w * m[a];
            let vm = f64x2_splat(ma);
            let row = unsafe { tp.add(a * nb) };
            let mut b = 0;
            while b + 1 <= a { unsafe { acc(row.add(b), f64x2_mul(vm, ld(m.as_ptr().add(b)))); } b += 2; }
            if b <= a { unsafe { *row.add(b) += ma * m[b]; } }
        }
    }
    for a in 0..nb { for b in 0..a { t[b * nb + a] = t[a * nb + b]; } }
}

// ---- Flow analysis (src/flow/amg.ts): the pressure solver's loops over a sparse matrix by rows. An instance of
// its own serves the flow solver; its arrays live in this module's memory (src/flow/kernel.ts hands out the places),
// so nothing is copied per call. The same operations in the same order as the TypeScript loops.

/// One Gauss-Seidel sweep of amg.ts `gs`, forward or backward; rows with a zero diagonal are left alone.
#[unsafe(export_name = "fgs")]
pub unsafe extern "C" fn fgs(n: usize, ptr: *const i32, col: *const i32, val: *const f64, diag: *const f64, x: *mut f64, b: *const f64, back: i32) {
    unsafe {
        for t in 0..n {
            let i = if back != 0 { n - 1 - t } else { t };
            let d = *diag.add(i);
            if d == 0.0 { continue; }
            let mut s = *b.add(i);
            let (k0, k1) = (*ptr.add(i) as usize, *ptr.add(i + 1) as usize);
            for k in k0..k1 { s -= *val.add(k) * *x.add(*col.add(k) as usize); }
            *x.add(i) = s / d;
        }
    }
}

/// r = b − A x as amg.ts `residual`.
#[unsafe(export_name = "fres")]
pub unsafe extern "C" fn fres(n: usize, ptr: *const i32, col: *const i32, val: *const f64, diag: *const f64, x: *const f64, b: *const f64, r: *mut f64) {
    unsafe {
        for i in 0..n {
            let mut s = *b.add(i) - *diag.add(i) * *x.add(i);
            let (k0, k1) = (*ptr.add(i) as usize, *ptr.add(i + 1) as usize);
            for k in k0..k1 { s -= *val.add(k) * *x.add(*col.add(k) as usize); }
            *r.add(i) = s;
        }
    }
}

/// y = A x as amg.ts `mulSym`.
#[unsafe(export_name = "fmul")]
pub unsafe extern "C" fn fmul(n: usize, ptr: *const i32, col: *const i32, val: *const f64, diag: *const f64, x: *const f64, y: *mut f64) {
    unsafe {
        for i in 0..n {
            let mut s = *diag.add(i) * *x.add(i);
            let (k0, k1) = (*ptr.add(i) as usize, *ptr.add(i + 1) as usize);
            for k in k0..k1 { s += *val.add(k) * *x.add(*col.add(k) as usize); }
            *y.add(i) = s;
        }
    }
}
