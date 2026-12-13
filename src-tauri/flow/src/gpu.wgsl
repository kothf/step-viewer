// The pressure solve's kernels on a graphics card, f32 (src/gpu.rs, plan in src/gpuplan.rs). Every array lives in
// one of two pools (F reals, I whole numbers) and a kernel finds its arrays by the offsets in its parameter record.
// Sums: each workgroup writes its part to P, `reduce` adds the parts into a slot of S (gpuplan.rs `S_*`).

struct Prm { q: array<vec4<u32>, 4> }
@group(0) @binding(0) var<storage, read_write> F: array<f32>;
@group(0) @binding(1) var<storage, read> I: array<i32>;
@group(0) @binding(2) var<storage, read_write> S: array<f32>;
@group(0) @binding(3) var<storage, read_write> P: array<f32>;
@group(0) @binding(4) var<uniform> pr: Prm;

fn nn() -> u32 { return pr.q[0].x; }
fn o(k: u32) -> u32 { let j = k + 1u; return pr.q[j / 4u][j % 4u]; }
fn ra() -> f32 { return bitcast<f32>(pr.q[3].y); }
fn rc() -> f32 { return bitcast<f32>(pr.q[3].z); }
fn rw() -> f32 { return bitcast<f32>(pr.q[3].w); }

const WG: u32 = 256u;

@compute @workgroup_size(256)
fn zero(@builtin(global_invocation_id) g: vec3<u32>, @builtin(num_workgroups) nw: vec3<u32>) {
  let n = nn(); let x = o(0u);
  for (var i = g.x; i < n; i += nw.x * WG) { F[x + i] = 0.0; }
}

// d = a d + c D⁻¹(b − A x), xo = x + d (flowops.rs fpoly)
@compute @workgroup_size(256)
fn poly(@builtin(global_invocation_id) g: vec3<u32>, @builtin(num_workgroups) nw: vec3<u32>) {
  let n = nn(); let rp = o(0u); let col = o(1u); let val = o(2u); let dia = o(3u);
  let x = o(4u); let b = o(5u); let d = o(6u); let xo = o(7u); let a = ra(); let c = rc();
  for (var i = g.x; i < n; i += nw.x * WG) {
    let gd = F[dia + i];
    if (gd == 0.0) { F[d + i] = 0.0; F[xo + i] = F[x + i]; continue; }
    var s = F[b + i] - gd * F[x + i];
    for (var k = u32(I[rp + i]); k < u32(I[rp + i + 1u]); k++) { s -= F[val + k] * F[x + u32(I[col + k])]; }
    let di = a * F[d + i] + c * (s / gd);
    F[d + i] = di; F[xo + i] = F[x + i] + di;
  }
}

// r = b − A x
@compute @workgroup_size(256)
fn res(@builtin(global_invocation_id) g: vec3<u32>, @builtin(num_workgroups) nw: vec3<u32>) {
  let n = nn(); let rp = o(0u); let col = o(1u); let val = o(2u); let dia = o(3u);
  let x = o(4u); let b = o(5u); let r = o(6u);
  for (var i = g.x; i < n; i += nw.x * WG) {
    var s = F[b + i] - F[dia + i] * F[x + i];
    for (var k = u32(I[rp + i]); k < u32(I[rp + i + 1u]); k++) { s -= F[val + k] * F[x + u32(I[col + k])]; }
    F[r + i] = s;
  }
}

// cb[J] = Σ r over the block's rows
@compute @workgroup_size(256)
fn restr(@builtin(global_invocation_id) g: vec3<u32>, @builtin(num_workgroups) nw: vec3<u32>) {
  let n = nn(); let kp = o(0u); let kids = o(1u); let r = o(2u); let cb = o(3u);
  for (var j = g.x; j < n; j += nw.x * WG) {
    var s = 0.0;
    for (var k = u32(I[kp + j]); k < u32(I[kp + j + 1u]); k++) { s += F[r + u32(I[kids + k])]; }
    F[cb + j] = s;
  }
}

// x += w cx[agg]
@compute @workgroup_size(256)
fn prolong(@builtin(global_invocation_id) g: vec3<u32>, @builtin(num_workgroups) nw: vec3<u32>) {
  let n = nn(); let agg = o(0u); let x = o(1u); let cx = o(2u); let w = rw();
  for (var i = g.x; i < n; i += nw.x * WG) {
    let a = I[agg + i];
    if (a >= 0) { F[x + i] += w * F[cx + u32(a)]; }
  }
}

// the coarsest level: x[act] = M⁻¹ b[act] (M⁻¹ made on the processor in f64)
@compute @workgroup_size(256)
fn dense(@builtin(global_invocation_id) g: vec3<u32>, @builtin(num_workgroups) nw: vec3<u32>) {
  let m = nn(); let act = o(0u); let mi = o(1u); let b = o(2u); let x = o(3u);
  for (var i = g.x; i < m; i += nw.x * WG) {
    var s = 0.0;
    for (var j = 0u; j < m; j++) { s += F[mi + i * m + j] * F[b + u32(I[act + j])]; }
    F[x + u32(I[act + i])] = s;
  }
}

var<workgroup> sh: array<f32, 256>;

fn part(li: u32, wid: u32, v: f32) {
  sh[li] = v; workgroupBarrier();
  for (var w = 128u; w > 0u; w >>= 1u) { if (li < w) { sh[li] += sh[li + w]; } workgroupBarrier(); }
  if (li == 0u) { P[wid] = sh[0]; }
}

// r = b; part of b·b
@compute @workgroup_size(256)
fn cgstart(@builtin(local_invocation_index) li: u32, @builtin(workgroup_id) wg: vec3<u32>, @builtin(num_workgroups) nw: vec3<u32>) {
  let n = nn(); let b = o(0u); let r = o(1u); var s = 0.0;
  for (var base = wg.x * 1024u; base < n; base += nw.x * 1024u) {
    for (var k = 0u; k < 4u; k++) { let i = base + k * WG + li; if (i < n) { let v = F[b + i]; F[r + i] = v; s += v * v; } }
  }
  part(li, wg.x, s);
}

// d = z; part of r·z
@compute @workgroup_size(256)
fn cgfirst(@builtin(local_invocation_index) li: u32, @builtin(workgroup_id) wg: vec3<u32>, @builtin(num_workgroups) nw: vec3<u32>) {
  let n = nn(); let z = o(0u); let d = o(1u); let r = o(2u); var s = 0.0;
  for (var base = wg.x * 1024u; base < n; base += nw.x * 1024u) {
    for (var k = 0u; k < 4u; k++) { let i = base + k * WG + li; if (i < n) { let v = F[z + i]; F[d + i] = v; s += F[r + i] * v; } }
  }
  part(li, wg.x, s);
}

// q = A d; part of d·q
@compute @workgroup_size(256)
fn mul(@builtin(local_invocation_index) li: u32, @builtin(workgroup_id) wg: vec3<u32>, @builtin(num_workgroups) nw: vec3<u32>) {
  let n = nn(); let rp = o(0u); let col = o(1u); let val = o(2u); let dia = o(3u); let d = o(4u); let q = o(5u);
  var s = 0.0;
  for (var base = wg.x * 1024u; base < n; base += nw.x * 1024u) {
    for (var k = 0u; k < 4u; k++) {
      let i = base + k * WG + li;
      if (i < n) {
        var t = F[dia + i] * F[d + i];
        for (var e = u32(I[rp + i]); e < u32(I[rp + i + 1u]); e++) { t += F[val + e] * F[d + u32(I[col + e])]; }
        F[q + i] = t; s += F[d + i] * t;
      }
    }
  }
  part(li, wg.x, s);
}

// x += al d, r −= al q (al = S[3]); part of r·r
@compute @workgroup_size(256)
fn cgstep(@builtin(local_invocation_index) li: u32, @builtin(workgroup_id) wg: vec3<u32>, @builtin(num_workgroups) nw: vec3<u32>) {
  let n = nn(); let x = o(0u); let d = o(1u); let r = o(2u); let q = o(3u); let al = S[3]; var s = 0.0;
  for (var base = wg.x * 1024u; base < n; base += nw.x * 1024u) {
    for (var k = 0u; k < 4u; k++) {
      let i = base + k * WG + li;
      if (i < n) { F[x + i] += al * F[d + i]; let v = F[r + i] - al * F[q + i]; F[r + i] = v; s += v * v; }
    }
  }
  part(li, wg.x, s);
}

// part of a·b
@compute @workgroup_size(256)
fn dotp(@builtin(local_invocation_index) li: u32, @builtin(workgroup_id) wg: vec3<u32>, @builtin(num_workgroups) nw: vec3<u32>) {
  let n = nn(); let a = o(0u); let b = o(1u); var s = 0.0;
  for (var base = wg.x * 1024u; base < n; base += nw.x * 1024u) {
    for (var k = 0u; k < 4u; k++) { let i = base + k * WG + li; if (i < n) { s += F[a + i] * F[b + i]; } }
  }
  part(li, wg.x, s);
}

// part of the sum of v over rows with a diagonal
@compute @workgroup_size(256)
fn sumv(@builtin(local_invocation_index) li: u32, @builtin(workgroup_id) wg: vec3<u32>, @builtin(num_workgroups) nw: vec3<u32>) {
  let n = nn(); let v = o(0u); let dia = o(1u); var s = 0.0;
  for (var base = wg.x * 1024u; base < n; base += nw.x * 1024u) {
    for (var k = 0u; k < 4u; k++) { let i = base + k * WG + li; if (i < n && F[dia + i] != 0.0) { s += F[v + i]; } }
  }
  part(li, wg.x, s);
}

// v −= mean (S[7] × 1/count) on rows with a diagonal
@compute @workgroup_size(256)
fn demean(@builtin(global_invocation_id) g: vec3<u32>, @builtin(num_workgroups) nw: vec3<u32>) {
  let n = nn(); let v = o(0u); let dia = o(1u); let m = S[7] * rc();
  for (var i = g.x; i < n; i += nw.x * WG) { if (F[dia + i] != 0.0) { F[v + i] -= m; } }
}

// d = z + be d (be = S[6])
@compute @workgroup_size(256)
fn cgdir(@builtin(global_invocation_id) g: vec3<u32>, @builtin(num_workgroups) nw: vec3<u32>) {
  let n = nn(); let d = o(0u); let z = o(1u); let be = S[6];
  for (var i = g.x; i < n; i += nw.x * WG) { F[d + i] = F[z + i] + be * F[d + i]; }
}

// S[slot] = Σ P[0 .. n]
@compute @workgroup_size(256)
fn reduce(@builtin(local_invocation_index) li: u32) {
  let n = nn(); var s = 0.0;
  for (var i = li; i < n; i += WG) { s += P[i]; }
  sh[li] = s; workgroupBarrier();
  for (var w = 128u; w > 0u; w >>= 1u) { if (li < w) { sh[li] += sh[li + w]; } workgroupBarrier(); }
  if (li == 0u) { S[o(0u)] = sh[0]; }
}

// the conjugate gradients' scalars (gpuplan.rs `Scal`)
@compute @workgroup_size(1)
fn scal() {
  let k = o(0u);
  if (k == 0u) { S[8] = select(0.0, 1.0, S[0] == 0.0); S[9] = 0.0; S[3] = 0.0; S[6] = 0.0; }
  else if (k == 1u) {
    if (S[8] == 0.0 && S[2] > 0.0) { S[3] = S[1] / S[2]; } else { S[3] = 0.0; S[8] = 1.0; }
  } else if (k == 2u) {
    if (S[8] == 0.0) { S[9] += 1.0; if (S[4] <= ra() * S[0]) { S[8] = 1.0; } }
  } else {
    if (S[8] == 0.0 && S[1] != 0.0) { S[6] = S[5] / S[1]; S[1] = S[5]; } else { S[6] = 0.0; }
  }
}

// y = x
@compute @workgroup_size(256)
fn copyv(@builtin(global_invocation_id) g: vec3<u32>, @builtin(num_workgroups) nw: vec3<u32>) {
  let n = nn(); let x = o(0u); let y = o(1u);
  for (var i = g.x; i < n; i += nw.x * WG) { F[y + i] = F[x + i]; }
}
