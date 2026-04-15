/**
 * 文本字段差异检测引擎
 * 病案首页 vs 医保结算清单 字段级差异台账
 */

import { DifferenceType } from '../types/index.js';

// ============ 文本差异类型枚举 ============

export enum TextDifferenceType {
  /** 完全一致 */
  EXACT = 'text_exact',
  /** 标准化后一致 */
  NORMALIZED = 'text_normalized',
  /** 不一致 */
  MISMATCH = 'text_mismatch',
  /** 空值 */
  EMPTY = 'text_empty',
}

// ============ 文本比较选项 ============

export interface TextCompareOptions {
  /** 是否忽略大小写 */
  ignoreCase?: boolean;
  /** 是否忽略空格 */
  ignoreWhitespace?: boolean;
  /** 是否移除编码前缀（如 "ICD10:"、"CHS-" 等） */
  removePrefix?: boolean;
  /** 编码前缀列表 */
  prefixesToRemove?: string[];
  /** 自定义标准化函数 */
  normalizeFn?: (text: string) => string;
}

// ============ 文本比较结果 ============

export interface TextCompareResult {
  /** 是否相等 */
  equal: boolean;
  /** 差异类型 */
  differenceType: TextDifferenceType;
  /** 首页值 */
  homePageValue: string;
  /** 结算清单值 */
  insuranceValue: string;
  /** 标准化后的首页值 */
  normalizedHomePage?: string;
  /** 标准化后的结算清单值 */
  normalizedInsurance?: string;
  /** 差异描述 */
  description: string;
}

// ============ 默认选项 ============

const defaultOptions: TextCompareOptions = {
  ignoreCase: true,
  ignoreWhitespace: true,
  removePrefix: true,
  prefixesToRemove: [
    'ICD10:',
    'ICD-10:',
    'ICD9:',
    'ICD-9:',
    'CHS-',
    'CH-',
    '国标-',
    'GB-',
  ],
};

/**
 * 创建默认比较选项
 */
export function createDefaultTextOptions(
  customOptions?: Partial<TextCompareOptions>
): TextCompareOptions {
  return {
    ...defaultOptions,
    ...customOptions,
  };
}

// ============ 核心比较函数 ============

/**
 * 标准化文本：去除空格、大小写、编码前缀等
 * @param text - 待标准化的文本
 * @param options - 比较选项
 * @returns 标准化后的文本
 */
export function normalizeText(
  text: string,
  options: TextCompareOptions = defaultOptions
): string {
  if (!text || typeof text !== 'string') {
    return '';
  }

  let normalized = text;

  // 忽略大小写
  if (options.ignoreCase) {
    normalized = normalized.toLowerCase();
  }

  // 移除空格
  if (options.ignoreWhitespace) {
    normalized = normalized.replace(/\s+/g, '');
  }

  // 移除编码前缀
  if (options.removePrefix && options.prefixesToRemove) {
    for (const prefix of options.prefixesToRemove) {
      if (normalized.startsWith(prefix.toLowerCase())) {
        normalized = normalized.substring(prefix.length);
      }
    }
  }

  return normalized;
}

/**
 * 精确匹配比较
 * @param homePageValue - 首页值
 * @param insuranceValue - 结算清单值
 * @returns 是否完全相等
 */
export function textEqual(
  homePageValue: string | null | undefined,
  insuranceValue: string | null | undefined
): boolean {
  // 处理空值
  const hp = homePageValue ?? '';
  const ins = insuranceValue ?? '';

  return hp === ins;
}

/**
 * 标准化匹配比较
 * @param homePageValue - 首页值
 * @param insuranceValue - 结算清单值
 * @param options - 比较选项
 * @returns 标准化后是否相等
 */
export function normalizedEqual(
  homePageValue: string | null | undefined,
  insuranceValue: string | null | undefined,
  options: TextCompareOptions = defaultOptions
): boolean {
  // 处理空值
  if (!homePageValue && !insuranceValue) {
    return true;
  }

  if (!homePageValue || !insuranceValue) {
    return false;
  }

  const normalizedHome = normalizeText(homePageValue, options);
  const normalizedInsurance = normalizeText(insuranceValue, options);

  return normalizedHome === normalizedInsurance;
}

/**
 * 比较两个文本字段
 * @param homePageValue - 首页值
 * @param insuranceValue - 结算清单值
 * @param fieldName - 字段名称（用于描述）
 * @param options - 比较选项
 * @returns 详细的比较结果
 */
export function compareTextField(
  homePageValue: string | null | undefined,
  insuranceValue: string | null | undefined,
  fieldName: string,
  options: TextCompareOptions = defaultOptions
): TextCompareResult {
  // 处理空值情况
  const hp = homePageValue ?? '';
  const ins = insuranceValue ?? '';

  // 两者都为空
  if (!hp && !ins) {
    return {
      equal: true,
      differenceType: TextDifferenceType.EMPTY,
      homePageValue: hp,
      insuranceValue: ins,
      description: `字段 "${fieldName}" 两者均为空值`,
    };
  }

  // 只有一方为空
  if (!hp || !ins) {
    return {
      equal: false,
      differenceType: TextDifferenceType.MISMATCH,
      homePageValue: hp,
      insuranceValue: ins,
      description: `字段 "${fieldName}" 值不一致：首页="${hp}"，结算清单="${ins}"`,
    };
  }

  // 精确匹配
  if (textEqual(hp, ins)) {
    return {
      equal: true,
      differenceType: TextDifferenceType.EXACT,
      homePageValue: hp,
      insuranceValue: ins,
      description: `字段 "${fieldName}" 精确匹配`,
    };
  }

  // 标准化匹配
  const normalizedHome = normalizeText(hp, options);
  const normalizedInsurance = normalizeText(ins, options);

  if (normalizedHome === normalizedInsurance) {
    return {
      equal: true,
      differenceType: TextDifferenceType.NORMALIZED,
      homePageValue: hp,
      insuranceValue: ins,
      normalizedHomePage: normalizedHome,
      normalizedInsurance: normalizedInsurance,
      description: `字段 "${fieldName}" 标准化后一致（忽略大小写/空格/前缀）`,
    };
  }

  // 不一致
  return {
    equal: false,
    differenceType: TextDifferenceType.MISMATCH,
    homePageValue: hp,
    insuranceValue: ins,
    normalizedHomePage: normalizedHome,
    normalizedInsurance: normalizedInsurance,
    description: `字段 "${fieldName}" 值不一致：首页="${hp}"，结算清单="${ins}"`,
  };
}

/**
 * 批量比较多个文本字段
 * @param comparisons - 比较参数列表
 * @param options - 比较选项
 * @returns 比较结果列表
 */
export function compareTextFields(
  comparisons: Array<{
    homePageValue: string | null | undefined;
    insuranceValue: string | null | undefined;
    fieldName: string;
  }>,
  options: TextCompareOptions = defaultOptions
): TextCompareResult[] {
  return comparisons.map((comp) =>
    compareTextField(comp.homePageValue, comp.insuranceValue, comp.fieldName, options)
  );
}

/**
 * 从比对结果获取差异类型
 * @param result - 文本比较结果
 * @returns 对应的 DifferenceType
 */
export function getDifferenceType(result: TextCompareResult): DifferenceType {
  switch (result.differenceType) {
    case TextDifferenceType.EXACT:
      return DifferenceType.TEXT_EXACT;
    case TextDifferenceType.NORMALIZED:
      return DifferenceType.TEXT_NORMALIZED;
    case TextDifferenceType.MISMATCH:
      return DifferenceType.TEXT_MISMATCH;
    case TextDifferenceType.EMPTY:
      // 两者都为空视为一致
      return DifferenceType.TEXT_EXACT;
    default:
      return DifferenceType.TEXT_MISMATCH;
  }
}

/**
 * 创建诊断编码专用比较选项
 * 诊断编码需要特殊处理：去除 ICD 前缀、忽略版本差异
 */
export function createDiagnosisCompareOptions(): TextCompareOptions {
  return {
    ignoreCase: true,
    ignoreWhitespace: true,
    removePrefix: true,
    prefixesToRemove: [
      'ICD10:',
      'ICD-10:',
      'ICD9:',
      'ICD-9:',
      'ICD:',
      '国标-',
      'GB-',
      'CHS-',
      'CH-',
    ],
  };
}

/**
 * 比较诊断编码
 * 诊断编码比较需要更宽松的匹配规则
 */
export function compareDiagnosisCode(
  homePageCode: string | null | undefined,
  insuranceCode: string | null | undefined
): TextCompareResult {
  const options = createDiagnosisCompareOptions();
  return compareTextField(
    homePageCode,
    insuranceCode,
    '诊断编码',
    options
  );
}

/**
 * 创建离院方式专用比较选项
 * 离院方式通常使用数字或字母代码
 */
export function createDischargeWayCompareOptions(): TextCompareOptions {
  return {
    ignoreCase: false,
    ignoreWhitespace: true,
    removePrefix: false,
  };
}

/**
 * 比较离院方式
 * 离院方式需要精确匹配，不去除前缀
 */
export function compareDischargeWay(
  homePageWay: string | null | undefined,
  insuranceWay: string | null | undefined
): TextCompareResult {
  const options = createDischargeWayCompareOptions();
  return compareTextField(
    homePageWay,
    insuranceWay,
    '离院方式',
    options
  );
}
