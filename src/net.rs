// The arithmetic of the Go network, for WebAssembly: a KataGo version 8 network of six blocks and 96 channels.
// The page writes the weights and a position's inputs into memory, calls eval, and reads the outputs back.
#![no_std]
use core::arch::wasm32::*;
#[panic_handler]
fn panic(_: &core::panic::PanicInfo) -> ! { unreachable() }

const AREA: usize = 361;
const PADDED: usize = 23 * 23;                    // room for a 5x5 filter round a 19x19 board
static mut WEIGHTS: [f32; 1_100_000] = [0.0; 1_100_000];
static mut INPUT: [f32; AREA * 22] = [0.0; AREA * 22];
static mut GLOBAL: [f32; 19] = [0.0; 19];
static mut OUT: [f32; AREA * 2 + 8] = [0.0; AREA * 2 + 8];     // policy, own, then pass, value x 3, score x 4
static mut X: [f32; AREA * 96] = [0.0; AREA * 96];
static mut Y: [f32; AREA * 96] = [0.0; AREA * 96];
static mut Z: [f32; AREA * 96] = [0.0; AREA * 96];
static mut H: [f32; AREA * 96] = [0.0; AREA * 96];
static mut PAD: [f32; PADDED * 96] = [0.0; PADDED * 96];

#[no_mangle] pub extern "C" fn weights() -> *mut f32 { &raw mut WEIGHTS as *mut f32 }
#[no_mangle] pub extern "C" fn input() -> *mut f32 { &raw mut INPUT as *mut f32 }
#[no_mangle] pub extern "C" fn global() -> *mut f32 { &raw mut GLOBAL as *mut f32 }
#[no_mangle] pub extern "C" fn output() -> *mut f32 { &raw mut OUT as *mut f32 }

// Filters lie in memory as [eight outputs][place][input][output], so eight outputs are summed at a time.
unsafe fn conv(x: *const f32, n: usize, k: usize, inn: usize, out: usize, w: &mut *const f32, y: *mut f32) {
    let r = k / 2; let side = n + 2 * r; let pad = &raw mut PAD as *mut f32;
    let src = if r == 0 { x } else {
        core::ptr::write_bytes(pad, 0, side * side * inn);
        for row in 0..n { core::ptr::copy_nonoverlapping(x.add(row * n * inn), pad.add(((row + r) * side + r) * inn), n * inn); }
        pad as *const f32
    };
    let at = |p: usize| ((p / n) * side + p % n) * inn;
    let area = n * n; let mut o = 0;
    while o < out {
        let mut p = 0;
        while p + 6 <= area { block::<6>(src, &[at(p), at(p + 1), at(p + 2), at(p + 3), at(p + 4), at(p + 5)], k, side, inn, *w, y.add(p * out + o), out); p += 6; }
        while p < area { block::<1>(src, &[at(p)], k, side, inn, *w, y.add(p * out + o), out); p += 1; }
        *w = w.add(k * k * inn * 8);
        o += 8;
    }
}
#[inline(always)]
unsafe fn block<const P: usize>(x: *const f32, at: &[usize; P], k: usize, side: usize, inn: usize, w: *const f32, y: *mut f32, out: usize) {
    let mut lo = [f32x4_splat(0.0); P]; let mut hi = [f32x4_splat(0.0); P]; let mut w = w;
    for dy in 0..k { for dx in 0..k {
        let from = x.add((dy * side + dx) * inn);
        for i in 0..inn {
            let a = v128_load(w as *const v128); let b = v128_load(w.add(4) as *const v128); w = w.add(8);
            for p in 0..P { let v = v128_load32_splat(from.add(at[p] + i) as *const u32); lo[p] = f32x4_add(lo[p], f32x4_mul(v, a)); hi[p] = f32x4_add(hi[p], f32x4_mul(v, b)); }
        }
    } }
    for p in 0..P { v128_store(y.add(p * out) as *mut v128, lo[p]); v128_store(y.add(p * out + 4) as *mut v128, hi[p]); }
}
// The one-output filters at the ends.
unsafe fn single(x: *const f32, area: usize, inn: usize, w: &mut *const f32, y: *mut f32) {
    for p in 0..area { let mut s = 0.0; for i in 0..inn { s += *x.add(p * inn + i) * *w.add(i); } *y.add(p) = s; }
    *w = w.add(inn);
}
// Normalise and cut off below zero: x * mul + add, at least 0.
unsafe fn norm(x: *const f32, area: usize, c: usize, w: &mut *const f32, y: *mut f32) {
    let zero = f32x4_splat(0.0);
    for p in 0..area { let mut i = 0; while i < c { let j = p * c + i; v128_store(y.add(j) as *mut v128, f32x4_pmax(zero, f32x4_add(f32x4_mul(v128_load(x.add(j) as *const v128), v128_load(w.add(i) as *const v128)), v128_load(w.add(c + i) as *const v128)))); i += 4; } }
    *w = w.add(2 * c);
}
unsafe fn matmul(x: *const f32, inn: usize, out: usize, w: &mut *const f32, y: *mut f32) {
    core::ptr::write_bytes(y, 0, out);
    for i in 0..inn { let v = *x.add(i); for o in 0..out { *y.add(o) += v * *w.add(i * out + o); } }
    *w = w.add(inn * out);
}
unsafe fn add_all(x: *mut f32, area: usize, c: usize, b: *const f32) { for p in 0..area { for i in 0..c { *x.add(p * c + i) += *b.add(i); } } }
unsafe fn averages(x: *const f32, area: usize, c: usize, to: *mut f32) {
    core::ptr::write_bytes(to, 0, c);
    for p in 0..area { for i in 0..c { *to.add(i) += *x.add(p * c + i); } }
    for i in 0..c { *to.add(i) /= area as f32; }
}
// Average, average scaled by the size of the board, and maximum.
unsafe fn pool(x: *const f32, n: usize, c: usize, to: *mut f32) {
    averages(x, n * n, c, to);
    let f = (n as f32 - 14.0) * 0.1;
    for i in 0..c { *to.add(c + i) = *to.add(i) * f; *to.add(2 * c + i) = *x.add(i); }
    for p in 1..n * n { for i in 0..c { let v = *x.add(p * c + i); if v > *to.add(2 * c + i) { *to.add(2 * c + i) = v; } } }
}

#[no_mangle]
pub unsafe extern "C" fn eval(n: usize) {
    let area = n * n; let mut at = &raw const WEIGHTS as *const f32; let w = &mut at;
    let (x, y, z, h) = (&raw mut X as *mut f32, &raw mut Y as *mut f32, &raw mut Z as *mut f32, &raw mut H as *mut f32);
    let out = &raw mut OUT as *mut f32; let mut b = [0f32; 192]; let mut g = [0f32; 192]; let (b, g) = (b.as_mut_ptr(), g.as_mut_ptr());
    conv(&raw const INPUT as *const f32, n, 5, 22, 96, w, x);
    matmul(&raw const GLOBAL as *const f32, 19, 96, w, b); add_all(x, area, 96, b);
    for k in 0..6 {
        norm(x, area, 96, w, h);
        let mid = if k == 2 || k == 4 { 64 } else { 96 };
        conv(h, n, 3, 96, mid, w, y);
        if mid == 64 { conv(h, n, 3, 96, 32, w, z); norm(z, area, 32, w, z); pool(z, n, 32, g); matmul(g, 96, 64, w, b); add_all(y, area, 64, b); }
        norm(y, area, mid, w, y);
        conv(y, n, 3, mid, 96, w, z);
        let mut i = 0; while i < area * 96 { v128_store(x.add(i) as *mut v128, f32x4_add(v128_load(x.add(i) as *const v128), v128_load(z.add(i) as *const v128))); i += 4; }
    }
    norm(x, area, 96, w, x);
    conv(x, n, 1, 96, 32, w, y); conv(x, n, 1, 96, 32, w, z); norm(z, area, 32, w, z); pool(z, n, 32, g);
    matmul(g, 96, 32, w, b); add_all(y, area, 32, b); norm(y, area, 32, w, y); single(y, area, 32, w, out);
    matmul(g, 96, 1, w, out.add(2 * AREA));
    conv(x, n, 1, 96, 32, w, y); norm(y, area, 32, w, y); averages(y, area, 32, g);
    let f = n as f32 - 14.0; for i in 0..32 { let v = *g.add(i); *g.add(32 + i) = v * f * 0.1; *g.add(64 + i) = v * (f * f * 0.01 - 0.1); }
    matmul(g, 96, WIDE, w, b); for i in 0..WIDE { let v = *b.add(i) + *w.add(i); *b.add(i) = if v > 0.0 { v } else { 0.0 }; } *w = w.add(WIDE);
    matmul(b, WIDE, 3, w, out.add(2 * AREA + 1)); for i in 0..3 { *out.add(2 * AREA + 1 + i) += *w.add(i); } *w = w.add(3);
    matmul(b, WIDE, 4, w, out.add(2 * AREA + 4)); for i in 0..4 { *out.add(2 * AREA + 4 + i) += *w.add(i); } *w = w.add(4);
    single(y, area, 32, w, out.add(AREA));
}
const WIDE: usize = 64;
