/**
 * 字段映射模块统一入口
 * 病案首页 vs 医保结算清单 字段级差异台账
 */

// 标准映射相关
export {
  getStandardMapping,
  getComparableFields,
  getFullyComparableFields,
  getPartiallyComparableFields,
  getInsuranceFieldName,
  getHomePageFieldName,
  getFieldComparability,
  getAlignKeyFields,
  getNumericFields,
  getListFields,
  getTextFields,
  getObjectFields,
  clearMappingCache,
} from './standard-mapping.js';

// 自定义映射相关
export {
  loadCustomMapping,
  validateMapping,
  mergeMappings,
  hasCustomMapping,
  type CustomMappingConfig,
  type CustomFieldMapping,
  type ValidationResult,
} from './custom-mapping.js';
