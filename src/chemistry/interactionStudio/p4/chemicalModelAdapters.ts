import type { P4ChemicalAdapterKind, P4SimulationResult } from './types.ts';
import type { LabMacroscopicState } from '../p2/types.ts';

export interface P4ChemicalAdapterDescriptor {
  kind: P4ChemicalAdapterKind;
  displayNameVi: string;
  scientificScopeVi: string;
  guaranteesVi: string[];
}

export const P4_CHEMICAL_ADAPTER_REGISTRY: Record<
  P4ChemicalAdapterKind,
  P4ChemicalAdapterDescriptor
> = {
  STOICHIOMETRIC_MODEL: {
    kind: 'STOICHIOMETRIC_MODEL',
    displayNameVi: 'Bộ thích ứng Tỷ lượng Phản ứng',
    scientificScopeVi: 'Tính toán chất hết trước, lượng sản phẩm và bảo toàn nguyên tố/khối lượng.',
    guaranteesVi: ['Bảo toàn số nguyên tử từng nguyên tố', 'Không tạo sản phẩm ngoài phương trình chuẩn'],
  },
  STATE_TRANSITION_MODEL: {
    kind: 'STATE_TRANSITION_MODEL',
    displayNameVi: 'Bộ thích ứng Chuyển tiếp Trạng thái Phân tử',
    scientificScopeVi: 'Đồng bộ trạng thái đầu – trung gian – cuối với dòng thời gian P2 2.5D.',
    guaranteesVi: ['Phân biệt rõ giai đoạn khái niệm với dữ liệu thực nghiệm'],
  },
  ACID_BASE_EQUILIBRIUM_MODEL: {
    kind: 'ACID_BASE_EQUILIBRIUM_MODEL',
    displayNameVi: 'Bộ thích ứng Cân bằng Axit – Bazơ (Newton–Raphson)',
    scientificScopeVi: 'Giải phương trình bảo toàn điện tích chính xác gồm Kw(T) và hiệu ứng ion chung.',
    guaranteesVi: ['Nồng độ không âm', 'Bảo toàn điện tích < 10⁻¹⁰', 'Hỗ trợ axit mạnh & yếu'],
  },
  SOLUBILITY_EQUILIBRIUM_MODEL: {
    kind: 'SOLUBILITY_EQUILIBRIUM_MODEL',
    displayNameVi: 'Bộ thích ứng Cân bằng Kết tủa & Hòa tan (Qsp vs Ksp)',
    scientificScopeVi: 'Đánh giá 3 miền bão hòa cho kết tủa AgCl(s) và hòa tan hiđrat hóa NaCl(s).',
    guaranteesVi: ['Phân biệt hòa tan vật lý với phản ứng hóa học', 'Chỉ hiện kết tủa khi Qsp > Ksp'],
  },
  REDOX_MODEL: {
    kind: 'REDOX_MODEL',
    displayNameVi: 'Bộ thích ứng Oxi hóa – Khử & Thế Nernst',
    scientificScopeVi: 'Cân bằng bán phản ứng, số oxi hóa, kế toán electron bề mặt và thế điện hóa Nernst.',
    guaranteesVi: ['Số e⁻ nhường = số e⁻ nhận', 'Không vẽ electron tự do bay trong dung dịch'],
  },
  KINETIC_ODE_MODEL: {
    kind: 'KINETIC_ODE_MODEL',
    displayNameVi: 'Bộ thích ứng Động học ODE (Dormand–Prince RK45)',
    scientificScopeVi: 'Tích phân thích nghi phương trình vi phân bậc 0/1/2/thuận nghịch và k(T) Arrhenius.',
    guaranteesVi: ['Kiểm soát sai số cục bộ RK45', 'Bảo toàn khối lượng và nồng độ không âm'],
  },
  CATALYTIC_PATHWAY_MODEL: {
    kind: 'CATALYTIC_PATHWAY_MODEL',
    displayNameVi: 'Bộ thích ứng Đường dẫn Xúc tác & Cân bằng',
    scientificScopeVi: 'So sánh động học và rào thế Ea có xúc tác vs không xúc tác, bảo toàn hằng số Kc.',
    guaranteesVi: ['Xúc tác không làm dịch chuyển Kc hay ΔH°', 'Hoàn nguyên xúc tác 100%'],
  },
  CONCEPTUAL_MECHANISM_MODEL: {
    kind: 'CONCEPTUAL_MECHANISM_MODEL',
    displayNameVi: 'Bộ thích ứng Cơ chế Khái niệm',
    scientificScopeVi: 'Mô tả các bước cộng–tách, chuyển proton và cắt/tạo liên kết được gắn nhãn khái niệm.',
    guaranteesVi: ['Không giả mạo quỹ đạo lượng tử AIMD'],
  },
};

export function adaptP4SimulationToMacroscopicState(
  simulation: P4SimulationResult,
  baseTempK: number
): Partial<LabMacroscopicState> {
  const vh = simulation.visualHints;
  return {
    vesselVisible: true,
    solutionColorHex: vh.solutionColorHex,
    solutionOpacity: vh.solutionOpacity,
    precipitateVisible: vh.precipitateVisible,
    precipitateColorHex: vh.precipitateColorHex,
    precipitateFraction: vh.precipitateFraction,
    gasBubblesVisible: vh.gasBubblesVisible,
    gasBubbleRate: vh.gasBubbleRate,
    temperatureK: baseTempK,
  };
}
