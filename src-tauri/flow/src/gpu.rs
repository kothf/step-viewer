//! Runs a gpuplan.rs `Plan` on a graphics card through wgpu (Vulkan, Metal, DX12), f32. Feature `gpu` only.
//!
//! One bind group for every launch: F (reals), I (whole numbers), S (scalars), P (partial sums) and the parameter
//! records, one 256-byte record per launch picked by a dynamic offset. The body of an iteration is submitted `batch`
//! times between two reads of S (S_DONE ends the loop; once done the body changes nothing).

use crate::gpuplan::{Cmd, Plan, K, S_DONE, S_IT, S_LEN};
use std::collections::HashMap;
use std::num::NonZeroU64;
use wgpu::util::DeviceExt;

const REC: u64 = 256;

pub struct Gpu {
    pub dev: wgpu::Device,
    pub queue: wgpu::Queue,
    pub name: String,
    /// A processor adapter (lavapipe, WARP): good for checking answers, never for speed.
    pub cpu: bool,
    layout: wgpu::BindGroupLayout,
    pipes: HashMap<K, wgpu::ComputePipeline>,
}

/// A plan's buffers on the card.
pub struct Loaded {
    f: wgpu::Buffer, s: wgpu::Buffer, group: wgpu::BindGroup,
    s_read: wgpu::Buffer, x_read: wgpu::Buffer,
    u: wgpu::Buffer,
    _keep: [wgpu::Buffer; 2],
}

fn entry(binding: u32, ty: wgpu::BufferBindingType, dynamic: bool, min: u64) -> wgpu::BindGroupLayoutEntry {
    wgpu::BindGroupLayoutEntry {
        binding, visibility: wgpu::ShaderStages::COMPUTE,
        ty: wgpu::BindingType::Buffer { ty, has_dynamic_offset: dynamic, min_binding_size: NonZeroU64::new(min) },
        count: None,
    }
}

impl Gpu {
    /// The strongest card there is; a processor adapter only when `allow_cpu`.
    pub fn new(allow_cpu: bool) -> Result<Gpu, String> {
        let inst = wgpu::Instance::new(&wgpu::InstanceDescriptor {
            backends: wgpu::Backends::VULKAN | wgpu::Backends::METAL | wgpu::Backends::DX12,
            ..Default::default()
        });
        let ad = pollster::block_on(inst.request_adapter(&wgpu::RequestAdapterOptions {
            power_preference: wgpu::PowerPreference::HighPerformance, ..Default::default()
        })).ok_or("no graphics adapter")?;
        let info = ad.get_info();
        let cpu = info.device_type == wgpu::DeviceType::Cpu;
        if cpu && !allow_cpu { return Err(format!("only a processor adapter ({})", info.name)); }
        let (dev, queue) = pollster::block_on(ad.request_device(&wgpu::DeviceDescriptor {
            label: Some("mc-flow"), required_features: wgpu::Features::empty(), required_limits: ad.limits(),
            memory_hints: Default::default(),
        }, None)).map_err(|e| format!("device: {e}"))?;
        let st = |ro: bool| wgpu::BufferBindingType::Storage { read_only: ro };
        let layout = dev.create_bind_group_layout(&wgpu::BindGroupLayoutDescriptor {
            label: Some("pools"),
            entries: &[entry(0, st(false), false, 4), entry(1, st(true), false, 4), entry(2, st(false), false, 4),
                       entry(3, st(false), false, 4), entry(4, wgpu::BufferBindingType::Uniform, true, 64)],
        });
        let pl = dev.create_pipeline_layout(&wgpu::PipelineLayoutDescriptor { label: None, bind_group_layouts: &[&layout], push_constant_ranges: &[] });
        let module = dev.create_shader_module(wgpu::ShaderModuleDescriptor { label: Some("gpu.wgsl"), source: wgpu::ShaderSource::Wgsl(include_str!("gpu.wgsl").into()) });
        let mut pipes = HashMap::new();
        for k in K::ALL {
            pipes.insert(k, dev.create_compute_pipeline(&wgpu::ComputePipelineDescriptor {
                label: Some(k.entry()), layout: Some(&pl), module: &module, entry_point: Some(k.entry()),
                compilation_options: Default::default(), cache: None,
            }));
        }
        Ok(Gpu { dev, queue, name: format!("{} ({:?}, {:?})", info.name, info.device_type, info.backend), cpu, layout, pipes })
    }

    /// Room the plan needs on the card, bytes.
    pub fn bytes(plan: &Plan) -> u64 { 4 * (plan.f.len() + plan.i.len() + plan.parts + S_LEN) as u64 + REC * plan.rec.len() as u64 }

    pub fn load(&self, plan: &Plan) -> Loaded {
        let use_ = wgpu::BufferUsages::STORAGE | wgpu::BufferUsages::COPY_SRC | wgpu::BufferUsages::COPY_DST;
        let f32s: Vec<f32> = plan.f.iter().map(|&v| v as f32).collect();
        let f = self.dev.create_buffer_init(&wgpu::util::BufferInitDescriptor { label: Some("F"), contents: bytemuck::cast_slice(&f32s), usage: use_ });
        let i = self.dev.create_buffer_init(&wgpu::util::BufferInitDescriptor { label: Some("I"), contents: bytemuck::cast_slice(&plan.i), usage: use_ });
        let s = self.dev.create_buffer_init(&wgpu::util::BufferInitDescriptor { label: Some("S"), contents: bytemuck::cast_slice(&[0f32; S_LEN]), usage: use_ });
        let p = self.dev.create_buffer_init(&wgpu::util::BufferInitDescriptor { label: Some("P"), contents: bytemuck::cast_slice(&vec![0f32; plan.parts.max(1)]), usage: use_ });
        let words: Vec<u32> = plan.rec.iter().flat_map(|r| r.words()).collect();
        let u = self.dev.create_buffer_init(&wgpu::util::BufferInitDescriptor { label: Some("Prm"), contents: bytemuck::cast_slice(&words), usage: wgpu::BufferUsages::UNIFORM | wgpu::BufferUsages::COPY_DST });
        let group = self.dev.create_bind_group(&wgpu::BindGroupDescriptor {
            label: Some("pools"), layout: &self.layout,
            entries: &[
                wgpu::BindGroupEntry { binding: 0, resource: f.as_entire_binding() },
                wgpu::BindGroupEntry { binding: 1, resource: i.as_entire_binding() },
                wgpu::BindGroupEntry { binding: 2, resource: s.as_entire_binding() },
                wgpu::BindGroupEntry { binding: 3, resource: p.as_entire_binding() },
                wgpu::BindGroupEntry { binding: 4, resource: wgpu::BindingResource::Buffer(wgpu::BufferBinding { buffer: &u, offset: 0, size: NonZeroU64::new(64) }) },
            ],
        });
        let rd = wgpu::BufferUsages::MAP_READ | wgpu::BufferUsages::COPY_DST;
        let s_read = self.dev.create_buffer(&wgpu::BufferDescriptor { label: Some("S read"), size: 4 * S_LEN as u64, usage: rd, mapped_at_creation: false });
        let x_read = self.dev.create_buffer(&wgpu::BufferDescriptor { label: Some("x read"), size: 4 * plan.n.max(1) as u64, usage: rd, mapped_at_creation: false });
        Loaded { f, s, group, s_read, x_read, u, _keep: [i, p] }
    }

    /// After `Plan::refill`: the changed pieces of F and the stop test's record.
    pub fn reload(&self, plan: &Plan, l: &Loaded, ranges: &[(usize, usize)]) {
        for &(o, n) in ranges {
            let v: Vec<f32> = plan.f[o..o + n].iter().map(|&x| x as f32).collect();
            if !v.is_empty() { self.queue.write_buffer(&l.f, 4 * o as u64, bytemuck::cast_slice(&v)); }
        }
        let w = plan.rec[plan.tol_rec].words();
        self.queue.write_buffer(&l.u, REC * plan.tol_rec as u64, bytemuck::cast_slice(&w));
    }

    fn encode(&self, enc: &mut wgpu::CommandEncoder, l: &Loaded, list: &[Cmd], times: usize) {
        let mut pass = enc.begin_compute_pass(&Default::default());
        for _ in 0..times {
            for c in list {
                pass.set_pipeline(&self.pipes[&c.k]);
                pass.set_bind_group(0, &l.group, &[(c.prm as u64 * REC) as u32]);
                pass.dispatch_workgroups(c.groups, 1, 1);
            }
        }
    }

    fn read(&self, buf: &wgpu::Buffer) -> Vec<f32> {
        let sl = buf.slice(..);
        sl.map_async(wgpu::MapMode::Read, |_| {});
        self.dev.poll(wgpu::Maintain::Wait);
        let v: Vec<f32> = bytemuck::cast_slice(&sl.get_mapped_range()).to_vec();
        buf.unmap();
        v
    }

    /// A whole solve of `b` (scaled by `Plan::scale_b`): iterations and x (scaled). `batch` bodies per read of S.
    pub fn solve(&self, plan: &Plan, l: &Loaded, b: &[f64], max_it: usize, batch: usize) -> (usize, Vec<f64>) {
        let b32: Vec<f32> = b.iter().map(|&v| v as f32).collect();
        self.queue.write_buffer(&l.f, 4 * plan.b_off as u64, bytemuck::cast_slice(&b32));
        let mut enc = self.dev.create_command_encoder(&Default::default());
        self.encode(&mut enc, l, &plan.pro, 1);
        let mut done = 0;
        let batch = batch.max(1);
        loop {
            let k = batch.min(max_it - done);
            if k == 0 { break; }
            self.encode(&mut enc, l, &plan.body, k);
            done += k;
            enc.copy_buffer_to_buffer(&l.s, 0, &l.s_read, 0, 4 * S_LEN as u64);
            self.queue.submit([enc.finish()]);
            enc = self.dev.create_command_encoder(&Default::default());
            if self.read(&l.s_read)[S_DONE] != 0.0 { break; }
        }
        self.encode(&mut enc, l, &plan.epi, 1);
        enc.copy_buffer_to_buffer(&l.f, 4 * plan.x_off as u64, &l.x_read, 0, 4 * plan.n as u64);
        enc.copy_buffer_to_buffer(&l.s, 0, &l.s_read, 0, 4 * S_LEN as u64);
        self.queue.submit([enc.finish()]);
        let x: Vec<f64> = self.read(&l.x_read).iter().map(|&v| v as f64).collect();
        let it = self.read(&l.s_read)[S_IT] as usize;
        (it, x)
    }
}
