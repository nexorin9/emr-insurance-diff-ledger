/**
 * HTML 差异台账报告生成器
 * 病案首页 vs 医保结算清单 字段级差异台账
 */

import {
  DifferenceRecord,
  DifferenceType,
  AlignedPair,
} from '../types/index.js';

import {
  ComparisonEngineResult,
} from '../comparison/index.js';

import {
  DifferenceReport,
  FieldSummary,
  PatientSummary,
} from '../comparison/difference-classifier.js';

import {
  generateRemediation,
  type RemediationTemplate,
} from './remediation-advisor.js';

import { getStandardMapping } from '../field-mapper/standard-mapping.js';

// ============ 报告生成选项 ============

export interface HtmlReporterOptions {
  /** 报告标题 */
  title?: string;
  /** 生成时间 */
  generatedAt?: string;
  /** 是否包含 ECharts 图表 */
  includeCharts?: boolean;
  /** 差异阈值（低于此不显示） */
  minSeverity?: 'severe' | 'moderate' | 'minor' | 'all';
  /** 是否已脱敏 */
  anonymized?: boolean;
}

// ============ 字段中文名映射 ============

const FIELD_NAME_MAP: Record<string, string> = {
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

// ============ 差异类型中文名映射 ============

const DIFF_TYPE_NAME_MAP: Record<string, string> = {
  numeric_exact: '数值一致',
  numeric_tolerance: '在容差范围内',
  numeric_out_of_tolerance: '超出容差',
  text_exact: '文本一致',
  text_normalized: '标准化后一致',
  text_mismatch: '文本不一致',
  list_exact: '列表一致',
  list_count_diff: '数量不一致',
  list_partial_overlap: '部分重叠',
  list_no_overlap: '完全不匹配',
  missing_in_home: '首页缺失',
  missing_in_insurance: '结算清单缺失',
  type_mismatch: '类型不匹配',
};

// ============ 严重程度颜色映射 ============

const SEVERITY_COLOR_MAP: Record<string, string> = {
  severe: '#dc2626',
  moderate: '#f59e0b',
  minor: '#22c55e',
};

// ============ 差异类型颜色映射 ============

const DIFF_TYPE_COLOR_MAP: Record<string, string> = {
  numeric_out_of_tolerance: '#dc2626',
  text_mismatch: '#dc2626',
  list_no_overlap: '#dc2626',
  type_mismatch: '#dc2626',
  missing_in_home: '#f59e0b',
  missing_in_insurance: '#f59e0b',
  list_count_diff: '#f59e0b',
  list_partial_overlap: '#f59e0b',
  text_normalized: '#22c55e',
  numeric_tolerance: '#22c55e',
  numeric_exact: '#22c55e',
  text_exact: '#22c55e',
  list_exact: '#22c55e',
};

/**
 * 获取字段的中文名称
 */
function getFieldChineseName(fieldName: string): string {
  return FIELD_NAME_MAP[fieldName] || fieldName;
}

/**
 * 获取差异类型的中文名称
 */
function getDiffTypeChineseName(diffType: string): string {
  return DIFF_TYPE_NAME_MAP[diffType] || diffType;
}

/**
 * 获取严重程度标签
 */
function getSeverityLabel(differenceType: DifferenceType): 'severe' | 'moderate' | 'minor' {
  if (
    differenceType === DifferenceType.TYPE_MISMATCH ||
    differenceType === DifferenceType.NUMERIC_OUT_OF_TOLERANCE ||
    differenceType === DifferenceType.TEXT_MISMATCH ||
    differenceType === DifferenceType.LIST_NO_OVERLAP
  ) {
    return 'severe';
  }

  if (
    differenceType === DifferenceType.MISSING_IN_HOME ||
    differenceType === DifferenceType.MISSING_IN_INSURANCE ||
    differenceType === DifferenceType.LIST_COUNT_DIFF ||
    differenceType === DifferenceType.LIST_PARTIAL_OVERLAP
  ) {
    return 'moderate';
  }

  return 'minor';
}

/**
 * 格式化值用于显示
 */
function formatValue(value: unknown): string {
  if (value === null || value === undefined) {
    return '<空>';
  }

  if (Array.isArray(value)) {
    if (value.length === 0) {
      return '<空列表>';
    }
    // 诊断列表或手术列表
    if (typeof value[0] === 'object' && value[0] !== null) {
      const firstItem = value[0] as { code?: string; name?: string };
      if ('code' in firstItem) {
        return value.map((v) => {
          const item = v as { code?: string; name?: string };
          return item.code ? `${item.code} ${item.name || ''}` : (item.name || '');
        }).join(', ');
      }
    }
    return value.join(', ');
  }

  if (typeof value === 'object') {
    const obj = value as { code?: string; name?: string };
    if ('code' in obj) {
      return `${obj.code || ''} ${obj.name || ''}`.trim();
    }
    return JSON.stringify(value);
  }

  return String(value);
}

/**
 * 生成 HTML 报告
 * @param comparisonResult - 比对结果
 * @param options - 报告选项
 * @returns HTML 字符串
 */
export function generateHtmlReport(
  comparisonResult: ComparisonEngineResult,
  options: HtmlReporterOptions = {}
): string {
  const {
    title = '病案首页 vs 医保结算清单 差异台账',
    generatedAt = new Date().toLocaleString('zh-CN'),
    includeCharts = true,
    anonymized = false,
  } = options;

  const { alignment, summary, report, allDifferences } = comparisonResult;

  // 统计数据
  const totalRecords = alignment.matchedPairs.length;
  const matchedRecords = alignment.matchedPairs.filter(p => p.differences.length === 0).length;
  const recordsWithDiff = summary.recordsWithDifferences;
  const totalDifferences = allDifferences.length;
  const unmatchedHome = alignment.unmatchedHomePage.length;
  const unmatchedInsurance = alignment.unmatchedInsurance.length;

  // 生成 HTML
  const html = `<!DOCTYPE html>
<html lang="zh-CN">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>${title}</title>
  <script src="https://cdn.jsdelivr.net/npm/echarts@5.4.3/dist/echarts.min.js"></script>
  <style>
    * {
      margin: 0;
      padding: 0;
      box-sizing: border-box;
    }

    body {
      font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif;
      background: #f5f5f5;
      color: #333;
      line-height: 1.6;
    }

    .container {
      max-width: 1400px;
      margin: 0 auto;
      padding: 20px;
    }

    /* 头部 */
    .header {
      background: linear-gradient(135deg, #1e3a5f 0%, #2d5a87 100%);
      color: white;
      padding: 30px;
      border-radius: 12px;
      margin-bottom: 24px;
      box-shadow: 0 4px 12px rgba(0, 0, 0, 0.15);
    }

    .header h1 {
      font-size: 28px;
      margin-bottom: 8px;
    }

    .header .subtitle {
      font-size: 14px;
      opacity: 0.9;
    }

    /* 摘要卡片区域 */
    .summary-section {
      margin-bottom: 24px;
    }

    .summary-header {
      display: flex;
      justify-content: space-between;
      align-items: center;
      margin-bottom: 16px;
    }

    .summary-header h3 {
      font-size: 16px;
      color: #333;
    }

    .summary-actions {
      display: flex;
      gap: 8px;
    }

    .btn-action {
      padding: 8px 16px;
      border: none;
      border-radius: 6px;
      font-size: 13px;
      cursor: pointer;
      transition: all 0.2s;
      display: flex;
      align-items: center;
      gap: 6px;
    }

    .btn-export {
      background: #059669;
      color: white;
    }

    .btn-export:hover {
      background: #047857;
    }

    .btn-refresh {
      background: #2d5a87;
      color: white;
    }

    .btn-refresh:hover {
      background: #1e3a5f;
    }

    /* 摘要卡片 */
    .summary-cards {
      display: grid;
      grid-template-columns: repeat(4, 1fr);
      gap: 16px;
      margin-bottom: 24px;
    }

    .summary-card {
      background: white;
      border-radius: 12px;
      padding: 20px;
      box-shadow: 0 2px 8px rgba(0, 0, 0, 0.08);
      transition: transform 0.2s, box-shadow 0.2s;
    }

    .summary-card:hover {
      transform: translateY(-2px);
      box-shadow: 0 4px 16px rgba(0, 0, 0, 0.12);
    }

    .summary-card .label {
      font-size: 13px;
      color: #666;
      margin-bottom: 8px;
    }

    .summary-card .value {
      font-size: 32px;
      font-weight: 700;
      color: #1e3a5f;
    }

    .summary-card .value.danger {
      color: #dc2626;
    }

    .summary-card .value.warning {
      color: #f59e0b;
    }

    .summary-card .value.success {
      color: #22c55e;
    }

    /* 图表区域 */
    .charts-section {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(400px, 1fr));
      gap: 16px;
      margin-bottom: 24px;
    }

    .chart-card {
      background: white;
      border-radius: 12px;
      padding: 20px;
      box-shadow: 0 2px 8px rgba(0, 0, 0, 0.08);
    }

    .chart-card h3 {
      font-size: 16px;
      color: #333;
      margin-bottom: 16px;
      padding-bottom: 12px;
      border-bottom: 2px solid #f0f0f0;
    }

    .chart {
      width: 100%;
      height: 300px;
    }

    /* 严重程度卡片 */
    .severity-cards {
      display: grid;
      grid-template-columns: repeat(3, 1fr);
      gap: 16px;
      margin-bottom: 24px;
    }

    .severity-card {
      background: white;
      border-radius: 12px;
      padding: 20px;
      text-align: center;
      box-shadow: 0 2px 8px rgba(0, 0, 0, 0.08);
      border-left: 4px solid;
    }

    .severity-card.severe {
      border-left-color: #dc2626;
    }

    .severity-card.moderate {
      border-left-color: #f59e0b;
    }

    .severity-card.minor {
      border-left-color: #22c55e;
    }

    .severity-card .count {
      font-size: 36px;
      font-weight: 700;
    }

    .severity-card.severe .count {
      color: #dc2626;
    }

    .severity-card.moderate .count {
      color: #f59e0b;
    }

    .severity-card.minor .count {
      color: #22c55e;
    }

    .severity-card .label {
      font-size: 14px;
      color: #666;
      margin-top: 4px;
    }

    /* 筛选器 */
    .filters {
      background: white;
      border-radius: 12px;
      padding: 20px;
      margin-bottom: 16px;
      box-shadow: 0 2px 8px rgba(0, 0, 0, 0.08);
    }

    .filters h3 {
      font-size: 16px;
      color: #333;
      margin-bottom: 16px;
    }

    .filter-row {
      display: flex;
      flex-wrap: wrap;
      gap: 12px;
      align-items: center;
    }

    .filter-group {
      display: flex;
      align-items: center;
      gap: 8px;
    }

    .filter-group label {
      font-size: 13px;
      color: #666;
    }

    .filter-group select,
    .filter-group input {
      padding: 8px 12px;
      border: 1px solid #ddd;
      border-radius: 6px;
      font-size: 13px;
      outline: none;
      transition: border-color 0.2s;
    }

    .filter-group select:focus,
    .filter-group input:focus {
      border-color: #2d5a87;
    }

    .filter-group input {
      width: 180px;
    }

    .btn {
      padding: 8px 16px;
      border: none;
      border-radius: 6px;
      font-size: 13px;
      cursor: pointer;
      transition: background-color 0.2s;
    }

    .btn-primary {
      background: #2d5a87;
      color: white;
    }

    .btn-primary:hover {
      background: #1e3a5f;
    }

    .btn-secondary {
      background: #e5e7eb;
      color: #333;
    }

    .btn-secondary:hover {
      background: #d1d5db;
    }

    /* 表格 */
    .table-section {
      background: white;
      border-radius: 12px;
      box-shadow: 0 2px 8px rgba(0, 0, 0, 0.08);
      overflow: hidden;
      margin-bottom: 24px;
    }

    .table-header {
      padding: 20px;
      border-bottom: 1px solid #f0f0f0;
      display: flex;
      justify-content: space-between;
      align-items: center;
    }

    .table-header h3 {
      font-size: 16px;
      color: #333;
    }

    .table-count {
      font-size: 13px;
      color: #666;
    }

    .table-container {
      overflow-x: auto;
    }

    table {
      width: 100%;
      border-collapse: collapse;
      font-size: 13px;
    }

    thead {
      background: #f8fafc;
    }

    th {
      padding: 12px 16px;
      text-align: left;
      font-weight: 600;
      color: #333;
      border-bottom: 2px solid #e5e7eb;
      white-space: nowrap;
    }

    td {
      padding: 12px 16px;
      border-bottom: 1px solid #f0f0f0;
      vertical-align: top;
    }

    tr:hover {
      background: #f8fafc;
    }

    .severity-badge {
      display: inline-block;
      padding: 2px 8px;
      border-radius: 4px;
      font-size: 11px;
      font-weight: 600;
      text-transform: uppercase;
    }

    .severity-badge.severe {
      background: #fee2e2;
      color: #dc2626;
    }

    .severity-badge.moderate {
      background: #fef3c7;
      color: #f59e0b;
    }

    .severity-badge.minor {
      background: #dcfce7;
      color: #22c55e;
    }

    .diff-type-badge {
      display: inline-block;
      padding: 2px 8px;
      border-radius: 4px;
      font-size: 11px;
      background: #f0f0f0;
      color: #333;
    }

    .value-cell {
      max-width: 200px;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }

    .value-cell.expanded {
      max-width: none;
      white-space: normal;
      word-break: break-all;
    }

    .desc-cell {
      max-width: 300px;
    }

    /* 整改建议样式 */
    .remediation-cell {
      max-width: 280px;
    }

    .remediation-summary {
      font-size: 12px;
      color: #333;
      cursor: pointer;
      padding: 6px 10px;
      background: #f0f9ff;
      border-radius: 4px;
      border-left: 3px solid;
      transition: background-color 0.2s;
    }

    .remediation-summary:hover {
      background: #e0f2fe;
    }

    .remediation-summary.high {
      border-left-color: #dc2626;
    }

    .remediation-summary.medium {
      border-left-color: #f59e0b;
    }

    .remediation-summary.low {
      border-left-color: #22c55e;
    }

    .remediation-details {
      margin-top: 8px;
      padding: 12px;
      background: #fffbeb;
      border: 1px solid #fcd34d;
      border-radius: 6px;
      font-size: 12px;
    }

    .remediation-details h5 {
      font-size: 13px;
      color: #92400e;
      margin-bottom: 8px;
      display: flex;
      align-items: center;
      gap: 6px;
    }

    .remediation-details h5 .priority-badge {
      font-size: 10px;
      padding: 1px 6px;
      border-radius: 3px;
      color: white;
    }

    .remediation-details h5 .priority-badge.high {
      background: #dc2626;
    }

    .remediation-details h5 .priority-badge.medium {
      background: #f59e0b;
    }

    .remediation-details h5 .priority-badge.low {
      background: #22c55e;
    }

    .remediation-details .content {
      color: #451a03;
      margin-bottom: 10px;
      line-height: 1.5;
    }

    .remediation-details .departments {
      font-size: 11px;
      color: #78716c;
      margin-bottom: 8px;
    }

    .remediation-details .check-points {
      margin: 0;
      padding-left: 18px;
      color: #57534e;
    }

    .remediation-details .check-points li {
      margin-bottom: 4px;
    }

    .priority-badge-inline {
      display: inline-block;
      font-size: 10px;
      padding: 1px 6px;
      border-radius: 3px;
      color: white;
      margin-left: 6px;
    }

    .priority-badge-inline.high {
      background: #dc2626;
    }

    .priority-badge-inline.medium {
      background: #f59e0b;
    }

    .priority-badge-inline.low {
      background: #22c55e;
    }

    .no-data {
      text-align: center;
      padding: 60px 20px;
      color: #666;
    }

    .no-data-icon {
      font-size: 48px;
      margin-bottom: 16px;
      opacity: 0.5;
    }

    /* 未匹配记录 */
    .unmatched-section {
      background: white;
      border-radius: 12px;
      padding: 20px;
      margin-bottom: 24px;
      box-shadow: 0 2px 8px rgba(0, 0, 0, 0.08);
    }

    .unmatched-section h3 {
      font-size: 16px;
      color: #333;
      margin-bottom: 16px;
      display: flex;
      align-items: center;
      gap: 8px;
    }

    .unmatched-section h3 .badge {
      background: #f59e0b;
      color: white;
      padding: 2px 8px;
      border-radius: 4px;
      font-size: 12px;
    }

    .unmatched-grid {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(400px, 1fr));
      gap: 16px;
    }

    .unmatched-card {
      background: #fffbeb;
      border: 1px solid #fcd34d;
      border-radius: 8px;
      padding: 16px;
    }

    .unmatched-card h4 {
      font-size: 14px;
      color: #92400e;
      margin-bottom: 12px;
    }

    .unmatched-list {
      list-style: none;
      font-size: 13px;
    }

    .unmatched-list li {
      padding: 6px 0;
      border-bottom: 1px dashed #fcd34d;
    }

    .unmatched-list li:last-child {
      border-bottom: none;
    }

    /* 未匹配记录表格样式 */
    .unmatched-table {
      width: 100%;
      border-collapse: collapse;
      font-size: 12px;
      margin-top: 8px;
    }

    .unmatched-table thead {
      background: #fef3c7;
    }

    .unmatched-table th {
      padding: 8px 10px;
      text-align: left;
      font-weight: 600;
      color: #92400e;
      border-bottom: 2px solid #fcd34d;
      white-space: nowrap;
    }

    .unmatched-table td {
      padding: 8px 10px;
      border-bottom: 1px solid #fef3c7;
      vertical-align: middle;
    }

    .unmatched-table tbody tr:hover {
      background: #fffbeb;
    }

    .unmatched-table .table-container {
      overflow-x: auto;
      max-height: 400px;
      overflow-y: auto;
    }

    /* 页脚 */
    .footer {
      text-align: center;
      padding: 20px;
      color: #666;
      font-size: 12px;
    }

    /* 打印样式 */
    @media print {
      @page {
        size: A4 landscape;
        margin: 15mm 10mm 15mm 10mm;
      }

      * {
        -webkit-print-color-adjust: exact !important;
        print-color-adjust: exact !important;
        color-adjust: exact !important;
      }

      body {
        background: white;
        font-size: 11px;
        line-height: 1.4;
      }

      .container {
        max-width: 100%;
        padding: 0;
      }

      /* 隐藏不需要打印的元素 */
      .filters,
      .summary-actions,
      .btn-action,
      .btn {
        display: none !important;
      }

      /* 头部打印优化 */
      .header {
        background: #1e3a5f !important;
        -webkit-print-color-adjust: exact !important;
        print-color-adjust: exact !important;
        padding: 15px 20px !important;
        margin-bottom: 16px !important;
        border-radius: 0 !important;
        break-after: avoid;
      }

      .header h1 {
        font-size: 20px !important;
        margin-bottom: 4px !important;
      }

      .header .subtitle {
        font-size: 10px !important;
      }

      /* 摘要卡片打印优化 */
      .summary-section {
        margin-bottom: 12px !important;
      }

      .summary-header {
        margin-bottom: 8px !important;
      }

      .summary-header h3 {
        font-size: 14px !important;
      }

      .summary-cards {
        grid-template-columns: repeat(4, 1fr) !important;
        gap: 8px !important;
        margin-bottom: 12px !important;
      }

      .summary-card {
        padding: 12px !important;
        border-radius: 6px !important;
      }

      .summary-card .label {
        font-size: 10px !important;
        margin-bottom: 4px !important;
      }

      .summary-card .value {
        font-size: 22px !important;
      }

      /* 严重程度卡片打印优化 */
      .severity-cards {
        grid-template-columns: repeat(3, 1fr) !important;
        gap: 8px !important;
        margin-bottom: 12px !important;
      }

      .severity-card {
        padding: 10px !important;
        border-radius: 6px !important;
      }

      .severity-card .count {
        font-size: 24px !important;
      }

      .severity-card .label {
        font-size: 11px !important;
      }

      /* 图表打印优化 - 简化显示 */
      .charts-section {
        display: block !important;
        margin-bottom: 12px !important;
      }

      .chart-card {
        box-shadow: none !important;
        border: 1px solid #e5e7eb !important;
        margin-bottom: 8px !important;
        break-inside: avoid;
        page-break-inside: avoid;
        -webkit-print-color-adjust: exact !important;
        print-color-adjust: exact !important;
      }

      .chart-card h3 {
        font-size: 12px !important;
        padding: 8px 12px !important;
        margin-bottom: 8px !important;
      }

      .chart {
        height: 180px !important;
        page-break-inside: avoid;
      }

      /* 字段映射打印优化 */
      .mapping-section {
        box-shadow: none !important;
        border: 1px solid #e5e7eb !important;
        margin-bottom: 12px !important;
        break-inside: avoid;
        page-break-inside: avoid;
      }

      .mapping-header {
        padding: 10px 12px !important;
      }

      .mapping-header h3 {
        font-size: 12px !important;
      }

      .mapping-legend {
        font-size: 9px !important;
      }

      .mapping-table {
        font-size: 10px !important;
      }

      .mapping-table th,
      .mapping-table td {
        padding: 6px 8px !important;
      }

      /* 未匹配记录打印优化 */
      .unmatched-section {
        box-shadow: none !important;
        border: 1px solid #fcd34d !important;
        background: #fffbeb !important;
        padding: 12px !important;
        margin-bottom: 12px !important;
        -webkit-print-color-adjust: exact !important;
        print-color-adjust: exact !important;
        break-inside: avoid;
        page-break-inside: avoid;
      }

      .unmatched-section h3 {
        font-size: 12px !important;
        margin-bottom: 8px !important;
      }

      .unmatched-grid {
        grid-template-columns: repeat(2, 1fr) !important;
        gap: 8px !important;
      }

      .unmatched-card {
        padding: 8px !important;
        font-size: 9px !important;
      }

      .unmatched-card h4 {
        font-size: 10px !important;
        margin-bottom: 6px !important;
      }

      .unmatched-table {
        font-size: 9px !important;
      }

      .unmatched-table th,
      .unmatched-table td {
        padding: 4px 6px !important;
      }

      /* 表格打印优化 - 核心 */
      .table-section {
        box-shadow: none !important;
        border: 1px solid #e5e7eb !important;
        margin-bottom: 12px !important;
        break-inside: avoid;
        page-break-inside: avoid;
      }

      .table-header {
        padding: 10px 12px !important;
        background: #f8fafc !important;
        -webkit-print-color-adjust: exact !important;
        print-color-adjust: exact !important;
      }

      .table-header h3 {
        font-size: 12px !important;
      }

      .table-container {
        overflow-x: visible !important;
        max-height: none !important;
      }

      table {
        width: 100%;
        border-collapse: collapse;
        font-size: 9px;
        page-break-inside: auto;
      }

      thead {
        display: table-header-group;
        background: #f8fafc !important;
        -webkit-print-color-adjust: exact !important;
        print-color-adjust: exact !important;
      }

      thead th {
        background: #f8fafc !important;
        -webkit-print-color-adjust: exact !important;
        print-color-adjust: exact !important;
        border-bottom: 2px solid #e5e7eb !important;
        padding: 8px 10px !important;
        font-weight: 600 !important;
        color: #333 !important;
      }

      tbody tr {
        page-break-inside: avoid;
        page-break-after: auto;
        break-inside: avoid;
      }

      tbody tr:hover {
        background: transparent !important;
      }

      td {
        padding: 6px 8px !important;
        border-bottom: 1px solid #f0f0f0 !important;
        vertical-align: top !important;
      }

      /* 严重程度徽章打印优化 */
      .severity-badge {
        font-size: 9px !important;
        padding: 1px 4px !important;
      }

      .severity-badge.severe {
        background: #fee2e2 !important;
        color: #dc2626 !important;
      }

      .severity-badge.moderate {
        background: #fef3c7 !important;
        color: #f59e0b !important;
      }

      .severity-badge.minor {
        background: #dcfce7 !important;
        color: #22c55e !important;
      }

      /* 差异类型徽章打印优化 */
      .diff-type-badge {
        font-size: 9px !important;
        padding: 1px 4px !important;
      }

      /* 值单元格打印优化 */
      .value-cell {
        max-width: 120px !important;
        white-space: nowrap !important;
        overflow: hidden !important;
        text-overflow: ellipsis !important;
      }

      .value-cell.expanded {
        max-width: none !important;
        white-space: normal !important;
        word-break: break-all !important;
      }

      .desc-cell {
        max-width: 180px !important;
        font-size: 8px !important;
      }

      /* 整改建议打印优化 */
      .remediation-cell {
        max-width: 150px !important;
        font-size: 8px !important;
      }

      .remediation-summary {
        font-size: 8px !important;
        padding: 3px 6px !important;
        background: #f0f9ff !important;
      }

      .remediation-details {
        font-size: 8px !important;
        padding: 6px !important;
      }

      .remediation-details h5 {
        font-size: 9px !important;
      }

      .remediation-details .content {
        font-size: 8px !important;
        margin-bottom: 4px !important;
      }

      .remediation-details .departments {
        font-size: 8px !important;
      }

      .remediation-details .check-points {
        font-size: 8px !important;
        margin: 0 !important;
        padding-left: 14px !important;
      }

      /* 打印页眉页脚 */
      .print-header {
        display: block !important;
        position: fixed;
        top: 0;
        left: 0;
        right: 0;
        padding: 8px 15mm;
        background: #f8fafc;
        border-bottom: 1px solid #e5e7eb;
        font-size: 10px;
        color: #666;
        text-align: center;
      }

      .print-footer {
        display: block !important;
        position: fixed;
        bottom: 0;
        left: 0;
        right: 0;
        padding: 8px 15mm;
        background: #f8fafc;
        border-top: 1px solid #e5e7eb;
        font-size: 10px;
        color: #666;
        text-align: center;
      }

      .print-header:after {
        content: "病案首页 vs 医保结算清单 差异台账";
      }

      .print-footer:before {
        content: "Generated: ${generatedAt} | Page ";
      }

      .print-footer:after {
        content: " of ";
      }

      /* 页脚 */
      .footer {
        display: none !important;
      }

      /* 确保内容不被页眉页脚遮挡 */
      .container {
        padding-top: 30px;
        padding-bottom: 40px;
      }
    }

    /* 打印页眉页脚（默认隐藏） */
    .print-header,
    .print-footer {
      display: none;
    }

    /* 响应式 */
    @media (max-width: 768px) {
      .charts-section {
        grid-template-columns: 1fr;
      }

      .severity-cards {
        grid-template-columns: 1fr;
      }

      .unmatched-grid {
        grid-template-columns: 1fr;
      }

      th, td {
        padding: 8px 12px;
      }
    }

    /* 字段映射可视化 */
    .mapping-section {
      background: white;
      border-radius: 12px;
      box-shadow: 0 2px 8px rgba(0, 0, 0, 0.08);
      margin-bottom: 24px;
      overflow: hidden;
    }

    .mapping-header {
      padding: 20px;
      border-bottom: 1px solid #f0f0f0;
      display: flex;
      justify-content: space-between;
      align-items: center;
    }

    .mapping-header h3 {
      font-size: 16px;
      color: #333;
      display: flex;
      align-items: center;
      gap: 8px;
    }

    .mapping-legend {
      display: flex;
      gap: 16px;
      font-size: 12px;
    }

    .legend-item {
      display: flex;
      align-items: center;
      gap: 6px;
    }

    .legend-color {
      width: 12px;
      height: 12px;
      border-radius: 3px;
    }

    .legend-color.fully {
      background: #22c55e;
    }

    .legend-color.partial {
      background: #f59e0b;
    }

    .legend-color.not-comparable {
      background: #9ca3af;
    }

    .mapping-table-container {
      overflow-x: auto;
    }

    .mapping-table {
      width: 100%;
      border-collapse: collapse;
      font-size: 13px;
    }

    .mapping-table th {
      padding: 12px 16px;
      text-align: left;
      font-weight: 600;
      color: #333;
      border-bottom: 2px solid #e5e7eb;
      white-space: nowrap;
      background: #f8fafc;
    }

    .mapping-table td {
      padding: 12px 16px;
      border-bottom: 1px solid #f0f0f0;
      vertical-align: middle;
    }

    .mapping-table tr {
      cursor: pointer;
      transition: background-color 0.2s;
    }

    .mapping-table tr:hover {
      background: #f0f9ff;
    }

    .mapping-table tr.highlighted {
      background: #e0f2fe;
    }

    .mapping-table tr.has-differences {
      background: #fef9c3;
    }

    .mapping-table tr.has-differences:hover {
      background: #fef08a;
    }

    .mapping-table tr.has-differences.highlighted {
      background: #fde047;
    }

    .comparability-badge {
      display: inline-flex;
      align-items: center;
      gap: 6px;
      padding: 4px 10px;
      border-radius: 6px;
      font-size: 12px;
      font-weight: 500;
    }

    .comparability-badge.fully {
      background: #dcfce7;
      color: #166534;
    }

    .comparability-badge.partial {
      background: #fef3c7;
      color: #92400e;
    }

    .comparability-badge.notComparable {
      background: #f3f4f6;
      color: #4b5563;
    }

    .diff-count-badge {
      display: inline-block;
      padding: 2px 8px;
      border-radius: 10px;
      font-size: 11px;
      font-weight: 600;
      min-width: 24px;
      text-align: center;
    }

    .diff-count-badge.none {
      background: #dcfce7;
      color: #166534;
    }

    .diff-count-badge.low {
      background: #fef3c7;
      color: #92400e;
    }

    .diff-count-badge.medium {
      background: #fed7aa;
      color: #c2410c;
    }

    .diff-count-badge.high {
      background: #fee2e2;
      color: #dc2626;
    }

    .data-type-badge {
      display: inline-block;
      padding: 2px 8px;
      border-radius: 4px;
      font-size: 11px;
      background: #e5e7eb;
      color: #374151;
    }

    .field-description {
      font-size: 12px;
      color: #666;
      max-width: 250px;
    }

    .mapping-arrow {
      color: #9ca3af;
      font-size: 16px;
    }
  </style>
</head>
<body>
  <!-- 打印页眉页脚 -->
  <div class="print-header"></div>
  <div class="print-footer"><span class="page-number"></span></div>

  <div class="container">
    <!-- 头部 -->
    <div class="header">
      <h1>${title}</h1>
      <div class="subtitle">
        生成时间：${generatedAt}
        ${anonymized ? '<span style="background:#dc2626;color:white;padding:2px 8px;border-radius:4px;font-size:12px;margin-left:12px;">已脱敏</span>' : ''}
      </div>
    </div>

    <!-- 摘要信息卡 -->
    <div class="summary-section">
      <div class="summary-header">
        <h3>数据概览</h3>
        <div class="summary-actions">
          <button class="btn-action btn-export" onclick="exportCsv()">
            <span>📥</span> 导出 CSV
          </button>
          <button class="btn-action btn-refresh" onclick="window.location.reload()">
            <span>🔄</span> 重新比对
          </button>
        </div>
      </div>
      <div class="summary-cards">
        <div class="summary-card">
          <div class="label">配对记录总数</div>
          <div class="value">${totalRecords}</div>
        </div>
        <div class="summary-card">
          <div class="label">完全匹配记录</div>
          <div class="value success">${matchedRecords}</div>
        </div>
        <div class="summary-card">
          <div class="label">有差异记录</div>
          <div class="value ${recordsWithDiff > 0 ? 'danger' : ''}">${recordsWithDiff}</div>
        </div>
        <div class="summary-card">
          <div class="label">未匹配记录</div>
          <div class="value ${(unmatchedHome + unmatchedInsurance) > 0 ? 'warning' : ''}">${unmatchedHome + unmatchedInsurance}</div>
        </div>
      </div>
    </div>

    <!-- 严重程度卡片 -->
    <div class="severity-cards">
      <div class="severity-card severe">
        <div class="count">${report.severityAssessment.severe}</div>
        <div class="label">严重差异</div>
      </div>
      <div class="severity-card moderate">
        <div class="count">${report.severityAssessment.moderate}</div>
        <div class="label">中等差异</div>
      </div>
      <div class="severity-card minor">
        <div class="count">${report.severityAssessment.minor}</div>
        <div class="label">轻微差异</div>
      </div>
    </div>

    ${includeCharts ? generateChartsSection(report) : ''}

    <!-- 未匹配记录 -->
    ${generateUnmatchedSection(alignment)}

    <!-- 字段映射可视化 -->
    ${generateFieldMappingSection(report, allDifferences)}

    <!-- 筛选器 -->
    <div class="filters">
      <h3>筛选差异记录</h3>
      <div class="filter-row">
        <div class="filter-group">
          <label>患者ID:</label>
          <input type="text" id="filter-patient" placeholder="输入患者ID搜索">
        </div>
        <div class="filter-group">
          <label>字段:</label>
          <select id="filter-field">
            <option value="">全部字段</option>
            ${generateFieldOptions(report.byField)}
          </select>
        </div>
        <div class="filter-group">
          <label>严重程度:</label>
          <select id="filter-severity">
            <option value="">全部</option>
            <option value="severe">严重</option>
            <option value="moderate">中等</option>
            <option value="minor">轻微</option>
          </select>
        </div>
        <div class="filter-group">
          <label>差异类型:</label>
          <select id="filter-type">
            <option value="">全部类型</option>
            ${generateDiffTypeOptions(report.byType)}
          </select>
        </div>
        <div class="filter-group">
          <label>患者差异数:</label>
          <select id="filter-diff-count">
            <option value="">全部</option>
            <option value="1">≥1条差异</option>
            <option value="2">≥2条差异</option>
            <option value="3">≥3条差异</option>
            <option value="5">≥5条差异</option>
          </select>
        </div>
        <button class="btn btn-primary" onclick="applyFilters()">应用筛选</button>
        <button class="btn btn-secondary" onclick="resetFilters()">重置</button>
      </div>
    </div>

    <!-- 差异明细表 -->
    <div class="table-section">
      <div class="table-header">
        <h3>差异明细记录</h3>
        <span class="table-count">筛选结果：<span id="visible-count">${allDifferences.length} 条差异</span></span>
      </div>
      <div class="table-container">
        ${allDifferences.length > 0 ? generateDifferencesTable(allDifferences) : generateNoDataMessage()}
      </div>
    </div>

    <!-- 页脚 -->
    <div class="footer">
      病案首页 vs 医保结算清单 差异台账 | 数据仅供参考，请以实际为准
    </div>
  </div>

  <script>
    // 筛选功能
    function applyFilters() {
      const patientFilter = document.getElementById('filter-patient').value.toLowerCase();
      const fieldFilter = document.getElementById('filter-field').value;
      const severityFilter = document.getElementById('filter-severity').value;
      const typeFilter = document.getElementById('filter-type').value;
      const diffCountFilter = parseInt(document.getElementById('filter-diff-count').value) || 0;

      const rows = document.querySelectorAll('tbody tr');

      // 先按患者ID统计差异条数
      const patientDiffCounts = {};
      rows.forEach(row => {
        const patientId = row.dataset.patient || '';
        if (!patientDiffCounts[patientId]) {
          patientDiffCounts[patientId] = 0;
        }
        patientDiffCounts[patientId]++;
      });

      // 再应用筛选条件
      let visibleCount = 0;
      const visiblePatients = new Set();

      rows.forEach(row => {
        const patientId = row.dataset.patient || '';
        const field = row.dataset.field || '';
        const severity = row.dataset.severity || '';
        const type = row.dataset.type || '';

        const matchPatient = !patientFilter || patientId.includes(patientFilter);
        const matchField = !fieldFilter || field === fieldFilter;
        const matchSeverity = !severityFilter || severity === severityFilter;
        const matchType = !typeFilter || type === typeFilter;
        const matchDiffCount = diffCountFilter === 0 || (patientDiffCounts[patientId] >= diffCountFilter);

        if (matchPatient && matchField && matchSeverity && matchType && matchDiffCount) {
          row.style.display = '';
          visibleCount++;
          visiblePatients.add(patientId);
        } else {
          row.style.display = 'none';
        }
      });

      document.getElementById('visible-count').textContent = visibleCount + ' 条 (来自 ' + visiblePatients.size + ' 位患者)';
    }

    function resetFilters() {
      document.getElementById('filter-patient').value = '';
      document.getElementById('filter-field').value = '';
      document.getElementById('filter-severity').value = '';
      document.getElementById('filter-type').value = '';
      document.getElementById('filter-diff-count').value = '';
      applyFilters();
    }

    // 值展开/收起
    function toggleValue(cell) {
      cell.classList.toggle('expanded');
    }

    // 导出 CSV 功能
    function exportCsv() {
      const rows = document.querySelectorAll('tbody tr');
      let csvContent = '\uFEFF'; // UTF-8 BOM
      csvContent += '序号,对齐键,字段,严重程度,差异类型,首页值,结算清单值,差异描述\n';

      rows.forEach((row, idx) => {
        if (row.style.display !== 'none') {
          const cells = row.querySelectorAll('td');
          if (cells.length >= 8) {
            const rowData = [
              idx + 1,
              cells[1].textContent?.trim() || '',
              cells[2].textContent?.trim() || '',
              cells[3].textContent?.trim() || '',
              cells[4].textContent?.trim() || '',
              cells[5].textContent?.trim() || '',
              cells[6].textContent?.trim() || '',
              cells[7].textContent?.trim() || ''
            ].map(v => '"' + v.replace(/"/g, '""') + '"').join(',');
            csvContent += rowData + '\n';
          }
        }
      });

      const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = '差异明细_' + new Date().toISOString().slice(0, 10) + '.csv';
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(url);
    }

    // 初始化图表
    document.addEventListener('DOMContentLoaded', function() {
      ${includeCharts ? initCharts(report) : ''}
      applyFilters();
      initFieldMappingInteraction();
      initPrintSupport();
    });

    // 打印支持 - 页码处理
    function initPrintSupport() {
      // 处理页脚页码
      const pageNumbers = document.querySelectorAll('.page-number');
      let pageCount = 0;
      let currentPage = 0;

      // 使用 afterprint 事件重置
      window.addEventListener('afterprint', function() {
        pageNumbers.forEach(function(el) {
          el.textContent = '';
        });
      });

      // 监听打印预览变化（通过 mutation observer）
      if (typeof MutationObserver !== 'undefined') {
        const observer = new MutationObserver(function(mutations) {
          // 浏览器在打印预览时会添加 .printing 类
        });
        observer.observe(document.body, { attributes: true, attributeFilter: ['class'] });
      }
    }

    // 在打印前更新页码
    window.addEventListener('beforeprint', function() {
      const footerEl = document.querySelector('.print-footer');
      if (footerEl) {
        footerEl.innerHTML = '${generatedAt} | 第 <span class="page-number"></span> 页';
      }
    });

    // 字段映射交互
    function initFieldMappingInteraction() {
      const mappingRows = document.querySelectorAll('.mapping-table tbody tr');
      mappingRows.forEach(row => {
        row.addEventListener('click', function() {
          const fieldName = this.dataset.field;
          if (!fieldName) return;

          // 切换高亮状态
          const wasHighlighted = this.classList.contains('highlighted');

          // 移除所有高亮
          document.querySelectorAll('.mapping-table tr.highlighted').forEach(r => {
            r.classList.remove('highlighted');
          });

          // 如果之前没有高亮，则高亮当前行并过滤差异表
          if (!wasHighlighted) {
            this.classList.add('highlighted');
            highlightDifferencesForField(fieldName);
          } else {
            // 移除高亮时显示所有行
            showAllDifferenceRows();
          }
        });
      });
    }

    function highlightDifferencesForField(fieldName) {
      const rows = document.querySelectorAll('tbody tr');
      rows.forEach(row => {
        const rowField = row.dataset.field || '';
        if (rowField === fieldName) {
          row.style.display = '';
          row.style.backgroundColor = '#fde047';
        } else {
          row.style.display = 'none';
        }
      });

      // 更新可见计数
      const visibleRows = document.querySelectorAll('tbody tr:not([style*="display: none"])');
      const visibleCount = visibleRows.length;
      const patientIds = new Set();
      visibleRows.forEach(r => {
        const pid = r.dataset.patient || '';
        if (pid) patientIds.add(pid);
      });
      document.getElementById('visible-count').textContent = visibleCount + ' 条 (来自 ' + patientIds.size + ' 位患者)';
    }

    function showAllDifferenceRows() {
      const rows = document.querySelectorAll('tbody tr');
      rows.forEach(row => {
        row.style.display = '';
        row.style.backgroundColor = '';
      });
      applyFilters();
    }
  </script>
</body>
</html>`;

  return html;
}

// ============ 辅助函数 ============

/**
 * 生成图表区域 HTML
 */
function generateChartsSection(report: DifferenceReport): string {
  return `
    <div class="charts-section">
      <div class="chart-card">
        <h3>差异类型分布</h3>
        <div id="chart-type" class="chart"></div>
      </div>
      <div class="chart-card">
        <h3>差异字段分布</h3>
        <div id="chart-field" class="chart"></div>
      </div>
    </div>
  `;
}

/**
 * 初始化图表
 */
function initCharts(report: DifferenceReport): string {
  return `
    // 差异类型分布饼图
    var chartType = echarts.init(document.getElementById('chart-type'));
    chartType.setOption({
      tooltip: {
        trigger: 'item',
        formatter: '{b}: {c} ({d}%)'
      },
      legend: {
        orient: 'vertical',
        left: 'left',
        textStyle: {
          fontSize: 11
        }
      },
      series: [{
        type: 'pie',
        radius: ['40%', '70%'],
        avoidLabelOverlap: false,
        itemStyle: {
          borderRadius: 6,
          borderColor: '#fff',
          borderWidth: 2
        },
        label: {
          show: true,
          formatter: '{b}: {c}'
        },
        data: ${JSON.stringify(report.byType.map(t => ({
          name: getDiffTypeChineseName(t.type) + '(' + t.count + ')',
          value: t.count,
          itemStyle: { color: DIFF_TYPE_COLOR_MAP[t.type] || '#6b7280' }
        })))}
      }]
    });

    // 差异字段分布柱状图
    var chartField = echarts.init(document.getElementById('chart-field'));
    chartField.setOption({
      tooltip: {
        trigger: 'axis',
        axisPointer: { type: 'shadow' }
      },
      grid: {
        left: '3%',
        right: '4%',
        bottom: '3%',
        containLabel: true
      },
      xAxis: {
        type: 'category',
        data: ${JSON.stringify(report.byField.map(f => getFieldChineseName(f.fieldName)))},
        axisLabel: {
          rotate: 30,
          fontSize: 10
        }
      },
      yAxis: {
        type: 'value'
      },
      series: [{
        type: 'bar',
        data: ${JSON.stringify(report.byField.map(f => ({
          value: f.count,
          itemStyle: {
            color: f.count > 3 ? '#dc2626' : f.count > 1 ? '#f59e0b' : '#22c55e'
          }
        })))},
        itemStyle: {
          borderRadius: [4, 4, 0, 0]
        }
      }]
    });

    // 响应式调整
    window.addEventListener('resize', function() {
      chartType.resize();
      chartField.resize();
    });
  `;
}

/**
 * 生成字段映射可视化区域 HTML
 */
function generateFieldMappingSection(
  report: DifferenceReport,
  allDifferences: DifferenceRecord[]
): string {
  const mapping = getStandardMapping();

  // 构建差异计数Map
  const diffCountByField = new Map<string, number>();
  for (const diff of allDifferences) {
    const count = diffCountByField.get(diff.fieldName) || 0;
    diffCountByField.set(diff.fieldName, count + 1);
  }

  const comparabilityLabels = {
    fully: '完全可比',
    partial: '部分可比',
    notComparable: '不可比'
  };

  const comparabilityColors = {
    fully: 'fully',
    partial: 'partial',
    notComparable: 'notComparable'
  };

  const dataTypeLabels: Record<string, string> = {
    string: '文本',
    number: '数值',
    date: '日期',
    list: '列表',
    object: '对象'
  };

  function getDiffCountBadge(count: number): string {
    if (count === 0) {
      return '<span class="diff-count-badge none">0</span>';
    }
    let level = 'low';
    if (count >= 5) level = 'high';
    else if (count >= 3) level = 'medium';
    return `<span class="diff-count-badge ${level}">${count}</span>`;
  }

  const rows = mapping.fields.map(field => {
    const diffCount = diffCountByField.get(field.homePageField) || 0;
    const hasDifferences = diffCount > 0;
    const comparColor = comparabilityColors[field.comparability] || 'notComparable';

    return `
      <tr class="${hasDifferences ? 'has-differences' : ''}" data-field="${field.homePageField}">
        <td>
          <strong>${getFieldChineseName(field.homePageField)}</strong>
          <div style="font-size: 11px; color: #666;">${field.homePageField}</div>
        </td>
        <td class="mapping-arrow">↔</td>
        <td>
          <strong>${field.insuranceField}</strong>
        </td>
        <td>
          <span class="comparability-badge ${comparColor}">
            ${comparabilityLabels[field.comparability]}
          </span>
        </td>
        <td>
          <span class="data-type-badge">${dataTypeLabels[field.dataType] || field.dataType}</span>
        </td>
        <td>
          ${getDiffCountBadge(diffCount)}
        </td>
        <td class="field-description">
          ${field.description || '-'}
        </td>
      </tr>
    `;
  }).join('');

  return `
    <div class="mapping-section">
      <div class="mapping-header">
        <h3>
          <span>📋</span>
          字段映射关系
        </h3>
        <div class="mapping-legend">
          <div class="legend-item">
            <span class="legend-color fully"></span>
            <span>完全可比</span>
          </div>
          <div class="legend-item">
            <span class="legend-color partial"></span>
            <span>部分可比</span>
          </div>
          <div class="legend-item">
            <span class="legend-color not-comparable"></span>
            <span>不可比</span>
          </div>
        </div>
      </div>
      <div class="mapping-table-container">
        <table class="mapping-table">
          <thead>
            <tr>
              <th>病案首页字段</th>
              <th></th>
              <th>医保结算清单字段</th>
              <th>可比性</th>
              <th>数据类型</th>
              <th>差异数</th>
              <th>说明</th>
            </tr>
          </thead>
          <tbody>
            ${rows}
          </tbody>
        </table>
      </div>
    </div>
  `;
}

/**
 * 生成未匹配记录区域 HTML（表格形式）
 */
function generateUnmatchedSection(alignment: ComparisonEngineResult['alignment']): string {
  const { unmatchedHomePage, unmatchedInsurance } = alignment;

  if (unmatchedHomePage.length === 0 && unmatchedInsurance.length === 0) {
    return '';
  }

  // 限制每边最多显示 20 条，避免报告过长
  const MAX_DISPLAY = 20;

  const homeTableRows = unmatchedHomePage.length > 0
    ? unmatchedHomePage.slice(0, MAX_DISPLAY).map((r, idx) => {
        const mainDiag = r.mainDiagnosis
          ? `${r.mainDiagnosis.code || ''} ${r.mainDiagnosis.name || ''}`
          : '';
        const otherDiagCount = r.otherDiagnoses ? r.otherDiagnoses.length : 0;
        const opCount = r.operations ? r.operations.length : 0;
        return `
          <tr>
            <td>${unmatchedHomePage.indexOf(r) + 1}</td>
            <td>${r.patientId}</td>
            <td>${r.visitNo}</td>
            <td>${r.admissionDate || ''}</td>
            <td>${r.dischargeDate || ''}</td>
            <td>${mainDiag}</td>
            <td>${otherDiagCount > 0 ? `+${otherDiagCount}项` : ''}</td>
            <td>${opCount > 0 ? `+${opCount}项` : ''}</td>
            <td>${r.dischargeWay || ''}</td>
            <td>${r.hospitalDays ?? ''}</td>
            <td>${r.totalCost ?? ''}</td>
          </tr>
        `;
      }).join('')
    : '<tr><td colspan="11" style="text-align:center;color:#666;">无</td></tr>';

  const insuranceTableRows = unmatchedInsurance.length > 0
    ? unmatchedInsurance.slice(0, MAX_DISPLAY).map((r, idx) => {
        const mainDiag = r.diagnoses && r.diagnoses.length > 0
          ? `${r.diagnoses[0].code || ''} ${r.diagnoses[0].name || ''}`
          : '';
        const otherDiagCount = r.diagnoses ? r.diagnoses.length - 1 : 0;
        const opCount = r.operations ? r.operations.length : 0;
        return `
          <tr>
            <td>${unmatchedInsurance.indexOf(r) + 1}</td>
            <td>${r.patientId}</td>
            <td>${r.visitNo}</td>
            <td>${r.admissionDate || ''}</td>
            <td>${r.dischargeDate || ''}</td>
            <td>${mainDiag}</td>
            <td>${otherDiagCount > 0 ? `+${otherDiagCount}项` : ''}</td>
            <td>${opCount > 0 ? `+${opCount}项` : ''}</td>
            <td>${r.dischargeWay || ''}</td>
            <td>—</td>
            <td>${r.totalCost ?? ''}</td>
          </tr>
        `;
      }).join('')
    : '<tr><td colspan="11" style="text-align:center;color:#666;">无</td></tr>';

  const homeMore = unmatchedHomePage.length > MAX_DISPLAY
    ? `<tr><td colspan="11" style="text-align:center;color:#92400e;font-style:italic;">...还有 ${unmatchedHomePage.length - MAX_DISPLAY} 条首页未匹配记录</td></tr>`
    : '';
  const insuranceMore = unmatchedInsurance.length > MAX_DISPLAY
    ? `<tr><td colspan="11" style="text-align:center;color:#92400e;font-style:italic;">...还有 ${unmatchedInsurance.length - MAX_DISPLAY} 条结算清单未匹配记录</td></tr>`
    : '';

  return `
    <div class="unmatched-section">
      <h3>
        未匹配记录
        <span class="badge">${unmatchedHomePage.length + unmatchedInsurance.length}</span>
      </h3>
      <div class="unmatched-grid">
        <div class="unmatched-card">
          <h4>病案首页有但结算清单无 (${unmatchedHomePage.length})</h4>
          <div class="table-container">
            <table class="unmatched-table">
              <thead>
                <tr>
                  <th>#</th>
                  <th>患者ID</th>
                  <th>住院次数</th>
                  <th>入院日期</th>
                  <th>出院日期</th>
                  <th>主要诊断</th>
                  <th>其他诊断</th>
                  <th>手术操作</th>
                  <th>离院方式</th>
                  <th>住院天数</th>
                  <th>总费用</th>
                </tr>
              </thead>
              <tbody>
                ${homeTableRows}
                ${homeMore}
              </tbody>
            </table>
          </div>
        </div>
        <div class="unmatched-card">
          <h4>结算清单有但首页无 (${unmatchedInsurance.length})</h4>
          <div class="table-container">
            <table class="unmatched-table">
              <thead>
                <tr>
                  <th>#</th>
                  <th>患者ID</th>
                  <th>住院次数</th>
                  <th>入院日期</th>
                  <th>出院日期</th>
                  <th>主要诊断</th>
                  <th>其他诊断</th>
                  <th>手术操作</th>
                  <th>离院方式</th>
                  <th>住院天数</th>
                  <th>总费用</th>
                </tr>
              </thead>
              <tbody>
                ${insuranceTableRows}
                ${insuranceMore}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  `;
}

/**
 * 生成字段筛选选项
 */
function generateFieldOptions(fields: FieldSummary[]): string {
  return fields.map(f =>
    `<option value="${f.fieldName}">${getFieldChineseName(f.fieldName)} (${f.count})</option>`
  ).join('');
}

/**
 * 生成差异类型筛选选项
 */
function generateDiffTypeOptions(types: { type: string; count: number }[]): string {
  return types.map(t =>
    `<option value="${t.type}">${getDiffTypeChineseName(t.type)} (${t.count})</option>`
  ).join('');
}

/**
 * 生成差异明细表格
 */
function generateDifferencesTable(differences: DifferenceRecord[]): string {
  const rows = differences.map((diff, index) => {
    const severity = getSeverityLabel(diff.differenceType);
    const diffTypeName = getDiffTypeChineseName(diff.differenceType);
    const remediation = generateRemediation(diff);

    return `
      <tr data-patient="${diff.alignKey}" data-field="${diff.fieldName}" data-severity="${severity}" data-type="${diff.differenceType}">
        <td>${index + 1}</td>
        <td>${diff.alignKey}</td>
        <td>${getFieldChineseName(diff.fieldName)}</td>
        <td><span class="severity-badge ${severity}">${severity === 'severe' ? '严重' : severity === 'moderate' ? '中等' : '轻微'}</span></td>
        <td><span class="diff-type-badge">${diffTypeName}</span></td>
        <td class="value-cell" onclick="toggleValue(this)" title="点击展开/收起">${formatValue(diff.homePageValue)}</td>
        <td class="value-cell" onclick="toggleValue(this)" title="点击展开/收起">${formatValue(diff.insuranceValue)}</td>
        <td class="desc-cell">${diff.description}</td>
        <td class="remediation-cell">${generateRemediationHtml(remediation)}</td>
      </tr>
    `;
  }).join('');

  return `
    <table>
      <thead>
        <tr>
          <th>#</th>
          <th>对齐键</th>
          <th>字段</th>
          <th>严重程度</th>
          <th>差异类型</th>
          <th>首页值</th>
          <th>结算清单值</th>
          <th>差异描述</th>
          <th>整改建议</th>
        </tr>
      </thead>
      <tbody>
        ${rows}
      </tbody>
    </table>
  `;
}

/**
 * 生成无数据提示
 */
function generateNoDataMessage(): string {
  return `
    <div class="no-data">
      <div class="no-data-icon">✓</div>
      <div>所有配对记录均完全匹配，无差异</div>
    </div>
  `;
}

/**
 * 生成整改建议的 HTML（可折叠形式）
 */
function generateRemediationHtml(remediation: RemediationTemplate): string {
  const priorityLabels = { high: '高', medium: '中', low: '低' };

  return `
    <details class="remediation-details-wrapper">
      <summary class="remediation-summary ${remediation.priority}" onclick="event.stopPropagation();">
        <strong>${remediation.title}</strong>
        <span class="priority-badge-inline ${remediation.priority}">${priorityLabels[remediation.priority]}优先级</span>
        <span style="margin-left: 6px; font-size: 11px; color: #666;">点击展开</span>
      </summary>
      <div class="remediation-details">
        <h5>
          ${remediation.title}
          <span class="priority-badge ${remediation.priority}">${priorityLabels[remediation.priority]}优先级</span>
        </h5>
        <div class="content">${remediation.content}</div>
        <div class="departments"><strong>涉及部门：</strong>${remediation.departments.join('、')}</div>
        <strong>核查要点：</strong>
        <ul class="check-points">
          ${remediation.checkPoints.map(point => `<li>${point}</li>`).join('')}
        </ul>
      </div>
    </details>
  `;
}

// ============ 导出 ============

export default generateHtmlReport;