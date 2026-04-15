/**
 * 列表字段差异检测引擎
 * 病案首页 vs 医保结算清单 字段级差异台账
 */

import { DifferenceType } from '../types/index.js';

// ============ 列表差异类型枚举 ============

export enum ListDifferenceType {
  /** 完全一致 */
  EXACT = 'list_exact',
  /** 数量不一致 */
  COUNT_DIFF = 'list_count_diff',
  /** 部分重叠 */
  PARTIAL_OVERLAP = 'list_partial_overlap',
  /** 完全不匹配 */
  NO_OVERLAP = 'list_no_overlap',
  /** 顺序不一致 */
  ORDER_DIFF = 'list_order_diff',
  /** 空值 */
  EMPTY = 'list_empty',
}

// ============ 列表比较选项 ============

export interface ListCompareOptions {
  /** 是否检查顺序 */
  checkOrder?: boolean;
  /** 顺序不一致是否视为差异 */
  orderMatters?: boolean;
  /** 是否使用标准化匹配（用于诊断编码等） */
  useNormalizedMatch?: boolean;
  /** 自定义匹配键提取函数 */
  getMatchKey?: (item: unknown) => string;
}

// ============ 列表比较结果 ============

export interface ListCompareResult {
  /** 是否相等 */
  equal: boolean;
  /** 差异类型 */
  differenceType: ListDifferenceType;
  /** 首页列表 */
  homePageList: unknown[];
  /** 结算清单列表 */
  insuranceList: unknown[];
  /** 交集（双方都有且匹配的元素） */
  intersection: unknown[];
  /** 仅在首页存在的元素 */
  onlyInHomePage: unknown[];
  /** 仅在结算清单存在的元素 */
  onlyInInsurance: unknown[];
  /** 交集匹配键列表 */
  intersectionKeys: string[];
  /** 仅首页匹配键列表 */
  onlyHomePageKeys: string[];
  /** 仅结算清单匹配键列表 */
  onlyInsuranceKeys: string[];
  /** 首页数量 */
  homePageCount: number;
  /** 结算清单数量 */
  insuranceCount: number;
  /** 差异描述 */
  description: string;
}

// ============ 诊断列表比较结果 ============

export interface DiagnosisListCompareResult extends ListCompareResult {
  /** 首页诊断编码列表 */
  homePageCodes: string[];
  /** 结算清单诊断编码列表 */
  insuranceCodes: string[];
  /** 编码差异描述 */
  codeDifferenceDescription?: string;
}

// ============ 手术操作列表比较结果 ============

export interface OperationListCompareResult extends ListCompareResult {
  /** 首页手术编码列表 */
  homePageCodes: string[];
  /** 结算清单手术编码列表 */
  insuranceCodes: string[];
  /** 日期不一致的手术 */
  dateMismatchOperations: Array<{
    code: string;
    homeDate?: string;
    insuranceDate?: string;
  }>;
}

// ============ 默认选项 ============

const defaultOptions: ListCompareOptions = {
  checkOrder: false,
  orderMatters: false,
  useNormalizedMatch: true,
};

/**
 * 创建默认比较选项
 */
export function createDefaultListOptions(
  customOptions?: Partial<ListCompareOptions>
): ListCompareOptions {
  return {
    ...defaultOptions,
    ...customOptions,
  };
}

// ============ 辅助函数 ============

/**
 * 标准化诊断/手术编码（用于匹配）
 */
function normalizeCode(code: string | null | undefined): string {
  if (!code) return '';
  return code.toLowerCase().replace(/\s+/g, '').replace(/^(icd10:|icd-10:|icd9:|icd-9:|icd:|gb-|chs-|ch-)/, '');
}

/**
 * 从诊断/手术对象中提取编码作为匹配键
 */
function getCodeKey(item: { code?: string } | string | null | undefined): string {
  if (!item) return '';
  if (typeof item === 'string') return normalizeCode(item);
  return normalizeCode(item.code);
}

/**
 * 计算两个集合的交集
 */
function getIntersection<T>(arr1: T[], arr2: T[], getKey: (item: T) => string): T[] {
  const keys2 = new Set(arr2.map(getKey));
  return arr1.filter(item => keys2.has(getKey(item)));
}

/**
 * 计算差集（arr1 - arr2）
 */
function getDifference<T>(arr1: T[], arr2: T[], getKey: (item: T) => string): T[] {
  const keys2 = new Set(arr2.map(getKey));
  return arr1.filter(item => !keys2.has(getKey(item)));
}

// ============ 核心比较函数 ============

/**
 * 比较两个列表（通用）
 * @param homePageList - 首页列表
 * @param insuranceList - 结算清单列表
 * @param fieldName - 字段名称（用于描述）
 * @param options - 比较选项
 * @returns 详细的比较结果
 */
export function compareLists(
  homePageList: unknown[] | null | undefined,
  insuranceList: unknown[] | null | undefined,
  fieldName: string,
  options: ListCompareOptions = defaultOptions
): ListCompareResult {
  // 处理空值
  const hp = homePageList ?? [];
  const ins = insuranceList ?? [];

  // 两者都为空
  if (hp.length === 0 && ins.length === 0) {
    return {
      equal: true,
      differenceType: ListDifferenceType.EMPTY,
      homePageList: hp,
      insuranceList: ins,
      intersection: [],
      onlyInHomePage: [],
      onlyInInsurance: [],
      intersectionKeys: [],
      onlyHomePageKeys: [],
      onlyInsuranceKeys: [],
      homePageCount: 0,
      insuranceCount: 0,
      description: `字段 "${fieldName}" 列表双方均为空`,
    };
  }

  // 只有一方为空
  if (hp.length === 0 || ins.length === 0) {
    const onlyList = hp.length === 0 ? ins : hp;
    const listSource = hp.length === 0 ? '结算清单' : '首页';
    return {
      equal: false,
      differenceType: ListDifferenceType.COUNT_DIFF,
      homePageList: hp,
      insuranceList: ins,
      intersection: [],
      onlyInHomePage: hp,
      onlyInInsurance: ins,
      intersectionKeys: [],
      onlyHomePageKeys: hp.map((_, i) => `home_${i}`),
      onlyInsuranceKeys: ins.map((_, i) => `ins_${i}`),
      homePageCount: hp.length,
      insuranceCount: ins.length,
      description: `字段 "${fieldName}" 列表仅 ${listSource} 有数据（${listSource === '首页' ? hp.length : ins.length} 项）`,
    };
  }

  // 获取匹配键函数
  const getKey = options.getMatchKey ?? ((item: unknown) => {
    if (typeof item === 'object' && item !== null && 'code' in item) {
      return getCodeKey(item as { code?: string });
    }
    return String(item);
  });

  // 计算交集和差集
  const intersection = getIntersection(hp, ins, getKey);
  const onlyInHomePage = getDifference(hp, ins, getKey);
  const onlyInInsurance = getDifference(ins, hp, getKey);

  // 计算匹配键
  const intersectionKeys = intersection.map(item => getKey(item));
  const onlyHomePageKeys = onlyInHomePage.map(item => getKey(item));
  const onlyInsuranceKeys = onlyInInsurance.map(item => getKey(item));

  // 判断是否完全一致
  if (hp.length === ins.length && intersection.length === hp.length) {
    // 检查顺序（如果需要）
    if (options.checkOrder && options.orderMatters) {
      const hpKeys = hp.map(getKey);
      const insKeys = ins.map(getKey);
      const orderMatch = hpKeys.every((key, idx) => key === insKeys[idx]);

      if (!orderMatch) {
        return {
          equal: false,
          differenceType: ListDifferenceType.ORDER_DIFF,
          homePageList: hp,
          insuranceList: ins,
          intersection,
          onlyInHomePage,
          onlyInInsurance,
          intersectionKeys,
          onlyHomePageKeys,
          onlyInsuranceKeys,
          homePageCount: hp.length,
          insuranceCount: ins.length,
          description: `字段 "${fieldName}" 列表内容和数量一致，但顺序不一致`,
        };
      }
    }

    return {
      equal: true,
      differenceType: ListDifferenceType.EXACT,
      homePageList: hp,
      insuranceList: ins,
      intersection,
      onlyInHomePage,
      onlyInInsurance,
      intersectionKeys,
      onlyHomePageKeys,
      onlyInsuranceKeys,
      homePageCount: hp.length,
      insuranceCount: ins.length,
      description: `字段 "${fieldName}" 列表完全一致（共 ${hp.length} 项）`,
    };
  }

  // 数量不一致
  if (hp.length !== ins.length) {
    return {
      equal: false,
      differenceType: ListDifferenceType.COUNT_DIFF,
      homePageList: hp,
      insuranceList: ins,
      intersection,
      onlyInHomePage,
      onlyInInsurance,
      intersectionKeys,
      onlyHomePageKeys,
      onlyInsuranceKeys,
      homePageCount: hp.length,
      insuranceCount: ins.length,
      description: `字段 "${fieldName}" 列表数量不一致：首页 ${hp.length} 项，结算清单 ${ins.length} 项，相同 ${intersection.length} 项`,
    };
  }

  // 部分重叠
  if (intersection.length > 0) {
    return {
      equal: false,
      differenceType: ListDifferenceType.PARTIAL_OVERLAP,
      homePageList: hp,
      insuranceList: ins,
      intersection,
      onlyInHomePage,
      onlyInInsurance,
      intersectionKeys,
      onlyHomePageKeys,
      onlyInsuranceKeys,
      homePageCount: hp.length,
      insuranceCount: ins.length,
      description: `字段 "${fieldName}" 列表部分重叠：相同 ${intersection.length} 项，仅首页 ${onlyInHomePage.length} 项，仅结算清单 ${onlyInInsurance.length} 项`,
    };
  }

  // 完全不匹配
  return {
    equal: false,
    differenceType: ListDifferenceType.NO_OVERLAP,
    homePageList: hp,
    insuranceList: ins,
    intersection,
    onlyInHomePage,
    onlyInInsurance,
    intersectionKeys,
    onlyHomePageKeys,
    onlyInsuranceKeys,
    homePageCount: hp.length,
    insuranceCount: ins.length,
    description: `字段 "${fieldName}" 列表完全不匹配：首页 ${hp.length} 项，结算清单 ${ins.length} 项，无共同项`,
  };
}

/**
 * 诊断列表比较选项
 */
export interface DiagnosisListOptions extends ListCompareOptions {
  /** 是否包含主要诊断比较 */
  includeMainDiagnosis?: boolean;
  /** 主要诊断字段名 */
  mainDiagnosisField?: string;
}

/**
 * 比较诊断列表（其他诊断）
 * @param homePageDiagnoses - 首页诊断列表
 * @param insuranceDiagnoses - 结算清单诊断列表
 * @param fieldName - 字段名称
 * @param options - 比较选项
 * @returns 诊断列表比较结果
 */
export function compareDiagnosisList(
  homePageDiagnoses: Array<{ code?: string; name?: string }> | null | undefined,
  insuranceDiagnoses: Array<{ code?: string; name?: string }> | null | undefined,
  fieldName: string = '其他诊断',
  options: DiagnosisListOptions = {}
): DiagnosisListCompareResult {
  // When checkOrder is true, automatically set orderMatters to true if not explicitly specified
  const shouldCheckOrder = options.checkOrder ?? false;
  const orderMatters = options.orderMatters ?? shouldCheckOrder;

  const mergedOptions: ListCompareOptions = {
    ...createDefaultListOptions(options),
    useNormalizedMatch: true,
    checkOrder: shouldCheckOrder,
    orderMatters: orderMatters,
    getMatchKey: (item: unknown) => {
      if (typeof item === 'object' && item !== null) {
        const obj = item as { code?: string };
        return normalizeCode(obj.code);
      }
      return '';
    },
  };

  const result = compareLists(
    homePageDiagnoses ?? [],
    insuranceDiagnoses ?? [],
    fieldName,
    mergedOptions
  ) as DiagnosisListCompareResult;

  // 提取诊断编码列表
  const homePageCodes = (homePageDiagnoses ?? [])
    .map(d => d.code)
    .filter((c): c is string => !!c)
    .map(normalizeCode);

  const insuranceCodes = (insuranceDiagnoses ?? [])
    .map(d => d.code)
    .filter((c): c is string => !!c)
    .map(normalizeCode);

  result.homePageCodes = homePageCodes;
  result.insuranceCodes = insuranceCodes;

  // 生成编码差异描述
  if (result.differenceType !== ListDifferenceType.EXACT && result.differenceType !== ListDifferenceType.EMPTY) {
    const missingInHome = insuranceCodes.filter(c => !homePageCodes.includes(c));
    const missingInIns = homePageCodes.filter(c => !insuranceCodes.includes(c));

    const parts: string[] = [];
    if (missingInHome.length > 0) {
      parts.push(`首页缺失 ${missingInHome.length} 个诊断：${missingInHome.join(', ')}`);
    }
    if (missingInIns.length > 0) {
      parts.push(`结算清单缺失 ${missingInIns.length} 个诊断：${missingInIns.join(', ')}`);
    }

    result.codeDifferenceDescription = parts.join('；');
  }

  return result;
}

/**
 * 手术操作列表比较选项
 */
export interface OperationListOptions extends ListCompareOptions {
  /** 是否比较手术日期 */
  compareDates?: boolean;
}

/**
 * 比较手术操作列表
 * @param homePageOperations - 首页手术操作列表
 * @param insuranceOperations - 结算清单手术操作列表
 * @param fieldName - 字段名称
 * @param options - 比较选项
 * @returns 手术操作列表比较结果
 */
export function compareOperationList(
  homePageOperations: Array<{ code?: string; name?: string; date?: string }> | null | undefined,
  insuranceOperations: Array<{ code?: string; name?: string; date?: string }> | null | undefined,
  fieldName: string = '手术操作',
  options: OperationListOptions = {}
): OperationListCompareResult {
  // When checkOrder is true, automatically set orderMatters to true if not explicitly specified
  const shouldCheckOrder = options.checkOrder ?? false;
  const orderMatters = options.orderMatters ?? shouldCheckOrder;

  const mergedOptions: ListCompareOptions = {
    ...createDefaultListOptions(options),
    useNormalizedMatch: true,
    checkOrder: shouldCheckOrder,
    orderMatters: orderMatters,
    getMatchKey: (item: unknown) => {
      if (typeof item === 'object' && item !== null) {
        const obj = item as { code?: string };
        return normalizeCode(obj.code);
      }
      return '';
    },
  };

  const result = compareLists(
    homePageOperations ?? [],
    insuranceOperations ?? [],
    fieldName,
    mergedOptions
  ) as OperationListCompareResult;

  // 提取手术编码列表
  const homePageCodes = (homePageOperations ?? [])
    .map(op => op.code)
    .filter((c): c is string => !!c)
    .map(normalizeCode);

  const insuranceCodes = (insuranceOperations ?? [])
    .map(op => op.code)
    .filter((c): c is string => !!c)
    .map(normalizeCode);

  result.homePageCodes = homePageCodes;
  result.insuranceCodes = insuranceCodes;

  // 检查日期不一致（如果有交集且需要比较日期）
  result.dateMismatchOperations = [];

  if (options.compareDates) {
    const homePageMap = new Map(
      (homePageOperations ?? []).map(op => [normalizeCode(op.code), op.date])
    );
    const insuranceMap = new Map(
      (insuranceOperations ?? []).map(op => [normalizeCode(op.code), op.date])
    );

    for (const code of result.intersectionKeys) {
      const homeDate = homePageMap.get(code);
      const insuranceDate = insuranceMap.get(code);

      if (homeDate && insuranceDate && homeDate !== insuranceDate) {
        result.dateMismatchOperations.push({
          code,
          homeDate,
          insuranceDate,
        });
      }
    }
  }

  return result;
}

/**
 * 从列表比较结果获取差异类型
 * @param result - 列表比较结果
 * @returns 对应的 DifferenceType
 */
export function getListDifferenceType(result: ListCompareResult): DifferenceType {
  switch (result.differenceType) {
    case ListDifferenceType.EXACT:
      return DifferenceType.LIST_EXACT;
    case ListDifferenceType.COUNT_DIFF:
      return DifferenceType.LIST_COUNT_DIFF;
    case ListDifferenceType.PARTIAL_OVERLAP:
      return DifferenceType.LIST_PARTIAL_OVERLAP;
    case ListDifferenceType.NO_OVERLAP:
      return DifferenceType.LIST_NO_OVERLAP;
    case ListDifferenceType.ORDER_DIFF:
      return DifferenceType.LIST_ORDER_DIFF;
    case ListDifferenceType.EMPTY:
      // 两者都为空视为一致
      return DifferenceType.LIST_EXACT;
    default:
      return DifferenceType.LIST_COUNT_DIFF;
  }
}

/**
 * 批量比较多个列表字段
 * @param comparisons - 比较参数列表
 * @param options - 比较选项
 * @returns 比较结果列表
 */
export function compareListFields(
  comparisons: Array<{
    homePageList: unknown[] | null | undefined;
    insuranceList: unknown[] | null | undefined;
    fieldName: string;
  }>,
  options: ListCompareOptions = defaultOptions
): ListCompareResult[] {
  return comparisons.map((comp) =>
    compareLists(comp.homePageList, comp.insuranceList, comp.fieldName, options)
  );
}

/**
 * 比较有序列表（专门用于顺序敏感的列表字段比较）
 * 诊断顺序、手术操作顺序等需要保持一致性的字段
 * @param homePageList - 首页列表
 * @param insuranceList - 结算清单列表
 * @param fieldName - 字段名称
 * @param options - 比较选项（checkOrder 和 orderMatters 强制为 true）
 * @returns 列表比较结果
 */
export function compareOrderedList(
  homePageList: unknown[] | null | undefined,
  insuranceList: unknown[] | null | undefined,
  fieldName: string,
  options: ListCompareOptions = {}
): ListCompareResult {
  // 强制启用顺序检查
  const mergedOptions: ListCompareOptions = {
    ...options,
    checkOrder: true,
    orderMatters: true,
  };

  return compareLists(homePageList, insuranceList, fieldName, mergedOptions);
}
