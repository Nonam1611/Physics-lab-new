// Native C++17 High-Performance Physics Solver Prototype (T5)
// Supports high-compute nonlinear & multi-body workloads:
//   - double_pendulum
//   - orbit
//   - a02_nbody_three_body
// Outputs strict UnifiedPhysicsResult v1.0 JSON on stdout.

#include <algorithm>
#include <array>
#include <chrono>
#include <cmath>
#include <cstdlib>
#include <iomanip>
#include <iostream>
#include <sstream>
#include <string>
#include <unordered_map>
#include <vector>

namespace {

constexpr double DEG_TO_RAD = 3.14159265358979323846 / 180.0;

struct Sample {
  double t = 0, x = 0, y = 0, vx = 0, vy = 0, ax = 0, ay = 0, speed = 0;
  double K = 0, U = 0, E = 0;
  bool has2 = false;
  double x2 = 0, y2 = 0, vx2 = 0, vy2 = 0;
  bool has3 = false;
  double x3 = 0, y3 = 0;
  double pNorm = 0;
};

struct Check {
  std::string label;
  std::string labelEn;
  std::string formula;
  double analytic;
  double numeric;
  std::string unit;
  double tol;
  double relError;
  bool passed;
};

struct Metric {
  std::string label;
  std::string labelEn;
  double value;
  std::string unit;
  int digits;
};

Check make_check(const std::string& label, const std::string& labelEn, const std::string& formula,
                 double analytic, double numeric, const std::string& unit, double tol) {
  double denom = std::max(1e-9, std::abs(analytic));
  double diff = std::abs(analytic - numeric);
  double rel = (std::abs(analytic) < 1e-9) ? diff : (diff / denom);
  bool ok = std::isfinite(analytic) && std::isfinite(numeric) && (rel <= tol);
  return {label, labelEn, formula, analytic, numeric, unit, tol, rel, ok};
}

template <size_t N, typename Deriv>
void rk4_integrate(double t0, double t1, const std::array<double, N>& y0, int steps, Deriv deriv,
                   std::vector<std::pair<double, std::array<double, N>>>& out) {
  int n = std::max(20, steps);
  double dt = (t1 - t0) / static_cast<double>(n);
  double t = t0;
  std::array<double, N> y = y0;
  out.clear();
  out.reserve(static_cast<size_t>(n + 1));
  out.push_back({t, y});
  std::array<double, N> k1, k2, k3, k4, tmp;
  for (int step = 0; step < n; ++step) {
    deriv(t, y, k1);
    for (size_t i = 0; i < N; ++i) tmp[i] = y[i] + 0.5 * dt * k1[i];
    deriv(t + 0.5 * dt, tmp, k2);
    for (size_t i = 0; i < N; ++i) tmp[i] = y[i] + 0.5 * dt * k2[i];
    deriv(t + 0.5 * dt, tmp, k3);
    for (size_t i = 0; i < N; ++i) tmp[i] = y[i] + dt * k3[i];
    deriv(t + dt, tmp, k4);
    for (size_t i = 0; i < N; ++i) {
      y[i] += (dt / 6.0) * (k1[i] + 2.0 * k2[i] + 2.0 * k3[i] + k4[i]);
    }
    t += dt;
    out.push_back({t, y});
  }
}

void compute_bounds(const std::vector<Sample>& samples, double pad,
                    double& xMin, double& xMax, double& yMin, double& yMax) {
  xMin = 1e18; xMax = -1e18; yMin = 1e18; yMax = -1e18;
  for (const auto& s : samples) {
    xMin = std::min(xMin, s.x); xMax = std::max(xMax, s.x);
    yMin = std::min(yMin, s.y); yMax = std::max(yMax, s.y);
    if (s.has2) {
      xMin = std::min(xMin, s.x2); xMax = std::max(xMax, s.x2);
      yMin = std::min(yMin, s.y2); yMax = std::max(yMax, s.y2);
    }
    if (s.has3) {
      xMin = std::min(xMin, s.x3); xMax = std::max(xMax, s.x3);
      yMin = std::min(yMin, s.y3); yMax = std::max(yMax, s.y3);
    }
  }
  double dx = std::max(1.0, xMax - xMin);
  double dy = std::max(1.0, yMax - yMin);
  xMin -= dx * pad; xMax += dx * pad;
  yMin -= dy * pad; yMax += dy * pad;
}

double param_or(const std::unordered_map<std::string, double>& params, const std::string& key, double fallback) {
  auto it = params.find(key);
  return (it != params.end() && std::isfinite(it->second)) ? it->second : fallback;
}

void solve_double_pendulum(const std::unordered_map<std::string, double>& params,
                           double& duration, std::vector<Sample>& samples,
                           std::vector<Check>& checks, std::vector<Metric>& summary,
                           double& xMin, double& xMax, double& yMin, double& yMax) {
  const double g = 9.81;
  const double L = param_or(params, "L", 1.2);
  const double m = param_or(params, "m", 1.0);
  const double th1 = param_or(params, "th1", 120.0) * DEG_TO_RAD;
  const double th2 = param_or(params, "th2", 95.0) * DEG_TO_RAD;
  duration = 8.0;

  std::vector<std::pair<double, std::array<double, 4>>> raw;
  rk4_integrate<4>(0.0, duration, {th1, th2, 0.0, 0.0}, 480,
    [L, g](double, const std::array<double, 4>& s, std::array<double, 4>& d) {
      double a1 = s[0], a2 = s[1], w1 = s[2], w2 = s[3];
      double diff = a1 - a2;
      double den = 3.0 - std::cos(2.0 * diff);
      double dw1 = (-3.0 * g * std::sin(a1) - g * std::sin(a1 - 2.0 * a2)
                    - 2.0 * std::sin(diff) * (w2 * w2 * L + w1 * w1 * L * std::cos(diff))) / (L * den);
      double dw2 = (2.0 * std::sin(diff) * (2.0 * w1 * w1 * L + 2.0 * g * std::cos(a1)
                    + w2 * w2 * L * std::cos(diff))) / (L * den);
      d = {w1, w2, dw1, dw2};
    }, raw);

  samples.clear();
  for (size_t idx = 0; idx < raw.size(); idx += 2) {
    double t = raw[idx].first;
    const auto& s = raw[idx].second;
    double a1 = s[0], a2 = s[1], w1 = s[2], w2 = s[3];
    double x1 = L * std::sin(a1), y1 = -L * std::cos(a1);
    double x2 = x1 + L * std::sin(a2), y2 = y1 - L * std::cos(a2);
    double vx1 = L * w1 * std::cos(a1), vy1 = L * w1 * std::sin(a1);
    double vx2 = vx1 + L * w2 * std::cos(a2), vy2 = vy1 + L * w2 * std::sin(a2);
    double K = 0.5 * m * (L * L * w1 * w1 + L * L * (w1 * w1 + w2 * w2 + 2.0 * w1 * w2 * std::cos(a1 - a2)));
    double U = m * g * (3.0 * L + y1 + y2);
    Sample smp;
    smp.t = t; smp.x = x1; smp.y = y1; smp.vx = vx1; smp.vy = vy1;
    smp.speed = std::hypot(vx2, vy2);
    smp.K = K; smp.U = U; smp.E = K + U;
    smp.has2 = true; smp.x2 = x2; smp.y2 = y2; smp.vx2 = vx2; smp.vy2 = vy2;
    samples.push_back(smp);
  }
  xMin = -2.2 * L; xMax = 2.2 * L; yMin = -2.2 * L; yMax = 2.2 * L;
  double e0 = samples.front().E, eEnd = samples.back().E;
  checks = {make_check("Bảo toàn cơ năng E(T) [C++]", "Total energy E(T) [C++]", "E(T) ≈ E(0)", e0, eEnd, "J", 0.01)};
  summary = {
    {"Cơ năng bảo toàn E", "Total energy E", eEnd, "J", 4},
  };
}

void solve_orbit(const std::unordered_map<std::string, double>& params,
                 double& duration, std::vector<Sample>& samples,
                 std::vector<Check>& checks, std::vector<Metric>& summary,
                 double& xMin, double& xMax, double& yMin, double& yMax) {
  const double mu = 398.6;
  const double v0 = param_or(params, "v0", 8.5);
  const double r0 = param_or(params, "r0", 7.5);
  const double vCirc = std::sqrt(mu / r0);
  const double vEsc = std::sqrt(2.0 * mu / r0);
  const double eps0 = 0.5 * v0 * v0 - mu / r0;
  duration = (eps0 < -1.0)
    ? std::min(28.0, 2.0 * 3.14159265358979323846 * std::sqrt(std::pow(-mu / (2.0 * eps0), 3) / mu))
    : 8.0;

  std::vector<std::pair<double, std::array<double, 4>>> raw;
  rk4_integrate<4>(0.0, duration, {r0, 0.0, 0.0, v0}, 320,
    [mu](double, const std::array<double, 4>& s, std::array<double, 4>& d) {
      double r = std::max(1.5, std::hypot(s[0], s[1]));
      double f = -mu / (r * r * r);
      d = {s[2], s[3], f * s[0], f * s[1]};
    }, raw);

  samples.clear();
  for (const auto& pt : raw) {
    const auto& s = pt.second;
    double rad = std::max(1.5, std::hypot(s[0], s[1]));
    double f = -mu / (rad * rad * rad);
    double sp = std::hypot(s[2], s[3]);
    double K = 0.5 * sp * sp;
    double U = -mu / rad;
    Sample smp;
    smp.t = pt.first; smp.x = s[0]; smp.y = s[1]; smp.vx = s[2]; smp.vy = s[3];
    smp.ax = f * s[0]; smp.ay = f * s[1]; smp.speed = sp;
    smp.K = K; smp.U = U; smp.E = K + U;
    samples.push_back(smp);
  }
  compute_bounds(samples, 0.18, xMin, xMax, yMin, yMax);
  checks = {
    make_check("Orbital energy ε [C++]", "Specific orbital energy ε", "½v₀² − μ/r₀", eps0, samples.back().E, "MJ/kg", 0.02),
  };
  summary = {
    {"v vũ trụ cấp 1", "Circular speed", vCirc, "km/s", 2},
    {"v vũ trụ cấp 2", "Escape speed", vEsc, "km/s", 2},
    {"Chu kỳ/thời gian T", "Duration T", duration, "ks", 2},
  };
}

void solve_nbody_three_body(const std::unordered_map<std::string, double>& params,
                            double& duration, std::vector<Sample>& samples,
                            std::vector<Check>& checks, std::vector<Metric>& summary,
                            double& xMin, double& xMax, double& yMin, double& yMax) {
  int cfg = static_cast<int>(std::llround(param_or(params, "config", 0.0)));
  double vScale = param_or(params, "vScale", 1.0);
  duration = param_or(params, "tEnd", 6.3259);

  std::array<double, 3> masses{1.0, 1.0, 1.0};
  std::array<double, 12> st{};
  if (cfg == 1) {
    masses = {200.0, 2.0, 0.02};
    double v2 = std::sqrt(200.0 / 2.0) * vScale;
    double v3 = v2 + std::sqrt(2.0 / 0.16) * vScale;
    st = {0, 0, 0, 0, 2.0, 0, 0, v2, 2.16, 0, 0, v3};
  } else if (cfg == 2) {
    masses = {1.5, 1.0, 0.8};
    st = {-1.2, 0.0, 0.08 * vScale, -0.45 * vScale,
          1.1, -0.25, -0.15 * vScale, 0.55 * vScale,
          0.35, 1.25, 0.25 * vScale, -0.20 * vScale};
  } else {
    masses = {1.0, 1.0, 1.0};
    st = {-0.97000436, 0.24308753, 0.466203685 * vScale, 0.43236573 * vScale,
          0.97000436, -0.24308753, 0.466203685 * vScale, 0.43236573 * vScale,
          0.0, 0.0, -0.93240737 * vScale, -0.86473146 * vScale};
  }

  double mtot = masses[0] + masses[1] + masses[2];
  double rxcm = (masses[0]*st[0] + masses[1]*st[4] + masses[2]*st[8]) / mtot;
  double rycm = (masses[0]*st[1] + masses[1]*st[5] + masses[2]*st[9]) / mtot;
  double vxcm = (masses[0]*st[2] + masses[1]*st[6] + masses[2]*st[10]) / mtot;
  double vycm = (masses[0]*st[3] + masses[1]*st[7] + masses[2]*st[11]) / mtot;
  for (int b = 0; b < 3; ++b) {
    st[b*4 + 0] -= rxcm; st[b*4 + 1] -= rycm;
    st[b*4 + 2] -= vxcm; st[b*4 + 3] -= vycm;
  }

  const double epsSoft2 = (cfg == 2) ? 0.025 : 1e-8;
  std::vector<std::pair<double, std::array<double, 12>>> raw;
  rk4_integrate<12>(0.0, duration, st, 1440,
    [&masses, epsSoft2](double, const std::array<double, 12>& s, std::array<double, 12>& d) {
      double acc[3][2] = {{0,0},{0,0},{0,0}};
      for (int i = 0; i < 3; ++i) {
        for (int j = i + 1; j < 3; ++j) {
          double dx = s[j*4] - s[i*4];
          double dy = s[j*4 + 1] - s[i*4 + 1];
          double invR3 = std::pow(dx*dx + dy*dy + epsSoft2, -1.5);
          acc[i][0] += masses[j] * dx * invR3;
          acc[i][1] += masses[j] * dy * invR3;
          acc[j][0] -= masses[i] * dx * invR3;
          acc[j][1] -= masses[i] * dy * invR3;
        }
      }
      d = {s[2], s[3], acc[0][0], acc[0][1],
           s[6], s[7], acc[1][0], acc[1][1],
           s[10], s[11], acc[2][0], acc[2][1]};
    }, raw);

  samples.clear();
  for (size_t idx = 0; idx < raw.size(); idx += 6) {
    const auto& s = raw[idx].second;
    double K = 0.5 * (masses[0]*(s[2]*s[2]+s[3]*s[3]) + masses[1]*(s[6]*s[6]+s[7]*s[7]) + masses[2]*(s[10]*s[10]+s[11]*s[11]));
    double r12 = std::sqrt((s[4]-s[0])*(s[4]-s[0]) + (s[5]-s[1])*(s[5]-s[1]) + epsSoft2);
    double r23 = std::sqrt((s[8]-s[4])*(s[8]-s[4]) + (s[9]-s[5])*(s[9]-s[5]) + epsSoft2);
    double r31 = std::sqrt((s[0]-s[8])*(s[0]-s[8]) + (s[1]-s[9])*(s[1]-s[9]) + epsSoft2);
    double U = -(masses[0]*masses[1]/r12 + masses[1]*masses[2]/r23 + masses[2]*masses[0]/r31);
    double px = masses[0]*s[2] + masses[1]*s[6] + masses[2]*s[10];
    double py = masses[0]*s[3] + masses[1]*s[7] + masses[2]*s[11];
    Sample smp;
    smp.t = raw[idx].first;
    smp.x = s[0]; smp.y = s[1]; smp.vx = s[2]; smp.vy = s[3];
    smp.speed = std::hypot(s[2], s[3]);
    smp.K = K; smp.U = U; smp.E = K + U;
    smp.has2 = true; smp.x2 = s[4]; smp.y2 = s[5]; smp.vx2 = s[6]; smp.vy2 = s[7];
    smp.has3 = true; smp.x3 = s[8]; smp.y3 = s[9];
    smp.pNorm = std::hypot(px, py);
    samples.push_back(smp);
  }
  compute_bounds(samples, 0.18, xMin, xMax, yMin, yMax);
  double e0 = samples.front().E, eEnd = samples.back().E;
  double driftPct = (std::abs(eEnd - e0) / std::max(1e-6, std::abs(e0))) * 100.0;
  checks = {
    make_check("3-body E conservation [C++]", "3-body total energy conservation", "K + U", e0, eEnd, "1", 0.005),
    make_check("ZMF Momentum |P|=0 [C++]", "Zero-momentum conservation", "|Σmᵢvᵢ|", 0.0, samples.back().pNorm, "1", 1e-4),
  };
  summary = {
    {"Tổng cơ năng E", "Total 3-body energy E", eEnd, "1", 4},
    {"Động lượng tổng |P|", "Net momentum |P|", samples.back().pNorm, "1", 5},
    {"Độ trôi năng lượng ΔE/E₀", "Relative drift ΔE/E₀", driftPct, "%", 4},
  };
}

}  // namespace

int main(int argc, char** argv) {
  std::ios::sync_with_stdio(false);
  if (argc < 2) {
    std::cout << "{\"ok\":false,\"error\":\"Usage: physics_solver <ping|modelId> [iterations] [k=v ...]\"}\n";
    return 1;
  }
  std::string cmd = argv[1];
  if (cmd == "ping") {
    std::cout << "{\"ok\":true,\"compiler\":\"g++ C++17 -O2\",\"supportedModels\":[\"double_pendulum\",\"orbit\",\"a02_nbody_three_body\"]}\n";
    return 0;
  }

  int iterations = 1;
  std::unordered_map<std::string, double> params;
  if (argc >= 3) {
    iterations = std::max(1, std::min(500, std::atoi(argv[2])));
  }
  for (int i = 3; i < argc; ++i) {
    std::string kv(argv[i]);
    auto pos = kv.find('=');
    if (pos != std::string::npos) {
      std::string key = kv.substr(0, pos);
      double val = std::atof(kv.substr(pos + 1).c_str());
      params[key] = val;
    }
  }

  double duration = 0, xMin = -5, xMax = 5, yMin = -5, yMax = 5;
  std::vector<Sample> samples;
  std::vector<Check> checks;
  std::vector<Metric> summary;

  auto tStart = std::chrono::steady_clock::now();
  for (int it = 0; it < iterations; ++it) {
    if (cmd == "double_pendulum") {
      solve_double_pendulum(params, duration, samples, checks, summary, xMin, xMax, yMin, yMax);
    } else if (cmd == "orbit") {
      solve_orbit(params, duration, samples, checks, summary, xMin, xMax, yMin, yMax);
    } else if (cmd == "a02_nbody_three_body") {
      solve_nbody_three_body(params, duration, samples, checks, summary, xMin, xMax, yMin, yMax);
    } else {
      std::cout << "{\"ok\":false,\"error\":\"Unsupported C++ model\"}\n";
      return 1;
    }
  }
  auto tEnd = std::chrono::steady_clock::now();
  double elapsedMs = std::chrono::duration<double, std::milli>(tEnd - tStart).count() / static_cast<double>(iterations);

  std::ostringstream os;
  os << std::setprecision(12);
  os << "{\"ok\":true,\"result\":{\"contractVersion\":\"1.0\",\"modelId\":\"" << cmd
     << "\",\"engine\":\"cpp\",\"solverName\":\"Native C++17 (-O2) RK4 Solver\""
     << ",\"duration\":" << duration
     << ",\"steps\":" << samples.size()
     << ",\"elapsedMs\":" << elapsedMs
     << ",\"bounds\":{\"xMin\":" << xMin << ",\"xMax\":" << xMax << ",\"yMin\":" << yMin << ",\"yMax\":" << yMax << "}"
     << ",\"samples\":[";

  for (size_t i = 0; i < samples.size(); ++i) {
    const auto& s = samples[i];
    if (i > 0) os << ',';
    os << "{\"t\":" << s.t << ",\"x\":" << s.x << ",\"y\":" << s.y
       << ",\"vx\":" << s.vx << ",\"vy\":" << s.vy
       << ",\"ax\":" << s.ax << ",\"ay\":" << s.ay
       << ",\"speed\":" << s.speed << ",\"K\":" << s.K << ",\"U\":" << s.U << ",\"E\":" << s.E;
    if (s.has2) os << ",\"x2\":" << s.x2 << ",\"y2\":" << s.y2 << ",\"vx2\":" << s.vx2 << ",\"vy2\":" << s.vy2;
    if (s.has3) os << ",\"x3\":" << s.x3 << ",\"y3\":" << s.y3 << ",\"extra\":{\"pNorm\":" << s.pNorm << "}";
    os << '}';
  }
  os << "],\"vectorFrames\":[";
  for (size_t i = 0; i < samples.size(); ++i) {
    os << (i > 0 ? ",[]" : "[]");
  }
  os << "],\"checks\":[";
  for (size_t i = 0; i < checks.size(); ++i) {
    const auto& c = checks[i];
    if (i > 0) os << ',';
    os << "{\"label\":\"" << c.label << "\",\"labelEn\":\"" << c.labelEn
       << "\",\"formula\":\"" << c.formula << "\",\"analytic\":" << c.analytic
       << ",\"numeric\":" << c.numeric << ",\"unit\":\"" << c.unit
       << "\",\"tol\":" << c.tol << ",\"relError\":" << c.relError
       << ",\"passed\":" << (c.passed ? "true" : "false") << '}';
  }
  os << "],\"summary\":[";
  for (size_t i = 0; i < summary.size(); ++i) {
    const auto& m = summary[i];
    if (i > 0) os << ',';
    os << "{\"label\":\"" << m.label << "\",\"labelEn\":\"" << m.labelEn
       << "\",\"value\":" << m.value << ",\"unit\":\"" << m.unit
       << "\",\"digits\":" << m.digits << '}';
  }
  os << "]}}\n";
  std::cout << os.str();
  return 0;
}
