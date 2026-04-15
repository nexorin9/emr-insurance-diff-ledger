/**
 * 差异分类与汇总引擎
 * 病案首页 vs 医保结算清单 字段级差异台账
 */

import {
  DifferenceRecord,
  DifferenceType,
  ComparisonSummary,
} from '../types/index.js';

// ============ 差异分类类型 ============

export enum DifferenceCategory {
  /** 数值类差异 */
  NUMERIC = 'numeric',
  /** 文本类差异 */
  TEXT = 'text',
  /** 列表类差异 */
  LIST = 'list',
  /** 缺失类差异 */
  MISSING = 'missing',
  /** 类型不匹配 */
  TYPE_MISMATCH = 'type_mismatch',
  /** 未知类型 */
  UNKNOWN = 'unknown',
}

// ============ 按字段统计类型 ============

export interface FieldSummary {
  /** 字段名 */
  fieldName: string;
  /** 差异数量 */
  count: number;
  /** 占总差异百分比 */
  percentage: number;
  /** 差异类型分布 */
  typeDistribution: Record<string, number>;
  /** 典型差异描述 */
  typicalDescription?: string;
}

// ============ 按患者统计类型 ============

export interface PatientSummary {
  /** 患者ID/对齐键 */
  patientId: string;
  /** 差异数量 */
  count: number;
  /** 涉及字段列表 */
  fields: string[];
  /** 差异类型列表 */
  types: string[];
}

// ============ 按类型统计类型 ============

export interface TypeSummary {
  /** 差异类型 */
  type: DifferenceType;
  /** 差异数量 */
  count: number;
  /** 占总差异百分比 */
  percentage: number;
  /** 涉及字段列表 */
  fields: string[];
  /** 涉及患者数 */
  patientCount: number;
}

// ============ 汇总报告类型 ============

export interface DifferenceReport {
  /** 总差异数 */
  totalDifferences: number;
  /** 有差异的患者数 */
  patientsWithDifferences: number;
  /** 平均每患者差异数 */
  avgDifferencesPerPatient: number;
  /** 差异最多的患者 TOP 5 */
  topPatients: PatientSummary[];
  /** 差异最多的字段 TOP 5 */
  topFields: FieldSummary[];
  /** 按类型分布 */
  byType: TypeSummary[];
  /** 按字段分布 */
  byField: FieldSummary[];
  /** 严重程度评估 */
  severityAssessment: {
    /** 严重差异数（类型不匹配/超出容差） */
    severe: number;
    /** 中等差异数 */
    moderate: number;
    /** 轻微差异数（标准化后一致/在容差范围内） */
    minor: number;
  };
}

// ============ 辅助函数 ============

/**
 * 判断差异类型属于哪个类别
 */
export function classifyDifference(differenceType: DifferenceType): DifferenceCategory {
  if (
    differenceType === DifferenceType.NUMERIC_EXACT ||
    differenceType === DifferenceType.NUMERIC_TOLERANCE ||
    differenceType === DifferenceType.NUMERIC_OUT_OF_TOLERANCE
  ) {
    return DifferenceCategory.NUMERIC;
  }

  if (
    differenceType === DifferenceType.TEXT_EXACT ||
    differenceType === DifferenceType.TEXT_NORMALIZED ||
    differenceType === DifferenceType.TEXT_MISMATCH
  ) {
    return DifferenceCategory.TEXT;
  }

  if (
    differenceType === DifferenceType.LIST_EXACT ||
    differenceType === DifferenceType.LIST_COUNT_DIFF ||
    differenceType === DifferenceType.LIST_PARTIAL_OVERLAP ||
    differenceType === DifferenceType.LIST_NO_OVERLAP
  ) {
    return DifferenceCategory.LIST;
  }

  if (
    differenceType === DifferenceType.MISSING_IN_HOME ||
    differenceType === DifferenceType.MISSING_IN_INSURANCE
  ) {
    return DifferenceCategory.MISSING;
  }

  if (differenceType === DifferenceType.TYPE_MISMATCH) {
    return DifferenceCategory.TYPE_MISMATCH;
  }

  return DifferenceCategory.UNKNOWN;
}

/**
 * 判断差异的严重程度
 */
export function getDifferenceSeverity(differenceType: DifferenceType): 'severe' | 'moderate' | 'minor' {
  // 严重差异
  if (
    differenceType === DifferenceType.TYPE_MISMATCH ||
    differenceType === DifferenceType.NUMERIC_OUT_OF_TOLERANCE ||
    differenceType === DifferenceType.TEXT_MISMATCH ||
    differenceType === DifferenceType.LIST_NO_OVERLAP
  ) {
    return 'severe';
  }

  // 中等差异
  if (
    differenceType === DifferenceType.MISSING_IN_HOME ||
    differenceType === DifferenceType.MISSING_IN_INSURANCE ||
    differenceType === DifferenceType.LIST_COUNT_DIFF
  ) {
    return 'moderate';
  }

  // 轻微差异（实际是一致的）
  return 'minor';
}

/**
 * 按字段统计差异
 */
export function summarizeByField(
  differences: DifferenceRecord[]
): FieldSummary[] {
  const fieldMap = new Map<string, {
    count: number;
    typeDistribution: Record<string, number>;
    descriptions: string[];
  }>();

  for (const diff of differences) {
    const existing = fieldMap.get(diff.fieldName) || {
      count: 0,
      typeDistribution: {},
      descriptions: [],
    };

    existing.count++;
    existing.typeDistribution[diff.differenceType] =
      (existing.typeDistribution[diff.differenceType] || 0) + 1;
    existing.descriptions.push(diff.description);

    fieldMap.set(diff.fieldName, existing);
  }

  const totalDifferences = differences.length;
  const summaries: FieldSummary[] = [];

  for (const [fieldName, data] of fieldMap) {
    summaries.push({
      fieldName,
      count: data.count,
      percentage: totalDifferences > 0 ? (data.count / totalDifferences) * 100 : 0,
      typeDistribution: data.typeDistribution,
      typicalDescription: data.descriptions[0], // 取第一个作为典型描述
    });
  }

  // 按差异数量降序排序
  summaries.sort((a, b) => b.count - a.count);

  return summaries;
}

/**
 * 按患者（对齐键）统计差异
 */
export function summarizeByPatient(
  differences: DifferenceRecord[]
): PatientSummary[] {
  const patientMap = new Map<string, {
    count: number;
    fields: Set<string>;
    types: Set<string>;
  }>();

  for (const diff of differences) {
    const existing = patientMap.get(diff.alignKey) || {
      count: 0,
      fields: new Set<string>(),
      types: new Set<string>(),
    };

    existing.count++;
    existing.fields.add(diff.fieldName);
    existing.types.add(diff.differenceType);

    patientMap.set(diff.alignKey, existing);
  }

  const summaries: PatientSummary[] = [];

  for (const [patientId, data] of patientMap) {
    summaries.push({
      patientId,
      count: data.count,
      fields: Array.from(data.fields),
      types: Array.from(data.types),
    });
  }

  // 按差异数量降序排序
  summaries.sort((a, b) => b.count - a.count);

  return summaries;
}

/**
 * 按差异类型统计
 */
export function summarizeByType(
  differences: DifferenceRecord[]
): TypeSummary[] {
  const typeMap = new Map<string, {
    count: number;
    fields: Set<string>;
    patients: Set<string>;
  }>();

  for (const diff of differences) {
    const key = diff.differenceType;
    const existing = typeMap.get(key) || {
      count: 0,
      fields: new Set<string>(),
      patients: new Set<string>(),
    };

    existing.count++;
    existing.fields.add(diff.fieldName);
    existing.patients.add(diff.alignKey);

    typeMap.set(key, existing);
  }

  const totalDifferences = differences.length;
  const summaries: TypeSummary[] = [];

  for (const [type, data] of typeMap) {
    summaries.push({
      type: type as DifferenceType,
      count: data.count,
      percentage: totalDifferences > 0 ? (data.count / totalDifferences) * 100 : 0,
      fields: Array.from(data.fields),
      patientCount: data.patients.size,
    });
  }

  // 按差异数量降序排序
  summaries.sort((a, b) => b.count - a.count);

  return summaries;
}

/**
 * 生成差异汇总报告
 */
export function getDifferenceReport(
  differences: DifferenceRecord[]
): DifferenceReport {
  const totalDifferences = differences.length;

  // 按字段统计
  const byField = summarizeByField(differences);

  // 按患者统计
  const byPatient = summarizeByPatient(differences);

  // 按类型统计
  const byType = summarizeByType(differences);

  // 计算严重程度
  const severityAssessment = {
    severe: 0,
    moderate: 0,
    minor: 0,
  };

  for (const diff of differences) {
    const severity = getDifferenceSeverity(diff.differenceType);
    severityAssessment[severity]++;
  }

  // 获取TOP5
  const topPatients = byPatient.slice(0, 5);
  const topFields = byField.slice(0, 5);

  // 计算有差异的患者数
  const patientsWithDifferences = byPatient.length;

  // 计算平均每患者差异数
  const avgDifferencesPerPatient =
    patientsWithDifferences > 0 ? totalDifferences / patientsWithDifferences : 0;

  return {
    totalDifferences,
    patientsWithDifferences,
    avgDifferencesPerPatient: Math.round(avgDifferencesPerPatient * 100) / 100,
    topPatients,
    topFields,
    byType,
    byField,
    severityAssessment,
  };
}

/**
 * 生成差异汇总统计（兼容旧接口）
 */
export function getDifferenceSummary(
  differences: DifferenceRecord[]
): ComparisonSummary {
  const report = getDifferenceReport(differences);

  // 按类型统计
  const differencesByType: Record<DifferenceType, number> = {} as Record<DifferenceType, number>;
  for (const typeSummary of report.byType) {
    differencesByType[typeSummary.type] = typeSummary.count;
  }

  // 按字段统计
  const differencesByField: Record<string, number> = {};
  for (const fieldSummary of report.byField) {
    differencesByField[fieldSummary.fieldName] = fieldSummary.count;
  }

  // 有差异的患者列表
  const patientsWithDiff = new Set(differences.map(d => d.alignKey));

  return {
    totalPaired: patientsWithDiff.size, // 配对记录数（近似为有差异的患者数）
    recordsWithDifferences: report.patientsWithDifferences,
    recordsIdentical: 0, // 需要对齐结果才能计算
    totalDifferences: report.totalDifferences,
    differencesByType,
    differencesByField,
  };
}
