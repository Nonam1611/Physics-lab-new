import { getElementBySymbol } from './elements.ts';
import type { AtomRecord, BondRecord, GeometrySourceKind, MoleculeData } from './types.ts';

function computeFormulaFromAtoms(atoms: AtomRecord[]): string {
  if (!atoms.length) return 'Trống';
  const counts = new Map<string, number>();
  for (const a of atoms) {
    counts.set(a.element, (counts.get(a.element) || 0) + 1);
  }
  const hasC = counts.has('C');
  const ordered: string[] = [];
  if (hasC) {
    ordered.push('C');
    if (counts.has('H')) ordered.push('H');
  }
  const rest = Array.from(counts.keys())
    .filter((s) => !(hasC && (s === 'C' || s === 'H')))
    .sort();
  ordered.push(...rest);
  return ordered
    .map((sym) => {
      const n = counts.get(sym) || 0;
      return n > 1 ? `${sym}${n}` : sym;
    })
    .join('');
}

export interface ParseSdfOptions {
  id?: string;
  name?: string;
  nameEn?: string;
  iupacName?: string;
  category?: string;
  source?: GeometrySourceKind;
  sourceDetail?: string;
  pubchemCid?: number;
  description?: string;
}

/**
 * Parses a standard V2000 MDL MOL / SDF 3D block (used by PubChem SDF & MolView / NCI CADD CORINA).
 */
export function parseMolSdfV2000(sdfText: string, options: ParseSdfOptions = {}): MoleculeData | null {
  if (!sdfText || typeof sdfText !== 'string') return null;
  const cleanText = sdfText.replace(/\r\n/g, '\n').replace(/\r/g, '\n');
  const firstRecord = cleanText.split('$$$$')[0] ?? cleanText;
  const lines = firstRecord.split('\n');
  if (lines.length < 5) return null;

  // Locate V2000 counts line (usually line index 3, scan first 8 lines defensively)
  let countsIdx = -1;
  let atomCount = 0;
  let bondCount = 0;

  for (let i = 0; i < Math.min(8, lines.length); i++) {
    const line = lines[i];
    if (line.includes('V2000') || (i === 3 && /^\s*\d+\s+\d+/.test(line))) {
      const fixedAtom = Number.parseInt(line.slice(0, 3).trim(), 10);
      const fixedBond = Number.parseInt(line.slice(3, 6).trim(), 10);
      if (Number.isInteger(fixedAtom) && Number.isInteger(fixedBond) && fixedAtom > 0) {
        countsIdx = i;
        atomCount = fixedAtom;
        bondCount = fixedBond;
        break;
      }
      const tokens = line.trim().split(/\s+/);
      const tAtom = Number.parseInt(tokens[0] ?? '', 10);
      const tBond = Number.parseInt(tokens[1] ?? '', 10);
      if (Number.isInteger(tAtom) && Number.isInteger(tBond) && tAtom > 0) {
        countsIdx = i;
        atomCount = tAtom;
        bondCount = tBond;
        break;
      }
    }
  }

  if (countsIdx < 0 || atomCount <= 0 || atomCount > 400) return null;
  if (lines.length < countsIdx + 1 + atomCount) return null;

  const rawAtoms: Array<{ symbol: string; x: number; y: number; z: number }> = [];
  let sumX = 0;
  let sumY = 0;
  let sumZ = 0;
  let nonZeroCoords = 0;

  for (let i = 0; i < atomCount; i++) {
    const line = lines[countsIdx + 1 + i] ?? '';
    let x = Number.parseFloat(line.slice(0, 10).trim());
    let y = Number.parseFloat(line.slice(10, 20).trim());
    let z = Number.parseFloat(line.slice(20, 30).trim());
    let sym = line.slice(31, 34).trim();

    if (!Number.isFinite(x) || !Number.isFinite(y) || !Number.isFinite(z) || !sym) {
      const parts = line.trim().split(/\s+/);
      x = Number.parseFloat(parts[0] ?? '');
      y = Number.parseFloat(parts[1] ?? '');
      z = Number.parseFloat(parts[2] ?? '');
      sym = (parts[3] ?? '').trim();
    }

    if (!Number.isFinite(x) || !Number.isFinite(y) || !Number.isFinite(z) || !sym) {
      return null;
    }

    if (Math.hypot(x, y, z) > 1e-4) nonZeroCoords += 1;
    sumX += x;
    sumY += y;
    sumZ += z;
    rawAtoms.push({ symbol: sym, x, y, z });
  }

  if (atomCount > 1 && nonZeroCoords === 0) {
    return null;
  }

  const cx = sumX / atomCount;
  const cy = sumY / atomCount;
  const cz = sumZ / atomCount;

  let molecularWeight = 0;
  const atoms: AtomRecord[] = rawAtoms.map((raw, idx) => {
    const el = getElementBySymbol(raw.symbol);
    molecularWeight += el.atomicMass;
    return {
      id: idx,
      element: el.symbol,
      atomicNumber: el.atomicNumber,
      x: Number((raw.x - cx).toFixed(4)),
      y: Number((raw.y - cy).toFixed(4)),
      z: Number((raw.z - cz).toFixed(4)),
      label: `${el.symbol}${idx + 1}`,
    };
  });

  const bonds: BondRecord[] = [];
  const bondStart = countsIdx + 1 + atomCount;
  for (let i = 0; i < bondCount; i++) {
    const line = lines[bondStart + i];
    if (!line) break;
    let a1 = Number.parseInt(line.slice(0, 3).trim(), 10) - 1;
    let a2 = Number.parseInt(line.slice(3, 6).trim(), 10) - 1;
    let rawOrder = Number.parseInt(line.slice(6, 9).trim(), 10);

    if (!Number.isInteger(a1) || !Number.isInteger(a2) || a1 < 0 || a2 < 0) {
      const parts = line.trim().split(/\s+/);
      a1 = Number.parseInt(parts[0] ?? '', 10) - 1;
      a2 = Number.parseInt(parts[1] ?? '', 10) - 1;
      rawOrder = Number.parseInt(parts[2] ?? '1', 10);
    }

    if (
      !Number.isInteger(a1) ||
      !Number.isInteger(a2) ||
      a1 < 0 ||
      a2 < 0 ||
      a1 >= atoms.length ||
      a2 >= atoms.length ||
      a1 === a2
    ) {
      continue;
    }

    const order: 1 | 2 | 3 = rawOrder === 3 ? 3 : rawOrder === 2 ? 2 : 1;
    bonds.push({
      id: bonds.length,
      a: a1,
      b: a2,
      order,
      aromatic: rawOrder === 4,
    });
  }

  const formula = computeFormulaFromAtoms(atoms);
  const headerName = lines[0]?.trim();
  const displayName =
    options.name ||
    (headerName && headerName.length > 0 && !/^\d+$/.test(headerName) ? headerName : formula);

  return {
    id: options.id || `sdf_${formula.toLowerCase()}_${Date.now().toString(36)}`,
    formula,
    canonicalFormula: formula,
    name: displayName,
    nameEn: options.nameEn || displayName,
    iupacName: options.iupacName || displayName,
    category: options.category || 'MolView / 3D SDF',
    source: options.source || 'pubchem_3d',
    sourceDetail: options.sourceDetail || 'Cấu trúc 3D trích xuất từ tệp V2000 SDF',
    pubchemCid: options.pubchemCid,
    molecularWeight: Number(molecularWeight.toFixed(3)),
    description:
      options.description ||
      `Cấu trúc không gian 3D gồm ${atoms.length} nguyên tử và ${bonds.length} liên kết được nạp từ dữ liệu SDF.`,
    atoms,
    bonds,
  };
}
