/**
 * 比对模块导出
 * 包含记录对齐引擎、差异检测引擎等
 */

export {
  Aligner,
  alignRecords,
  createAlignKey,
  extractAlignKey,
  type AlignerOptions,
  type AlignerStatistics,
} from './aligner.js';

export {
  compareNumericField,
  compareNumericFields,
  numericEqual,
  relativeNumericEqual,
  parseNumber,
  createDefaultOptions,
  type NumericCompareOptions,
  type NumericCompareResult,
} from './numeric-compare.js';

export {
  textEqual,
  normalizedEqual,
  compareTextField,
  compareTextFields,
  normalizeText,
  createDefaultTextOptions,
  createDiagnosisCompareOptions,
  createDischargeWayCompareOptions,
  compareDiagnosisCode,
  compareDischargeWay,
  getDifferenceType,
  type TextCompareOptions,
  type TextCompareResult,
  TextDifferenceType,
} from './text-compare.js';

export {
  compareLists,
  compareDiagnosisList,
  compareOperationList,
  compareListFields,
  getListDifferenceType,
  createDefaultListOptions,
  type ListCompareOptions,
  type ListCompareResult,
  type DiagnosisListOptions,
  type DiagnosisListCompareResult,
  type OperationListOptions,
  type OperationListCompareResult,
  ListDifferenceType,
} from './list-compare.js';

export {
  classifyDifference,
  getDifferenceSeverity,
  summarizeByField,
  summarizeByPatient,
  summarizeByType,
  getDifferenceReport,
  getDifferenceSummary,
  type FieldSummary,
  type PatientSummary,
  type TypeSummary,
  type DifferenceReport,
  DifferenceCategory,
} from './difference-classifier.js';

export {
  ComparisonEngine,
  runComparison,
  type ComparisonEngineOptions,
  type ComparisonEngineResult,
} from './comparison-engine.js';
