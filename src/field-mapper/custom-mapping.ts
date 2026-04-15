/**
 * 自定义字段映射配置管理
 * 病案首页 vs 医保结算清单 字段级差异台账
 */

import { readFileSync } from 'fs';
import { resolve } from 'path';
import type {
  FieldMappingConfig,
  FieldMappingItem,
  FieldComparability,
  FieldDataType,
} from '../types/index.js';
import { getStandardMapping } from './standard-mapping.js';

// ============ 自定义映射配置类型 ============

export interface CustomMappingConfig {
  /** 自定义映射版本 */
  version: string;
  /** 自定义映射说明 */
  description?: string;
  /** 字段覆盖/新增列表 */
  fields: CustomFieldMapping[];
  /** 元数据覆盖 */
  metadata?: {
    alignKeys?: string[];
    notes?: string;
  };
}

export interface CustomFieldMapping {
  /** 病案首页字段名 */
  homePageField: string;
  /** 医保结算清单字段名 */
  insuranceField: string;
  /** 是否可比（可选，默认继承标准映射） */
  comparability?: FieldComparability;
  /** 数据类型（可选，默认继承标准映射） */
  dataType?: FieldDataType;
  /** 字段描述（可选） */
  description?: string;
  /** 操作类型：add=新增，override=覆盖 */
  action: 'add' | 'override';
}

// ============ 验证结果类型 ============

export interface ValidationResult {
  /** 是否有效 */
  valid: boolean;
  /** 错误列表 */
  errors: string[];
  /** 警告列表 */
  warnings: string[];
}

/**
 * 加载自定义映射配置
 * @param filePath - 自定义映射文件路径
 * @returns 自定义映射配置对象
 */
export function loadCustomMapping(filePath: string): CustomMappingConfig {
  const fullPath = resolve(process.cwd(), filePath);

  try {
    const content = readFileSync(fullPath, 'utf-8');
    const config = JSON.parse(content) as CustomMappingConfig;

    // 验证基本结构
    if (!config.fields || !Array.isArray(config.fields)) {
      throw new Error('自定义映射配置缺少 fields 字段或 fields 不是数组');
    }

    // 验证每个字段映射项
    for (const field of config.fields) {
      if (!field.homePageField || !field.insuranceField) {
        throw new Error('字段映射项缺少 homePageField 或 insuranceField');
      }
      if (!field.action || !['add', 'override'].includes(field.action)) {
        throw new Error(`字段 ${field.homePageField} 的 action 必须是 'add' 或 'override'`);
      }
    }

    return config;
  } catch (error) {
    if (error instanceof Error) {
      throw new Error(`加载自定义映射文件失败: ${error.message}`);
    }
    throw error;
  }
}

/**
 * 验证自定义映射与标准映射的兼容性
 * @param customMapping - 自定义映射配置
 * @returns 验证结果
 */
export function validateMapping(customMapping: CustomMappingConfig): ValidationResult {
  const result: ValidationResult = {
    valid: true,
    errors: [],
    warnings: [],
  };

  const standardMapping = getStandardMapping();
  const standardFieldMap = new Map<string, FieldMappingItem>();

  // 构建标准映射查找表
  for (const field of standardMapping.fields) {
    standardFieldMap.set(field.homePageField, field);
    standardFieldMap.set(field.insuranceField, field);
  }

  // 检查每个自定义字段映射
  for (const customField of customMapping.fields) {
    const { homePageField, insuranceField, action } = customField;

    if (action === 'override') {
      // override 模式：必须存在于标准映射中
      const standardHomePage = standardFieldMap.get(homePageField);
      const standardInsurance = standardFieldMap.get(insuranceField);

      if (!standardHomePage) {
        result.errors.push(
          `覆盖模式错误: 病案首页字段 '${homePageField}' 不在标准映射中`
        );
      }

      if (!standardInsurance) {
        result.errors.push(
          `覆盖模式错误: 医保结算清单字段 '${insuranceField}' 不在标准映射中`
        );
      }

      // 检查覆盖后的数据类型是否合理
      if (customField.dataType) {
        const validDataTypes: FieldDataType[] = ['string', 'number', 'date', 'list', 'object'];
        if (!validDataTypes.includes(customField.dataType)) {
          result.errors.push(
            `字段 '${homePageField}' 的数据类型 '${customField.dataType}' 无效`
          );
        }
      }

      // 检查 comparability 是否合理
      if (customField.comparability) {
        const validComparabilities: FieldComparability[] = ['fully', 'partial', 'notComparable'];
        if (!validComparabilities.includes(customField.comparability)) {
          result.errors.push(
            `字段 '${homePageField}' 的可比性 '${customField.comparability}' 无效`
          );
        }
      }
    } else if (action === 'add') {
      // add 模式：不能与现有映射冲突
      if (standardFieldMap.has(homePageField)) {
        result.warnings.push(
          `新增字段 '${homePageField}' 已存在于标准映射中，将被忽略（使用 override 模式覆盖）`
        );
      }
      if (standardFieldMap.has(insuranceField)) {
        result.warnings.push(
          `新增字段 '${insuranceField}' 已存在于标准映射中，将被忽略（使用 override 模式覆盖）`
        );
      }
    }
  }

  // 检查对齐键是否被正确映射
  if (customMapping.metadata?.alignKeys) {
    for (const key of customMapping.metadata.alignKeys) {
      if (!standardFieldMap.has(key)) {
        result.warnings.push(
          `对齐键 '${key}' 不在标准映射中，将作为自定义对齐键`
        );
      }
    }
  }

  // 如果有错误，则验证失败
  if (result.errors.length > 0) {
    result.valid = false;
  }

  return result;
}

/**
 * 合并自定义映射与标准映射
 * @param customMapping - 自定义映射配置
 * @returns 合并后的完整映射配置
 */
export function mergeMappings(customMapping: CustomMappingConfig): FieldMappingConfig {
  const standardMapping = getStandardMapping();
  const mergedFields: FieldMappingItem[] = [...standardMapping.fields];

  // 构建标准映射查找表
  const standardFieldMap = new Map<string, number>();
  for (let i = 0; i < standardMapping.fields.length; i++) {
    const field = standardMapping.fields[i];
    standardFieldMap.set(field.homePageField, i);
    standardFieldMap.set(field.insuranceField, i);
  }

  // 应用自定义映射
  for (const customField of customMapping.fields) {
    const { homePageField, insuranceField, action } = customField;
    const existingIndex = standardFieldMap.get(homePageField);

    if (action === 'override' && existingIndex !== undefined) {
      // 覆盖模式：更新现有字段
      const existing = mergedFields[existingIndex];
      mergedFields[existingIndex] = {
        homePageField: existing.homePageField,
        insuranceField: insuranceField !== existing.insuranceField
          ? insuranceField
          : existing.insuranceField,
        comparability: customField.comparability ?? existing.comparability,
        dataType: customField.dataType ?? existing.dataType,
        description: customField.description ?? existing.description,
      };

      // 同时更新反向映射
      if (insuranceField !== existing.insuranceField) {
        const insuranceIndex = mergedFields.findIndex(
          (f) => f.insuranceField === existing.insuranceField
        );
        if (insuranceIndex !== -1 && insuranceIndex !== existingIndex) {
          mergedFields[insuranceIndex] = {
            ...mergedFields[insuranceIndex],
            insuranceField: insuranceField,
          };
        }
      }
    } else if (action === 'add') {
      // 新增模式：添加到字段列表末尾
      mergedFields.push({
        homePageField,
        insuranceField,
        comparability: customField.comparability ?? 'partial',
        dataType: customField.dataType ?? 'string',
        description: customField.description ?? '',
      });

      // 添加到查找表
      standardFieldMap.set(homePageField, mergedFields.length - 1);
      standardFieldMap.set(insuranceField, mergedFields.length - 1);
    }
  }

  // 构建合并后的配置
  const mergedConfig: FieldMappingConfig = {
    name: standardMapping.name + ' (含自定义映射)',
    version: customMapping.version || '1.0.0',
    fields: mergedFields,
    metadata: {
      ...standardMapping.metadata,
      ...customMapping.metadata,
      notes: customMapping.metadata?.notes
        ? `${standardMapping.metadata?.notes || ''} | ${customMapping.metadata.notes}`
        : standardMapping.metadata?.notes,
    },
  };

  return mergedConfig;
}

/**
 * 检查是否存在自定义映射
 * @param customMappingPath - 自定义映射文件路径
 * @returns 是否存在
 */
export function hasCustomMapping(customMappingPath?: string): boolean {
  return customMappingPath !== undefined && customMappingPath.length > 0;
}
