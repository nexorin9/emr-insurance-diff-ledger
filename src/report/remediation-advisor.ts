/**
 * 整改建议生成器
 * 病案首页 vs 医保结算清单 字段级差异台账
 */

import { DifferenceRecord, DifferenceType } from '../types/index.js';

// ============ 整改建议模板配置 ============

export interface RemediationTemplate {
  /** 字段名 */
  fieldName: string;
  /** 差异类型 */
  differenceType: DifferenceType;
  /** 优先级：高/中/低 */
  priority: 'high' | 'medium' | 'low';
  /** 建议标题 */
  title: string;
  /** 建议内容 */
  content: string;
  /** 涉及部门 */
  departments: string[];
  /** 核查要点 */
  checkPoints: string[];
}

// ============ 字段名到中文映射 ============

const FIELD_NAME_CHINESE: Record<string, string> = {
  patientId: '患者ID',
  visitNo: '住院次数',
  admissionDate: '入院日期',
  dischargeDate: '出院日期',
  mainDiagnosis: '主要诊断',
  otherDiagnoses: '其他诊断',
  operations: '手术操作',
  dischargeWay: '离院方式',
  hospitalDays: '住院天数',
  totalCost: '总费用',
};

// ============ 整改建议模板库 ============

const REMEDIATION_TEMPLATES: RemediationTemplate[] = [
  // 主要诊断差异
  {
    fieldName: 'mainDiagnosis',
    differenceType: DifferenceType.TEXT_MISMATCH,
    priority: 'high',
    title: '主要诊断编码不一致',
    content: '病案首页与医保结算清单的主要诊断编码不一致，可能导致 DRG 分组差异，影响医保结算。建议核对原始病历，确认正确的诊断编码。',
    departments: ['病案室', '医保办', '临床科室'],
    checkPoints: [
      '核查病案首页填报的主要诊断是否与实际诊疗过程一致',
      '核查医保结算清单填报的诊断是否为医保认可编码',
      '确认两个系统使用的诊断编码体系是否一致（ICD-10 vs 医保结算编码）',
      '必要时请临床科室重新确认主要诊断',
    ],
  },
  {
    fieldName: 'mainDiagnosis',
    differenceType: DifferenceType.MISSING_IN_HOME,
    priority: 'high',
    title: '主要诊断在首页缺失',
    content: '病案首页未填写主要诊断，但医保结算清单中存在。可能导致病案不完整，影响DRG分组和结算。',
    departments: ['病案室', '临床科室'],
    checkPoints: [
      '立即补充病案首页主要诊断',
      '核对病历记录确认正确的主要诊断',
      '检查是否存在遗漏填报情况',
    ],
  },
  {
    fieldName: 'mainDiagnosis',
    differenceType: DifferenceType.MISSING_IN_INSURANCE,
    priority: 'high',
    title: '主要诊断在结算清单缺失',
    content: '医保结算清单未填写主要诊断，但病案首页中存在。可能导致医保结算异常或被拒付。',
    departments: ['医保办', '病案室'],
    checkPoints: [
      '立即在医保结算清单中补充主要诊断',
      '确认填报的诊断编码符合医保要求',
      '联系医保经办机构说明情况',
    ],
  },

  // 其他诊断差异
  {
    fieldName: 'otherDiagnoses',
    differenceType: DifferenceType.LIST_COUNT_DIFF,
    priority: 'medium',
    title: '其他诊断数量不一致',
    content: '病案首页与医保结算清单的其他诊断数量不一致，可能存在漏报或错报，影响DRG分组和医疗质量评价。',
    departments: ['病案室', '临床科室', '医保办'],
    checkPoints: [
      '逐一核对两份清单的诊断列表',
      '确认是否存在遗漏的次要诊断',
      '检查是否存在不应填报但已填报的诊断',
      '核实诊断数量差异是否影响DRG入组',
    ],
  },
  {
    fieldName: 'otherDiagnoses',
    differenceType: DifferenceType.LIST_NO_OVERLAP,
    priority: 'high',
    title: '其他诊断完全不匹配',
    content: '病案首页与医保结算清单的其他诊断完全不同，可能存在严重的填报错误或系统数据不同步问题。',
    departments: ['病案室', '临床科室', '医保办', '信息科'],
    checkPoints: [
      '立即核对原始病历确认正确的诊断列表',
      '检查是否存在录入错误',
      '核查数据传输接口是否正常',
      '必要时重新报送医保结算清单',
    ],
  },
  {
    fieldName: 'otherDiagnoses',
    differenceType: DifferenceType.LIST_PARTIAL_OVERLAP,
    priority: 'medium',
    title: '其他诊断部分重叠',
    content: '两份清单的其他诊断存在部分差异，需要逐条核对，确保所有诊断正确填报。',
    departments: ['病案室', '临床科室'],
    checkPoints: [
      '列出两份清单的诊断差异项',
      '确认差异的诊断是否应该填报',
      '补充遗漏的诊断或删除多余的诊断',
    ],
  },

  // 手术操作差异
  {
    fieldName: 'operations',
    differenceType: DifferenceType.MISSING_IN_HOME,
    priority: 'high',
    title: '手术操作在首页缺失',
    content: '病案首页未填写手术操作，但医保结算清单中存在。可能导致医保结算不完整或病案质量评价受影响。',
    departments: ['病案室', '手术室', '临床科室'],
    checkPoints: [
      '立即补充病案首页手术操作记录',
      '核对手术记录确认正确的手术信息',
      '检查是否存在手术漏报情况',
    ],
  },
  {
    fieldName: 'operations',
    differenceType: DifferenceType.MISSING_IN_INSURANCE,
    priority: 'high',
    title: '手术操作在结算清单缺失',
    content: '医保结算清单未填写手术操作，但病案首页中存在。可能导致医保结算被拒付或手术费用无法报销。',
    departments: ['医保办', '病案室', '手术室'],
    checkPoints: [
      '立即在医保结算清单中补充手术操作',
      '确认手术编码符合医保要求',
      '联系医保经办机构说明情况',
    ],
  },
  {
    fieldName: 'operations',
    differenceType: DifferenceType.LIST_COUNT_DIFF,
    priority: 'medium',
    title: '手术操作数量不一致',
    content: '病案首页与医保结算清单的手术操作数量不一致，可能存在手术漏报或错报。',
    departments: ['病案室', '手术室', '临床科室'],
    checkPoints: [
      '逐一核对两份清单的手术列表',
      '确认是否存在遗漏的手术操作',
      '核实手术数量差异是否影响医保结算',
    ],
  },
  {
    fieldName: 'operations',
    differenceType: DifferenceType.LIST_NO_OVERLAP,
    priority: 'high',
    title: '手术操作完全不匹配',
    content: '两份清单的手术操作完全不同，可能存在严重的数据录入错误或传输问题。',
    departments: ['病案室', '手术室', '医保办', '信息科'],
    checkPoints: [
      '立即核对原始手术记录',
      '检查数据传输接口是否正常',
      '必要时重新报送医保结算清单',
    ],
  },
  {
    fieldName: 'operations',
    differenceType: DifferenceType.LIST_PARTIAL_OVERLAP,
    priority: 'medium',
    title: '手术操作部分重叠',
    content: '两份清单的手术操作存在部分差异，需要逐条核对。',
    departments: ['病案室', '手术室'],
    checkPoints: [
      '列出两份清单的手术差异项',
      '确认差异的手术是否应该填报',
      '补充遗漏的手术或删除多余的手术',
    ],
  },

  // 离院方式差异
  {
    fieldName: 'dischargeWay',
    differenceType: DifferenceType.TEXT_MISMATCH,
    priority: 'medium',
    title: '离院方式不一致',
    content: '病案首页与医保结算清单的离院方式填报不一致，可能导致医保结算与病案记录不符。',
    departments: ['病案室', '临床科室', '医保办'],
    checkPoints: [
      '核查实际离院方式（如：医嘱出院、转院、死亡等）',
      '确认两份清单填报的离院方式是否与实际一致',
      '核实离院方式差异是否影响医保结算',
    ],
  },
  {
    fieldName: 'dischargeWay',
    differenceType: DifferenceType.MISSING_IN_HOME,
    priority: 'medium',
    title: '离院方式在首页缺失',
    content: '病案首页未填写离院方式，需要补充完整。',
    departments: ['病案室', '临床科室'],
    checkPoints: [
      '立即补充病案首页离院方式',
      '确认离院方式与实际出院情况一致',
    ],
  },
  {
    fieldName: 'dischargeWay',
    differenceType: DifferenceType.MISSING_IN_INSURANCE,
    priority: 'medium',
    title: '离院方式在结算清单缺失',
    content: '医保结算清单未填写离院方式，需要补充完整。',
    departments: ['医保办', '病案室'],
    checkPoints: [
      '立即在医保结算清单中补充离院方式',
      '联系医保经办机构确认填报要求',
    ],
  },

  // 住院天数差异
  {
    fieldName: 'hospitalDays',
    differenceType: DifferenceType.NUMERIC_OUT_OF_TOLERANCE,
    priority: 'medium',
    title: '住院天数超出容差',
    content: '病案首页与医保结算清单的住院天数差异超出允许范围，可能导致医保结算与实际住院情况不符。',
    departments: ['病案室', '医保办', '临床科室'],
    checkPoints: [
      '核查入院日期和出院日期是否填报正确',
      '核实住院天数计算口径（是否含入院和出院当日）',
      '确认医保结算清单的住院天数计算方式',
      '检查是否存在数据录入错误',
    ],
  },
  {
    fieldName: 'hospitalDays',
    differenceType: DifferenceType.MISSING_IN_HOME,
    priority: 'medium',
    title: '住院天数在首页缺失',
    content: '病案首页未填写住院天数，需要补充完整。',
    departments: ['病案室'],
    checkPoints: [
      '根据入院和出院日期计算住院天数',
      '补充填写病案首页住院天数',
    ],
  },
  {
    fieldName: 'hospitalDays',
    differenceType: DifferenceType.MISSING_IN_INSURANCE,
    priority: 'medium',
    title: '住院天数在结算清单缺失',
    content: '医保结算清单未填写住院天数，需要补充完整。',
    departments: ['医保办'],
    checkPoints: [
      '根据入院和出院日期计算住院天数',
      '补充填写医保结算清单住院天数',
    ],
  },

  // 总费用差异
  {
    fieldName: 'totalCost',
    differenceType: DifferenceType.NUMERIC_OUT_OF_TOLERANCE,
    priority: 'medium',
    title: '总费用超出容差',
    content: '病案首页与医保结算清单的总费用差异较大，可能涉及医保结算规则差异或数据录入错误。',
    departments: ['医保办', '财务科', '病案室'],
    checkPoints: [
      '核对费用明细，确认各项费用填报是否正确',
      '核查医保结算规则是否与实际收费一致',
      '检查是否存在分解收费或重复收费情况',
      '核实医保支付标准与实际费用差异',
    ],
  },
  {
    fieldName: 'totalCost',
    differenceType: DifferenceType.MISSING_IN_HOME,
    priority: 'medium',
    title: '总费用在首页缺失',
    content: '病案首页未填写总费用，需要补充完整。',
    departments: ['病案室', '财务科'],
    checkPoints: [
      '汇总所有费用项目计算总费用',
      '补充填写病案首页总费用',
    ],
  },
  {
    fieldName: 'totalCost',
    differenceType: DifferenceType.MISSING_IN_INSURANCE,
    priority: 'medium',
    title: '总费用在结算清单缺失',
    content: '医保结算清单未填写总费用，需要补充完整。',
    departments: ['医保办', '财务科'],
    checkPoints: [
      '核实医保结算系统中的费用数据',
      '补充填写医保结算清单总费用',
    ],
  },

  // 日期字段差异
  {
    fieldName: 'admissionDate',
    differenceType: DifferenceType.TEXT_MISMATCH,
    priority: 'medium',
    title: '入院日期不一致',
    content: '病案首页与医保结算清单的入院日期不一致，可能导致住院天数计算错误。',
    departments: ['病案室', '临床科室', '医保办'],
    checkPoints: [
      '核查实际入院日期',
      '确认入院日期填报是否与病历记录一致',
      '核实入院日期差异是否影响住院天数计算',
    ],
  },
  {
    fieldName: 'dischargeDate',
    differenceType: DifferenceType.TEXT_MISMATCH,
    priority: 'medium',
    title: '出院日期不一致',
    content: '病案首页与医保结算清单的出院日期不一致，可能导致住院天数计算错误。',
    departments: ['病案室', '临床科室', '医保办'],
    checkPoints: [
      '核查实际出院日期',
      '确认出院日期填报是否与病历记录一致',
      '核实出院日期差异是否影响住院天数计算',
    ],
  },
];

// ============ 默认整改建议 ============

const DEFAULT_REMEDIATION: Record<string, RemediationTemplate> = {
  default: {
    fieldName: 'unknown',
    differenceType: DifferenceType.TYPE_MISMATCH,
    priority: 'medium',
    title: '字段数据不一致',
    content: '该字段在病案首页与医保结算清单中存在差异，建议核对原始数据，确认正确值。',
    departments: ['病案室', '相关科室'],
    checkPoints: [
      '核对原始病历数据',
      '确认数据录入是否正确',
      '检查数据传输是否完整',
    ],
  },
};

// ============ 核心函数 ============

/**
 * 获取字段的中文名称
 */
export function getFieldNameChinese(fieldName: string): string {
  return FIELD_NAME_CHINESE[fieldName] || fieldName;
}

/**
 * 根据差异记录生成整改建议
 */
export function generateRemediation(difference: DifferenceRecord): RemediationTemplate {
  // 查找匹配的模板
  const template = REMEDIATION_TEMPLATES.find(
    (t) => t.fieldName === difference.fieldName && t.differenceType === difference.differenceType
  );

  if (template) {
    return template;
  }

  // 尝试只按字段名匹配（差异类型不完全匹配时）
  const fieldTemplate = REMEDIATION_TEMPLATES.find((t) => t.fieldName === difference.fieldName);
  if (fieldTemplate) {
    return {
      ...fieldTemplate,
      differenceType: difference.differenceType,
      title: `${getFieldNameChinese(difference.fieldName)}存在${getDifferenceTypeName(difference.differenceType)}`,
      content: `${getFieldNameChinese(difference.fieldName)}在病案首页与医保结算清单之间存在差异，建议核查原始数据。${getDifferenceTypeHint(difference.differenceType)}`,
    };
  }

  // 返回默认模板
  return {
    ...DEFAULT_REMEDIATION.default,
    fieldName: difference.fieldName,
    differenceType: difference.differenceType,
    title: `${getFieldNameChinese(difference.fieldName)}数据不一致`,
    content: `${getFieldNameChinese(difference.fieldName)}在病案首页与医保结算清单之间存在差异（${difference.description}），建议核对原始病历数据，确认正确值。`,
  };
}

/**
 * 为多条差异记录批量生成整改建议
 */
export function generateRemediations(differences: DifferenceRecord[]): RemediationTemplate[] {
  return differences.map((diff) => generateRemediation(diff));
}

/**
 * 按优先级对整改建议分组
 */
export function groupByPriority(
  remediations: RemediationTemplate[]
): Record<'high' | 'medium' | 'low', RemediationTemplate[]> {
  return {
    high: remediations.filter((r) => r.priority === 'high'),
    medium: remediations.filter((r) => r.priority === 'medium'),
    low: remediations.filter((r) => r.priority === 'low'),
  };
}

/**
 * 按部门对整改建议分组
 */
export function groupByDepartment(
  remediations: RemediationTemplate[]
): Record<string, RemediationTemplate[]> {
  const result: Record<string, RemediationTemplate[]> = {};

  for (const remediation of remediations) {
    for (const dept of remediation.departments) {
      if (!result[dept]) {
        result[dept] = [];
      }
      result[dept].push(remediation);
    }
  }

  return result;
}

/**
 * 获取差异类型的中文名称
 */
export function getDifferenceTypeName(differenceType: DifferenceType): string {
  const typeNames: Record<DifferenceType, string> = {
    [DifferenceType.NUMERIC_EXACT]: '数值完全一致',
    [DifferenceType.NUMERIC_TOLERANCE]: '数值在容差范围内',
    [DifferenceType.NUMERIC_OUT_OF_TOLERANCE]: '数值超出容差',
    [DifferenceType.TEXT_EXACT]: '文本完全一致',
    [DifferenceType.TEXT_NORMALIZED]: '文本标准化后一致',
    [DifferenceType.TEXT_MISMATCH]: '文本不一致',
    [DifferenceType.LIST_EXACT]: '列表完全一致',
    [DifferenceType.LIST_COUNT_DIFF]: '列表数量不一致',
    [DifferenceType.LIST_PARTIAL_OVERLAP]: '列表部分重叠',
    [DifferenceType.LIST_NO_OVERLAP]: '列表完全不匹配',
    [DifferenceType.LIST_ORDER_DIFF]: '列表顺序不一致',
    [DifferenceType.MISSING_IN_HOME]: '在首页缺失',
    [DifferenceType.MISSING_IN_INSURANCE]: '在结算清单缺失',
    [DifferenceType.TYPE_MISMATCH]: '类型不匹配',
  };

  return typeNames[differenceType] || '未知差异类型';
}

/**
 * 获取差异类型的提示信息
 */
export function getDifferenceTypeHint(differenceType: DifferenceType): string {
  const hints: Record<DifferenceType, string> = {
    [DifferenceType.NUMERIC_EXACT]: '该字段数值一致，无需处理。',
    [DifferenceType.NUMERIC_TOLERANCE]: '该字段数值在允许范围内，基本一致。',
    [DifferenceType.NUMERIC_OUT_OF_TOLERANCE]: '该字段数值差异较大，建议重点核查。',
    [DifferenceType.TEXT_EXACT]: '该字段文本一致。',
    [DifferenceType.TEXT_NORMALIZED]: '该字段文本标准化后一致。',
    [DifferenceType.TEXT_MISMATCH]: '该字段文本存在差异，建议核对原始数据。',
    [DifferenceType.LIST_EXACT]: '该列表完全一致。',
    [DifferenceType.LIST_COUNT_DIFF]: '该列表数量不一致，建议核查是否漏报或错报。',
    [DifferenceType.LIST_PARTIAL_OVERLAP]: '该列表部分重叠，建议逐项核对。',
    [DifferenceType.LIST_NO_OVERLAP]: '该列表完全不匹配，建议重点核查。',
    [DifferenceType.LIST_ORDER_DIFF]: '该列表顺序不一致，建议核查填报顺序是否正确。',
    [DifferenceType.MISSING_IN_HOME]: '该字段在病案首页缺失，建议补充。',
    [DifferenceType.MISSING_IN_INSURANCE]: '该字段在医保结算清单缺失，建议补充。',
    [DifferenceType.TYPE_MISMATCH]: '该字段类型不匹配，建议核查数据格式。',
  };

  return hints[differenceType] || '建议核对原始数据。';
}

/**
 * 生成整改建议摘要报告
 */
export interface RemediationSummary {
  /** 高优先级建议数 */
  highPriorityCount: number;
  /** 中优先级建议数 */
  mediumPriorityCount: number;
  /** 低优先级建议数 */
  lowPriorityCount: number;
  /** 涉及部门列表 */
  departments: string[];
  /** 建议摘要 */
  summaries: Array<{
    field: string;
    count: number;
    priority: 'high' | 'medium' | 'low';
    title: string;
  }>;
}

export function generateRemediationSummary(
  differences: DifferenceRecord[]
): RemediationSummary {
  const remediations = generateRemediations(differences);
  const byPriority = groupByPriority(remediations);
  const byDepartment = groupByDepartment(remediations);

  // 按字段统计建议数量
  const fieldCountMap = new Map<string, { count: number; priority: 'high' | 'medium' | 'low'; title: string }>();

  for (const remediation of remediations) {
    const fieldName = getFieldNameChinese(remediation.fieldName);
    const existing = fieldCountMap.get(fieldName);
    if (existing) {
      existing.count++;
    } else {
      fieldCountMap.set(fieldName, {
        count: 1,
        priority: remediation.priority,
        title: remediation.title,
      });
    }
  }

  const summaries = Array.from(fieldCountMap.entries())
    .map(([field, data]) => ({
      field,
      count: data.count,
      priority: data.priority,
      title: data.title,
    }))
    .sort((a, b) => {
      // 按优先级排序：高 > 中 > 低
      const priorityOrder = { high: 0, medium: 1, low: 2 };
      return priorityOrder[a.priority] - priorityOrder[b.priority];
    });

  return {
    highPriorityCount: byPriority.high.length,
    mediumPriorityCount: byPriority.medium.length,
    lowPriorityCount: byPriority.low.length,
    departments: Object.keys(byDepartment),
    summaries,
  };
}
