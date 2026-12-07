//! GPU vs CPU timing of the loops that dominate a flow iteration:
//!   jacobi  = one smoothing sweep over cells with 6 neighbours (momentum / pressure smoother),
//!   faces   = one per-face flux from owner and neighbour values (Rhie-Chow, convection),
//!   gather  = per-cell sum of its faces' values (divergence, matrix assembly),
//!   dot     = a dot product (conjugate gradients).
//! Cells are a box grid stored as an unstructured neighbour list, as mc-flow's octree mesh.
//! CPU = rayon on all threads, f64 (what the solver uses) and f32; GPU = wgpu compute, f32.
//! It also probes what one kernel launch costs and how much card memory a solve could use (`probes`).
//! Usage: mc-gpuflow [cells_millions ...]   (default 1 4)
use rayon::prelude::*;
use std::time::Instant;
use wgpu::util::DeviceExt;

struct Mesh { n: usize, nb: Vec<i32>, fo: Vec<u32>, fn_: Vec<u32>, cf: Vec<u32>, cfp: Vec<u32> }

fn mesh(side: usize) -> Mesh {
    let n = side * side * side;
    let id = |i: usize, j: usize, k: usize| (i * side + j) * side + k;
    let mut nb = vec![-1i32; n * 6];
    let (mut fo, mut fn_) = (vec![], vec![]);
    let mut own: Vec<Vec<u32>> = vec![vec![]; n];
    for i in 0..side { for j in 0..side { for k in 0..side {
        let c = id(i, j, k);
        let nbrs = [(i > 0).then(|| id(i - 1, j, k)), (i + 1 < side).then(|| id(i + 1, j, k)),
                    (j > 0).then(|| id(i, j - 1, k)), (j + 1 < side).then(|| id(i, j + 1, k)),
                    (k > 0).then(|| id(i, j, k - 1)), (k + 1 < side).then(|| id(i, j, k + 1))];
        for (s, o) in nbrs.iter().enumerate() {
            if let Some(o) = o {
                nb[c * 6 + s] = *o as i32;
                if s % 2 == 1 { let f = fo.len() as u32; fo.push(c as u32); fn_.push(*o as u32); own[c].push(f); own[*o].push(f | 0x8000_0000); }
            }
        }
    }}}
    let mut cfp = vec![0u32; n + 1]; let mut cf = vec![];
    for c in 0..n { cf.extend_from_slice(&own[c]); cfp[c + 1] = cf.len() as u32; }
    Mesh { n, nb, fo, fn_, cf, cfp }
}

trait Num: Copy + Send + Sync + std::ops::Add<Output = Self> + std::ops::Sub<Output = Self> + std::ops::Mul<Output = Self> + std::ops::Div<Output = Self> + Default {
    fn of(x: f64) -> Self;
}
impl Num for f64 { fn of(x: f64) -> Self { x } }
impl Num for f32 { fn of(x: f64) -> Self { x as f32 } }

fn cpu<T: Num>(m: &Mesh, reps: usize) -> [f64; 4] {
    let n = m.n; let nf = m.fo.len();
    let a: Vec<T> = (0..n * 6).map(|i| T::of(-1.0 - (i % 7) as f64 * 0.01)).collect();
    let d: Vec<T> = (0..n).map(|_| T::of(6.5)).collect();
    let b: Vec<T> = (0..n).map(|i| T::of((i % 13) as f64 * 0.1)).collect();
    let mut x: Vec<T> = vec![T::of(0.0); n]; let mut y = x.clone();
    let mut ff: Vec<T> = vec![T::of(0.0); nf]; let mut g = x.clone();
    let time = |f: &mut dyn FnMut()| { f(); let t = Instant::now(); for _ in 0..reps { f(); } t.elapsed().as_secs_f64() * 1e3 / reps as f64 };
    let tj = time(&mut || {
        y.par_chunks_mut(4096).enumerate().for_each(|(ci, ys)| for (o, yv) in ys.iter_mut().enumerate() {
            let c = ci * 4096 + o; let mut s = b[c];
            for k in 0..6 { let j = m.nb[c * 6 + k]; if j >= 0 { s = s - a[c * 6 + k] * x[j as usize]; } }
            *yv = s / d[c];
        });
        std::mem::swap(&mut x, &mut y);
    });
    let tf = time(&mut || {
        ff.par_chunks_mut(4096).enumerate().for_each(|(ci, fs)| for (o, fv) in fs.iter_mut().enumerate() {
            let f = ci * 4096 + o; let (p, q) = (m.fo[f] as usize, m.fn_[f] as usize);
            *fv = T::of(0.5) * (x[p] + x[q]) - T::of(0.1) * (b[q] - b[p]) + T::of(0.05) * (d[p] - d[q]);
        });
    });
    let tg = time(&mut || {
        g.par_chunks_mut(4096).enumerate().for_each(|(ci, gs)| for (o, gv) in gs.iter_mut().enumerate() {
            let c = ci * 4096 + o; let mut s = T::default();
            for k in m.cfp[c]..m.cfp[c + 1] { let e = m.cf[k as usize]; let v = ff[(e & 0x7fff_ffff) as usize]; s = if e >> 31 == 0 { s + v } else { s - v }; }
            *gv = s;
        });
    });
    let mut sink = T::default();
    let td = time(&mut || {
        sink = x.par_chunks(4096).zip(g.par_chunks(4096)).map(|(xs, gs)| xs.iter().zip(gs).fold(T::default(), |s, (p, q)| s + *p * *q)).reduce(T::default, |p, q| p + q);
    });
    std::hint::black_box(sink);
    [tj, tf, tg, td]
}

const WGSL: &str = r#"
@group(0) @binding(0) var<storage, read> a: array<f32>;
@group(0) @binding(1) var<storage, read> d: array<f32>;
@group(0) @binding(2) var<storage, read> b: array<f32>;
@group(0) @binding(3) var<storage, read> nb: array<i32>;
@group(0) @binding(4) var<storage, read> x: array<f32>;
@group(0) @binding(5) var<storage, read_write> y: array<f32>;
@group(0) @binding(6) var<storage, read> fo: array<u32>;
@group(0) @binding(7) var<storage, read> fn_: array<u32>;
@group(0) @binding(8) var<storage, read_write> ff: array<f32>;
@group(0) @binding(9) var<storage, read> cf: array<u32>;
@group(0) @binding(10) var<storage, read> cfp: array<u32>;
@group(0) @binding(11) var<storage, read_write> g: array<f32>;
@group(0) @binding(12) var<storage, read_write> part: array<f32>;
struct P { n: u32, nf: u32, stride: u32, pad: u32 }
@group(0) @binding(13) var<uniform> pr: P;

fn gid(id: vec3<u32>) -> u32 { return id.x + id.y * pr.stride; }

@compute @workgroup_size(256)
fn jacobi(@builtin(global_invocation_id) id: vec3<u32>) {
  let c = gid(id); if (c >= pr.n) { return; }
  var s = b[c];
  for (var k = 0u; k < 6u; k++) { let j = nb[c * 6u + k]; if (j >= 0) { s -= a[c * 6u + k] * x[u32(j)]; } }
  y[c] = s / d[c];
}
@compute @workgroup_size(256)
fn faces(@builtin(global_invocation_id) id: vec3<u32>) {
  let f = gid(id); if (f >= pr.nf) { return; }
  let p = fo[f]; let q = fn_[f];
  ff[f] = 0.5 * (x[p] + x[q]) - 0.1 * (b[q] - b[p]) + 0.05 * (d[p] - d[q]);
}
@compute @workgroup_size(256)
fn gather(@builtin(global_invocation_id) id: vec3<u32>) {
  let c = gid(id); if (c >= pr.n) { return; }
  var s = 0.0;
  for (var k = cfp[c]; k < cfp[c + 1u]; k++) { let e = cf[k]; let v = ff[e & 0x7fffffffu]; if ((e >> 31u) == 0u) { s += v; } else { s -= v; } }
  g[c] = s;
}
@compute @workgroup_size(256)
fn tiny(@builtin(global_invocation_id) id: vec3<u32>) {
  // one dispatch over 256 items: measures what a dispatch itself costs (colour-wise Gauss-Seidel needs millions)
  if (id.x == 0u) { y[0] = y[0] + 1.0; }
}
var<workgroup> sh: array<f32, 256>;
@compute @workgroup_size(256)
fn dot(@builtin(global_invocation_id) id: vec3<u32>, @builtin(local_invocation_index) li: u32, @builtin(workgroup_id) wg: vec3<u32>) {
  // each thread sums 8 strided items, then a tree in the workgroup; parts summed by a second pass
  let base = (wg.x + wg.y * (pr.stride / 256u)) * 2048u + li;
  var s = 0.0;
  for (var k = 0u; k < 8u; k++) { let i = base + k * 256u; if (i < pr.n) { s += x[i] * g[i]; } }
  sh[li] = s; workgroupBarrier();
  for (var w = 128u; w > 0u; w >>= 1u) { if (li < w) { sh[li] += sh[li + w]; } workgroupBarrier(); }
  if (li == 0u) { part[wg.x + wg.y * (pr.stride / 256u)] = sh[0]; }
}
"#;

fn dims(items: u32) -> (u32, u32, u32) {
    let groups = items.div_ceil(256);
    let gx = groups.min(32768); let gy = groups.div_ceil(gx);
    (gx, gy, gx * 256)
}

fn gpu(m: &Mesh, reps: usize) -> Option<(String, [f64; 4], f64)> {
    let inst = wgpu::Instance::new(&wgpu::InstanceDescriptor { backends: wgpu::Backends::VULKAN | wgpu::Backends::METAL | wgpu::Backends::DX12, ..Default::default() });
    let ad = pollster::block_on(inst.request_adapter(&wgpu::RequestAdapterOptions { power_preference: wgpu::PowerPreference::HighPerformance, ..Default::default() }))?;
    let info = ad.get_info();
    if info.device_type == wgpu::DeviceType::Cpu && std::env::var("MC_ALLOW_CPU").is_err() { eprintln!("only a software adapter ({})", info.name); return None; }
    let lim = ad.limits();
    let (dev, q) = pollster::block_on(ad.request_device(&wgpu::DeviceDescriptor { label: None, required_features: wgpu::Features::TIMESTAMP_QUERY & ad.features(), required_limits: wgpu::Limits { max_storage_buffers_per_shader_stage: 13, ..lim.clone() }, memory_hints: Default::default() }, None)).ok()?;
    let n = m.n; let nf = m.fo.len();
    let a: Vec<f32> = (0..n * 6).map(|i| -1.0 - (i % 7) as f32 * 0.01).collect();
    let d: Vec<f32> = vec![6.5; n];
    let b: Vec<f32> = (0..n).map(|i| (i % 13) as f32 * 0.1).collect();
    let t0 = Instant::now();
    let st = wgpu::BufferUsages::STORAGE | wgpu::BufferUsages::COPY_SRC | wgpu::BufferUsages::COPY_DST;
    let mk = |data: &[u8]| dev.create_buffer_init(&wgpu::util::BufferInitDescriptor { label: None, contents: data, usage: st });
    let (ba, bd, bb, bnb) = (mk(bytemuck::cast_slice(&a)), mk(bytemuck::cast_slice(&d)), mk(bytemuck::cast_slice(&b)), mk(bytemuck::cast_slice(&m.nb)));
    let zeros = vec![0f32; n];
    let (bx, by) = (mk(bytemuck::cast_slice(&zeros)), mk(bytemuck::cast_slice(&zeros)));
    let (bfo, bfn) = (mk(bytemuck::cast_slice(&m.fo)), mk(bytemuck::cast_slice(&m.fn_)));
    let bff = mk(bytemuck::cast_slice(&vec![0f32; nf]));
    let (bcf, bcfp) = (mk(bytemuck::cast_slice(&m.cf)), mk(bytemuck::cast_slice(&m.cfp)));
    let bg = mk(bytemuck::cast_slice(&zeros));
    let (cx, _, cstride) = dims(n as u32); let (fx, _, fstride) = dims(nf as u32);
    let parts = (n as u32).div_ceil(2048) as usize + 64;
    let bpart = mk(bytemuck::cast_slice(&vec![0f32; parts]));
    let read = dev.create_buffer(&wgpu::BufferDescriptor { label: None, size: (parts * 4) as u64, usage: wgpu::BufferUsages::MAP_READ | wgpu::BufferUsages::COPY_DST, mapped_at_creation: false });
    dev.poll(wgpu::Maintain::Wait);
    let upload = t0.elapsed().as_secs_f64() * 1e3;
    let sm = dev.create_shader_module(wgpu::ShaderModuleDescriptor { label: None, source: wgpu::ShaderSource::Wgsl(WGSL.into()) });
    let pipe = |e: &str| dev.create_compute_pipeline(&wgpu::ComputePipelineDescriptor { label: None, layout: None, module: &sm, entry_point: Some(e), compilation_options: Default::default(), cache: None });
    let uni = |stride: u32| dev.create_buffer_init(&wgpu::util::BufferInitDescriptor { label: None, contents: bytemuck::cast_slice(&[n as u32, nf as u32, stride, 0]), usage: wgpu::BufferUsages::UNIFORM });
    let (uc, uf) = (uni(cstride), uni(fstride));
    let dstride = { let gx = (n as u32).div_ceil(2048).min(32768); gx * 256 };
    let ud = uni(dstride);
    let used: [&[u32]; 4] = [&[0, 1, 2, 3, 4, 5, 13], &[1, 2, 4, 6, 7, 8, 13], &[8, 9, 10, 11, 13], &[4, 11, 12, 13]];
    let names = ["jacobi", "faces", "gather", "dot"];
    let mut out = [0.0; 4];
    for (k, name) in names.iter().enumerate() {
        let p = pipe(name);
        let groups = |swap: bool| {
            let (xx, yy) = if swap { (&by, &bx) } else { (&bx, &by) };
            let u = match k { 0 | 2 => &uc, 1 => &uf, _ => &ud };
            let l = p.get_bind_group_layout(0);
            let bufs: [(u32, &wgpu::Buffer); 14] = [(0, &ba), (1, &bd), (2, &bb), (3, &bnb), (4, xx), (5, yy), (6, &bfo), (7, &bfn), (8, &bff), (9, &bcf), (10, &bcfp), (11, &bg), (12, &bpart), (13, u)];
            let entries: Vec<wgpu::BindGroupEntry> = bufs.iter().filter(|(i, _)| used[k].contains(i)).map(|(i, b)| wgpu::BindGroupEntry { binding: *i, resource: b.as_entire_binding() }).collect();
            dev.create_bind_group(&wgpu::BindGroupDescriptor { label: None, layout: &l, entries: &entries })
        };
        let (g0, g1) = (groups(false), groups(true));
        let (wx, wy) = match k { 1 => { let (x, _, _) = dims(nf as u32); (x, (nf as u32).div_ceil(256).div_ceil(x)) }, 3 => { let g = (n as u32).div_ceil(2048); let x = g.min(32768); (x, g.div_ceil(x)) }, _ => { let (x, _, _) = dims(n as u32); (x, (n as u32).div_ceil(256).div_ceil(x)) } };
        let _ = (cx, fx);
        let run = |count: usize| {
            let mut enc = dev.create_command_encoder(&Default::default());
            for r in 0..count {
                let mut cp = enc.begin_compute_pass(&Default::default());
                cp.set_pipeline(&p); cp.set_bind_group(0, if r % 2 == 0 { &g0 } else { &g1 }, &[]);
                cp.dispatch_workgroups(wx, wy, 1);
            }
            if k == 3 { enc.copy_buffer_to_buffer(&bpart, 0, &read, 0, (parts * 4) as u64); }
            q.submit([enc.finish()]);
            if k == 3 { read.slice(..).map_async(wgpu::MapMode::Read, |_| {}); }
            dev.poll(wgpu::Maintain::Wait);
            if k == 3 { read.unmap(); }
        };
        run(3);
        let t = Instant::now(); run(reps);
        out[k] = t.elapsed().as_secs_f64() * 1e3 / reps as f64;
    }
    Some((format!("{} ({:?}, {})", info.name, info.backend, info.driver_info), out, upload))
}

/// What one kernel launch costs, and how much of the card's memory a solve could use.
/// The pressure smoother sweeps colour by colour: a 90,000-cell laminar run makes 2.7 million such
/// launches, so the cost of a launch alone decides whether that stage can go to the card at all.
fn probes() {
    let inst = wgpu::Instance::new(&wgpu::InstanceDescriptor { backends: wgpu::Backends::VULKAN | wgpu::Backends::METAL | wgpu::Backends::DX12, ..Default::default() });
    let Some(ad) = pollster::block_on(inst.request_adapter(&wgpu::RequestAdapterOptions { power_preference: wgpu::PowerPreference::HighPerformance, ..Default::default() })) else { return };
    let info = ad.get_info();
    if info.device_type == wgpu::DeviceType::Cpu && std::env::var("MC_ALLOW_CPU").is_err() { return; }
    let lim = ad.limits();
    let Ok((dev, q)) = pollster::block_on(ad.request_device(&wgpu::DeviceDescriptor { label: None, required_features: wgpu::Features::empty(), required_limits: lim.clone(), memory_hints: Default::default() }, None)) else { return };

    // launch cost: the same one-workgroup kernel over and over, in one pass, in passes of its own, and
    // one submit each with a wait (what it costs when the processor must look at the answer between sweeps)
    let sm = dev.create_shader_module(wgpu::ShaderModuleDescriptor { label: None, source: wgpu::ShaderSource::Wgsl(WGSL.into()) });
    let p = dev.create_compute_pipeline(&wgpu::ComputePipelineDescriptor { label: None, layout: None, module: &sm, entry_point: Some("tiny"), compilation_options: Default::default(), cache: None });
    let by = dev.create_buffer_init(&wgpu::util::BufferInitDescriptor { label: None, contents: bytemuck::cast_slice(&[0f32; 256]), usage: wgpu::BufferUsages::STORAGE });
    let g = dev.create_bind_group(&wgpu::BindGroupDescriptor { label: None, layout: &p.get_bind_group_layout(0), entries: &[wgpu::BindGroupEntry { binding: 5, resource: by.as_entire_binding() }] });
    let one_pass = |count: usize, passes: bool| {
        let mut enc = dev.create_command_encoder(&Default::default());
        if passes {
            for _ in 0..count { let mut cp = enc.begin_compute_pass(&Default::default()); cp.set_pipeline(&p); cp.set_bind_group(0, &g, &[]); cp.dispatch_workgroups(1, 1, 1); }
        } else {
            let mut cp = enc.begin_compute_pass(&Default::default()); cp.set_pipeline(&p); cp.set_bind_group(0, &g, &[]);
            for _ in 0..count { cp.dispatch_workgroups(1, 1, 1); }
        }
        q.submit([enc.finish()]);
        dev.poll(wgpu::Maintain::Wait);
    };
    one_pass(100, false);
    let n = 20_000;
    let t = Instant::now(); one_pass(n, false); let inpass = t.elapsed().as_secs_f64() * 1e6 / n as f64;
    let t = Instant::now(); one_pass(n / 4, true); let perpass = t.elapsed().as_secs_f64() * 1e6 / (n / 4) as f64;
    let t = Instant::now(); for _ in 0..200 { one_pass(1, false); } let persubmit = t.elapsed().as_secs_f64() * 1e6 / 200.0;
    println!("launch: {inpass:.2} us in one pass, {perpass:.2} us per pass, {persubmit:.1} us per submit and wait");
    println!("  2.7M smoothing sweeps would cost {:.1} s in one pass ({:.0} s one submit each); processor does them in 0.97 s",
             2.73e6 * inpass * 1e-6, 2.73e6 * persubmit * 1e-6);

    // memory: what the card lets one buffer be, and how much it hands out in 64 MB blocks before refusing
    let block = 64u64 << 20;
    let mut held: Vec<wgpu::Buffer> = vec![];
    let mut mb = 0u64;
    while mb < 8192 {
        dev.push_error_scope(wgpu::ErrorFilter::OutOfMemory);
        let b = dev.create_buffer(&wgpu::BufferDescriptor { label: None, size: block, usage: wgpu::BufferUsages::STORAGE, mapped_at_creation: false });
        q.submit([]);
        dev.poll(wgpu::Maintain::Wait);
        if pollster::block_on(dev.pop_error_scope()).is_some() { break; }
        held.push(b); mb += 64;
    }
    println!("memory: {} MB handed out in 64 MB blocks, one buffer at most {} MB ({} MB bound per binding)",
             mb, lim.max_buffer_size >> 20, lim.max_storage_buffer_binding_size >> 20);
    // a figure far above the card's own memory means the driver handed out system memory instead
    let cells = |per: f64| (mb as f64) * 1048576.0 / per / 1e6;
    println!("  at the solver's 3 kB a cell that is {:.2}M cells, at half that (32-bit fields) {:.2}M", cells(3072.0), cells(1536.0));
    drop(held);
}

fn main() {
    let sizes: Vec<f64> = std::env::args().skip(1).filter_map(|s| s.parse().ok()).collect();
    let sizes = if sizes.is_empty() { vec![1.0, 4.0] } else { sizes };
    println!("threads {}", rayon::current_num_threads());
    probes();
    for mil in sizes {
        let side = ((mil * 1e6).cbrt()).round() as usize;
        let m = mesh(side);
        println!("\n== {} cells ({}^3), {} faces", m.n, side, m.fo.len());
        let reps = (200_000_000 / m.n).clamp(5, 200);
        let c64 = cpu::<f64>(&m, reps); let c32 = cpu::<f32>(&m, reps);
        let g = gpu(&m, reps);
        println!("{:8} {:>10} {:>10} {:>10} {:>9} {:>9}", "ms", "cpu f64", "cpu f32", "gpu f32", "vs f64", "vs f32");
        for (k, name) in ["jacobi", "faces", "gather", "dot"].iter().enumerate() {
            match &g {
                Some((_, gt, _)) => println!("{:8} {:10.3} {:10.3} {:10.3} {:8.1}x {:8.1}x", name, c64[k], c32[k], gt[k], c64[k] / gt[k], c32[k] / gt[k]),
                None => println!("{:8} {:10.3} {:10.3} {:>10}", name, c64[k], c32[k], "-"),
            }
        }
        if let Some((name, _, up)) = &g { println!("gpu: {name}; upload {up:.0} ms"); }
    }
}
