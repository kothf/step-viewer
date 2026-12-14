//! The graphics card back end of the card team (card.rs, env MC_FLOW_CARD=gpu|gpucheck), f32 through wgpu.
//!
//! Two arenas hold the arrays: F = the f64 arrays as f32, I = the i32 and u8 arrays as i32 (read only on the card:
//! an op that writes whole numbers runs on the host). An op is one launch of its twin in gputeam.wgsl, picked by a
//! 256-byte record (slot 0 = items, 1 + k = argument k: arena place of an array or a whole number, 48 + k = real k
//! as f32 bits) at a dynamic offset. Launches and uploads are queued in order and submitted together; a download or
//! a sum (the op writes one part per thread into P, added on the host in f64) submits what is queued first.

use std::collections::HashMap;
use std::num::NonZeroU64;
use wgpu::util::DeviceExt;

const REC: u64 = 256;
const RECS: u64 = 4096;
const PARTS: u64 = 256 * 4096;
const WG: u64 = 256;
/// Workgroups of an op that sums: few, so its parts come back quickly.
const RED_GROUPS: u64 = 64;

enum Cmd { Launch(usize, u32, u32), Copy(wgpu::Buffer, bool, u64, u64) }

pub struct Gpu {
    dev: wgpu::Device,
    queue: wgpu::Queue,
    pub name: String,
    pub cpu: bool,
    layout: wgpu::BindGroupLayout,
    pipes: HashMap<&'static str, (usize, bool)>,
    plist: Vec<wgpu::ComputePipeline>,
    f: wgpu::Buffer, fcap: u64, pub ftop: u64,
    i: wgpu::Buffer, icap: u64, pub itop: u64,
    p: wgpu::Buffer,
    u: wgpu::Buffer,
    group: wgpu::BindGroup,
    recs: Vec<u32>,
    cmds: Vec<Cmd>,
    max_bind: u64,
    pub launches: usize,
    pub submits: usize,
}

fn entry(binding: u32, ty: wgpu::BufferBindingType, dynamic: bool, min: u64) -> wgpu::BindGroupLayoutEntry {
    wgpu::BindGroupLayoutEntry {
        binding, visibility: wgpu::ShaderStages::COMPUTE,
        ty: wgpu::BindingType::Buffer { ty, has_dynamic_offset: dynamic, min_binding_size: NonZeroU64::new(min) },
        count: None,
    }
}

const US: wgpu::BufferUsages = wgpu::BufferUsages::STORAGE.union(wgpu::BufferUsages::COPY_SRC).union(wgpu::BufferUsages::COPY_DST);

fn make(dev: &wgpu::Device, label: &str, elems: u64) -> wgpu::Buffer {
    dev.create_buffer(&wgpu::BufferDescriptor { label: Some(label), size: elems.max(1) * 4, usage: US, mapped_at_creation: false })
}

impl Gpu {
    /// The strongest card there is; a processor adapter (lavapipe) only with MC_ALLOW_CPU.
    pub fn new(names: &[&'static str]) -> Result<Gpu, String> {
        let inst = wgpu::Instance::new(&wgpu::InstanceDescriptor {
            backends: wgpu::Backends::VULKAN | wgpu::Backends::METAL | wgpu::Backends::DX12, ..Default::default()
        });
        let ad = pollster::block_on(inst.request_adapter(&wgpu::RequestAdapterOptions {
            power_preference: wgpu::PowerPreference::HighPerformance, ..Default::default()
        })).ok_or("no graphics adapter")?;
        let info = ad.get_info();
        let cpu = info.device_type == wgpu::DeviceType::Cpu;
        let any = std::env::var_os("MC_ALLOW_CPU").is_some();
        if cpu && !any { return Err(format!("no graphics card was found, only a processor adapter ({})", info.name)); }
        if !cpu && !any && info.device_type != wgpu::DeviceType::DiscreteGpu {
            return Err(format!("{} is not a separate graphics card", info.name));
        }
        let lim = ad.limits();
        let max_bind = (lim.max_storage_buffer_binding_size as u64).min(lim.max_buffer_size) / 4;
        let (dev, queue) = pollster::block_on(ad.request_device(&wgpu::DeviceDescriptor {
            label: Some("mc-card"), required_features: wgpu::Features::empty(), required_limits: lim, memory_hints: Default::default(),
        }, None)).map_err(|e| format!("the graphics card could not be started ({e})"))?;
        // anything wrong on the card stops it: the solve goes on (or again) on the processor
        dev.on_uncaptured_error(Box::new(|e| crate::card::fail(format!("the graphics card reported an error ({e})"))));
        dev.set_device_lost_callback(|why, msg| if why != wgpu::DeviceLostReason::Destroyed { crate::card::fail(format!("the graphics card was lost ({msg})")) });
        let st = |ro: bool| wgpu::BufferBindingType::Storage { read_only: ro };
        let layout = dev.create_bind_group_layout(&wgpu::BindGroupLayoutDescriptor {
            label: Some("card"),
            entries: &[entry(0, st(false), false, 4), entry(1, st(true), false, 4), entry(2, st(false), false, 4),
                       entry(3, wgpu::BufferBindingType::Uniform, true, REC)],
        });
        let pl = dev.create_pipeline_layout(&wgpu::PipelineLayoutDescriptor { label: None, bind_group_layouts: &[&layout], push_constant_ranges: &[] });
        let src = include_str!("gputeam.wgsl");
        let module = dev.create_shader_module(wgpu::ShaderModuleDescriptor { label: Some("gputeam.wgsl"), source: wgpu::ShaderSource::Wgsl(src.into()) });
        let mut pipes = HashMap::new();
        let mut plist = Vec::new();
        for &nm in names {
            let Some(at) = src.find(&format!("fn {nm}(")) else { continue };
            let body = &src[at..];
            let body = &body[..body[1..].find("@compute").map(|e| e + 1).unwrap_or(body.len())];
            let red = body.contains("P[");
            pipes.insert(nm, (plist.len(), red));
            plist.push(dev.create_compute_pipeline(&wgpu::ComputePipelineDescriptor {
                label: Some(nm), layout: Some(&pl), module: &module, entry_point: Some(nm), compilation_options: Default::default(), cache: None,
            }));
        }
        let (fcap, icap) = (1u64 << 20, 1u64 << 20);
        let f = make(&dev, "F", fcap);
        let i = make(&dev, "I", icap);
        let p = make(&dev, "P", PARTS);
        let u = dev.create_buffer(&wgpu::BufferDescriptor { label: Some("U"), size: REC * RECS, usage: wgpu::BufferUsages::UNIFORM | wgpu::BufferUsages::COPY_DST, mapped_at_creation: false });
        let group = Self::group_of(&dev, &layout, &f, &i, &p, &u);
        Ok(Gpu { dev, queue, name: format!("{} ({:?})", info.name, info.backend), cpu, layout, pipes, plist, f, fcap, ftop: 0, i, icap, itop: 0, p, u, group,
                 recs: Vec::new(), cmds: Vec::new(), max_bind, launches: 0, submits: 0 })
    }

    fn group_of(dev: &wgpu::Device, layout: &wgpu::BindGroupLayout, f: &wgpu::Buffer, i: &wgpu::Buffer, p: &wgpu::Buffer, u: &wgpu::Buffer) -> wgpu::BindGroup {
        dev.create_bind_group(&wgpu::BindGroupDescriptor {
            label: None, layout,
            entries: &[
                wgpu::BindGroupEntry { binding: 0, resource: f.as_entire_binding() },
                wgpu::BindGroupEntry { binding: 1, resource: i.as_entire_binding() },
                wgpu::BindGroupEntry { binding: 2, resource: p.as_entire_binding() },
                wgpu::BindGroupEntry { binding: 3, resource: wgpu::BindingResource::Buffer(wgpu::BufferBinding { buffer: u, offset: 0, size: NonZeroU64::new(REC) }) },
            ],
        })
    }

    /// Has a twin; does it sum.
    pub fn has(&self, name: &str) -> Option<bool> { self.pipes.get(name).map(|p| p.1) }

    /// Room for `n` elements in F (`real`) or I; the place.
    pub fn alloc(&mut self, real: bool, n: u64) -> Result<u64, String> {
        let (top, cap) = if real { (self.ftop, self.fcap) } else { (self.itop, self.icap) };
        let need = top + n.max(1);
        if need > cap {
            let mut nc = cap;
            while nc < need { nc *= 2; }
            let nc = nc.min(self.max_bind);
            if need > nc { return Err(format!("the card holds {} MB in one array, the flow needs {} MB", self.max_bind * 4 >> 20, need * 4 >> 20)); }
            self.flush();
            self.dev.push_error_scope(wgpu::ErrorFilter::OutOfMemory);
            let nb = make(&self.dev, if real { "F" } else { "I" }, nc);
            if let Some(e) = pollster::block_on(self.dev.pop_error_scope()) { return Err(format!("the graphics card ran out of memory ({e})")); }
            let mut e = self.dev.create_command_encoder(&Default::default());
            e.copy_buffer_to_buffer(if real { &self.f } else { &self.i }, 0, &nb, 0, top * 4);
            self.queue.submit([e.finish()]);
            self.submits += 1;
            if real { self.f = nb; self.fcap = nc; } else { self.i = nb; self.icap = nc; }
            self.group = Self::group_of(&self.dev, &self.layout, &self.f, &self.i, &self.p, &self.u);
        }
        if real { self.ftop = need; } else { self.itop = need; }
        Ok(top)
    }

    /// Queues a copy of host values into an arena (after what is queued).
    pub fn upload_f(&mut self, at: u64, v: &[f64]) {
        let x: Vec<f32> = v.iter().map(|&a| a as f32).collect();
        self.upload(true, at, bytemuck::cast_slice(&x));
    }
    pub fn upload_i(&mut self, at: u64, v: &[i32]) { self.upload(false, at, bytemuck::cast_slice(v)); }
    fn upload(&mut self, real: bool, at: u64, bytes: &[u8]) {
        if bytes.is_empty() { return; }
        let b = self.dev.create_buffer_init(&wgpu::util::BufferInitDescriptor { label: None, contents: bytes, usage: wgpu::BufferUsages::COPY_SRC });
        self.cmds.push(Cmd::Copy(b, real, at * 4, bytes.len() as u64));
    }

    /// Queues an op: arguments as `args` (arena places or whole numbers), whole numbers, reals.
    pub fn launch(&mut self, name: &str, n: usize, args: &[u32], reals: &[f64]) -> Option<f64> {
        let (pi, red) = self.pipes[name];
        if (self.recs.len() / 64) as u64 >= RECS { self.flush(); }
        let mut q = [0u32; 64];
        q[0] = n as u32;
        for (k, &a) in args.iter().enumerate() { q[1 + k] = a; }
        for (k, &r) in reals.iter().enumerate() { q[48 + k] = (r as f32).to_bits(); }
        let ri = (self.recs.len() / 64) as u32;
        self.recs.extend_from_slice(&q);
        let groups = (n as u64).div_ceil(WG).min(if red { RED_GROUPS } else { 4096 }).max(1);
        self.cmds.push(Cmd::Launch(pi, ri, groups as u32));
        self.launches += 1;
        if !red { return None; }
        let parts = self.read(None, 0, groups * WG);
        Some(parts.iter().map(|&x| f32::from_bits(x) as f64).sum())
    }

    /// Submits what is queued.
    pub fn flush(&mut self) {
        if self.cmds.is_empty() { return; }
        if !self.recs.is_empty() { self.queue.write_buffer(&self.u, 0, bytemuck::cast_slice(&self.recs)); }
        let mut e = self.dev.create_command_encoder(&Default::default());
        let cmds = std::mem::take(&mut self.cmds);
        let mut k = 0;
        while k < cmds.len() {
            if let Cmd::Copy(b, real, at, len) = &cmds[k] {
                e.copy_buffer_to_buffer(b, 0, if *real { &self.f } else { &self.i }, *at, *len);
                k += 1;
                continue;
            }
            let mut cp = e.begin_compute_pass(&Default::default());
            while k < cmds.len() {
                let Cmd::Launch(pi, ri, g) = &cmds[k] else { break };
                cp.set_pipeline(&self.plist[*pi]);
                cp.set_bind_group(0, &self.group, &[ri * REC as u32]);
                cp.dispatch_workgroups(*g, 1, 1);
                k += 1;
            }
        }
        self.queue.submit([e.finish()]);
        self.submits += 1;
        self.recs.clear();
    }

    /// Reads `n` words of F (`Some(true)`), I (`Some(false)`) or P (`None`) after everything queued.
    pub fn read(&mut self, real: Option<bool>, at: u64, n: u64) -> Vec<u32> {
        if n == 0 { return Vec::new(); }
        self.flush();
        let st = self.dev.create_buffer(&wgpu::BufferDescriptor { label: None, size: n * 4, usage: wgpu::BufferUsages::MAP_READ | wgpu::BufferUsages::COPY_DST, mapped_at_creation: false });
        let mut e = self.dev.create_command_encoder(&Default::default());
        let src = match real { Some(true) => &self.f, Some(false) => &self.i, None => &self.p };
        e.copy_buffer_to_buffer(src, at * 4, &st, 0, n * 4);
        self.queue.submit([e.finish()]);
        self.submits += 1;
        let ok = std::sync::Arc::new(std::sync::atomic::AtomicBool::new(false));
        let k = ok.clone();
        st.slice(..).map_async(wgpu::MapMode::Read, move |r| k.store(r.is_ok(), std::sync::atomic::Ordering::Relaxed));
        self.dev.poll(wgpu::Maintain::Wait);
        if !ok.load(std::sync::atomic::Ordering::Relaxed) { crate::card::fail("a result could not be read back from the graphics card".into()); return vec![0; n as usize]; }
        let v = bytemuck::cast_slice::<u8, u32>(&st.slice(..).get_mapped_range()).to_vec();
        st.unmap();
        v
    }
    pub fn read_f(&mut self, at: u64, out: &mut [f64]) {
        let v = self.read(Some(true), at, out.len() as u64);
        for (o, x) in out.iter_mut().zip(v) { *o = f32::from_bits(x) as f64; }
    }
}
