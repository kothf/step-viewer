// The flow solver's ops (src/flow/team.ts, ops.ts, amg.ts, sst.ts), shared by the WebAssembly kernel (lib.rs, one
// memory of at most 4 GB) and the desktop's native solver (src-tauri/flow, any size): the same source, so the same
// operations in the same order and the same numbers bit for bit. Natively an array's place is a full address.
#![allow(clippy::missing_safety_doc)]
// ---- Flow analysis (src/flow/team.ts): the solver's ops. An op works on arrays in this module's memory (shared
// with the helper threads, each with an instance of its own on it). `ip`: the arrays' places first, whole numbers
// after them; `fp`: reals; the chunk is the items lo .. hi; the result is the chunk's part of a sum. The same
// operations in the same order as the TypeScript loop of the same name.

/// An array's place (in the WebAssembly memory: a 32-bit offset; natively: an address) or a whole number.
#[cfg(target_arch = "wasm32")]
pub type Ip = i32;
#[cfg(not(target_arch = "wasm32"))]
pub type Ip = isize;

#[inline(always)]
unsafe fn addr(ip: *const Ip, q: usize) -> usize {
    #[cfg(target_arch = "wasm32")]
    unsafe { *ip.add(q) as u32 as usize }
    #[cfg(not(target_arch = "wasm32"))]
    unsafe { *ip.add(q) as usize }
}
#[inline(always)]
unsafe fn pi(ip: *const Ip, q: usize) -> *mut i32 { unsafe { addr(ip, q) as *mut i32 } }
#[inline(always)]
unsafe fn pf(ip: *const Ip, q: usize) -> *mut f64 { unsafe { addr(ip, q) as *mut f64 } }
#[inline(always)]
unsafe fn pb(ip: *const Ip, q: usize) -> *mut u8 { unsafe { addr(ip, q) as *mut u8 } }
#[inline(always)]
unsafe fn int(ip: *const Ip, q: usize) -> usize { unsafe { *ip.add(q) as usize } }
#[inline(always)]
pub(crate) fn sqrt(x: f64) -> f64 {
    #[cfg(target_arch = "wasm32")]
    { use core::arch::wasm32::*; f64x2_extract_lane::<0>(f64x2_sqrt(f64x2_splat(x))) }
    #[cfg(not(target_arch = "wasm32"))]
    { x.sqrt() }
}

/// amg.ts GSC: Gauss-Seidel on the rows of one colour.
#[cfg_attr(target_arch = "wasm32", unsafe(export_name = "fgsc"))]
pub unsafe extern "C" fn fgsc(ip: *const Ip, _fp: *const f64, lo: usize, hi: usize) -> f64 {
    unsafe {
        let (ptr, col, val, diag, x, b, ord, base) = (pi(ip, 0), pi(ip, 1), pf(ip, 2), pf(ip, 3), pf(ip, 4), pf(ip, 5), pi(ip, 6), int(ip, 7));
        for t in lo..hi {
            let i = *ord.add(base + t) as usize;
            let d = *diag.add(i);
            if d == 0.0 { continue; }
            let mut s = *b.add(i);
            let (k0, k1) = (*ptr.add(i) as usize, *ptr.add(i + 1) as usize);
            for k in k0..k1 { s -= *val.add(k) * *x.add(*col.add(k) as usize); }
            *x.add(i) = s / d;
        }
        0.0
    }
}

/// amg.ts POLY: one Jacobi or Chebyshev step: d = a·d + c·(b − A x)/diag, xo = x + d.
#[cfg_attr(target_arch = "wasm32", unsafe(export_name = "fpoly"))]
pub unsafe extern "C" fn fpoly(ip: *const Ip, fp: *const f64, lo: usize, hi: usize) -> f64 {
    unsafe {
        let (ptr, col, val, diag, x, b, d, xo) = (pi(ip, 0), pi(ip, 1), pf(ip, 2), pf(ip, 3), pf(ip, 4), pf(ip, 5), pf(ip, 6), pf(ip, 7));
        let (a, c) = (*fp, *fp.add(1));
        for i in lo..hi {
            let g = *diag.add(i);
            if g == 0.0 { *d.add(i) = 0.0; *xo.add(i) = *x.add(i); continue; }
            let mut s = *b.add(i) - g * *x.add(i);
            let (k0, k1) = (*ptr.add(i) as usize, *ptr.add(i + 1) as usize);
            for k in k0..k1 { s -= *val.add(k) * *x.add(*col.add(k) as usize); }
            let di = a * *d.add(i) + c * (s / g);
            *d.add(i) = di;
            *xo.add(i) = *x.add(i) + di;
        }
        0.0
    }
}

/// amg.ts RES: r = b − A x.
#[cfg_attr(target_arch = "wasm32", unsafe(export_name = "fres"))]
pub unsafe extern "C" fn fres(ip: *const Ip, _fp: *const f64, lo: usize, hi: usize) -> f64 {
    unsafe {
        let (ptr, col, val, diag, x, b, r) = (pi(ip, 0), pi(ip, 1), pf(ip, 2), pf(ip, 3), pf(ip, 4), pf(ip, 5), pf(ip, 6));
        for i in lo..hi {
            let mut s = *b.add(i) - *diag.add(i) * *x.add(i);
            let (k0, k1) = (*ptr.add(i) as usize, *ptr.add(i + 1) as usize);
            for k in k0..k1 { s -= *val.add(k) * *x.add(*col.add(k) as usize); }
            *r.add(i) = s;
        }
        0.0
    }
}

/// amg.ts MUL: y = A x, returns x·y.
#[cfg_attr(target_arch = "wasm32", unsafe(export_name = "fmul"))]
pub unsafe extern "C" fn fmul(ip: *const Ip, _fp: *const f64, lo: usize, hi: usize) -> f64 {
    unsafe {
        let (ptr, col, val, diag, x, y) = (pi(ip, 0), pi(ip, 1), pf(ip, 2), pf(ip, 3), pf(ip, 4), pf(ip, 5));
        let mut dot = 0.0;
        for i in lo..hi {
            let mut s = *diag.add(i) * *x.add(i);
            let (k0, k1) = (*ptr.add(i) as usize, *ptr.add(i + 1) as usize);
            for k in k0..k1 { s += *val.add(k) * *x.add(*col.add(k) as usize); }
            *y.add(i) = s;
            dot += *x.add(i) * s;
        }
        dot
    }
}

/// amg.ts RESTRICT.
#[cfg_attr(target_arch = "wasm32", unsafe(export_name = "frestrict"))]
pub unsafe extern "C" fn frestrict(ip: *const Ip, _fp: *const f64, lo: usize, hi: usize) -> f64 {
    unsafe {
        let (kp, kids, r, cb) = (pi(ip, 0), pi(ip, 1), pf(ip, 2), pf(ip, 3));
        for i in lo..hi {
            let mut s = 0.0;
            for q in (*kp.add(i) as usize)..(*kp.add(i + 1) as usize) { s += *r.add(*kids.add(q) as usize); }
            *cb.add(i) = s;
        }
        0.0
    }
}

/// amg.ts PROLONG.
#[cfg_attr(target_arch = "wasm32", unsafe(export_name = "fprolong"))]
pub unsafe extern "C" fn fprolong(ip: *const Ip, fp: *const f64, lo: usize, hi: usize) -> f64 {
    unsafe {
        let (agg, x, cx, w) = (pi(ip, 0), pf(ip, 1), pf(ip, 2), *fp);
        for i in lo..hi {
            let a = *agg.add(i);
            if a >= 0 { *x.add(i) += w * *cx.add(a as usize); }
        }
        0.0
    }
}

/// amg.ts REFRESH.
#[cfg_attr(target_arch = "wasm32", unsafe(export_name = "frefresh"))]
pub unsafe extern "C" fn frefresh(ip: *const Ip, _fp: *const f64, lo: usize, hi: usize) -> f64 {
    unsafe {
        let (kp, kids, ptr, val, diag, map, cptr, cval, cdiag) = (pi(ip, 0), pi(ip, 1), pi(ip, 2), pf(ip, 3), pf(ip, 4), pi(ip, 5), pi(ip, 6), pf(ip, 7), pf(ip, 8));
        for b in lo..hi {
            for t in (*cptr.add(b) as usize)..(*cptr.add(b + 1) as usize) { *cval.add(t) = 0.0; }
            let mut d = 0.0;
            for q in (*kp.add(b) as usize)..(*kp.add(b + 1) as usize) {
                let i = *kids.add(q) as usize;
                d += *diag.add(i);
                for k in (*ptr.add(i) as usize)..(*ptr.add(i + 1) as usize) {
                    let t = *map.add(k);
                    if t >= 0 { *cval.add(t as usize) += *val.add(k); } else if t == -2 { d += *val.add(k); }
                }
            }
            *cdiag.add(b) = d;
        }
        0.0
    }
}

/// amg.ts CG_START.
#[cfg_attr(target_arch = "wasm32", unsafe(export_name = "fcgstart"))]
pub unsafe extern "C" fn fcgstart(ip: *const Ip, _fp: *const f64, lo: usize, hi: usize) -> f64 {
    unsafe {
        let (b, r) = (pf(ip, 0), pf(ip, 1));
        let mut s = 0.0;
        for i in lo..hi { let v = *b.add(i); *r.add(i) = v; s += v * v; }
        s
    }
}

/// amg.ts CG_FIRST.
#[cfg_attr(target_arch = "wasm32", unsafe(export_name = "fcgfirst"))]
pub unsafe extern "C" fn fcgfirst(ip: *const Ip, _fp: *const f64, lo: usize, hi: usize) -> f64 {
    unsafe {
        let (z, d, r) = (pf(ip, 0), pf(ip, 1), pf(ip, 2));
        let mut s = 0.0;
        for i in lo..hi { *d.add(i) = *z.add(i); s += *r.add(i) * *z.add(i); }
        s
    }
}

/// amg.ts CG_STEP.
#[cfg_attr(target_arch = "wasm32", unsafe(export_name = "fcgstep"))]
pub unsafe extern "C" fn fcgstep(ip: *const Ip, fp: *const f64, lo: usize, hi: usize) -> f64 {
    unsafe {
        let (x, d, r, q, al) = (pf(ip, 0), pf(ip, 1), pf(ip, 2), pf(ip, 3), *fp);
        let mut s = 0.0;
        for i in lo..hi {
            *x.add(i) += al * *d.add(i);
            let v = *r.add(i) - al * *q.add(i);
            *r.add(i) = v;
            s += v * v;
        }
        s
    }
}

/// amg.ts DOT.
#[cfg_attr(target_arch = "wasm32", unsafe(export_name = "fdot"))]
pub unsafe extern "C" fn fdot(ip: *const Ip, _fp: *const f64, lo: usize, hi: usize) -> f64 {
    unsafe {
        let (a, b) = (pf(ip, 0), pf(ip, 1));
        let mut s = 0.0;
        for i in lo..hi { s += *a.add(i) * *b.add(i); }
        s
    }
}

/// amg.ts CG_DIR.
#[cfg_attr(target_arch = "wasm32", unsafe(export_name = "fcgdir"))]
pub unsafe extern "C" fn fcgdir(ip: *const Ip, fp: *const f64, lo: usize, hi: usize) -> f64 {
    unsafe {
        let (d, z, be) = (pf(ip, 0), pf(ip, 1), *fp);
        for i in lo..hi { *d.add(i) = *z.add(i) + be * *d.add(i); }
        0.0
    }
}

// The flow solver's loops over cells and faces (src/flow/ops.ts): the same operations in the same order.

#[inline(always)]
pub(crate) fn fabs(x: f64) -> f64 { f64::from_bits(x.to_bits() & 0x7fff_ffff_ffff_ffff) }
/// Math.max(x, 0).
#[inline(always)]
pub(crate) fn pos(x: f64) -> f64 { if x > 0.0 { x } else { 0.0 } }
/// g(c) · r(f) without the part along `a`.
#[inline(always)]
unsafe fn tang(g: *const f64, c: usize, r: *const f64, f: usize, a: usize) -> f64 {
    unsafe { *g.add(3 * c) * *r.add(3 * f) + *g.add(3 * c + 1) * *r.add(3 * f + 1) + *g.add(3 * c + 2) * *r.add(3 * f + 2) - *g.add(3 * c + a) * *r.add(3 * f + a) }
}

/// ops.ts GRAD_CELL.
#[cfg_attr(target_arch = "wasm32", unsafe(export_name = "fgradcell"))]
pub unsafe extern "C" fn fgradcell(ip: *const Ip, _fp: *const f64, lo: usize, hi: usize) -> f64 {
    unsafe {
        let (cfp, cff, fo, fnn, fa, f_a, fw, phi, vol, den, acc) = (pi(ip, 0), pi(ip, 1), pi(ip, 2), pi(ip, 3), pb(ip, 4), pf(ip, 5), pf(ip, 6), pf(ip, 7), pf(ip, 8), pf(ip, 9), pf(ip, 10));
        for c in lo..hi {
            let (mut a0, mut a1, mut a2) = (0.0f64, 0.0f64, 0.0f64);
            let pc = *phi.add(c);
            for q in *cfp.add(c) as usize..*cfp.add(c + 1) as usize {
                let g = *cff.add(q);
                let f = (if g < 0 { !g } else { g }) as usize;
                let w = *fw.add(f);
                let v = w * *phi.add(*fo.add(f) as usize) + (1.0 - w) * *phi.add(*fnn.add(f) as usize);
                let e = *f_a.add(f) * (v - pc);
                let d = if g < 0 { -e } else { e };
                match *fa.add(f) { 0 => a0 += d, 1 => a1 += d, _ => a2 += d }
            }
            *acc.add(3 * c) = a0; *acc.add(3 * c + 1) = a1; *acc.add(3 * c + 2) = a2;
            let v = *vol.add(c);
            *den.add(3 * c) = v; *den.add(3 * c + 1) = v; *den.add(3 * c + 2) = v;
        }
        0.0
    }
}

/// ops.ts GRAD_SET.
#[cfg_attr(target_arch = "wasm32", unsafe(export_name = "fgradset"))]
pub unsafe extern "C" fn fgradset(ip: *const Ip, _fp: *const f64, lo: usize, hi: usize) -> f64 {
    unsafe {
        let (den, acc, vol, out) = (pf(ip, 0), pf(ip, 1), pf(ip, 2), pf(ip, 3));
        for c in lo..hi {
            let t = 1e-9 * *vol.add(c);
            for a in 0..3 {
                let d = *den.add(3 * c + a);
                *out.add(3 * c + a) = if d > t { *acc.add(3 * c + a) / d } else { 0.0 };
            }
        }
        0.0
    }
}

/// ops.ts MOM_FACE.
#[cfg_attr(target_arch = "wasm32", unsafe(export_name = "fmomface"))]
pub unsafe extern "C" fn fmomface(ip: *const Ip, fp: *const f64, lo: usize, hi: usize) -> f64 {
    unsafe {
        let (fo, fnn, fa, f_a, fd, fw, fro, frn, fskew) = (pi(ip, 0), pi(ip, 1), pb(ip, 2), pf(ip, 3), pf(ip, 4), pf(ip, 5), pf(ip, 6), pf(ip, 7), pb(ip, 8));
        let (fso, fsn, flux, mu_f, a_n) = (pi(ip, 9), pi(ip, 10), pf(ip, 11), pf(ip, 12), pf(ip, 13));
        let (limit, sst, blend, mu) = (int(ip, 26) != 0, int(ip, 27) != 0, *fp, *fp.add(1));
        let us = [pf(ip, 14), pf(ip, 15), pf(ip, 16)];
        let gs = [pf(ip, 17), pf(ip, 18), pf(ip, 19)];
        let es = [pf(ip, 20), pf(ip, 21), pf(ip, 22)];
        let gt = [pf(ip, 23), pf(ip, 24), pf(ip, 25)];
        for f in lo..hi {
            let (o, n, a, fl) = (*fo.add(f) as usize, *fnn.add(f) as usize, *fa.add(f) as usize, *flux.add(f));
            let d_ = *mu_f.add(f) * *f_a.add(f) / *fd.add(f);
            *a_n.add(*fso.add(f) as usize) = d_ + pos(-fl);
            *a_n.add(*fsn.add(f) as usize) = d_ + pos(fl);
            let (up, dn, r) = if fl >= 0.0 { (o, n, fro) } else { (n, o, frn) };
            let (mt, w, sk) = ((*mu_f.add(f) - mu) * *f_a.add(f), *fw.add(f), *fskew.add(f) != 0);
            for q in 0..3 {
                let (u, g) = (us[q], gs[q]);
                let mut e = 0.0f64;
                if blend != 0.0 {
                    let mut d = *g.add(3 * up) * *r.add(3 * f) + *g.add(3 * up + 1) * *r.add(3 * f + 1) + *g.add(3 * up + 2) * *r.add(3 * f + 2);
                    if limit {
                        let dv = *u.add(dn) - *u.add(up);
                        d = if d * dv <= 0.0 { 0.0 } else if fabs(d) > fabs(dv) { dv } else { d };
                    }
                    e = -(blend * fl * d);
                }
                if sst {
                    let ga = gt[a];
                    e += mt * (w * *ga.add(3 * o + q) + (1.0 - w) * *ga.add(3 * n + q));
                }
                if sk {
                    let tn = tang(g, n, frn, f, a);
                    let to = tang(g, o, fro, f, a);
                    e += d_ * (tn - to);
                }
                *es[q].add(f) = e;
            }
        }
        0.0
    }
}

/// ops.ts MOM_CELL.
#[cfg_attr(target_arch = "wasm32", unsafe(export_name = "fmomcell"))]
pub unsafe extern "C" fn fmomcell(ip: *const Ip, _fp: *const f64, lo: usize, hi: usize) -> f64 {
    unsafe {
        let (cfp, cff, fso, fsn, a_n, e0, e1, e2, a_p, b0, b1, b2) = (pi(ip, 0), pi(ip, 1), pi(ip, 2), pi(ip, 3), pf(ip, 4), pf(ip, 5), pf(ip, 6), pf(ip, 7), pf(ip, 8), pf(ip, 9), pf(ip, 10), pf(ip, 11));
        for c in lo..hi {
            let (mut d, mut s0, mut s1, mut s2) = (0.0f64, 0.0f64, 0.0f64, 0.0f64);
            for q in *cfp.add(c) as usize..*cfp.add(c + 1) as usize {
                let g = *cff.add(q);
                if g >= 0 {
                    let f = g as usize;
                    d += *a_n.add(*fsn.add(f) as usize); s0 += *e0.add(f); s1 += *e1.add(f); s2 += *e2.add(f);
                } else {
                    let f = !g as usize;
                    d += *a_n.add(*fso.add(f) as usize); s0 -= *e0.add(f); s1 -= *e1.add(f); s2 -= *e2.add(f);
                }
            }
            *a_p.add(c) = d; *b0.add(c) = s0; *b1.add(c) = s1; *b2.add(c) = s2;
        }
        0.0
    }
}

/// ops.ts MOM_SRC.
#[cfg_attr(target_arch = "wasm32", unsafe(export_name = "fmomsrc"))]
pub unsafe extern "C" fn fmomsrc(ip: *const Ip, fp: *const f64, lo: usize, hi: usize) -> f64 {
    unsafe {
        let (ptr, adj, a_n, a_p, vol, gp, u, b, q, al) = (pi(ip, 0), pi(ip, 1), pf(ip, 2), pf(ip, 3), pf(ip, 4), pf(ip, 5), pf(ip, 6), pf(ip, 7), int(ip, 8), *fp);
        let mut r = 0.0f64;
        for c in lo..hi {
            *b.add(c) += -*vol.add(c) * *gp.add(3 * c + q) + (1.0 - al) / al * *a_p.add(c) * *u.add(c);
            let mut s = *b.add(c) - *a_p.add(c) / al * *u.add(c);
            for k in *ptr.add(c) as usize..*ptr.add(c + 1) as usize { s += *a_n.add(k) * *u.add(*adj.add(k) as usize); }
            r += fabs(s);
        }
        r
    }
}

/// ops.ts MOM_GS.
#[cfg_attr(target_arch = "wasm32", unsafe(export_name = "fmomgs"))]
pub unsafe extern "C" fn fmomgs(ip: *const Ip, fp: *const f64, lo: usize, hi: usize) -> f64 {
    unsafe {
        let (ptr, adj, a_n, a_p, u, b, ord, base, al) = (pi(ip, 0), pi(ip, 1), pf(ip, 2), pf(ip, 3), pf(ip, 4), pf(ip, 5), pi(ip, 6), int(ip, 7), *fp);
        for t in lo..hi {
            let c = *ord.add(base + t) as usize;
            let mut s = *b.add(c);
            for k in *ptr.add(c) as usize..*ptr.add(c + 1) as usize { s += *a_n.add(k) * *u.add(*adj.add(k) as usize); }
            *u.add(c) = s * al / *a_p.add(c);
        }
        0.0
    }
}

/// ops.ts DP.
#[cfg_attr(target_arch = "wasm32", unsafe(export_name = "fdp"))]
pub unsafe extern "C" fn fdp(ip: *const Ip, fp: *const f64, lo: usize, hi: usize) -> f64 {
    unsafe {
        let (ptr, a_n, a_p, vol, dp, al) = (pi(ip, 0), pf(ip, 1), pf(ip, 2), pf(ip, 3), pf(ip, 4), *fp);
        for c in lo..hi {
            let mut s = *a_p.add(c) / al;
            for k in *ptr.add(c) as usize..*ptr.add(c + 1) as usize { s -= *a_n.add(k); }
            *dp.add(c) = *vol.add(c) / s;
        }
        0.0
    }
}

/// ops.ts RC_FACE.
#[cfg_attr(target_arch = "wasm32", unsafe(export_name = "frcface"))]
pub unsafe extern "C" fn frcface(ip: *const Ip, fp: *const f64, lo: usize, hi: usize) -> f64 {
    unsafe {
        let (fo, fnn, fa, f_a, fd, fw, fro, frn, fskew) = (pi(ip, 0), pi(ip, 1), pb(ip, 2), pf(ip, 3), pf(ip, 4), pf(ip, 5), pf(ip, 6), pf(ip, 7), pb(ip, 8));
        let (fso, fsn, dp_, p, gp, flux, pk, val, rho) = (pi(ip, 9), pi(ip, 10), pf(ip, 11), pf(ip, 12), pf(ip, 13), pf(ip, 20), pf(ip, 21), pf(ip, 22), *fp);
        for f in lo..hi {
            let (o, n, a, w) = (*fo.add(f) as usize, *fnn.add(f) as usize, *fa.add(f) as usize, *fw.add(f));
            let (do_, dn_) = (*dp_.add(o), *dp_.add(n));
            let df = w * do_ + (1.0 - w) * dn_;
            let u = pf(ip, 14 + a);
            let mut dp = *p.add(n) - *p.add(o);
            let mut um = w * (*u.add(o) + do_ * *gp.add(3 * o + a)) + (1.0 - w) * (*u.add(n) + dn_ * *gp.add(3 * n + a));
            if *fskew.add(f) != 0 {
                let g = pf(ip, 17 + a);
                let pn = tang(gp, n, frn, f, a);
                let po = tang(gp, o, fro, f, a);
                dp += pn - po;
                let un = tang(g, n, frn, f, a);
                let uo = tang(g, o, fro, f, a);
                um += w * uo + (1.0 - w) * un;
            }
            *flux.add(f) = rho * *f_a.add(f) * (um - df * dp / *fd.add(f));
            let k = rho * *f_a.add(f) * df / *fd.add(f);
            *pk.add(f) = k; *val.add(*fso.add(f) as usize) = -k; *val.add(*fsn.add(f) as usize) = -k;
        }
        0.0
    }
}

/// ops.ts P_CELL.
#[cfg_attr(target_arch = "wasm32", unsafe(export_name = "fpcell"))]
pub unsafe extern "C" fn fpcell(ip: *const Ip, _fp: *const f64, lo: usize, hi: usize) -> f64 {
    unsafe {
        let (cfp, cff, pk, flux, p_d, p_b) = (pi(ip, 0), pi(ip, 1), pf(ip, 2), pf(ip, 3), pf(ip, 4), pf(ip, 5));
        for c in lo..hi {
            let (mut d, mut b) = (0.0f64, 0.0f64);
            for q in *cfp.add(c) as usize..*cfp.add(c + 1) as usize {
                let g = *cff.add(q);
                if g >= 0 { d += *pk.add(g as usize); b -= *flux.add(g as usize); } else { d += *pk.add(!g as usize); b += *flux.add(!g as usize); }
            }
            *p_d.add(c) = d; *p_b.add(c) = b;
        }
        0.0
    }
}

/// ops.ts ABS_SUM.
#[cfg_attr(target_arch = "wasm32", unsafe(export_name = "fabssum"))]
pub unsafe extern "C" fn fabssum(ip: *const Ip, _fp: *const f64, lo: usize, hi: usize) -> f64 {
    unsafe {
        let a = pf(ip, 0);
        let mut s = 0.0f64;
        for i in lo..hi { s += fabs(*a.add(i)); }
        s
    }
}

/// ops.ts FLUX_FIX.
#[cfg_attr(target_arch = "wasm32", unsafe(export_name = "ffluxfix"))]
pub unsafe extern "C" fn ffluxfix(ip: *const Ip, _fp: *const f64, lo: usize, hi: usize) -> f64 {
    unsafe {
        let (fo, fnn, pk, pc, flux) = (pi(ip, 0), pi(ip, 1), pf(ip, 2), pf(ip, 3), pf(ip, 4));
        for f in lo..hi { *flux.add(f) += *pk.add(f) * (*pc.add(*fo.add(f) as usize) - *pc.add(*fnn.add(f) as usize)); }
        0.0
    }
}

/// ops.ts CORRECT.
#[cfg_attr(target_arch = "wasm32", unsafe(export_name = "fcorrect"))]
pub unsafe extern "C" fn fcorrect(ip: *const Ip, _fp: *const f64, lo: usize, hi: usize) -> f64 {
    unsafe {
        let (p, pc, dp, gp, u0, u1, u2) = (pf(ip, 0), pf(ip, 1), pf(ip, 2), pf(ip, 3), pf(ip, 4), pf(ip, 5), pf(ip, 6));
        for c in lo..hi {
            *p.add(c) += *pc.add(c);
            let d = *dp.add(c);
            *u0.add(c) -= d * *gp.add(3 * c); *u1.add(c) -= d * *gp.add(3 * c + 1); *u2.add(c) -= d * *gp.add(3 * c + 2);
        }
        0.0
    }
}

// The k-ω SST model's loops (src/flow/sst.ts); those with a hyperbolic tangent stay in TypeScript.


/// sst.ts SST_STRAIN.
#[cfg_attr(target_arch = "wasm32", unsafe(export_name = "fsststrain"))]
pub unsafe extern "C" fn fsststrain(ip: *const Ip, _fp: *const f64, lo: usize, hi: usize) -> f64 {
    unsafe {
        let gu = [pf(ip, 0), pf(ip, 1), pf(ip, 2)];
        let (s_, p) = (pf(ip, 3), pf(ip, 4));
        for c in lo..hi {
            let mut s = 0.0f64;
            for i in 0..3 { for j in 0..3 { let e = *gu[i].add(3 * c + j) + *gu[j].add(3 * c + i); s += e * e; } }
            *s_.add(c) = sqrt(s / 2.0);
            *p.add(c) = -1.0;
        }
        0.0
    }
}

/// sst.ts SST_FACE.
#[cfg_attr(target_arch = "wasm32", unsafe(export_name = "fsstface"))]
pub unsafe extern "C" fn fsstface(ip: *const Ip, fp: *const f64, lo: usize, hi: usize) -> f64 {
    unsafe {
        let (fo, fnn, fa, f_a, fd, fw, fro, frn, fskew) = (pi(ip, 0), pi(ip, 1), pb(ip, 2), pf(ip, 3), pf(ip, 4), pf(ip, 5), pf(ip, 6), pf(ip, 7), pb(ip, 8));
        let (fso, fsn, flux, f1, mut_, g, a_n, e_) = (pi(ip, 9), pi(ip, 10), pf(ip, 11), pf(ip, 12), pf(ip, 13), pf(ip, 14), pf(ip, 15), pf(ip, 16));
        let (mu, s1, s2) = (*fp, *fp.add(1), *fp.add(2));
        for f in lo..hi {
            let (o, n, w, fl) = (*fo.add(f) as usize, *fnn.add(f) as usize, *fw.add(f), *flux.add(f));
            let so = *f1.add(o) * s1 + (1.0 - *f1.add(o)) * s2;
            let sn = *f1.add(n) * s1 + (1.0 - *f1.add(n)) * s2;
            let d = (mu + w * so * *mut_.add(o) + (1.0 - w) * sn * *mut_.add(n)) * *f_a.add(f) / *fd.add(f);
            *a_n.add(*fso.add(f) as usize) = d + pos(-fl);
            *a_n.add(*fsn.add(f) as usize) = d + pos(fl);
            let mut e = 0.0f64;
            if *fskew.add(f) != 0 {
                let a = *fa.add(f) as usize;
                let (mut tn, mut to) = (0.0f64, 0.0f64);
                for q in 0..3 { if q != a { tn += *g.add(3 * n + q) * *frn.add(3 * f + q); to += *g.add(3 * o + q) * *fro.add(3 * f + q); } }
                e = d * (tn - to);
            }
            *e_.add(f) = e;
        }
        0.0
    }
}

/// sst.ts GATHER1.
#[cfg_attr(target_arch = "wasm32", unsafe(export_name = "fgather1"))]
pub unsafe extern "C" fn fgather1(ip: *const Ip, _fp: *const f64, lo: usize, hi: usize) -> f64 {
    unsafe {
        let (cfp, cff, fso, fsn, a_n, e_, a_p, b) = (pi(ip, 0), pi(ip, 1), pi(ip, 2), pi(ip, 3), pf(ip, 4), pf(ip, 5), pf(ip, 6), pf(ip, 7));
        for c in lo..hi {
            let (mut d, mut s) = (0.0f64, 0.0f64);
            for q in *cfp.add(c) as usize..*cfp.add(c + 1) as usize {
                let g = *cff.add(q);
                if g >= 0 { let f = g as usize; d += *a_n.add(*fsn.add(f) as usize); s += *e_.add(f); }
                else { let f = !g as usize; d += *a_n.add(*fso.add(f) as usize); s -= *e_.add(f); }
            }
            *a_p.add(c) = d; *b.add(c) = s;
        }
        0.0
    }
}

/// sst.ts SST_K.
#[cfg_attr(target_arch = "wasm32", unsafe(export_name = "fsstk"))]
pub unsafe extern "C" fn fsstk(ip: *const Ip, fp: *const f64, lo: usize, hi: usize) -> f64 {
    unsafe {
        let (vol, wall_a, wall_d, p, mut_, s_, k, om, a_p, b) = (pf(ip, 0), pf(ip, 1), pf(ip, 2), pf(ip, 3), pf(ip, 4), pf(ip, 5), pf(ip, 6), pf(ip, 7), pf(ip, 8), pf(ip, 9));
        let (mu, rho, alpha) = (*fp, *fp.add(1), *fp.add(2));
        for c in lo..hi {
            let v = *vol.add(c);
            if *wall_a.add(c) != 0.0 { *a_p.add(c) += mu * *wall_a.add(c) / *wall_d.add(c); }
            let pk = if *p.add(c) >= 0.0 { *p.add(c) } else {
                let (x, y) = (*mut_.add(c) * *s_.add(c) * *s_.add(c), 10.0 * 0.09 * rho * *k.add(c) * *om.add(c));
                if y < x { y } else { x }
            };
            *b.add(c) += pk * v;
            *a_p.add(c) += 0.09 * rho * *om.add(c) * v;
            *b.add(c) += (1.0 - alpha) / alpha * *a_p.add(c) * *k.add(c);
        }
        0.0
    }
}

/// sst.ts SST_GS.
#[cfg_attr(target_arch = "wasm32", unsafe(export_name = "fsstgs"))]
pub unsafe extern "C" fn fsstgs(ip: *const Ip, fp: *const f64, lo: usize, hi: usize) -> f64 {
    unsafe {
        let (ptr, adj, a_n, a_p, phi, b, ord, om_w, base, eq) = (pi(ip, 0), pi(ip, 1), pf(ip, 2), pf(ip, 3), pf(ip, 4), pf(ip, 5), pi(ip, 6), pf(ip, 7), int(ip, 8), int(ip, 9) != 0);
        let (al, fl) = (*fp, *fp.add(1));
        for t in lo..hi {
            let c = *ord.add(base + t) as usize;
            if eq && *om_w.add(c) != 0.0 { continue; }
            let mut s = *b.add(c);
            for q in *ptr.add(c) as usize..*ptr.add(c + 1) as usize { s += *a_n.add(q) * *phi.add(*adj.add(q) as usize); }
            let v = s * al / *a_p.add(c);
            *phi.add(c) = if v < fl { fl } else { v };
        }
        0.0
    }
}

/// sst.ts MUF.
#[cfg_attr(target_arch = "wasm32", unsafe(export_name = "fmuf"))]
pub unsafe extern "C" fn fmuf(ip: *const Ip, fp: *const f64, lo: usize, hi: usize) -> f64 {
    unsafe {
        let (fo, fnn, fw, mut_, mu_f, mu) = (pi(ip, 0), pi(ip, 1), pf(ip, 2), pf(ip, 3), pf(ip, 4), *fp);
        for f in lo..hi {
            let w = *fw.add(f);
            *mu_f.add(f) = mu + w * *mut_.add(*fo.add(f) as usize) + (1.0 - w) * *mut_.add(*fnn.add(f) as usize);
        }
        0.0
    }
}

// ---- fdlibm's exp, expm1, log and tanh as V8 has them (src/base/ieee754.cc), so a tangent here is the browser's
// Math.tanh to the last bit; with JavaScript's Math.max / Math.min (NaN wins).

#[inline(always)]
fn hiw(x: f64) -> i32 { (x.to_bits() >> 32) as i32 }
#[inline(always)]
fn low(x: f64) -> u32 { x.to_bits() as u32 }
#[inline(always)]
fn words(h: i32, l: u32) -> f64 { f64::from_bits(((h as u32 as u64) << 32) | l as u64) }
#[inline(always)]
fn set_hi(x: f64, h: i32) -> f64 { words(h, low(x)) }
/// JavaScript's Math.max of two.
#[inline(always)]
pub fn jsmax(a: f64, b: f64) -> f64 { if a != a || b != b { f64::NAN } else if a > b { a } else if b > a { b } else if a == 0.0 && b == 0.0 { if a.to_bits() >> 63 != 0 { b } else { a } } else { a } }
/// JavaScript's Math.min of two.
#[inline(always)]
pub fn jsmin(a: f64, b: f64) -> f64 { if a != a || b != b { f64::NAN } else if a < b { a } else if b < a { b } else if a == 0.0 && b == 0.0 { if a.to_bits() >> 63 != 0 { a } else { b } } else { a } }

const LN2_HI: f64 = 6.93147180369123816490e-01;
const LN2_LO: f64 = 1.90821492927058770002e-10;
const INVLN2: f64 = 1.44269504088896338700e+00;
const HUGE: f64 = 1.0e+300;

/// fdlibm exp.
pub fn fd_exp(x0: f64) -> f64 {
    const O_THRESHOLD: f64 = 7.09782712893383973096e+02;
    const U_THRESHOLD: f64 = -7.45133219101941108420e+02;
    const TWOM1000: f64 = 9.33263618503218878990e-302;
    const TWO1023: f64 = 8.988465674311579539e307;
    const P1: f64 = 1.66666666666666019037e-01;
    const P2: f64 = -2.77777777770155933842e-03;
    const P3: f64 = 6.61375632143793436117e-05;
    const P4: f64 = -1.65339022054652515390e-06;
    const P5: f64 = 4.13813679705723846039e-08;
    const E: f64 = 2.718281828459045;
    let mut x = x0;
    let (mut hi, mut lo) = (0.0f64, 0.0f64);
    let mut k: i32 = 0;
    let mut hx = hiw(x);
    let xsb = ((hx >> 31) & 1) as usize;
    hx &= 0x7fffffff;
    if hx >= 0x40862E42 {
        if hx >= 0x7ff00000 {
            if ((hx & 0xfffff) as u32 | low(x)) != 0 { return x + x; }
            return if xsb == 0 { x } else { 0.0 };
        }
        if x > O_THRESHOLD { return HUGE * HUGE; }
        if x < U_THRESHOLD { return TWOM1000 * TWOM1000; }
    }
    if hx > 0x3FD62E42 {
        if hx < 0x3FF0A2B2 {
            if x == 1.0 { return E; }
            hi = x - if xsb == 0 { LN2_HI } else { -LN2_HI };
            lo = if xsb == 0 { LN2_LO } else { -LN2_LO };
            k = 1 - xsb as i32 - xsb as i32;
        } else {
            k = (INVLN2 * x + if xsb == 0 { 0.5 } else { -0.5 }) as i32;
            let t = k as f64;
            hi = x - t * LN2_HI;
            lo = t * LN2_LO;
        }
        x = hi - lo;
    } else if hx < 0x3e300000 {
        if HUGE + x > 1.0 { return 1.0 + x; }
    } else {
        k = 0;
    }
    let t = x * x;
    let twopk = if k >= -1021 { words(0x3ff00000 + (k << 20), 0) } else { words(0x3ff00000 + ((k + 1000) << 20), 0) };
    let c = x - t * (P1 + t * (P2 + t * (P3 + t * (P4 + t * P5))));
    if k == 0 { return 1.0 - ((x * c) / (c - 2.0) - x); }
    let y = 1.0 - ((lo - (x * c) / (2.0 - c)) - hi);
    if k >= -1021 {
        if k == 1024 { return y * 2.0 * TWO1023; }
        y * twopk
    } else {
        y * twopk * TWOM1000
    }
}

/// fdlibm expm1.
pub fn fd_expm1(x0: f64) -> f64 {
    const O_THRESHOLD: f64 = 7.09782712893383973096e+02;
    const TINY: f64 = 1.0e-300;
    const Q1: f64 = -3.33333333333331316428e-02;
    const Q2: f64 = 1.58730158725481460165e-03;
    const Q3: f64 = -7.93650757867487942473e-05;
    const Q4: f64 = 4.00821782732936239552e-06;
    const Q5: f64 = -2.01099218183624371326e-07;
    let mut x = x0;
    let mut hx = hiw(x);
    let xsb = (hx as u32) & 0x80000000;
    hx &= 0x7fffffff;
    let k: i32;
    let mut c = 0.0f64;
    if hx >= 0x4043687A {
        if hx >= 0x40862E42 {
            if hx >= 0x7ff00000 {
                if ((hx & 0xfffff) as u32 | low(x)) != 0 { return x + x; }
                return if xsb == 0 { x } else { -1.0 };
            }
            if x > O_THRESHOLD { return HUGE * HUGE; }
        }
        if xsb != 0 && x + TINY < 0.0 { return TINY - 1.0; }
    }
    if hx > 0x3fd62e42 {
        let (hi, lo);
        if hx < 0x3FF0A2B2 {
            if xsb == 0 { hi = x - LN2_HI; lo = LN2_LO; k = 1; } else { hi = x + LN2_HI; lo = -LN2_LO; k = -1; }
        } else {
            k = (INVLN2 * x + if xsb == 0 { 0.5 } else { -0.5 }) as i32;
            let t = k as f64;
            hi = x - t * LN2_HI;
            lo = t * LN2_LO;
        }
        x = hi - lo;
        c = (hi - x) - lo;
    } else if hx < 0x3c900000 {
        let t = HUGE + x;
        return x - (t - (HUGE + x));
    } else {
        k = 0;
    }
    let hfx = 0.5 * x;
    let hxs = x * hfx;
    let r1 = 1.0 + hxs * (Q1 + hxs * (Q2 + hxs * (Q3 + hxs * (Q4 + hxs * Q5))));
    let mut t = 3.0 - r1 * hfx;
    let mut e = hxs * ((r1 - t) / (6.0 - x * t));
    if k == 0 { return x - (x * e - hxs); }
    let twopk = words(0x3ff00000 + (k << 20), 0);
    e = x * (e - c) - c;
    e -= hxs;
    if k == -1 { return 0.5 * (x - e) - 0.5; }
    if k == 1 {
        return if x < -0.25 { -2.0 * (e - (x + 0.5)) } else { 1.0 + 2.0 * (x - e) };
    }
    if k <= -2 || k > 56 {
        let mut y = 1.0 - (e - x);
        if k == 1024 { y = y * 2.0 * 8.98846567431158e+307; } else { y = y * twopk; }
        return y - 1.0;
    }
    let mut y;
    if k < 20 {
        t = set_hi(1.0, 0x3ff00000 - (0x200000 >> k));
        y = t - (e - x);
        y = y * twopk;
    } else {
        t = set_hi(1.0, (0x3ff - k) << 20);
        y = x - (e + t);
        y += 1.0;
        y = y * twopk;
    }
    y
}

/// fdlibm log.
pub fn fd_log(x0: f64) -> f64 {
    const TWO54: f64 = 1.80143985094819840000e+16;
    const LG1: f64 = 6.666666666666735130e-01;
    const LG2: f64 = 3.999999999940941908e-01;
    const LG3: f64 = 2.857142874366239149e-01;
    const LG4: f64 = 2.222219843214978396e-01;
    const LG5: f64 = 1.818357216161805012e-01;
    const LG6: f64 = 1.531383769920937332e-01;
    const LG7: f64 = 1.479819860511658591e-01;
    let mut x = x0;
    let mut hx = hiw(x);
    let lx = low(x);
    let mut k: i32 = 0;
    if hx < 0x00100000 {
        if ((hx & 0x7fffffff) as u32 | lx) == 0 { return f64::NEG_INFINITY; }
        if hx < 0 { return f64::NAN; }
        k -= 54;
        x *= TWO54;
        hx = hiw(x);
    }
    if hx >= 0x7ff00000 { return x + x; }
    k += (hx >> 20) - 1023;
    hx &= 0x000fffff;
    let i = (hx + 0x95f64) & 0x100000;
    x = set_hi(x, hx | (i ^ 0x3ff00000));
    k += i >> 20;
    let f = x - 1.0;
    if (0x000fffff & (2 + hx)) < 3 {
        if f == 0.0 {
            if k == 0 { return 0.0; }
            let dk = k as f64;
            return dk * LN2_HI + dk * LN2_LO;
        }
        let r = f * f * (0.5 - 0.33333333333333333 * f);
        if k == 0 { return f - r; }
        let dk = k as f64;
        return dk * LN2_HI - ((r - dk * LN2_LO) - f);
    }
    let s = f / (2.0 + f);
    let dk = k as f64;
    let z = s * s;
    let mut i = hx - 0x6147a;
    let w = z * z;
    let j = 0x6b851 - hx;
    let t1 = w * (LG2 + w * (LG4 + w * LG6));
    let t2 = z * (LG1 + w * (LG3 + w * (LG5 + w * LG7)));
    i |= j;
    let r = t2 + t1;
    if i > 0 {
        let hfsq = 0.5 * f * f;
        if k == 0 { f - (hfsq - s * (hfsq + r)) } else { dk * LN2_HI - ((hfsq - (s * (hfsq + r) + dk * LN2_LO)) - f) }
    } else if k == 0 { f - s * (f - r) } else { dk * LN2_HI - ((s * (f - r) - dk * LN2_LO) - f) }
}

/// fdlibm tanh.
pub fn fd_tanh(x: f64) -> f64 {
    const TINY: f64 = 1.0e-300;
    let jx = hiw(x);
    let ix = jx & 0x7fffffff;
    if ix >= 0x7ff00000 { return if jx >= 0 { 1.0 / x + 1.0 } else { 1.0 / x - 1.0 }; }
    let z;
    if ix < 0x40360000 {
        if ix < 0x3e300000 && HUGE + x > 1.0 { return x; }
        if ix >= 0x3ff00000 {
            let t = fd_expm1(2.0 * fabs(x));
            z = 1.0 - 2.0 / (t + 2.0);
        } else {
            let t = fd_expm1(-2.0 * fabs(x));
            z = -t / (t + 2.0);
        }
    } else {
        z = 1.0 - TINY;
    }
    if jx >= 0 { z } else { -z }
}

const SST_BSTAR: f64 = 0.09;
const SST_A1: f64 = 0.31;
const SST_SW2: f64 = 0.856;

/// sst.ts SST_F1.
#[cfg_attr(target_arch = "wasm32", unsafe(export_name = "fsstf1"))]
pub unsafe extern "C" fn fsstf1(ip: *const Ip, fp: *const f64, lo: usize, hi: usize) -> f64 {
    unsafe {
        let (k, om, y, gk, gw, f1) = (pf(ip, 0), pf(ip, 1), pf(ip, 2), pf(ip, 3), pf(ip, 4), pf(ip, 5));
        let (rho, nu) = (*fp, *fp.add(1));
        for c in lo..hi {
            let (kc, oc, ycc) = (*k.add(c), *om.add(c), *y.add(c));
            let dot = *gk.add(3 * c) * *gw.add(3 * c) + *gk.add(3 * c + 1) * *gw.add(3 * c + 1) + *gk.add(3 * c + 2) * *gw.add(3 * c + 2);
            let cd = 2.0 * rho * SST_SW2 / oc * dot;
            let yy = ycc * ycc;
            let a = jsmin(jsmax(sqrt(kc) / (SST_BSTAR * oc * ycc), 500.0 * nu / (yy * oc)), 4.0 * rho * SST_SW2 * kc / (jsmax(cd, 1e-10) * yy));
            let a2 = a * a;
            *f1.add(c) = fd_tanh(a2 * a2);
        }
        0.0
    }
}

/// sst.ts SST_W.
#[cfg_attr(target_arch = "wasm32", unsafe(export_name = "fsstw"))]
pub unsafe extern "C" fn fsstw(ip: *const Ip, fp: *const f64, lo: usize, hi: usize) -> f64 {
    unsafe {
        let (vol, k, om, y, s_, f1a, gk, gw, a_p, b, om_w) = (pf(ip, 0), pf(ip, 1), pf(ip, 2), pf(ip, 3), pf(ip, 4), pf(ip, 5), pf(ip, 6), pf(ip, 7), pf(ip, 8), pf(ip, 9), pf(ip, 10));
        let (rho, nu, alpha) = (*fp, *fp.add(1), *fp.add(2));
        const G1: f64 = 5.0 / 9.0;
        const G2: f64 = 0.44;
        const B1: f64 = 0.075;
        const B2: f64 = 0.0828;
        for c in lo..hi {
            let v = *vol.add(c);
            let f1 = *f1a.add(c);
            let gam = f1 * G1 + (1.0 - f1) * G2;
            let beta = f1 * B1 + (1.0 - f1) * B2;
            let (kc, oc, ycc, sc) = (*k.add(c), *om.add(c), *y.add(c), *s_.add(c));
            let ar = jsmax(2.0 * sqrt(kc) / (SST_BSTAR * oc * ycc), 500.0 * nu / (ycc * ycc * oc));
            let f2 = fd_tanh(ar * ar);
            *b.add(c) += gam * rho * jsmin(sc * sc, 10.0 * SST_BSTAR * oc * jsmax(SST_A1 * oc, sc * f2) / SST_A1) * v;
            *a_p.add(c) += beta * rho * oc * v;
            let dot = *gk.add(3 * c) * *gw.add(3 * c) + *gk.add(3 * c + 1) * *gw.add(3 * c + 1) + *gk.add(3 * c + 2) * *gw.add(3 * c + 2);
            let cd = 2.0 * rho * SST_SW2 / oc * dot;
            let x = (1.0 - f1) * cd * v;
            if x > 0.0 { *b.add(c) += x; } else { *a_p.add(c) -= x / oc; }
            *b.add(c) += (1.0 - alpha) / alpha * *a_p.add(c) * oc;
            let w = *om_w.add(c);
            if w != 0.0 && w == w { *om.add(c) = w; }
        }
        0.0
    }
}

/// sst.ts SST_MUT.
#[cfg_attr(target_arch = "wasm32", unsafe(export_name = "fsstmut"))]
pub unsafe extern "C" fn fsstmut(ip: *const Ip, fp: *const f64, lo: usize, hi: usize) -> f64 {
    unsafe {
        let (k, om, y, s_, mut_) = (pf(ip, 0), pf(ip, 1), pf(ip, 2), pf(ip, 3), pf(ip, 4));
        let (rho, nu, mu) = (*fp, *fp.add(1), *fp.add(2));
        for c in lo..hi {
            let (kc, oc, ycc, sc) = (*k.add(c), *om.add(c), *y.add(c), *s_.add(c));
            let ar = jsmax(2.0 * sqrt(kc) / (SST_BSTAR * oc * ycc), 500.0 * nu / (ycc * ycc * oc));
            let f2 = fd_tanh(ar * ar);
            *mut_.add(c) = jsmin(rho * SST_A1 * kc / jsmax(SST_A1 * oc, sc * f2), 1e5 * mu);
        }
        0.0
    }
}
