/**
 * 核心数据类型定义
 * 病案首页 vs 医保结算清单 字段级差异台账
 */

// ============ 病案首页记录类型 ============

export interface Diagnosis {
  /** 诊断编码 */
  code: string;
  /** 诊断名称 */
  name: string;
  /** 诊断类型：主要诊断/其他诊断 */
  type: 'main' | 'other';
}

export interface Operation {
  /** 手术操作编码 */
  code: string;
  /** 手术操作名称 */
  name: string;
  /** 手术日期 */
  date: string;
}

export interface HomePageRecord {
  /** 患者ID */
  patientId: string;
  /** 住院次数 */
  visitNo: number;
  /** 入院日期 */
  admissionDate: string;
  /** 出院日期 */
  dischargeDate: string;
  /** 主要诊断 */
  mainDiagnosis: Diagnosis;
  /** 其他诊断列表 */
  otherDiagnoses: Diagnosis[];
  /** 手术操作列表 */
  operations: Operation[];
  /** 离院方式 */
  dischargeWay: string;
  /** 住院天数 */
  hospitalDays: number;
  /** 总费用 */
  totalCost?: number;
  /** 病案首页其他字段（用于扩展） */
  [key: string]: unknown;
}

// ============ 医保结算清单记录类型 ============

export interface InsuranceDiagnosis {
  /** 诊断编码 */
  code: string;
  /** 诊断名称 */
  name: string;
}

export interface InsuranceOperation {
  /** 手术操作编码 */
  code: string;
  /** 手术操作名称 */
  name: string;
  /** 手术日期 */
  date: string;
}

export interface InsuranceRecord {
  /** 患者ID */
  patientId: string;
  /** 住院次数 */
  visitNo: number;
  /** 入院日期 */
  admissionDate: string;
  /** 出院日期 */
  dischargeDate: string;
  /** 诊断列表 */
  diagnoses: InsuranceDiagnosis[];
  /** 手术操作列表 */
  operations: InsuranceOperation[];
  /** 离院方式 */
  dischargeWay: string;
  /** 总费用 */
  totalCost: number;
  /** 结算清单其他字段（用于扩展） */
  [key: string]: unknown;
}

// ============ 字段映射配置类型 ============

export type FieldDataType = 'string' | 'number' | 'date' | 'list' | 'object';
export type FieldComparability = 'fully' | 'partial' | 'notComparable';

export interface FieldMappingItem {
  /** 病案首页字段名 */
  homePageField: string;
  /** 医保结算清单字段名 */
  insuranceField: string;
  /** 是否可比 */
  comparability: FieldComparability;
  /** 数据类型 */
  dataType: FieldDataType;
  /** 是否为有序字段（顺序敏感） */
  ordered?: boolean;
  /** 字段描述 */
  description?: string;
}

export interface FieldMappingConfig {
  /** 映射表名称 */
  name: string;
  /** 版本 */
  version: string;
  /** 映射字段列表 */
  fields: FieldMappingItem[];
  /** 元数据 */
  metadata?: {
    alignKeys?: string[];
    notes?: string;
    createdAt?: string;
  };
}

// ============ 差异类型枚举 ============

export enum DifferenceType {
  /** 数值类差异 */
  NUMERIC_EXACT = 'numeric_exact',           // 完全一致
  NUMERIC_TOLERANCE = 'numeric_tolerance',  // 在容差范围内
  NUMERIC_OUT_OF_TOLERANCE = 'numeric_out_of_tolerance', // 超出容差

  /** 文本类差异 */
  TEXT_EXACT = 'text_exact',                 // 完全一致
  TEXT_NORMALIZED = 'text_normalized',       // 标准化后一致
  TEXT_MISMATCH = 'text_mismatch',          // 不一致

  /** 列表类差异 */
  LIST_EXACT = 'list_exact',                 // 完全一致
  LIST_COUNT_DIFF = 'list_count_diff',       // 数量不一致
  LIST_PARTIAL_OVERLAP = 'list_partial_overlap', // 部分重叠
  LIST_NO_OVERLAP = 'list_no_overlap',       // 完全不匹配
  LIST_ORDER_DIFF = 'list_order_diff',       // 顺序不一致

  /** 特殊差异 */
  MISSING_IN_HOME = 'missing_in_home',       // 首页缺失
  MISSING_IN_INSURANCE = 'missing_in_insurance', // 结算清单缺失
  TYPE_MISMATCH = 'type_mismatch',           // 类型不匹配
}

// ============ 差异记录类型 ============

export interface DifferenceRecord {
  /** 记录对齐键（PatientID + 住院次数） */
  alignKey: string;
  /** 字段名 */
  fieldName: string;
  /** 首页值（原始） */
  homePageValue: unknown;
  /** 结算清单值（原始） */
  insuranceValue: unknown;
  /** 差异类型 */
  differenceType: DifferenceType;
  /** 差异描述 */
  description: string;
  /** 是否已查看 */
  reviewed: boolean;
}

// ============ 对齐结果类型 ============

export interface AlignedPair {
  /** 对齐键 */
  alignKey: string;
  /** 病案首页记录 */
  homePageRecord: HomePageRecord;
  /** 医保结算清单记录 */
  insuranceRecord: InsuranceRecord;
  /** 检测到的差异列表 */
  differences: DifferenceRecord[];
}

export interface AlignmentResult {
  /** 配对成功记录 */
  matchedPairs: AlignedPair[];
  /** 首页未匹配记录列表 */
  unmatchedHomePage: HomePageRecord[];
  /** 结算清单未匹配记录列表 */
  unmatchedInsurance: InsuranceRecord[];
  /** 对齐统计 */
  statistics: AlignmentStatistics;
}

export interface AlignmentStatistics {
  /** 总首页记录数 */
  totalHomePage: number;
  /** 总结算清单记录数 */
  totalInsurance: number;
  /** 匹配成功数 */
  matchedCount: number;
  /** 首页未匹配数 */
  unmatchedHomePageCount: number;
  /** 结算清单未匹配数 */
  unmatchedInsuranceCount: number;
}

// ============ 比对结果类型 ============

export interface ComparisonResult {
  /** 对齐结果 */
  alignment: AlignmentResult;
  /** 按字段统计差异 */
  differencesByField: Map<string, DifferenceRecord[]>;
  /** 按患者统计差异 */
  differencesByPatient: Map<string, DifferenceRecord[]>;
  /** 按差异类型统计 */
  differencesByType: Map<DifferenceType, DifferenceRecord[]>;
  /** 汇总统计 */
  summary: ComparisonSummary;
}

export interface ComparisonSummary {
  /** 总配对记录数 */
  totalPaired: number;
  /** 有差异的记录数 */
  recordsWithDifferences: number;
  /** 无差异的记录数 */
  recordsIdentical: number;
  /** 差异总条数 */
  totalDifferences: number;
  /** 各类型差异数 */
  differencesByType: Record<DifferenceType, number>;
  /** 各字段差异数 */
  differencesByField: Record<string, number>;
}

// ============ 配置文件加载结果类型 ============

export interface LoadedData {
  /** 病案首页数据 */
  homePageData: HomePageRecord[];
  /** 医保结算清单数据 */
  insuranceData: InsuranceRecord[];
  /** 加载元信息 */
  meta: {
    homePageFile?: string;
    insuranceFile?: string;
    recordCount: number;
    loadedAt: string;
  };
}

// ============ CLI 配置类型 ============

export interface CLIOptions {
  /** 病案首页文件路径 */
  homepage?: string;
  /** 医保结算清单文件路径 */
  insurance?: string;
  /** 报告输出目录 */
  output?: string;
  /** 首页文件格式 */
  homepageFormat?: 'csv' | 'excel' | 'json' | 'clipboard';
  /** 结算清单文件格式 */
  insuranceFormat?: 'csv' | 'excel' | 'json' | 'clipboard';
  /** 自定义映射文件路径 */
  customMapping?: string;
  /** 数值容差 */
  tolerance?: number;
  /** 是否交互式模式 */
  interactive?: boolean;
  /** 是否脱敏 */
  anonymize?: boolean;
  /** 是否检查顺序 */
  checkOrder?: boolean;
}
