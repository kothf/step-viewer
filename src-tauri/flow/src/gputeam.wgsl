// Card twins of the flow solver's team ops (native/sim-kernel/src/flowops.rs), f32, for the replay probe
// (gpureplay.rs). Record: slot 0 = items, 1 + k = argument k (array place in its arena, or a whole number),
// 48 + k = real k as f32 bits. F = the f64 arrays as f32, I = i32 and u8 arrays as i32, P = sum parts.
struct Prm { q: array<vec4<u32>, 16> }
@group(0) @binding(0) var<storage, read_write> F: array<f32>;
@group(0) @binding(1) var<storage, read> I: array<i32>;
@group(0) @binding(2) var<storage, read_write> P: array<f32>;
@group(0) @binding(3) var<uniform> pr: Prm;

fn u(j: u32) -> u32 { return pr.q[j / 4u][j % 4u]; }
fn nn() -> u32 { return u(0u); }
fn ar(k: u32) -> u32 { return u(1u + k); }
fn re(k: u32) -> f32 { return bitcast<f32>(u(48u + k)); }
fn rf(k: u32, i: u32) -> f32 { return F[ar(k) + i]; }
fn ri(k: u32, i: u32) -> i32 { return I[ar(k) + i]; }
fn ru(k: u32, i: u32) -> u32 { return u32(I[ar(k) + i]); }
fn wf(k: u32, i: u32, v: f32) { F[ar(k) + i] = v; }
fn pos(x: f32) -> f32 { return max(x, 0.0); }
fn th(x: f32) -> f32 { return tanh(clamp(x, -20.0, 20.0)); }
fn tang(gk: u32, c: u32, rk: u32, f: u32, a: u32) -> f32 {
    var s = 0.0;
    for (var q = 0u; q < 3u; q++) { if (q != a) { s += rf(gk, 3u * c + q) * rf(rk, 3u * f + q); } }
    return s;
}

const WG = 256u;

@compute @workgroup_size(256) fn fgradcell(@builtin(global_invocation_id) id: vec3<u32>, @builtin(num_workgroups) nw: vec3<u32>) {
    let n = nn(); let st = nw.x * WG;
    for (var c = id.x; c < n; c += st) {
        var a = vec3<f32>(0.0);
        let pc = rf(7u, c);
        for (var q = ru(0u, c); q < ru(0u, c + 1u); q++) {
            let g = ri(1u, q);
            var f = u32(g); if (g < 0) { f = u32(~g); }
            let w = rf(6u, f);
            let v = w * rf(7u, ru(2u, f)) + (1.0 - w) * rf(7u, ru(3u, f));
            var d = rf(5u, f) * (v - pc); if (g < 0) { d = -d; }
            let ax = min(ru(4u, f), 2u);
            a[ax] += d;
        }
        let v = rf(8u, c);
        for (var i = 0u; i < 3u; i++) { wf(10u, 3u * c + i, a[i]); wf(9u, 3u * c + i, v); }
    }
}

@compute @workgroup_size(256) fn fgradset(@builtin(global_invocation_id) id: vec3<u32>, @builtin(num_workgroups) nw: vec3<u32>) {
    let n = nn(); let st = nw.x * WG;
    for (var c = id.x; c < n; c += st) {
        let t = 1e-9 * rf(2u, c);
        for (var a = 0u; a < 3u; a++) {
            let d = rf(0u, 3u * c + a);
            var o = 0.0; if (d > t) { o = rf(1u, 3u * c + a) / d; }
            wf(3u, 3u * c + a, o);
        }
    }
}

@compute @workgroup_size(256) fn fmomface(@builtin(global_invocation_id) id: vec3<u32>, @builtin(num_workgroups) nw: vec3<u32>) {
    let n = nn(); let st = nw.x * WG;
    let limit = ar(26u) != 0u; let sst = ar(27u) != 0u; let blend = re(0u); let mu = re(1u);
    for (var f = id.x; f < n; f += st) {
        let o = ru(0u, f); let nb = ru(1u, f); let a = min(ru(2u, f), 2u); let fl = rf(11u, f);
        let d_ = rf(12u, f) * rf(3u, f) / rf(4u, f);
        wf(13u, ru(9u, f), d_ + pos(-fl));
        wf(13u, ru(10u, f), d_ + pos(fl));
        var up = o; var dn = nb; var r = 6u;
        if (fl < 0.0) { up = nb; dn = o; r = 7u; }
        let mt = (rf(12u, f) - mu) * rf(3u, f); let w = rf(5u, f); let sk = ri(8u, f) != 0;
        for (var q = 0u; q < 3u; q++) {
            var e = 0.0;
            if (blend != 0.0) {
                var d = rf(17u + q, 3u * up) * rf(r, 3u * f) + rf(17u + q, 3u * up + 1u) * rf(r, 3u * f + 1u) + rf(17u + q, 3u * up + 2u) * rf(r, 3u * f + 2u);
                if (limit) {
                    let dv = rf(14u + q, dn) - rf(14u + q, up);
                    if (d * dv <= 0.0) { d = 0.0; } else if (abs(d) > abs(dv)) { d = dv; }
                }
                e = -(blend * fl * d);
            }
            if (sst) { e += mt * (w * rf(23u + a, 3u * o + q) + (1.0 - w) * rf(23u + a, 3u * nb + q)); }
            if (sk) { e += d_ * (tang(17u + q, nb, 7u, f, a) - tang(17u + q, o, 6u, f, a)); }
            wf(20u + q, f, e);
        }
    }
}

@compute @workgroup_size(256) fn fmomcell(@builtin(global_invocation_id) id: vec3<u32>, @builtin(num_workgroups) nw: vec3<u32>) {
    let n = nn(); let st = nw.x * WG;
    for (var c = id.x; c < n; c += st) {
        var d = 0.0; var s = vec3<f32>(0.0);
        for (var q = ru(0u, c); q < ru(0u, c + 1u); q++) {
            let g = ri(1u, q);
            if (g >= 0) { let f = u32(g); d += rf(4u, ru(3u, f)); s += vec3<f32>(rf(5u, f), rf(6u, f), rf(7u, f)); }
            else { let f = u32(~g); d += rf(4u, ru(2u, f)); s -= vec3<f32>(rf(5u, f), rf(6u, f), rf(7u, f)); }
        }
        wf(8u, c, d); wf(9u, c, s.x); wf(10u, c, s.y); wf(11u, c, s.z);
    }
}

@compute @workgroup_size(256) fn fmomsrc(@builtin(global_invocation_id) id: vec3<u32>, @builtin(num_workgroups) nw: vec3<u32>) {
    let n = nn(); let st = nw.x * WG; let q = ar(8u); let al = re(0u);
    var r = 0.0;
    for (var c = id.x; c < n; c += st) {
        let b = rf(7u, c) - rf(4u, c) * rf(5u, 3u * c + q) + (1.0 - al) / al * rf(3u, c) * rf(6u, c);
        wf(7u, c, b);
        var s = b - rf(3u, c) / al * rf(6u, c);
        for (var k = ru(0u, c); k < ru(0u, c + 1u); k++) { s += rf(2u, k) * rf(6u, ru(1u, k)); }
        r += abs(s);
    }
    P[id.x] = r;
}

@compute @workgroup_size(256) fn fmomgs(@builtin(global_invocation_id) id: vec3<u32>, @builtin(num_workgroups) nw: vec3<u32>) {
    let n = nn(); let st = nw.x * WG; let base = ar(7u); let al = re(0u);
    for (var t = id.x; t < n; t += st) {
        let c = ru(6u, base + t);
        var s = rf(5u, c);
        for (var k = ru(0u, c); k < ru(0u, c + 1u); k++) { s += rf(2u, k) * rf(4u, ru(1u, k)); }
        wf(4u, c, s * al / rf(3u, c));
    }
}

@compute @workgroup_size(256) fn fdp(@builtin(global_invocation_id) id: vec3<u32>, @builtin(num_workgroups) nw: vec3<u32>) {
    let n = nn(); let st = nw.x * WG; let al = re(0u);
    for (var c = id.x; c < n; c += st) {
        var s = rf(2u, c) / al;
        for (var k = ru(0u, c); k < ru(0u, c + 1u); k++) { s -= rf(1u, k); }
        wf(4u, c, rf(3u, c) / s);
    }
}

@compute @workgroup_size(256) fn frcface(@builtin(global_invocation_id) id: vec3<u32>, @builtin(num_workgroups) nw: vec3<u32>) {
    let n = nn(); let st = nw.x * WG; let rho = re(0u);
    for (var f = id.x; f < n; f += st) {
        let o = ru(0u, f); let nb = ru(1u, f); let a = min(ru(2u, f), 2u); let w = rf(5u, f);
        let do_ = rf(11u, o); let dn_ = rf(11u, nb);
        let df = w * do_ + (1.0 - w) * dn_;
        var dp = rf(12u, nb) - rf(12u, o);
        var um = w * (rf(14u + a, o) + do_ * rf(13u, 3u * o + a)) + (1.0 - w) * (rf(14u + a, nb) + dn_ * rf(13u, 3u * nb + a));
        if (ri(8u, f) != 0) {
            dp += tang(13u, nb, 7u, f, a) - tang(13u, o, 6u, f, a);
            um += w * tang(17u + a, o, 6u, f, a) + (1.0 - w) * tang(17u + a, nb, 7u, f, a);
        }
        wf(20u, f, rho * rf(3u, f) * (um - df * dp / rf(4u, f)));
        let k = rho * rf(3u, f) * df / rf(4u, f);
        wf(21u, f, k); wf(22u, ru(9u, f), -k); wf(22u, ru(10u, f), -k);
    }
}

@compute @workgroup_size(256) fn fpcell(@builtin(global_invocation_id) id: vec3<u32>, @builtin(num_workgroups) nw: vec3<u32>) {
    let n = nn(); let st = nw.x * WG;
    for (var c = id.x; c < n; c += st) {
        var d = 0.0; var b = 0.0;
        for (var q = ru(0u, c); q < ru(0u, c + 1u); q++) {
            let g = ri(1u, q);
            if (g >= 0) { d += rf(2u, u32(g)); b -= rf(3u, u32(g)); } else { d += rf(2u, u32(~g)); b += rf(3u, u32(~g)); }
        }
        wf(4u, c, d); wf(5u, c, b);
    }
}

@compute @workgroup_size(256) fn fabssum(@builtin(global_invocation_id) id: vec3<u32>, @builtin(num_workgroups) nw: vec3<u32>) {
    let n = nn(); let st = nw.x * WG;
    var s = 0.0;
    for (var i = id.x; i < n; i += st) { s += abs(rf(0u, i)); }
    P[id.x] = s;
}

@compute @workgroup_size(256) fn ffluxfix(@builtin(global_invocation_id) id: vec3<u32>, @builtin(num_workgroups) nw: vec3<u32>) {
    let n = nn(); let st = nw.x * WG;
    for (var f = id.x; f < n; f += st) { wf(4u, f, rf(4u, f) + rf(2u, f) * (rf(3u, ru(0u, f)) - rf(3u, ru(1u, f)))); }
}

@compute @workgroup_size(256) fn fcorrect(@builtin(global_invocation_id) id: vec3<u32>, @builtin(num_workgroups) nw: vec3<u32>) {
    let n = nn(); let st = nw.x * WG;
    for (var c = id.x; c < n; c += st) {
        wf(0u, c, rf(0u, c) + rf(1u, c));
        let d = rf(2u, c);
        for (var i = 0u; i < 3u; i++) { wf(4u + i, c, rf(4u + i, c) - d * rf(3u, 3u * c + i)); }
    }
}

@compute @workgroup_size(256) fn fsststrain(@builtin(global_invocation_id) id: vec3<u32>, @builtin(num_workgroups) nw: vec3<u32>) {
    let n = nn(); let st = nw.x * WG;
    for (var c = id.x; c < n; c += st) {
        var s = 0.0;
        for (var i = 0u; i < 3u; i++) { for (var j = 0u; j < 3u; j++) { let e = rf(i, 3u * c + j) + rf(j, 3u * c + i); s += e * e; } }
        wf(3u, c, sqrt(s / 2.0)); wf(4u, c, -1.0);
    }
}

@compute @workgroup_size(256) fn fsstface(@builtin(global_invocation_id) id: vec3<u32>, @builtin(num_workgroups) nw: vec3<u32>) {
    let n = nn(); let st = nw.x * WG; let mu = re(0u); let s1 = re(1u); let s2 = re(2u);
    for (var f = id.x; f < n; f += st) {
        let o = ru(0u, f); let nb = ru(1u, f); let w = rf(5u, f); let fl = rf(11u, f);
        let so = rf(12u, o) * s1 + (1.0 - rf(12u, o)) * s2;
        let sn = rf(12u, nb) * s1 + (1.0 - rf(12u, nb)) * s2;
        let d = (mu + w * so * rf(13u, o) + (1.0 - w) * sn * rf(13u, nb)) * rf(3u, f) / rf(4u, f);
        wf(15u, ru(9u, f), d + pos(-fl));
        wf(15u, ru(10u, f), d + pos(fl));
        var e = 0.0;
        if (ri(8u, f) != 0) { let a = min(ru(2u, f), 2u); e = d * (tang(14u, nb, 7u, f, a) - tang(14u, o, 6u, f, a)); }
        wf(16u, f, e);
    }
}

@compute @workgroup_size(256) fn fgather1(@builtin(global_invocation_id) id: vec3<u32>, @builtin(num_workgroups) nw: vec3<u32>) {
    let n = nn(); let st = nw.x * WG;
    for (var c = id.x; c < n; c += st) {
        var d = 0.0; var s = 0.0;
        for (var q = ru(0u, c); q < ru(0u, c + 1u); q++) {
            let g = ri(1u, q);
            if (g >= 0) { let f = u32(g); d += rf(4u, ru(3u, f)); s += rf(5u, f); }
            else { let f = u32(~g); d += rf(4u, ru(2u, f)); s -= rf(5u, f); }
        }
        wf(6u, c, d); wf(7u, c, s);
    }
}

@compute @workgroup_size(256) fn fsstk(@builtin(global_invocation_id) id: vec3<u32>, @builtin(num_workgroups) nw: vec3<u32>) {
    let n = nn(); let st = nw.x * WG; let mu = re(0u); let rho = re(1u); let alpha = re(2u);
    for (var c = id.x; c < n; c += st) {
        let v = rf(0u, c);
        var ap = rf(8u, c); var b = rf(9u, c);
        if (rf(1u, c) != 0.0) { ap += mu * rf(1u, c) / rf(2u, c); }
        var pk = rf(3u, c);
        if (pk < 0.0) { pk = min(rf(4u, c) * rf(5u, c) * rf(5u, c), 10.0 * 0.09 * rho * rf(6u, c) * rf(7u, c)); }
        b += pk * v;
        ap += 0.09 * rho * rf(7u, c) * v;
        b += (1.0 - alpha) / alpha * ap * rf(6u, c);
        wf(8u, c, ap); wf(9u, c, b);
    }
}

@compute @workgroup_size(256) fn fsstgs(@builtin(global_invocation_id) id: vec3<u32>, @builtin(num_workgroups) nw: vec3<u32>) {
    let n = nn(); let st = nw.x * WG; let base = ar(8u); let eq = ar(9u) != 0u; let al = re(0u); let fl = re(1u);
    for (var t = id.x; t < n; t += st) {
        let c = ru(6u, base + t);
        if (eq && rf(7u, c) != 0.0) { continue; }
        var s = rf(5u, c);
        for (var q = ru(0u, c); q < ru(0u, c + 1u); q++) { s += rf(2u, q) * rf(4u, ru(1u, q)); }
        wf(4u, c, max(s * al / rf(3u, c), fl));
    }
}

@compute @workgroup_size(256) fn fmuf(@builtin(global_invocation_id) id: vec3<u32>, @builtin(num_workgroups) nw: vec3<u32>) {
    let n = nn(); let st = nw.x * WG; let mu = re(0u);
    for (var f = id.x; f < n; f += st) {
        let w = rf(2u, f);
        wf(4u, f, mu + w * rf(3u, ru(0u, f)) + (1.0 - w) * rf(3u, ru(1u, f)));
    }
}

@compute @workgroup_size(256) fn fsstf1(@builtin(global_invocation_id) id: vec3<u32>, @builtin(num_workgroups) nw: vec3<u32>) {
    let n = nn(); let st = nw.x * WG; let rho = re(0u); let nu = re(1u);
    for (var c = id.x; c < n; c += st) {
        let kc = rf(0u, c); let oc = rf(1u, c); let y = rf(2u, c);
        let dot = rf(3u, 3u * c) * rf(4u, 3u * c) + rf(3u, 3u * c + 1u) * rf(4u, 3u * c + 1u) + rf(3u, 3u * c + 2u) * rf(4u, 3u * c + 2u);
        let cd = 2.0 * rho * 0.856 / oc * dot;
        let yy = y * y;
        let a = min(max(sqrt(kc) / (0.09 * oc * y), 500.0 * nu / (yy * oc)), 4.0 * rho * 0.856 * kc / (max(cd, 1e-10) * yy));
        let a2 = a * a;
        wf(5u, c, th(a2 * a2));
    }
}

@compute @workgroup_size(256) fn fsstw(@builtin(global_invocation_id) id: vec3<u32>, @builtin(num_workgroups) nw: vec3<u32>) {
    let n = nn(); let st = nw.x * WG; let rho = re(0u); let nu = re(1u); let alpha = re(2u);
    for (var c = id.x; c < n; c += st) {
        let v = rf(0u, c); let f1 = rf(5u, c);
        let gam = f1 * (5.0 / 9.0) + (1.0 - f1) * 0.44;
        let beta = f1 * 0.075 + (1.0 - f1) * 0.0828;
        let kc = rf(1u, c); let oc = rf(2u, c); let y = rf(3u, c); let sc = rf(4u, c);
        let ar_ = max(2.0 * sqrt(kc) / (0.09 * oc * y), 500.0 * nu / (y * y * oc));
        let f2 = th(ar_ * ar_);
        var b = rf(9u, c); var ap = rf(8u, c);
        b += gam * rho * min(sc * sc, 10.0 * 0.09 * oc * max(0.31 * oc, sc * f2) / 0.31) * v;
        ap += beta * rho * oc * v;
        let dot = rf(6u, 3u * c) * rf(7u, 3u * c) + rf(6u, 3u * c + 1u) * rf(7u, 3u * c + 1u) + rf(6u, 3u * c + 2u) * rf(7u, 3u * c + 2u);
        let cd = 2.0 * rho * 0.856 / oc * dot;
        let x = (1.0 - f1) * cd * v;
        if (x > 0.0) { b += x; } else { ap -= x / oc; }
        b += (1.0 - alpha) / alpha * ap * oc;
        wf(8u, c, ap); wf(9u, c, b);
        let w = rf(10u, c);
        if (w != 0.0 && w == w) { wf(2u, c, w); }
    }
}

@compute @workgroup_size(256) fn fsstmut(@builtin(global_invocation_id) id: vec3<u32>, @builtin(num_workgroups) nw: vec3<u32>) {
    let n = nn(); let st = nw.x * WG; let rho = re(0u); let nu = re(1u); let mu = re(2u);
    for (var c = id.x; c < n; c += st) {
        let kc = rf(0u, c); let oc = rf(1u, c); let y = rf(2u, c); let sc = rf(3u, c);
        let ar_ = max(2.0 * sqrt(kc) / (0.09 * oc * y), 500.0 * nu / (y * y * oc));
        let f2 = th(ar_ * ar_);
        wf(4u, c, min(rho * 0.31 * kc / max(0.31 * oc, sc * f2), 1e5 * mu));
    }
}

// Boundary ops (solve.rs `mod native`): u8 arrays arrive widened 0..255, so i8 signs are read through `sg`.
fn sg(k: u32, i: u32) -> f32 { var s = ri(k, i); if (s > 127) { s -= 256; } return f32(s); }
fn isnan(x: f32) -> bool { return (bitcast<u32>(x) & 0x7fffffffu) > 0x7f800000u; }

@compute @workgroup_size(256) fn fgradbnd(@builtin(global_invocation_id) id: vec3<u32>, @builtin(num_workgroups) nw: vec3<u32>) {
    let n = nn(); let st = nw.x * WG;
    for (var c = id.x; c < n; c += st) {
        let pc = rf(9u, c);
        for (var q = ru(0u, c); q < ru(0u, c + 1u); q++) {
            let bb = ru(1u, q);
            let ax = ru(2u, bb);
            var fx = 0.0; var fixd = false;
            if (u(15u) == 1u) { fx = rf(8u, bb); fixd = !isnan(fx); }
            if (ax == 3u) {
                if (fixd) { for (var k = 0u; k < 3u; k++) { F[ar(13u) + 3u * c + k] += rf(3u, 3u * bb + k) * rf(4u, bb) * (fx - pc); } }
            } else if (fixd) { F[ar(13u) + 3u * c + ax] += sg(5u, bb) * rf(4u, bb) * (fx - pc); }
            else if (rf(7u, c) == 1.0) { F[ar(12u) + 3u * c + ax] -= rf(4u, bb) * rf(6u, bb); }
        }
        if (u(16u) == 1u) {
            let A = rf(10u, c);
            if (A != 0.0) {
                let d = A * (re(0u) - pc);
                for (var k = 0u; k < 3u; k++) { F[ar(13u) + 3u * c + k] += d * rf(11u, 3u * c + k); }
            }
        }
    }
}

@compute @workgroup_size(256) fn fmombnd(@builtin(global_invocation_id) id: vec3<u32>, @builtin(num_workgroups) nw: vec3<u32>) {
    let n = nn(); let st = nw.x * WG;
    let rho = re(0u); let mu = re(1u);
    let probe = u(31u) == 1u; let hasVw = u(32u) == 1u;
    for (var c = id.x; c < n; c += st) {
        var aP = rf(26u, c);
        var B = vec3<f32>(rf(27u, c), rf(28u, c), rf(29u, c));
        let U = vec3<f32>(rf(20u, c), rf(21u, c), rf(22u, c));
        for (var q0 = ru(0u, c); q0 < ru(0u, c + 1u); q0++) {
            let i = ru(1u, q0);
            let k = ri(2u, i);
            let Fl = rf(3u, i);
            if (k == 0) { continue; }
            if (k == 3) {
                if (Fl > 0.0) { aP += Fl; }
                else if (Fl < 0.0) { let v = Fl / (rho * rf(4u, i)); for (var q = 0u; q < 3u; q++) { B[q] -= Fl * v * rf(5u, 3u * i + q); } }
                continue;
            }
            let ax = ru(6u, i);
            let h = 2.0 * rf(7u, i);
            let D = rf(8u, i) * rf(4u, i) / rf(7u, i);
            aP += D;
            for (var q = 0u; q < 3u; q++) {
                let v = rf(9u, 3u * i + q);
                B[q] += D * v;
                if (ri(10u, i) != 0 && rf(8u, i) <= 1.02 * mu) { B[q] += mu * rf(4u, i) * 2.0 * (2.0 * (v - U[q]) - h * sg(11u, i) * rf(23u + q, 3u * c + ax)) / (3.0 * h); }
                if (Fl < 0.0) { B[q] -= Fl * v; }
            }
            if (Fl > 0.0) { aP += Fl; }
        }
        if (rf(12u, c) != 0.0) {
            var pcell = -1;
            if (probe && ri(14u, c) == 0) { pcell = ri(13u, c); }
            if (pcell < 0) {
                let D = rf(15u, c) * rf(12u, c) / rf(16u, c);
                aP += D;
                if (hasVw) { for (var q = 0u; q < 3u; q++) { B[q] += D * rf(19u, 3u * c + q); } }
            } else {
                let pc = u32(pcell);
                let D = rf(15u, c) * rf(12u, c) / rf(17u, c);
                aP += D;
                for (var q = 0u; q < 3u; q++) {
                    let v = rf(20u + q, pc) + rf(23u + q, 3u * pc) * rf(18u, 3u * c) + rf(23u + q, 3u * pc + 1u) * rf(18u, 3u * c + 1u) + rf(23u + q, 3u * pc + 2u) * rf(18u, 3u * c + 2u);
                    var extra = 0.0; if (hasVw) { extra = D * rf(19u, 3u * c + q); }
                    B[q] += D * U[q] - D * v + extra;
                }
            }
        }
        wf(26u, c, aP); wf(27u, c, B[0]); wf(28u, c, B[1]); wf(29u, c, B[2]);
    }
}

@compute @workgroup_size(256) fn fbflux(@builtin(global_invocation_id) id: vec3<u32>, @builtin(num_workgroups) nw: vec3<u32>) {
    let n = nn(); let st = nw.x * WG; let rho = re(0u);
    for (var i = id.x; i < n; i += st) {
        if (ri(0u, i) != 3) { continue; }
        let c = ru(1u, i);
        let nv = vec3<f32>(rf(3u, 3u * i), rf(3u, 3u * i + 1u), rf(3u, 3u * i + 2u));
        let Uc = vec3<f32>(rf(9u, c), rf(10u, c), rf(11u, c));
        let g = vec3<f32>(rf(8u, 3u * c), rf(8u, 3u * c + 1u), rf(8u, 3u * c + 2u));
        wf(12u, i, rho * rf(2u, i) * (dot(nv, Uc) - rf(6u, c) * ((rf(5u, i) - rf(7u, c)) / rf(4u, i) - dot(nv, g))));
    }
}

@compute @workgroup_size(256) fn fpbnd(@builtin(global_invocation_id) id: vec3<u32>, @builtin(num_workgroups) nw: vec3<u32>) {
    let n = nn(); let st = nw.x * WG; let rho = re(0u);
    for (var c = id.x; c < n; c += st) {
        var pB = rf(7u, c); var pD = rf(8u, c);
        for (var q0 = ru(0u, c); q0 < ru(0u, c + 1u); q0++) {
            let i = ru(1u, q0);
            pB -= rf(3u, i);
            if (ri(2u, i) == 3) { pD += rho * rf(4u, i) * rf(6u, c) / rf(5u, i); }
        }
        wf(7u, c, pB); wf(8u, c, pD);
    }
}

@compute @workgroup_size(256) fn fbflux2(@builtin(global_invocation_id) id: vec3<u32>, @builtin(num_workgroups) nw: vec3<u32>) {
    let n = nn(); let st = nw.x * WG; let rho = re(0u);
    for (var i = id.x; i < n; i += st) {
        if (ri(0u, i) != 3) { continue; }
        let c = ru(1u, i);
        F[ar(6u) + i] += rho * rf(2u, i) * rf(4u, c) / rf(3u, i) * rf(5u, c);
    }
}

@compute @workgroup_size(256) fn fsstbnd(@builtin(global_invocation_id) id: vec3<u32>, @builtin(num_workgroups) nw: vec3<u32>) {
    let n = nn(); let st = nw.x * WG;
    let mu = re(0u); let s1 = re(1u); let s2 = re(2u); let inlet = re(3u); let eq = u(11u);
    for (var c = id.x; c < n; c += st) {
        var aP = rf(8u, c); var b = rf(9u, c);
        for (var q0 = ru(0u, c); q0 < ru(0u, c + 1u); q0++) {
            let i = ru(1u, q0);
            let kd = ri(2u, i);
            let Fl = rf(3u, i);
            if (kd == 3) { aP += max(Fl, 0.0); b += max(-Fl, 0.0) * inlet; }
            else if (kd == 2) {
                let f1 = rf(6u, c);
                let D = (mu + (f1 * s1 + (1.0 - f1) * s2) * rf(7u, c)) * rf(4u, i) / rf(5u, i);
                aP += D + max(Fl, 0.0); b += (D + max(-Fl, 0.0)) * inlet;
            } else if (kd == 1 && eq == 0u) { aP += mu * rf(4u, i) / rf(5u, i); }
        }
        wf(8u, c, aP); wf(9u, c, b);
    }
}

@compute @workgroup_size(256) fn fsstmub(@builtin(global_invocation_id) id: vec3<u32>, @builtin(num_workgroups) nw: vec3<u32>) {
    let n = nn(); let st = nw.x * WG; let mu = re(0u);
    for (var i = id.x; i < n; i += st) { if (ri(0u, i) == 2) { wf(3u, i, mu + rf(2u, ru(1u, i))); } }
}

@compute @workgroup_size(256) fn fmomsmall(@builtin(global_invocation_id) id: vec3<u32>, @builtin(num_workgroups) nw: vec3<u32>) {
    let n = nn(); let st = nw.x * WG;
    for (var j = id.x; j < n; j += st) {
        let c = ru(0u, j); let T = rf(1u, j);
        F[ar(2u) + c] += T;
        for (var q = 0u; q < 3u; q++) { F[ar(6u + q) + c] += T * rf(3u + q, c); }
    }
}

// Some elements of an array to and from the scratch room: 0 = the array, 1 = the indices, 2 = the scratch.
@compute @workgroup_size(256) fn xgather(@builtin(global_invocation_id) id: vec3<u32>, @builtin(num_workgroups) nw: vec3<u32>) {
    let n = nn(); let st = nw.x * WG;
    for (var k = id.x; k < n; k += st) { F[ar(2u) + k] = F[ar(0u) + ru(1u, k)]; }
}
@compute @workgroup_size(256) fn xscatter(@builtin(global_invocation_id) id: vec3<u32>, @builtin(num_workgroups) nw: vec3<u32>) {
    let n = nn(); let st = nw.x * WG;
    for (var k = id.x; k < n; k += st) { F[ar(0u) + ru(1u, k)] = F[ar(2u) + k]; }
}
