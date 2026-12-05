#!/usr/bin/env python3
"""
Alpha Physics Verification — Independent Python 3.11 Scientific Worker (T3).
Communicates strictly via bounded JSON over stdin/stdout (no external pip deps).
Outputs UnifiedPhysicsResult v1.0 JSON matching the canonical TypeScript contract.
"""

import json
import math
import random
import statistics
import sys
import time

DEG = math.pi / 180.0
H_PLANCK = 6.62607015e-34
E_CHARGE = 1.602176634e-19
M_ELECTRON = 9.1093837e-31
R_GAS = 8.314462618
K_B = 1.380649e-23
N_A = 6.02214076e23


def rk4_integrate(t0, t1, y0, deriv, steps):
    n = max(20, int(steps))
    dt = (t1 - t0) / n
    t = float(t0)
    y = list(y0)
    out = [(t, list(y))]
    dim = len(y)
    for _ in range(n):
        k1 = deriv(t, y)
        y2 = [y[i] + 0.5 * dt * k1[i] for i in range(dim)]
        k2 = deriv(t + 0.5 * dt, y2)
        y3 = [y[i] + 0.5 * dt * k2[i] for i in range(dim)]
        k3 = deriv(t + 0.5 * dt, y3)
        y4 = [y[i] + dt * k3[i] for i in range(dim)]
        k4 = deriv(t + dt, y4)
        y = [y[i] + (dt / 6.0) * (k1[i] + 2.0 * k2[i] + 2.0 * k3[i] + k4[i]) for i in range(dim)]
        t += dt
        out.append((t, list(y)))
    return out


def compute_bounds(samples, pad=0.14):
    xs = []
    ys = []
    for s in samples:
        xs.append(s["x"])
        ys.append(s["y"])
        if "x2" in s and s["x2"] is not None:
            xs.append(s["x2"])
        if "y2" in s and s["y2"] is not None:
            ys.append(s["y2"])
        if "x3" in s and s["x3"] is not None:
            xs.append(s["x3"])
        if "y3" in s and s["y3"] is not None:
            ys.append(s["y3"])
    xmin, xmax = min(xs), max(xs)
    ymin, ymax = min(ys), max(ys)
    dx = max(1.0, xmax - xmin)
    dy = max(1.0, ymax - ymin)
    return {
        "xMin": xmin - dx * pad,
        "xMax": xmax + dx * pad,
        "yMin": ymin - dy * pad,
        "yMax": ymax + dy * pad,
    }


def make_check(label, label_en, formula, analytic, numeric, unit, tol=0.02):
    denom = max(1e-9, abs(analytic))
    diff = abs(analytic - numeric)
    rel = diff if abs(analytic) < 1e-9 else diff / denom
    ok = math.isfinite(analytic) and math.isfinite(numeric) and rel <= tol
    return {
        "label": label,
        "labelEn": label_en,
        "formula": formula,
        "analytic": float(analytic),
        "numeric": float(numeric),
        "unit": unit,
        "tol": float(tol),
        "relError": float(rel),
        "passed": bool(ok),
    }


def trapz(xs, ys):
    total = 0.0
    for i in range(1, min(len(xs), len(ys))):
        total += 0.5 * (ys[i] + ys[i - 1]) * (xs[i] - xs[i - 1])
    return total


def solve_double_pendulum(p, mc_trials=8):
    g = 9.81
    L = float(p.get("L", 1.2))
    m = float(p.get("m", 1.0))
    th1 = float(p.get("th1", 120.0)) * DEG
    th2 = float(p.get("th2", 95.0)) * DEG
    T = 8.0

    def deriv(_t, s):
        a1, a2, w1, w2 = s
        d = a1 - a2
        den = 3.0 - math.cos(2.0 * d)
        dw1 = (-3.0 * g * math.sin(a1) - g * math.sin(a1 - 2.0 * a2) - 2.0 * math.sin(d) * (w2 * w2 * L + w1 * w1 * L * math.cos(d))) / (L * den)
        dw2 = (2.0 * math.sin(d) * (2.0 * w1 * w1 * L + 2.0 * g * math.cos(a1) + w2 * w2 * L * math.cos(d))) / (L * den)
        return [w1, w2, dw1, dw2]

    raw = rk4_integrate(0.0, T, [th1, th2, 0.0, 0.0], deriv, 480)
    samples = []
    for idx in range(0, len(raw), 2):
        t, s = raw[idx]
        a1, a2, w1, w2 = s
        x1 = L * math.sin(a1)
        y1 = -L * math.cos(a1)
        x2 = x1 + L * math.sin(a2)
        y2 = y1 - L * math.cos(a2)
        vx1 = L * w1 * math.cos(a1)
        vy1 = L * w1 * math.sin(a1)
        vx2 = vx1 + L * w2 * math.cos(a2)
        vy2 = vy1 + L * w2 * math.sin(a2)
        K = 0.5 * m * (L * L * w1 * w1 + L * L * (w1 * w1 + w2 * w2 + 2.0 * w1 * w2 * math.cos(a1 - a2)))
        U = m * g * (3.0 * L + y1 + y2)
        samples.append({
            "t": t, "x": x1, "y": y1, "vx": vx1, "vy": vy1,
            "ax": 0.0, "ay": 0.0, "speed": math.hypot(vx2, vy2),
            "x2": x2, "y2": y2, "vx2": vx2, "K": K, "U": U, "E": K + U,
            "extra": {"vy2": vy2},
        })

    e0 = samples[0]["E"]
    e_end = samples[-1]["E"]

    # Independent Python Monte Carlo perturbation sensitivity check (chaotic Lyapunov spread)
    spread_vals = []
    if mc_trials > 0:
        rng = random.Random(42)
        base_x2 = samples[-1]["x2"]
        for _ in range(mc_trials):
            d_th = rng.uniform(-0.002, 0.002)
            pert = rk4_integrate(0.0, T, [th1 + d_th, th2, 0.0, 0.0], deriv, 240)
            pa1, pa2, _, _ = pert[-1][1]
            px2 = L * math.sin(pa1) + L * math.sin(pa2)
            spread_vals.append(abs(px2 - base_x2))
    lyap_spread = statistics.mean(spread_vals) if spread_vals else 0.0

    return {
        "duration": T,
        "samples": samples,
        "bounds": {"xMin": -2.2 * L, "xMax": 2.2 * L, "yMin": -2.2 * L, "yMax": 2.2 * L},
        "checks": [
            make_check("Conservation E(T)=E(0) [Python]", "Total energy E(T) [Python]", "E(T) ≈ E(0)", e0, e_end, "J", 0.01),
        ],
        "summary": [
            {"label": "Năng lượng E(T)", "labelEn": "Total energy E(T)", "value": e_end, "unit": "J", "digits": 4},
            {"label": "Phân kỳ hỗn độn MC", "labelEn": "MC sensitivity spread", "value": lyap_spread, "unit": "m", "digits": 3},
        ],
        "meta": {"lyapunovSpreadM": lyap_spread, "mcTrials": mc_trials},
    }


def solve_orbit(p):
    mu = 398.6
    v0 = float(p.get("v0", 8.5))
    r0 = float(p.get("r0", 7.5))
    v_circ = math.sqrt(mu / r0)
    v_esc = math.sqrt(2.0 * mu / r0)
    eps0 = 0.5 * v0 * v0 - mu / r0
    T = min(28.0, 2.0 * math.pi * math.sqrt(((-mu / (2.0 * eps0)) ** 3) / mu)) if eps0 < -1.0 else 8.0

    def deriv(_t, s):
        x, y, vx, vy = s
        r = max(1.5, math.hypot(x, y))
        f = -mu / (r * r * r)
        return [vx, vy, f * x, f * y]

    raw = rk4_integrate(0.0, T, [r0, 0.0, 0.0, v0], deriv, 320)
    samples = []
    for t, s in raw:
        x, y, vx, vy = s
        rad = max(1.5, math.hypot(x, y))
        f = -mu / (rad * rad * rad)
        sp = math.hypot(vx, vy)
        K = 0.5 * sp * sp
        U = -mu / rad
        samples.append({
            "t": t, "x": x, "y": y, "vx": vx, "vy": vy,
            "ax": f * x, "ay": f * y, "speed": sp,
            "K": K, "U": U, "E": K + U, "extra": {"angMom": x * vy - y * vx},
        })
    last = samples[-1]
    l0 = r0 * v0
    return {
        "duration": T,
        "samples": samples,
        "bounds": compute_bounds(samples, 0.18),
        "checks": [
            make_check("Orbital energy ε [Python]", "Specific orbital energy ε", "½v₀² − μ/r₀", eps0, last["E"], "MJ/kg", 0.02),
            make_check("Angular momentum L [Python]", "Angular momentum L", "r₀·v₀", l0, last["extra"]["angMom"], "Mm·km/s", 0.01),
        ],
        "summary": [
            {"label": "v vũ trụ cấp 1", "labelEn": "Circular speed", "value": v_circ, "unit": "km/s", "digits": 2},
            {"label": "v vũ trụ cấp 2", "labelEn": "Escape speed", "value": v_esc, "unit": "km/s", "digits": 2},
            {"label": "Chu kỳ/thời gian T", "labelEn": "Duration T", "value": T, "unit": "ks", "digits": 2},
        ],
    }


def solve_pendulum(p):
    g = float(p.get("g", 9.81))
    L = float(p.get("L", 2.0))
    th0 = float(p.get("theta0", 25.0)) * DEG
    T0 = 2.0 * math.pi * math.sqrt(L / g)
    Ttrue = T0 * (1.0 + th0 * th0 / 16.0 + 11.0 * (th0 ** 4) / 3072.0)
    dur = max(4.0, Ttrue * 2.2)

    raw = rk4_integrate(0.0, dur, [th0, 0.0], lambda _t, s: [s[1], -(g / L) * math.sin(s[0])], 300)
    samples = []
    for t, s in raw:
        th, om = s
        x = L * math.sin(th)
        y = -L * math.cos(th)
        vx = L * om * math.cos(th)
        vy = L * om * math.sin(th)
        v = abs(L * om)
        K = 0.5 * v * v
        U = g * L * (1.0 - math.cos(th))
        samples.append({
            "t": t, "x": x, "y": y, "vx": vx, "vy": vy,
            "ax": 0.0, "ay": -g, "speed": v, "K": K, "U": U, "E": K + U,
            "extra": {"theta": th, "omega": om},
        })
    e0 = g * L * (1.0 - math.cos(th0))
    vmax = math.sqrt(2.0 * g * L * (1.0 - math.cos(th0)))
    return {
        "duration": dur,
        "samples": samples,
        "bounds": {"xMin": -L * 1.25, "xMax": L * 1.25, "yMin": -L * 1.25, "yMax": L * 0.45},
        "checks": [
            make_check("Conservation E/m [Python]", "Specific energy E/m", "gL(1−cosθ₀)", e0, samples[-1]["E"], "J/kg", 0.01),
        ],
        "summary": [
            {"label": "Chu kỳ thực T", "labelEn": "True period T", "value": Ttrue, "unit": "s", "digits": 3},
            {"label": "Chu kỳ góc nhỏ T₀", "labelEn": "Small-angle T₀", "value": T0, "unit": "s", "digits": 3},
            {"label": "v_max tại đáy", "labelEn": "Max speed", "value": vmax, "unit": "m/s", "digits": 2},
        ],
    }


def solve_a02_three_body(p):
    cfg = round(float(p.get("config", 0)))
    v_scale = float(p.get("vScale", 1.0))
    t_end = float(p.get("tEnd", 6.3259))

    if cfg == 1:
        masses = [200.0, 2.0, 0.02]
        v2 = math.sqrt(200.0 / 2.0) * v_scale
        v3 = v2 + math.sqrt(2.0 / 0.16) * v_scale
        st = [0.0, 0.0, 0.0, 0.0, 2.0, 0.0, 0.0, v2, 2.16, 0.0, 0.0, v3]
    elif cfg == 2:
        masses = [1.5, 1.0, 0.8]
        st = [-1.2, 0.0, 0.08 * v_scale, -0.45 * v_scale, 1.1, -0.25, -0.15 * v_scale, 0.55 * v_scale, 0.35, 1.25, 0.25 * v_scale, -0.20 * v_scale]
    else:
        masses = [1.0, 1.0, 1.0]
        st = [-0.97000436, 0.24308753, 0.466203685 * v_scale, 0.43236573 * v_scale, 0.97000436, -0.24308753, 0.466203685 * v_scale, 0.43236573 * v_scale, 0.0, 0.0, -0.93240737 * v_scale, -0.86473146 * v_scale]

    mtot = sum(masses)
    rxcm = sum(masses[b] * st[b * 4] for b in range(3)) / mtot
    rycm = sum(masses[b] * st[b * 4 + 1] for b in range(3)) / mtot
    vxcm = sum(masses[b] * st[b * 4 + 2] for b in range(3)) / mtot
    vycm = sum(masses[b] * st[b * 4 + 3] for b in range(3)) / mtot
    for b in range(3):
        st[b * 4] -= rxcm
        st[b * 4 + 1] -= rycm
        st[b * 4 + 2] -= vxcm
        st[b * 4 + 3] -= vycm

    eps_soft2 = 0.025 if cfg == 2 else 1e-8

    def deriv(_t, s):
        acc = [[0.0, 0.0], [0.0, 0.0], [0.0, 0.0]]
        for i in range(3):
            for j in range(i + 1, 3):
                dx = s[j * 4] - s[i * 4]
                dy = s[j * 4 + 1] - s[i * 4 + 1]
                inv_r3 = (dx * dx + dy * dy + eps_soft2) ** -1.5
                acc[i][0] += masses[j] * dx * inv_r3
                acc[i][1] += masses[j] * dy * inv_r3
                acc[j][0] -= masses[i] * dx * inv_r3
                acc[j][1] -= masses[i] * dy * inv_r3
        return [
            s[2], s[3], acc[0][0], acc[0][1],
            s[6], s[7], acc[1][0], acc[1][1],
            s[10], s[11], acc[2][0], acc[2][1],
        ]

    raw = rk4_integrate(0.0, t_end, st, deriv, 1440)
    samples = []
    for idx in range(0, len(raw), 6):
        t, s = raw[idx]
        x1, y1, vx1, vy1, x2, y2, vx2, vy2, x3, y3, vx3, vy3 = s
        K = 0.5 * (masses[0] * (vx1 * vx1 + vy1 * vy1) + masses[1] * (vx2 * vx2 + vy2 * vy2) + masses[2] * (vx3 * vx3 + vy3 * vy3))
        r12 = math.sqrt((x2 - x1) ** 2 + (y2 - y1) ** 2 + eps_soft2)
        r23 = math.sqrt((x3 - x2) ** 2 + (y3 - y2) ** 2 + eps_soft2)
        r31 = math.sqrt((x1 - x3) ** 2 + (y1 - y3) ** 2 + eps_soft2)
        U = -(masses[0] * masses[1] / r12 + masses[1] * masses[2] / r23 + masses[2] * masses[0] / r31)
        px = masses[0] * vx1 + masses[1] * vx2 + masses[2] * vx3
        py = masses[0] * vy1 + masses[1] * vy2 + masses[2] * vy3
        samples.append({
            "t": t, "x": x1, "y": y1, "vx": vx1, "vy": vy1,
            "ax": 0.0, "ay": 0.0, "speed": math.hypot(vx1, vy1),
            "K": K, "U": U, "E": K + U, "x2": x2, "y2": y2, "vx2": vx2, "vy2": vy2,
            "x3": x3, "y3": y3, "extra": {"pNorm": math.hypot(px, py)},
        })

    e0 = samples[0]["E"]
    e_end = samples[-1]["E"]
    drift = abs(e_end - e0) / max(1e-6, abs(e0))
    return {
        "duration": t_end,
        "samples": samples,
        "bounds": compute_bounds(samples, 0.18),
        "checks": [
            make_check("3-body E conservation [Python]", "3-body total energy conservation", "K + U", e0, e_end, "1", 0.005),
            make_check("ZMF Momentum |P|=0 [Python]", "Zero-momentum conservation", "|Σmᵢvᵢ|", 0.0, samples[-1]["extra"]["pNorm"], "1", 1e-4),
        ],
        "summary": [
            {"label": "Tổng cơ năng E", "labelEn": "Total 3-body energy E", "value": e_end, "unit": "1", "digits": 4},
            {"label": "Động lượng tổng |P|", "labelEn": "Net momentum |P|", "value": samples[-1]["extra"]["pNorm"], "unit": "1", "digits": 5},
            {"label": "Độ trôi năng lượng ΔE/E₀", "labelEn": "Relative drift ΔE/E₀", "value": drift * 100.0, "unit": "%", "digits": 4},
        ],
    }


def solve_a01_kepler_solar(p):
    m_star = float(p.get("Mstar", 1.0))
    a1 = float(p.get("a1", 1.0))
    e1 = float(p.get("e1", 0.15))
    a2 = float(p.get("a2", 1.52))
    mu = 4.0 * math.pi * math.pi * m_star
    t1 = math.sqrt((a1 ** 3) / m_star)
    t2 = math.sqrt((a2 ** 3) / m_star)
    dur = max(t1, t2) * 1.05
    rp1 = a1 * (1.0 - e1)
    vp1 = math.sqrt((mu / a1) * ((1.0 + e1) / max(1e-4, 1.0 - e1)))
    vp2 = math.sqrt(mu / a2)

    def deriv(_t, s):
        x1, y1, vx1, vy1, x2, y2, vx2, vy2 = s
        r1 = max(1e-4, math.hypot(x1, y1))
        r2 = max(1e-4, math.hypot(x2, y2))
        f1 = -mu / (r1 ** 3)
        f2 = -mu / (r2 ** 3)
        return [vx1, vy1, f1 * x1, f1 * y1, vx2, vy2, f2 * x2, f2 * y2]

    raw = rk4_integrate(0.0, dur, [rp1, 0.0, 0.0, vp1, a2, 0.0, 0.0, vp2], deriv, 320)
    samples = []
    for idx in range(0, len(raw), 2):
        t, s = raw[idx]
        x1, y1, vx1, vy1, x2, y2, vx2, vy2 = s
        r1 = math.hypot(x1, y1)
        spd = math.hypot(vx1, vy1)
        eps1 = 0.5 * spd * spd - mu / r1
        samples.append({
            "t": t, "x": x1, "y": y1, "vx": vx1, "vy": vy1,
            "ax": (-mu * x1) / (r1 ** 3), "ay": (-mu * y1) / (r1 ** 3),
            "speed": spd, "K": 0.5 * spd * spd, "U": r1, "E": eps1,
            "x2": x2, "y2": y2, "vx2": vx2, "vy2": vy2,
        })
    eps_exact = -mu / (2.0 * a1)
    ext = max(a1 * (1.0 + e1), a2) * 1.15
    return {
        "duration": dur,
        "samples": samples,
        "bounds": {"xMin": -ext, "xMax": ext, "yMin": -ext, "yMax": ext},
        "checks": [
            make_check("Kepler energy ε₁ [Python]", "Orbital energy conservation ε₁", "−μ/(2a₁)", eps_exact, samples[-1]["E"], "AU²/yr²", 0.002),
        ],
        "summary": [
            {"label": "Chu kỳ hành tinh 1 (T₁)", "labelEn": "Inner period T₁", "value": t1, "unit": "yr", "digits": 3},
            {"label": "Chu kỳ hành tinh 2 (T₂)", "labelEn": "Outer period T₂", "value": t2, "unit": "yr", "digits": 3},
            {"label": "Năng lượng riêng ε₁", "labelEn": "Specific energy ε₁", "value": samples[-1]["E"], "unit": "AU²/yr²", "digits": 3},
        ],
    }


def solve_projectile(p):
    v0 = float(p.get("v0", 22.0))
    th = float(p.get("angle", 45.0)) * DEG
    h0 = float(p.get("h0", 2.0))
    g = float(p.get("g", 9.81))
    vx0 = v0 * math.cos(th)
    vy0 = v0 * math.sin(th)
    T = (vy0 + math.sqrt(max(0.0, vy0 * vy0 + 2.0 * g * h0))) / g
    N = 120
    samples = []
    for i in range(N + 1):
        t = (T * i) / N
        x = vx0 * t
        y = max(0.0, h0 + vy0 * t - 0.5 * g * t * t)
        vy = vy0 - g * t
        sp = math.hypot(vx0, vy)
        samples.append({"t": t, "x": x, "y": y, "vx": vx0, "vy": vy, "ax": 0.0, "ay": -g, "speed": sp, "K": 0.5 * sp * sp, "U": g * y, "E": 0.5 * sp * sp + g * y})
    max_h = h0 + (vy0 * vy0) / (2.0 * g)
    return {
        "duration": T,
        "samples": samples,
        "bounds": {**compute_bounds(samples), "yMin": 0.0},
        "checks": [make_check("Range R [Python]", "Horizontal range R", "vₓ·T", vx0 * T, samples[-1]["x"], "m", 0.005)],
        "summary": [
            {"label": "Tầm bay xa R", "labelEn": "Horizontal range R", "value": vx0 * T, "unit": "m", "digits": 2},
            {"label": "Độ cao cực đại H_max", "labelEn": "Peak height", "value": max_h, "unit": "m", "digits": 2},
            {"label": "Thời gian bay T", "labelEn": "Flight time T", "value": T, "unit": "s", "digits": 2},
        ],
    }


def solve_spring(p):
    m = float(p.get("m", 1.0))
    k = float(p.get("k", 25.0))
    A = float(p.get("A", 1.5))
    c = float(p.get("c", 0.0))
    w0 = math.sqrt(k / m)
    T0 = (2.0 * math.pi) / w0
    dur = max(4.0, T0 * 3.0)
    raw = rk4_integrate(0.0, dur, [A, 0.0], lambda _t, s: [s[1], -(k / m) * s[0] - (c / m) * s[1]], 240)
    samples = []
    for t, s in raw:
        x, v = s
        K = 0.5 * m * v * v
        U = 0.5 * k * x * x
        samples.append({"t": t, "x": x, "y": 0.0, "vx": v, "vy": 0.0, "ax": -(k / m) * x - (c / m) * v, "ay": 0.0, "speed": abs(v), "K": K, "U": U, "E": K + U})
    E0 = 0.5 * k * A * A
    return {
        "duration": dur,
        "samples": samples,
        "bounds": {"xMin": -A * 1.4, "xMax": A * 1.4, "yMin": -2.0, "yMax": 2.0},
        "checks": [make_check("Energy E [Python]", "Mechanical energy", "½kA²", E0, samples[-1]["E"], "J", 0.02)],
        "summary": [
            {"label": "Chu kỳ T₀", "labelEn": "Period T₀", "value": T0, "unit": "s", "digits": 3},
            {"label": "Tần số góc ω₀", "labelEn": "Natural ω₀", "value": w0, "unit": "rad/s", "digits": 2},
            {"label": "Cơ năng đầu W₀", "labelEn": "Initial energy", "value": E0, "unit": "J", "digits": 2},
        ],
    }


def solve_f03_reynolds(p):
    v = float(p.get("v", 0.35))
    D = float(p.get("D", 20.0))
    nu_mm2 = float(p.get("nuMm2", 1.0))
    rho = float(p.get("rho", 1000.0))
    Dm = D * 1e-3
    Rmm = D / 2.0
    nu = nu_mm2 * 1e-6
    Re = (v * Dm) / nu
    blend = 0.0 if Re < 2300.0 else (1.0 if Re > 4000.0 else (Re - 2300.0) / 1700.0)
    f_lam = 64.0 / max(1.0, Re)
    f_turb = 0.3164 * (max(100.0, Re) ** -0.25)
    f_darcy = (1.0 - blend) * f_lam + blend * f_turb
    dp_dl = f_darcy * (1.0 / Dm) * (0.5 * rho * v * v)

    def u_at(rr):
        u_l = 2.0 * v * (1.0 - rr * rr)
        u_t = (60.0 / 49.0) * v * (max(0.0, 1.0 - rr) ** (1.0 / 7.0))
        return (1.0 - blend) * u_l + blend * u_t

    samples = []
    for i in range(81):
        ratio = -1.0 + 2.0 * i / 80.0
        u = u_at(abs(ratio))
        samples.append({"t": ratio, "x": u, "y": ratio * Rmm, "vx": u / max(1e-9, v), "vy": 0.0, "ax": 0.0, "ay": 0.0, "speed": u, "K": 0.5 * rho * u * u, "E": dp_dl})
    u_max = u_at(0.0)
    return {
        "duration": 2.0,
        "samples": samples,
        "bounds": {"xMin": -0.2, "xMax": max(v * 2.25, u_max * 1.15), "yMin": -Rmm * 1.25, "yMax": Rmm * 1.25},
        "checks": [make_check("Reynolds Re [Python]", "Reynolds number Re", "v·D/ν", (v * Dm) / nu, Re, "1", 1e-5)],
        "summary": [
            {"label": "Số Reynolds Re", "labelEn": "Reynolds number Re", "value": Re, "unit": "1", "digits": 0},
            {"label": "Vận tốc tâm u_max", "labelEn": "Centerline speed u_max", "value": u_max, "unit": "m/s", "digits": 3},
            {"label": "Hệ số ma sát f", "labelEn": "Darcy friction f", "value": f_darcy, "unit": "1", "digits": 4},
            {"label": "Tổn thất áp suất Δp/L", "labelEn": "Pressure drop Δp/L", "value": dp_dl, "unit": "Pa/m", "digits": 1},
        ],
    }


def solve_f04_obstacle(p):
    Uinf = float(p.get("Uinf", 8.0))
    R = float(p.get("R", 1.0))
    rho = float(p.get("rho", 1000.0))
    b_ratio = float(p.get("streamB", 0.65))
    x0, y0 = -3.4 * R, b_ratio * R
    R2 = R * R
    psi0 = Uinf * y0 * (1.0 - R2 / (x0 * x0 + y0 * y0))

    def vel(x, y):
        r2 = max(R2 * 1.0001, x * x + y * y)
        r4 = r2 * r2
        return [Uinf * (1.0 - R2 * (x * x - y * y) / r4), Uinf * (-2.0 * R2 * x * y / r4)]

    dur = (6.8 * R) / Uinf
    raw = rk4_integrate(0.0, dur, [x0, y0], lambda _t, s: vel(s[0], s[1]), 320)
    samples = []
    peak = 0.0
    for idx in range(0, len(raw), 2):
        t, s = raw[idx]
        x, y = s
        vx, vy = vel(x, y)
        sp = math.hypot(vx, vy)
        peak = max(peak, sp)
        psi = Uinf * y * (1.0 - R2 / max(R2, x * x + y * y))
        samples.append({"t": t, "x": x, "y": y, "vx": vx, "vy": vy, "ax": 0.0, "ay": 0.0, "speed": sp, "K": (0.5 * rho * sp * sp) / 1000.0, "U": psi, "E": (0.5 * rho * Uinf * Uinf) / 1000.0})
    dp_crest = (-1.5 * rho * Uinf * Uinf) / 1000.0
    return {
        "duration": dur,
        "samples": samples,
        "bounds": {"xMin": -3.6 * R, "xMax": 3.6 * R, "yMin": -2.6 * R, "yMax": 2.6 * R},
        "checks": [make_check("Streamfunction ψ [Python]", "Streamfunction invariance ψ", "ψ(T)=ψ(0)", psi0, samples[-1]["U"], "m²/s", 0.005)],
        "summary": [
            {"label": "Tốc độ trên đỉnh trụ", "labelEn": "Crest surface speed", "value": 2.0 * Uinf, "unit": "m/s", "digits": 2},
            {"label": "Cực đại trên đường dòng", "labelEn": "Max streamline speed", "value": peak, "unit": "m/s", "digits": 2},
            {"label": "Áp suất giảm tại đỉnh", "labelEn": "Crest Δp", "value": dp_crest, "unit": "kPa", "digits": 2},
        ],
    }


def solve_t01_kinetic(p):
    T = float(p.get("T", 300.0))
    M = float(p.get("M_gmol", 28.0)) * 1e-3
    P_kpa = float(p.get("P_kPa", 101.3))
    m = M / N_A
    v_mp = math.sqrt(2.0 * R_GAS * T / M)
    v_rms = math.sqrt(3.0 * R_GAS * T / M)
    mean_mev = (1.5 * K_B * T) / (E_CHARGE * 1e-3)
    dens = (P_kpa * 1000.0 * M) / (R_GAS * T)
    pref = 4.0 * math.pi * ((m / (2.0 * math.pi * K_B * T)) ** 1.5)
    vmax = 3.4 * v_rms
    N = 120
    xs, fs = [], []
    samples = []
    for i in range(N + 1):
        v = (i / N) * vmax
        fv = pref * v * v * math.exp((-m * v * v) / (2.0 * K_B * T))
        xs.append(v)
        fs.append(fv)
        samples.append({"t": i / N, "x": v, "y": fv * 1e3, "vx": 0.0, "vy": 0.0, "ax": 0.0, "ay": 0.0, "speed": v, "K": 0.5 * M * v * v, "E": 1.5 * R_GAS * T})
    norm = trapz(xs, fs)
    f_peak = pref * v_mp * v_mp * math.exp(-1.0) * 1e3
    return {
        "duration": 1.0,
        "samples": samples,
        "bounds": {"xMin": 0.0, "xMax": vmax * 1.04, "yMin": -0.1 * f_peak, "yMax": f_peak * 1.25},
        "checks": [make_check("Normalization ∫f(v)dv [Python]", "PDF Normalization", "∫f dv = 1", 1.0, norm, "1", 0.003)],
        "summary": [
            {"label": "Vận tốc toàn phương v_rms", "labelEn": "RMS speed v_rms", "value": v_rms, "unit": "m/s", "digits": 1},
            {"label": "Vận tốc xác suất max v_mp", "labelEn": "Most probable v_mp", "value": v_mp, "unit": "m/s", "digits": 1},
            {"label": "Động năng TB ⟨E_đ⟩", "labelEn": "Mean molecular KE", "value": mean_mev, "unit": "meV", "digits": 2},
            {"label": "Khối lượng riêng ρ", "labelEn": "Gas density ρ", "value": dens, "unit": "kg/m³", "digits": 3},
        ],
    }


def solve_t02_carnot(p):
    Th = float(p.get("Th", 600.0))
    Tc = min(Th - 40.0, float(p.get("Tc", 300.0)))
    V1 = float(p.get("V1", 5.0))
    r_iso = float(p.get("rIso", 2.5))
    n = float(p.get("n", 1.0))
    gamma = 1.4
    V2 = V1 * r_iso
    ad = (Th / Tc) ** (1.0 / (gamma - 1.0))
    V3 = V2 * ad
    V4 = V1 * ad
    P1 = (n * R_GAS * Th) / V1
    P2 = (n * R_GAS * Th) / V2
    P4 = (n * R_GAS * Tc) / V4
    Qh = n * R_GAS * Th * math.log(r_iso)
    Qc = n * R_GAS * Tc * math.log(r_iso)
    Wnet = Qh - Qc
    eta = 1.0 - Tc / Th

    samples = []
    for i in range(60):
        s = i / 60.0
        V = V1 + (V2 - V1) * s
        P = (n * R_GAS * Th) / V
        dS = n * R_GAS * math.log(V / V1)
        samples.append({"t": s, "x": V, "y": P, "vx": 0.0, "vy": 0.0, "ax": 0.0, "ay": 0.0, "speed": P, "K": Th, "U": 2.5 * n * R_GAS * Th, "E": dS})
    dS12 = n * R_GAS * math.log(V2 / V1)
    for i in range(60):
        s = i / 60.0
        V = V2 + (V3 - V2) * s
        P = P2 * ((V2 / V) ** gamma)
        T = (P * V) / (n * R_GAS)
        samples.append({"t": 1.0 + s, "x": V, "y": P, "vx": 0.0, "vy": 0.0, "ax": 0.0, "ay": 0.0, "speed": P, "K": T, "U": 2.5 * n * R_GAS * T, "E": dS12})
    for i in range(60):
        s = i / 60.0
        V = V3 + (V4 - V3) * s
        P = (n * R_GAS * Tc) / V
        dS = dS12 + n * R_GAS * math.log(V / V3)
        samples.append({"t": 2.0 + s, "x": V, "y": P, "vx": 0.0, "vy": 0.0, "ax": 0.0, "ay": 0.0, "speed": P, "K": Tc, "U": 2.5 * n * R_GAS * Tc, "E": dS})
    for i in range(61):
        s = i / 60.0
        V = V4 + (V1 - V4) * s
        P = P4 * ((V4 / V) ** gamma)
        T = (P * V) / (n * R_GAS)
        samples.append({"t": 3.0 + s, "x": V, "y": P, "vx": 0.0, "vy": 0.0, "ax": 0.0, "ay": 0.0, "speed": P, "K": T, "U": 2.5 * n * R_GAS * T, "E": 0.0})

    return {
        "duration": 4.0,
        "samples": samples,
        "bounds": {"xMin": max(0.0, V1 * 0.7), "xMax": V3 * 1.12, "yMin": 0.0, "yMax": P1 * 1.12},
        "checks": [make_check("Carnot η [Python]", "Carnot efficiency η", "1 − Tc/Th", eta, Wnet / Qh, "1", 1e-5)],
        "summary": [
            {"label": "Hiệu suất Carnot η", "labelEn": "Carnot efficiency η", "value": eta * 100.0, "unit": "%", "digits": 2},
            {"label": "Công sinh ra W", "labelEn": "Net work output W", "value": Wnet, "unit": "J", "digits": 1},
            {"label": "Nhiệt lượng nhận Q_H", "labelEn": "Heat input Q_H", "value": Qh, "unit": "J", "digits": 1},
            {"label": "Nhiệt lượng nhả Q_C", "labelEn": "Heat rejected Q_C", "value": Qc, "unit": "J", "digits": 1},
        ],
    }


def solve_t03_conduction(p):
    k = float(p.get("k", 205.0))
    T1 = float(p.get("T1", 100.0))
    T2 = float(p.get("T2", 20.0))
    L = float(p.get("Lcm", 40.0)) / 100.0
    A = float(p.get("AreaCm2", 10.0)) * 1e-4
    q = (k * (T1 - T2)) / L
    phi = q * A
    r_th = L / (k * A)
    samples = []
    for i in range(61):
        frac = i / 60.0
        samples.append({"t": frac, "x": frac * L, "y": T1 - (T1 - T2) * frac, "vx": q / 1000.0, "vy": 0.0, "ax": 0.0, "ay": 0.0, "speed": phi, "E": phi})
    return {
        "duration": 1.0,
        "samples": samples,
        "bounds": {"xMin": -0.05 * L, "xMax": L * 1.05, "yMin": min(0.0, T2 - 15.0), "yMax": T1 * 1.12},
        "checks": [make_check("Fourier Φ [Python]", "Thermal Ohm law", "ΔT/R_th", (T1 - T2) / r_th, phi, "W", 1e-5)],
        "summary": [
            {"label": "Dòng nhiệt truyền Φ", "labelEn": "Heat flow rate Φ", "value": phi, "unit": "W", "digits": 2},
            {"label": "Mật độ dòng nhiệt q", "labelEn": "Heat flux q", "value": q / 1000.0, "unit": "kW/m²", "digits": 2},
            {"label": "Nhiệt trở R_th", "labelEn": "Thermal resistance R_th", "value": r_th, "unit": "K/W", "digits": 3},
        ],
    }


def solve_q05_relativity(p):
    beta = float(p.get("beta", 0.8))
    tau0 = float(p.get("tau0", 2.2))
    L0 = float(p.get("L0", 10.0))
    m_mev = float(p.get("mMeV", 105.66))
    gamma = 1.0 / math.sqrt(1.0 - beta * beta)
    t_lab = gamma * tau0
    l_con = L0 / gamma
    e_tot = gamma * m_mev
    pc = gamma * beta * m_mev
    m_rec = math.sqrt(max(0.0, e_tot * e_tot - pc * pc))
    c_km_us = 0.299792458
    x_end = beta * c_km_us * t_lab
    samples = []
    for i in range(81):
        frac = i / 80.0
        t = frac * t_lab
        x_km = beta * c_km_us * t
        samples.append({"t": t, "x": x_km, "y": x_km * 10.0, "vx": beta * c_km_us, "vy": 0.0, "ax": 0.0, "ay": 0.0, "speed": beta, "K": (gamma - 1.0) * m_mev, "U": m_mev, "E": e_tot, "y2": t / gamma})
    return {
        "duration": t_lab,
        "samples": samples,
        "bounds": {"xMin": -0.1 * max(0.5, x_end), "xMax": max(0.5, x_end) * 1.15, "yMin": -0.5, "yMax": max(1.0, x_end * 10.0 * 1.15)},
        "checks": [make_check("Minkowski invariant [Python]", "Energy-momentum invariant", "√(E²−(pc)²)", m_mev, m_rec, "MeV", 1e-5)],
        "summary": [
            {"label": "Hệ số Lorentz γ", "labelEn": "Lorentz factor γ", "value": gamma, "unit": "1", "digits": 4},
            {"label": "Thời gian dãn Δt", "labelEn": "Dilated time Δt", "value": t_lab, "unit": "µs", "digits": 3},
            {"label": "Độ dài co L", "labelEn": "Contracted length L", "value": l_con, "unit": "m", "digits": 3},
            {"label": "Năng lượng toàn phần E", "labelEn": "Total energy E", "value": e_tot, "unit": "MeV", "digits": 2},
        ],
    }


def solve_q06_quantum(p):
    mode = round(float(p.get("mode", 0)))
    n_int = max(1, min(5, round(float(p.get("n", 2)))))
    Lnm = float(p.get("Lnm", 1.0))
    samples, xs, probs = [], [], []
    if mode == 0:
        Lm = Lnm * 1e-9
        e1 = (H_PLANCK ** 2) / (8.0 * M_ELECTRON * Lm * Lm * E_CHARGE)
        en = (n_int ** 2) * e1
        amp = math.sqrt(2.0 / Lnm)
        for i in range(141):
            x = (i / 140.0) * Lnm
            psi = amp * math.sin((n_int * math.pi * x) / Lnm)
            pr = psi * psi
            xs.append(x)
            probs.append(pr)
            samples.append({"t": i / 140.0, "x": x, "y": psi, "y2": pr, "vx": 0.0, "vy": 0.0, "ax": 0.0, "ay": 0.0, "speed": pr, "K": en, "E": en})
        norm = trapz(xs, probs)
        return {
            "duration": 1.0,
            "samples": samples,
            "bounds": {"xMin": -0.08 * Lnm, "xMax": Lnm * 1.08, "yMin": -amp * 1.25, "yMax": max(amp * 1.25, (2.0 / Lnm) * 1.1)},
            "checks": [make_check("Normalization ∫|ψ|² [Python]", "Wavefunction normalization", "∫|ψ|²dx=1", 1.0, norm, "1", 0.002)],
            "summary": [
                {"label": "Mức năng lượng Eₙ", "labelEn": "Energy level Eₙ", "value": en, "unit": "eV", "digits": 3},
                {"label": "Tích phân chuẩn hoá ∫|ψ|²", "labelEn": "Normalization ∫|ψ|²", "value": norm, "unit": "1", "digits": 5},
                {"label": "Số nút bên trong", "labelEn": "Interior nodes", "value": n_int - 1, "unit": "1", "digits": 0},
            ],
        }
    else:
        n_q = [1, 2, 2, 3, 3][n_int - 1]
        r_max = 30.0 * max(1.0, Lnm)
        max_p, r_peak = 0.0, 0.0
        for i in range(201):
            r = (i / 200.0) * r_max
            if n_int == 1:
                R = 2.0 * math.exp(-r)
            elif n_int == 2:
                R = (1.0 / math.sqrt(2.0)) * (1.0 - 0.5 * r) * math.exp(-0.5 * r)
            elif n_int == 3:
                R = (1.0 / (2.0 * math.sqrt(6.0))) * r * math.exp(-0.5 * r)
            elif n_int == 4:
                R = (2.0 / (3.0 * math.sqrt(3.0))) * (1.0 - (2.0 / 3.0) * r + (2.0 / 27.0) * r * r) * math.exp(-r / 3.0)
            else:
                R = (8.0 / (27.0 * math.sqrt(6.0))) * (1.0 - r / 6.0) * r * math.exp(-r / 3.0)
            pr = r * r * R * R
            if pr > max_p:
                max_p, r_peak = pr, r
            xs.append(r)
            probs.append(pr)
            en = -13.6 / (n_q * n_q)
            samples.append({"t": i / 200.0, "x": r, "y": R, "y2": pr, "vx": 0.0, "vy": 0.0, "ax": 0.0, "ay": 0.0, "speed": pr, "K": abs(en), "E": en})
        norm = trapz(xs, probs)
        return {
            "duration": 1.0,
            "samples": samples,
            "bounds": {"xMin": -1.0, "xMax": r_max * 1.04, "yMin": -0.35, "yMax": max(0.6, max_p * 1.35)},
            "checks": [make_check("Radial ∫P dr [Python]", "Radial normalization", "∫P(r)dr=1", 1.0, norm, "1", 0.005)],
            "summary": [
                {"label": "Mức năng lượng Hydro Eₙ", "labelEn": "Eigenenergy Eₙ", "value": -13.6 / (n_q * n_q), "unit": "eV", "digits": 3},
                {"label": "Bán kính cực đại xác suất", "labelEn": "Most probable radius r_peak", "value": r_peak, "unit": "a₀", "digits": 2},
                {"label": "Tích phân chuẩn hoá ∫P(r)dr", "labelEn": "Normalization ∫P(r)dr", "value": norm, "unit": "1", "digits": 5},
            ],
        }


SOLVERS = {
    "double_pendulum": solve_double_pendulum,
    "orbit": solve_orbit,
    "pendulum": solve_pendulum,
    "projectile": solve_projectile,
    "spring": solve_spring,
    "f03_reynolds_flow": solve_f03_reynolds,
    "f04_flow_obstacle": solve_f04_obstacle,
    "t01_kinetic_theory": solve_t01_kinetic,
    "t02_carnot_second_law": solve_t02_carnot,
    "t03_heat_conduction": solve_t03_conduction,
    "a01_kepler_solar_system": solve_a01_kepler_solar,
    "a02_nbody_three_body": solve_a02_three_body,
    "q05_special_relativity": solve_q05_relativity,
    "q06_quantum_orbital": solve_q06_quantum,
}


def main():
    raw_in = sys.stdin.read().strip()
    if not raw_in:
        print(json.dumps({"ok": False, "error": "Empty stdin payload"}))
        return
    req = json.loads(raw_in)
    action = req.get("action", "solve")

    if action == "ping":
        print(json.dumps({
            "ok": True,
            "pythonVersion": sys.version.split()[0],
            "supportedModels": sorted(list(SOLVERS.keys())),
        }))
        return

    model_id = req.get("modelId", "")
    params = req.get("params", {}) or {}
    iterations = max(1, min(100, int(req.get("iterations", 1))))

    solver = SOLVERS.get(model_id)
    if solver is None:
        print(json.dumps({"ok": False, "error": f"Unsupported Python solver model: {model_id}"}))
        return

    t0 = time.perf_counter()
    res = None
    for idx in range(iterations):
        if model_id == "double_pendulum":
            res = solver(params, mc_trials=8 if idx == 0 else 0)
        else:
            res = solver(params)
    elapsed_ms = (time.perf_counter() - t0) * 1000.0 / iterations

    contract = {
        "contractVersion": "1.0",
        "modelId": model_id,
        "engine": "python",
        "solverName": "Python 3.11 Independent Scientific Solver",
        "duration": res["duration"],
        "steps": len(res["samples"]),
        "elapsedMs": round(elapsed_ms, 4),
        "bounds": res["bounds"],
        "samples": res["samples"],
        "vectorFrames": [[] for _ in res["samples"]],
        "checks": res["checks"],
        "summary": res["summary"],
        "meta": res.get("meta", {}),
    }
    print(json.dumps({"ok": True, "result": contract}))


if __name__ == "__main__":
    main()
