//! Replays one recorded iteration's team ops (gtrec.rs) on a graphics card, one launch per op call, and times it.
//! Timing only: the arrays are the iteration's first-use snapshots and the serial code between ops is not run.

use crate::gtrec::Rec;
use std::collections::HashMap;
use std::num::NonZeroU64;
use std::time::Instant;
use wgpu::util::DeviceExt;

const REC: u64 = 256;
const PARTS: u64 = 256 * 4096;

fn entry(binding: u32, ty: wgpu::BufferBindingType, dynamic: bool, min: u64) -> wgpu::BindGroupLayoutEntry {
    wgpu::BindGroupLayoutEntry {
        binding, visibility: wgpu::ShaderStages::COMPUTE,
        ty: wgpu::BindingType::Buffer { ty, has_dynamic_offset: dynamic, min_binding_size: NonZeroU64::new(min) },
        count: None,
    }
}

pub fn replay(r: &Rec, names: &HashMap<usize, &str>) {
    if let Err(e) = go(r, names) { eprintln!("gpureplay: {e}"); }
}

fn go(r: &Rec, names: &HashMap<usize, &str>) -> Result<(), String> {
    // Arenas.
    let mut fa: Vec<f32> = Vec::new();
    let mut ia: Vec<i32> = Vec::new();
    let mut base: HashMap<usize, usize> = HashMap::new();
    let mut keys: Vec<&usize> = r.snaps.keys().collect();
    keys.sort();
    for st in keys {
        let (b, el) = &r.snaps[st];
        match *el {
            8 => { base.insert(*st, fa.len()); fa.extend(b.chunks_exact(8).map(|c| f64::from_le_bytes(c.try_into().unwrap()) as f32)); }
            4 => { base.insert(*st, ia.len()); ia.extend(b.chunks_exact(4).map(|c| i32::from_le_bytes(c.try_into().unwrap()))); }
            1 => { base.insert(*st, ia.len()); ia.extend(b.iter().map(|&x| x as i32)); }
            _ => return Err(format!("element size {el}")),
        }
    }
    if fa.is_empty() { fa.push(0.0); }
    if ia.is_empty() { ia.push(0); }

    let inst = wgpu::Instance::new(&wgpu::InstanceDescriptor {
        backends: wgpu::Backends::VULKAN | wgpu::Backends::METAL | wgpu::Backends::DX12, ..Default::default()
    });
    let ad = pollster::block_on(inst.request_adapter(&wgpu::RequestAdapterOptions {
        power_preference: wgpu::PowerPreference::HighPerformance, ..Default::default()
    })).ok_or("no graphics adapter")?;
    let info = ad.get_info();
    let allow = std::env::var("MC_ALLOW_CPU").is_ok();
    if info.device_type == wgpu::DeviceType::Cpu && !allow { return Err(format!("only a processor adapter ({}), set MC_ALLOW_CPU=1", info.name)); }
    let lim = ad.limits();
    eprintln!("gpureplay: {} ({:?}, {:?}); F {:.1} MB, I {:.1} MB; max storage binding {:.0} MB, max buffer {:.0} MB",
        info.name, info.device_type, info.backend, fa.len() as f64 * 4e-6, ia.len() as f64 * 4e-6,
        lim.max_storage_buffer_binding_size as f64 * 1e-6, lim.max_buffer_size as f64 * 1e-6);
    let (dev, queue) = pollster::block_on(ad.request_device(&wgpu::DeviceDescriptor {
        label: Some("mc-replay"), required_features: wgpu::Features::empty(), required_limits: lim, memory_hints: Default::default(),
    }, None)).map_err(|e| format!("device: {e}"))?;

    let st = |ro: bool| wgpu::BufferBindingType::Storage { read_only: ro };
    let layout = dev.create_bind_group_layout(&wgpu::BindGroupLayoutDescriptor {
        label: Some("replay"),
        entries: &[entry(0, st(false), false, 4), entry(1, st(true), false, 4), entry(2, st(false), false, 4),
                   entry(3, wgpu::BufferBindingType::Uniform, true, REC)],
    });
    let pl = dev.create_pipeline_layout(&wgpu::PipelineLayoutDescriptor { label: None, bind_group_layouts: &[&layout], push_constant_ranges: &[] });
    let module = dev.create_shader_module(wgpu::ShaderModuleDescriptor { label: Some("gputeam.wgsl"), source: wgpu::ShaderSource::Wgsl(include_str!("gputeam.wgsl").into()) });
    let src = include_str!("gputeam.wgsl");
    let mut pipes: HashMap<&str, wgpu::ComputePipeline> = HashMap::new();
    for nm in names.values() {
        if !src.contains(&format!("fn {nm}(")) { continue; }
        pipes.insert(nm, dev.create_compute_pipeline(&wgpu::ComputePipelineDescriptor {
            label: Some(nm), layout: Some(&pl), module: &module, entry_point: Some(nm), compilation_options: Default::default(), cache: None,
        }));
    }

    // Records.
    let mut recs: Vec<u32> = Vec::new();
    let mut launches: Vec<(&str, u32, u32)> = Vec::new(); // name, record index, workgroups
    let mut missing: HashMap<&str, usize> = HashMap::new();
    for c in &r.calls {
        let nm = names[&c.f];
        if c.n == 0 { continue; }
        if !pipes.contains_key(nm) { *missing.entry(nm).or_default() += 1; continue; }
        let mut q = [0u32; 64];
        q[0] = c.n as u32;
        let mut k = 1;
        for &(stt, off) in &c.args { q[k] = (base[&stt] + off) as u32; k += 1; }
        for &v in &c.ints { q[k] = v as i32 as u32; k += 1; }
        if k > 48 || c.reals.len() > 16 { return Err(format!("{nm}: too many arguments")); }
        for (j, &v) in c.reals.iter().enumerate() { q[48 + j] = (v as f32).to_bits(); }
        launches.push((nm, (recs.len() / 64) as u32, ((c.n as u32 + 255) / 256).min(4096)));
        recs.extend_from_slice(&q);
    }
    if !missing.is_empty() { eprintln!("gpureplay: no card twin for {missing:?}"); }

    let us = wgpu::BufferUsages::STORAGE | wgpu::BufferUsages::COPY_SRC | wgpu::BufferUsages::COPY_DST;
    let fb = dev.create_buffer_init(&wgpu::util::BufferInitDescriptor { label: Some("F"), contents: bytemuck::cast_slice(&fa), usage: us });
    let ib = dev.create_buffer_init(&wgpu::util::BufferInitDescriptor { label: Some("I"), contents: bytemuck::cast_slice(&ia), usage: us });
    let pb = dev.create_buffer(&wgpu::BufferDescriptor { label: Some("P"), size: PARTS * 4, usage: us, mapped_at_creation: false });
    let ub = dev.create_buffer_init(&wgpu::util::BufferInitDescriptor { label: Some("U"), contents: bytemuck::cast_slice(&recs), usage: wgpu::BufferUsages::UNIFORM });
    let group = dev.create_bind_group(&wgpu::BindGroupDescriptor {
        label: None, layout: &layout,
        entries: &[
            wgpu::BindGroupEntry { binding: 0, resource: fb.as_entire_binding() },
            wgpu::BindGroupEntry { binding: 1, resource: ib.as_entire_binding() },
            wgpu::BindGroupEntry { binding: 2, resource: pb.as_entire_binding() },
            wgpu::BindGroupEntry { binding: 3, resource: wgpu::BindingResource::Buffer(wgpu::BufferBinding { buffer: &ub, offset: 0, size: NonZeroU64::new(REC) }) },
        ],
    });
    let rd = dev.create_buffer(&wgpu::BufferDescriptor { label: None, size: 4, usage: wgpu::BufferUsages::MAP_READ | wgpu::BufferUsages::COPY_DST, mapped_at_creation: false });

    let submit = |only: Option<&str>| -> f64 {
        let t = Instant::now();
        let mut enc = dev.create_command_encoder(&Default::default());
        {
            let mut cp = enc.begin_compute_pass(&Default::default());
            for &(nm, ri, wg) in &launches {
                if only.is_some_and(|o| o != nm) { continue; }
                cp.set_pipeline(&pipes[nm]);
                cp.set_bind_group(0, &group, &[ri * REC as u32]);
                cp.dispatch_workgroups(wg, 1, 1);
            }
        }
        enc.copy_buffer_to_buffer(&pb, 0, &rd, 0, 4);
        queue.submit([enc.finish()]);
        rd.slice(..).map_async(wgpu::MapMode::Read, |_| {});
        dev.poll(wgpu::Maintain::Wait);
        rd.unmap();
        t.elapsed().as_secs_f64()
    };
    let w = submit(None);
    let runs: usize = std::env::var("MC_GT_RUNS").ok().and_then(|s| s.parse().ok()).unwrap_or(5);
    let mut tot = 0.0;
    for _ in 0..runs { tot += submit(None); }
    let gpu = tot / runs as f64;
    let cpu: f64 = r.calls.iter().filter(|c| pipes.contains_key(names[&c.f])).map(|c| c.secs).sum();
    eprintln!("gpureplay: {} launches; warm {:.4} s; card {:.4} s per iteration vs processor {:.4} s for the same ops ({:.2}×)",
        launches.len(), w, gpu, cpu, cpu / gpu);
    let mut kinds: Vec<&str> = pipes.keys().copied().filter(|k| launches.iter().any(|l| l.0 == *k)).collect();
    kinds.sort();
    for k in kinds {
        submit(Some(k));
        let mut t = 0.0;
        for _ in 0..3 { t += submit(Some(k)); }
        let c: f64 = r.calls.iter().filter(|c| names[&c.f] == k).map(|c| c.secs).sum();
        let m = launches.iter().filter(|l| l.0 == k).count();
        eprintln!("  card {k:12} {:.4} s ×{m}  (processor {:.4} s)", t / 3.0, c);
    }
    Ok(())
}
