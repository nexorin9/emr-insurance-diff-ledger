/**
 * 数据脱敏处理模块
 * 病案首页 vs 医保结算清单 字段级差异台账
 *
 * 提供数据脱敏功能，对 PatientID 和相关标识进行脱敏处理
 */

import {
  HomePageRecord,
  InsuranceRecord,
  DifferenceRecord,
  AlignedPair,
} from '../types/index.js';

// ============ 脱敏选项 ============

export interface AnonymizeOptions {
  /** 是否启用脱敏 */
  enabled: boolean;
  /** PatientID 脱敏前缀（默认 'P'） */
  patientIdPrefix?: string;
  /** 保留 PatientID 后缀位数（默认 0，即全部隐藏） */
  patientIdSuffixLength?: number;
}

// ============ 内部类型 ============

interface AnonymizedHomePageRecord extends HomePageRecord {
  /** 脱敏后的患者ID */
  patientId: string;
}

interface AnonymizedInsuranceRecord extends InsuranceRecord {
  /** 脱敏后的患者ID */
  patientId: string;
}

// ============ 辅助函数 ============

/**
 * 生成脱敏后的患者ID
 * 原ID -> P001, P002, P003...
 */
function generateAnonymizedId(
  originalId: string,
  index: number,
  options: AnonymizeOptions
): string {
  const prefix = options.patientIdPrefix || 'P';
  return `${prefix}${String(index + 1).padStart(4, '0')}`;
}

/**
 * 脱敏诊断信息（不显示具体诊断名称，仅保留是否有诊断）
 */
function anonymizeDiagnosis(diagnosis: { code?: string; name?: string; type?: string } | undefined): { code: string; name: string; type: 'main' | 'other' } {
  if (!diagnosis) {
    return { code: '***', name: '已脱敏', type: 'other' };
  }
  return {
    code: diagnosis.code || '***',
    name: '已脱敏',  // 隐藏诊断名称
    type: (diagnosis.type === 'main' ? 'main' : 'other') as 'main' | 'other',
  };
}

/**
 * 脱敏手术操作信息
 */
function anonymizeOperation(operation: { code?: string; name?: string; date?: string } | undefined): { code: string; name: string; date: string } {
  if (!operation) {
    return { code: '***', name: '已脱敏', date: '****-**-**' };
  }
  return {
    code: operation.code || '***',
    name: '已脱敏',  // 隐藏手术名称
    date: '****-**-**',  // 隐藏具体日期
  };
}

/**
 * 脱敏日期（保留年份，隐藏月日）
 */
function anonymizeDate(date: string | undefined): string {
  if (!date) return '****-**-**';
  // 假设日期格式为 YYYY-MM-DD 或 YYYY/MM/DD
  if (date.length >= 4) {
    return `${date.slice(0, 4)}-**-**`;
  }
  return '****-**-**';
}

/**
 * 深度克隆并脱敏病案首页记录
 */
function deepCloneAndAnonymizeHomePage(
  record: HomePageRecord,
  anonymizedId: string
): AnonymizedHomePageRecord {
  return {
    ...record,
    patientId: anonymizedId,
    // 脱敏日期
    admissionDate: anonymizeDate(record.admissionDate),
    dischargeDate: anonymizeDate(record.dischargeDate),
    // 脱敏主要诊断
    mainDiagnosis: anonymizeDiagnosis(record.mainDiagnosis),
    // 脱敏其他诊断列表
    otherDiagnoses: record.otherDiagnoses?.map(d => anonymizeDiagnosis(d)) || [],
    // 脱敏手术操作列表
    operations: record.operations?.map(op => anonymizeOperation(op)) || [],
  };
}

/**
 * 深度克隆并脱敏医保结算清单记录
 */
function deepCloneAndAnonymizeInsurance(
  record: InsuranceRecord,
  anonymizedId: string
): AnonymizedInsuranceRecord {
  return {
    ...record,
    patientId: anonymizedId,
    // 脱敏日期
    admissionDate: anonymizeDate(record.admissionDate),
    dischargeDate: anonymizeDate(record.dischargeDate),
    // 脱敏诊断列表
    diagnoses: record.diagnoses?.map(d => anonymizeDiagnosis(d)) || [],
    // 脱敏手术操作列表
    operations: record.operations?.map(op => anonymizeOperation(op)) || [],
  };
}

// ============ 主脱敏函数 ============

/**
 * 批量脱敏病案首页记录
 * @param records 原始记录列表
 * @param options 脱敏选项
 * @returns 脱敏后的记录列表
 */
export function anonymizeHomePageRecords(
  records: HomePageRecord[],
  options: AnonymizeOptions
): HomePageRecord[] {
  if (!options.enabled) {
    return records;
  }

  return records.map((record, index) =>
    deepCloneAndAnonymizeHomePage(record, generateAnonymizedId(record.patientId, index, options))
  );
}

/**
 * 批量脱敏医保结算清单记录
 * @param records 原始记录列表
 * @param options 脱敏选项
 * @returns 脱敏后的记录列表
 */
export function anonymizeInsuranceRecords(
  records: InsuranceRecord[],
  options: AnonymizeOptions
): InsuranceRecord[] {
  if (!options.enabled) {
    return records;
  }

  return records.map((record, index) =>
    deepCloneAndAnonymizeInsurance(record, generateAnonymizedId(record.patientId, index, options))
  );
}

/**
 * 脱敏对齐后的配对记录
 * 注意：对齐记录的 patientId 已经在各自的记录中脱敏，这里只需处理 alignKey
 */
export function anonymizeAlignedPairs(
  pairs: AlignedPair[],
  options: AnonymizeOptions
): AlignedPair[] {
  if (!options.enabled) {
    return pairs;
  }

  // alignKey 格式为 "patientId|visitNo"
  // 脱敏后 patientId 已经被替换为 P0001 格式
  // 这里需要更新 alignKey
  return pairs.map(pair => ({
    ...pair,
    alignKey: `${pair.homePageRecord.patientId}|${pair.homePageRecord.visitNo}`,
  }));
}

/**
 * 脱敏差异记录中的患者ID
 * 差异记录的 alignKey 需要根据新的 patientId 更新
 */
export function anonymizeDifferenceRecords(
  differences: DifferenceRecord[],
  options: AnonymizeOptions
): DifferenceRecord[] {
  if (!options.enabled) {
    return differences;
  }

  // alignKey 已经由 anonymizeAlignedPairs 处理过了
  // 这里主要是确保差异记录本身不包含原始 ID
  return differences.map(diff => ({
    ...diff,
    // alignKey 已经是脱敏后的格式（由 anonymizeAlignedPairs 处理）
    // homePageValue 和 insuranceValue 中如果有原始 ID 也需要处理
    homePageValue: anonymizeValue(diff.homePageValue),
    insuranceValue: anonymizeValue(diff.insuranceValue),
  }));
}

/**
 * 递归脱敏值中的潜在标识信息
 */
function anonymizeValue(value: unknown): unknown {
  if (value === null || value === undefined) {
    return value;
  }

  // 如果是字符串且看起来像 ID（包含特定模式），进行脱敏
  if (typeof value === 'string') {
    // 如果是日期格式，脱敏日期
    if (/\d{4}-\d{2}-\d{2}/.test(value)) {
      return anonymizeDate(value);
    }
    return value;
  }

  // 如果是数组，递归处理
  if (Array.isArray(value)) {
    return value.map(item => anonymizeValue(item));
  }

  // 如果是对象，递归处理
  if (typeof value === 'object') {
    const obj = value as Record<string, unknown>;
    const result: Record<string, unknown> = {};
    for (const key in obj) {
      result[key] = anonymizeValue(obj[key]);
    }
    return result;
  }

  return value;
}

/**
 * 检查数据是否已被脱敏
 */
export function isAnonymized(data: unknown[]): boolean {
  if (data.length === 0) return false;
  const first = data[0] as Record<string, unknown>;
  // 检查是否存在 "已脱敏" 标记
  if (first.mainDiagnosis && typeof first.mainDiagnosis === 'object') {
    const diag = first.mainDiagnosis as Record<string, unknown>;
    if (diag.name === '已脱敏') {
      return true;
    }
  }
  return false;
}

// ============ 导出 ============

export default {
  anonymizeHomePageRecords,
  anonymizeInsuranceRecords,
  anonymizeAlignedPairs,
  anonymizeDifferenceRecords,
  isAnonymized,
};