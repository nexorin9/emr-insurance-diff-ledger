/**
 * 标准字段映射配置
 * 病案首页 vs 医保结算清单 字段级差异台账
 */

import { readFileSync } from 'fs';
import { resolve } from 'path';
import type { FieldMappingConfig, FieldMappingItem, FieldComparability } from '../types/index.js';

// 缓存已加载的映射配置
let cachedMappingConfig: FieldMappingConfig | null = null;

/**
 * 获取标准字段映射配置
 * @returns 标准映射配置对象
 */
export function getStandardMapping(): FieldMappingConfig {
  if (cachedMappingConfig) {
    return cachedMappingConfig;
  }

  try {
    const configPath = resolve(process.cwd(), 'config', 'field-mapping.json');
    const configContent = readFileSync(configPath, 'utf-8');
    cachedMappingConfig = JSON.parse(configContent) as FieldMappingConfig;
    return cachedMappingConfig;
  } catch (error) {
    // 如果配置文件不存在，返回内置的默认映射
    console.warn('警告：未找到 config/field-mapping.json，使用内置默认映射');
    return getBuiltInMapping();
  }
}

/**
 * 获取可比字段列表
 * @param comparability - 可比性过滤条件（可选）
 * @returns 可比字段映射项列表
 */
export function getComparableFields(
  comparability?: FieldComparability
): FieldMappingItem[] {
  const config = getStandardMapping();

  if (comparability === undefined) {
    return config.fields;
  }

  return config.fields.filter(
    (field) => field.comparability === comparability
  );
}

/**
 * 获取完全可比的字段列表
 * @returns 完全可比的字段映射项
 */
export function getFullyComparableFields(): FieldMappingItem[] {
  return getComparableFields('fully');
}

/**
 * 获取部分可比的字段列表
 * @returns 部分可比的字段映射项
 */
export function getPartiallyComparableFields(): FieldMappingItem[] {
  return getComparableFields('partial');
}

/**
 * 根据首页字段名获取对应的结算清单字段名
 * @param homePageField - 首页字段名
 * @returns 结算清单字段名，如果不存在返回 undefined
 */
export function getInsuranceFieldName(
  homePageField: string
): string | undefined {
  const config = getStandardMapping();
  const mapping = config.fields.find(
    (f) => f.homePageField === homePageField
  );
  return mapping?.insuranceField;
}

/**
 * 根据结算清单字段名获取对应的首页字段名
 * @param insuranceField - 结算清单字段名
 * @returns 首页字段名，如果不存在返回 undefined
 */
export function getHomePageFieldName(
  insuranceField: string
): string | undefined {
  const config = getStandardMapping();
  const mapping = config.fields.find(
    (f) => f.insuranceField === insuranceField
  );
  return mapping?.homePageField;
}

/**
 * 获取字段的可比性
 * @param fieldName - 字段名（可以是首页字段或结算清单字段）
 * @returns 字段的可比性，如果不存在返回 undefined
 */
export function getFieldComparability(
  fieldName: string
): FieldComparability | undefined {
  const config = getStandardMapping();
  const mapping = config.fields.find(
    (f) =>
      f.homePageField === fieldName || f.insuranceField === fieldName
  );
  return mapping?.comparability;
}

/**
 * 获取对齐键字段列表
 * @returns 对齐键字段名列表
 */
export function getAlignKeyFields(): string[] {
  const config = getStandardMapping();
  return config.metadata?.alignKeys || ['patientId', 'visitNo'];
}

/**
 * 获取数值类型的字段列表
 * @returns 数值字段映射项列表
 */
export function getNumericFields(): FieldMappingItem[] {
  const config = getStandardMapping();
  return config.fields.filter((f) => f.dataType === 'number');
}

/**
 * 获取列表类型的字段列表
 * @returns 列表字段映射项列表
 */
export function getListFields(): FieldMappingItem[] {
  const config = getStandardMapping();
  return config.fields.filter((f) => f.dataType === 'list');
}

/**
 * 获取文本类型的字段列表
 * @returns 文本字段映射项列表
 */
export function getTextFields(): FieldMappingItem[] {
  const config = getStandardMapping();
  return config.fields.filter((f) => f.dataType === 'string' || f.dataType === 'date');
}

/**
 * 获取对象类型的字段列表
 * @returns 对象字段映射项列表
 */
export function getObjectFields(): FieldMappingItem[] {
  const config = getStandardMapping();
  return config.fields.filter((f) => f.dataType === 'object');
}

/**
 * 内置默认映射（当配置文件不存在时使用）
 */
function getBuiltInMapping(): FieldMappingConfig {
  return {
    name: '病案首页 vs 医保结算清单 标准字段映射表',
    version: '1.0.0',
    fields: [
      {
        homePageField: 'patientId',
        insuranceField: 'patient_id',
        comparability: 'fully',
        dataType: 'string',
        description: '患者ID - 核心对齐键',
      },
      {
        homePageField: 'visitNo',
        insuranceField: 'visit_no',
        comparability: 'fully',
        dataType: 'number',
        description: '住院次数 - 核心对齐键',
      },
      {
        homePageField: 'admissionDate',
        insuranceField: 'admission_date',
        comparability: 'fully',
        dataType: 'date',
        description: '入院日期',
      },
      {
        homePageField: 'dischargeDate',
        insuranceField: 'discharge_date',
        comparability: 'fully',
        dataType: 'date',
        description: '出院日期',
      },
      {
        homePageField: 'mainDiagnosis',
        insuranceField: 'main_diagnosis',
        comparability: 'partial',
        dataType: 'object',
        description: '主要诊断 - 编码体系可能不同',
      },
      {
        homePageField: 'otherDiagnoses',
        insuranceField: 'other_diagnoses',
        comparability: 'partial',
        dataType: 'list',
        description: '其他诊断列表 - 数量和编码可能不一致',
      },
      {
        homePageField: 'operations',
        insuranceField: 'operations',
        comparability: 'partial',
        dataType: 'list',
        description: '手术操作列表 - 可能存在漏报或编码差异',
      },
      {
        homePageField: 'dischargeWay',
        insuranceField: 'discharge_way',
        comparability: 'partial',
        dataType: 'string',
        description: '离院方式 - 编码体系可能不同',
      },
      {
        homePageField: 'hospitalDays',
        insuranceField: 'hospital_days',
        comparability: 'fully',
        dataType: 'number',
        description: '住院天数 - 应数值相等',
      },
      {
        homePageField: 'totalCost',
        insuranceField: 'total_cost',
        comparability: 'partial',
        dataType: 'number',
        description: '总费用 - 可能因医保结算规则不同而存在差异',
      },
    ],
    metadata: {
      alignKeys: ['patientId', 'visitNo'],
      createdAt: '2026-04-12',
      notes: '完全可比字段可进行精确比对；部分可比字段需标准化后比对；不可比字段不纳入比对范围',
    },
  };
}

/**
 * 清除映射配置缓存
 */
export function clearMappingCache(): void {
  cachedMappingConfig = null;
}