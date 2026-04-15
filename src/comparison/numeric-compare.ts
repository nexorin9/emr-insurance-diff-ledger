/**
 * 数值字段差异检测引擎
 * 支持绝对容差和相对容差的数值比对
 */

import { DifferenceType } from '../types/index.js';

/**
 * 数值比较选项
 */
export interface NumericCompareOptions {
  /** 绝对容差值 */
  absoluteTolerance?: number;
  /** 相对容差比例（如 0.01 表示 1%） */
  relativeTolerance?: number;
}

/**
 * 数值比较结果
 */
export interface NumericCompareResult {
  /** 是否相等（在容差范围内） */
  equal: boolean;
  /** 差异类型 */
  differenceType: DifferenceType;
  /** 差异描述 */
  description: string;
  /** 差值（首页值 - 结算清单值） */
  difference: number;
  /** 相对差值比例 */
  relativeDifference?: number;
}

/**
 * 解析数值为标准格式
 * @param value - 待解析的值
 * @returns 标准数值或 null（无法解析时）
 */
export function parseNumber(value: unknown): number | null {
  if (value === null || value === undefined) {
    return null;
  }

  if (typeof value === 'number') {
    return isNaN(value) ? null : value;
  }

  if (typeof value === 'string') {
    // 去除空格和逗号
    const cleaned = value.trim().replace(/,/g, '');
    const parsed = parseFloat(cleaned);
    return isNaN(parsed) ? null : parsed;
  }

  return null;
}

/**
 * 判断两个数值是否在绝对容差范围内相等
 * @param a - 第一个数值
 * @param b - 第二个数值
 * @param absoluteTolerance - 绝对容差
 * @returns 是否相等
 */
export function numericEqual(
  a: number,
  b: number,
  absoluteTolerance: number = 0
): boolean {
  return Math.abs(a - b) <= absoluteTolerance;
}

/**
 * 判断两个数值是否在相对容差范围内相等
 * @param a - 第一个数值
 * @param b - 第二个数值
 * @param relativeTolerance - 相对容差比例
 * @returns 是否相等
 */
export function relativeNumericEqual(
  a: number,
  b: number,
  relativeTolerance: number
): boolean {
  if (a === b) {
    return true; // 完全相等时无需考虑容差
  }

  const maxMagnitude = Math.max(Math.abs(a), Math.abs(b));
  if (maxMagnitude === 0) {
    return true; // 两个都是0视为相等
  }

  const relativeDiff = Math.abs(a - b) / maxMagnitude;
  return relativeDiff <= relativeTolerance;
}

/**
 * 比较两个数值字段
 * @param homePageValue - 首页值
 * @param insuranceValue - 结算清单值
 * @param options - 比较选项
 * @returns 比较结果
 */
export function compareNumericField(
  homePageValue: unknown,
  insuranceValue: unknown,
  options: NumericCompareOptions = {}
): NumericCompareResult {
  const { absoluteTolerance = 0, relativeTolerance = 0 } = options;

  // 解析数值
  const homeNum = parseNumber(homePageValue);
  const insuranceNum = parseNumber(insuranceValue);

  // 处理空值情况
  if (homeNum === null && insuranceNum === null) {
    return {
      equal: true,
      differenceType: DifferenceType.NUMERIC_EXACT,
      description: '两者均为空值',
      difference: 0,
    };
  }

  if (homeNum === null) {
    return {
      equal: false,
      differenceType: DifferenceType.MISSING_IN_HOME,
      description: `首页为空，结算清单值为 ${insuranceNum}`,
      difference: 0,
    };
  }

  if (insuranceNum === null) {
    return {
      equal: false,
      differenceType: DifferenceType.MISSING_IN_INSURANCE,
      description: `结算清单为空，首页值为 ${homeNum}`,
      difference: 0,
    };
  }

  // 计算差值
  const difference = homeNum - insuranceNum;

  // 计算相对差值
  const maxMagnitude = Math.max(Math.abs(homeNum), Math.abs(insuranceNum));
  const relativeDifference = maxMagnitude !== 0 ? Math.abs(difference) / maxMagnitude : 0;

  // 完全一致
  if (homeNum === insuranceNum) {
    return {
      equal: true,
      differenceType: DifferenceType.NUMERIC_EXACT,
      description: `完全一致（${homeNum}）`,
      difference,
      relativeDifference,
    };
  }

  // 检查绝对容差
  if (absoluteTolerance > 0 && numericEqual(homeNum, insuranceNum, absoluteTolerance)) {
    return {
      equal: true,
      differenceType: DifferenceType.NUMERIC_TOLERANCE,
      description: `在绝对容差 ${absoluteTolerance} 范围内（首页: ${homeNum}, 结算: ${insuranceNum}, 差值: ${difference}）`,
      difference,
      relativeDifference,
    };
  }

  // 检查相对容差
  if (relativeTolerance > 0 && relativeNumericEqual(homeNum, insuranceNum, relativeTolerance)) {
    return {
      equal: true,
      differenceType: DifferenceType.NUMERIC_TOLERANCE,
      description: `在相对容差 ${(relativeTolerance * 100).toFixed(1)}% 范围内（首页: ${homeNum}, 结算: ${insuranceNum}, 相对差值: ${(relativeDifference * 100).toFixed(2)}%）`,
      difference,
      relativeDifference,
    };
  }

  // 超出容差
  return {
    equal: false,
    differenceType: DifferenceType.NUMERIC_OUT_OF_TOLERANCE,
    description: `超出容差范围（首页: ${homeNum}, 结算: ${insuranceNum}, 差值: ${difference}，相对差值: ${(relativeDifference * 100).toFixed(2)}%）`,
    difference,
    relativeDifference,
  };
}

/**
 * 批量比较多个数值字段
 * @param records - 记录对（首页值和结算清单值）
 * @param fieldName - 字段名
 * @param options - 比较选项
 * @returns 比较结果数组
 */
export function compareNumericFields(
  records: Array<{ homePageValue: unknown; insuranceValue: unknown }>,
  fieldName: string,
  options: NumericCompareOptions = {}
): Array<{ fieldName: string; result: NumericCompareResult }> {
  return records.map((record) => ({
    fieldName,
    result: compareNumericField(record.homePageValue, record.insuranceValue, options),
  }));
}

/**
 * 创建默认的比较选项
 * @param tolerance - 数值容差（同时作为绝对容差）
 * @returns NumericCompareOptions
 */
export function createDefaultOptions(tolerance: number = 0): NumericCompareOptions {
  return {
    absoluteTolerance: tolerance,
    relativeTolerance: 0,
  };
}
