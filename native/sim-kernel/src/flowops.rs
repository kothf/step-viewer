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
