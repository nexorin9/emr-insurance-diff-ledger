/**
 * 报告生成模块导出
 * 病案首页 vs 医保结算清单 字段级差异台账
 */

export {
  generateHtmlReport,
  type HtmlReporterOptions,
} from './html-reporter.js';

export {
  exportDifferencesCsv,
  exportUnmatchedCsv,
  exportAllCsv,
  type CsvExporterOptions,
  type ExportResult,
} from './csv-exporter.js';

export {
  generateRemediation,
  generateRemediations,
  groupByPriority,
  groupByDepartment,
  getDifferenceTypeName,
  getDifferenceTypeHint,
  getFieldNameChinese,
  generateRemediationSummary,
  type RemediationTemplate,
  type RemediationSummary,
} from './remediation-advisor.js';

export {
  anonymizeHomePageRecords,
  anonymizeInsuranceRecords,
  anonymizeAlignedPairs,
  anonymizeDifferenceRecords,
  isAnonymized,
  type AnonymizeOptions,
} from './anonymize.js';

export {
  saveResultToHistory,
  loadHistoricalResults,
  deleteHistoricalResult,
  computeTrends,
  generateTrendReportHtml,
  exportTrendReport,
  type HistoricalResult,
  type TrendDataPoint,
  type FieldTrend,
  type TrendAnalysisResult,
} from './trend-analyzer.js';
