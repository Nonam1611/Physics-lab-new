import type {
  EngineRuntimeStatus,
  PhysicsEngineAdapter,
  PolyglotSolveRequest,
  UnifiedPhysicsResult,
} from './contract.ts';

/**
 * T4 — Rust / WASM High-Performance Client Offload Adapter Specification.
 *
 * Per Rule 5 and confirmed architectural plan (Native C++ first), this adapter
 * codifies the exact ABI & UnifiedPhysicsResult contract for future Rust/WASM builds
 * (`wasm-bindgen` crate exporting `solve_unified_json(model_id, params_json)`), while
 * explicitly reporting `UNAVAILABLE` in environments without `rustc` / `wasm-pack`.
 */
export const RUST_WASM_CRATE_BLUEPRINT = {
  crateName: 'physics_lab_wasm_solver',
  abiVersion: '1.0',
  targetTriple: 'wasm32-unknown-unknown',
  exportedEntrypoint: 'solve_unified_json(model_id: &str, params_json: &str) -> String',
  intendedWorkloads: ['nbody_dense', 'particle_bath_10k', 'double_pendulum_ensemble'],
} as const;

export const rustWasmAdapter: PhysicsEngineAdapter = {
  language: 'rust_wasm',
  displayName: 'Rust / WASM (Optional Client Offload)',
  getStatus(): EngineRuntimeStatus {
    return {
      language: 'rust_wasm',
      displayName: 'Rust / WASM',
      available: false,
      statusLabel: 'UNAVAILABLE',
      toolchainVersion: null,
      supportedModels: [...RUST_WASM_CRATE_BLUEPRINT.intendedWorkloads],
      role: 'Optional browser-side high-compute offload (Rule 5: active only when cargo/wasm-pack provisioned & T6 justifies)',
      diagnostics:
        'rustc / wasm-pack not installed in server container; keeping TypeScript + Native C++ backend active without redundant dual rewrite.',
    };
  },
  supportsModel(modelId: string): boolean {
    return (RUST_WASM_CRATE_BLUEPRINT.intendedWorkloads as readonly string[]).includes(modelId);
  },
  async solve(req: PolyglotSolveRequest): Promise<UnifiedPhysicsResult> {
    throw new Error(
      `Rust/WASM engine is UNAVAILABLE in current runtime (model="${req.modelId}"). Provision rustc + wasm-pack to compile ${RUST_WASM_CRATE_BLUEPRINT.crateName}.`
    );
  },
};
