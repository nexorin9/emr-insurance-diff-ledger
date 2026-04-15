/**
 * CSV 差异明细导出器
 * 病案首页 vs 医保结算清单 字段级差异台账
 */

import {
  DifferenceRecord,
  HomePageRecord,
  InsuranceRecord,
  DifferenceType,
} from '../types/index.js';

import {
  ComparisonEngineResult,
} from '../comparison/index.js';

import * as fs from 'fs';
import * as path from 'path';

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

// ============ CSV 导出选项 ============

export interface CsvExporterOptions {
  /** 输出目录 */
  outputDir?: string;
  /** 文件名前缀 */
  prefix?: string;
  /** 是否包含 BOM（便于 Excel 打开） */
  includeBom?: boolean;
  /** 日期格式 */
  dateFormat?: string;
}

// ============ 导出结果 ============

export interface ExportResult {
  /** 导出文件路径 */
  filePath: string;
  /** 导出记录数 */
  recordCount: number;
  /** 导出时间 */
  exportedAt: string;
}

// ============ 辅助函数 ============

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
 * 格式化值用于 CSV 导出
 */
function formatValue(value: unknown): string {
  if (value === null || value === undefined) {
    return '';
  }

  if (Array.isArray(value)) {
    if (value.length === 0) {
      return '';
    }
    // 诊断列表或手术列表
    if (typeof value[0] === 'object' && value[0] !== null) {
      const firstItem = value[0] as { code?: string; name?: string; date?: string };
      if ('code' in firstItem) {
        return value.map((v) => {
          const item = v as { code?: string; name?: string; date?: string };
          if ('date' in item) {
            return `${item.date || ''} ${item.code || ''} ${item.name || ''}`.trim();
          }
          return `${item.code || ''} ${item.name || ''}`.trim();
        }).join('; ');
      }
    }
    return value.join('; ');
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
 * 解析对齐键为患者ID和住院次数
 */
function parseAlignKey(alignKey: string): { patientId: string; visitNo: number } {
  const parts = alignKey.split('|');
  return {
    patientId: parts[0] || '',
    visitNo: parseInt(parts[1], 10) || 0,
  };
}

/**
 * CSV 字符串转义
 */
function escapeCsvValue(value: string): string {
  // 如果值包含逗号、换行、引号，则需要用引号包裹
  if (value.includes(',') || value.includes('\n') || value.includes('"') || value.includes('\r')) {
    // 双引号转义为两个双引号
    return `"${value.replace(/"/g, '""')}"`;
  }
  return value;
}

/**
 * 添加 BOM（用于 Excel 正确识别 UTF-8）
 */
function addBom(content: string): string {
  return '\uFEFF' + content;
}

/**
 * 生成 CSV 内容
 */
function generateCsvContent(headers: string[], rows: string[][]): string {
  const headerLine = headers.map(escapeCsvValue).join(',');
  const dataLines = rows.map(row => row.map(escapeCsvValue).join(','));
  return [headerLine, ...dataLines].join('\r\n');
}

// ============ 差异记录导出函数 ============

/**
 * 导出差异记录到 CSV 文件
 * @param comparisonResult - 比对结果
 * @param outputPath - 输出文件路径（如果指定）
 * @param options - 导出选项
 * @returns 导出结果
 */
export function exportDifferencesCsv(
  comparisonResult: ComparisonEngineResult,
  outputPath?: string,
  options: CsvExporterOptions = {}
): ExportResult {
  const {
    includeBom = true,
  } = options;

  const { allDifferences } = comparisonResult;

  // CSV 表头
  const headers = [
    '序号',
    '患者ID',
    '住院次数',
    '字段名',
    '首页值',
    '结算清单值',
    '差异类型',
    '差异描述',
    '严重程度',
  ];

  // 生成数据行
  const rows = allDifferences.map((diff, index) => {
    const { patientId, visitNo } = parseAlignKey(diff.alignKey);
    const severity = getSeverity(diff.differenceType);

    return [
      String(index + 1),
      patientId,
      String(visitNo),
      getFieldChineseName(diff.fieldName),
      formatValue(diff.homePageValue),
      formatValue(diff.insuranceValue),
      getDiffTypeChineseName(diff.differenceType),
      diff.description || '',
      severity,
    ];
  });

  // 生成 CSV 内容
  let csvContent = generateCsvContent(headers, rows);
  if (includeBom) {
    csvContent = addBom(csvContent);
  }

  // 确定输出路径
  const finalPath = outputPath || generateDefaultPath('differences');
  const outputDir = path.dirname(finalPath);

  // 确保输出目录存在
  if (!fs.existsSync(outputDir)) {
    fs.mkdirSync(outputDir, { recursive: true });
  }

  // 写入文件
  fs.writeFileSync(finalPath, csvContent, 'utf-8');

  return {
    filePath: finalPath,
    recordCount: allDifferences.length,
    exportedAt: new Date().toISOString(),
  };
}

/**
 * 导出未匹配记录到 CSV 文件
 * @param unmatchedHomePage - 首页未匹配记录列表
 * @param unmatchedInsurance - 结算清单未匹配记录列表
 * @param outputPath - 输出文件路径（如果指定）
 * @param options - 导出选项
 * @returns 导出结果
 */
export function exportUnmatchedCsv(
  unmatchedHomePage: HomePageRecord[],
  unmatchedInsurance: InsuranceRecord[],
  outputPath?: string,
  options: CsvExporterOptions = {}
): ExportResult {
  const {
    includeBom = true,
  } = options;

  // CSV 表头
  const headers = [
    '序号',
    '患者ID',
    '住院次数',
    '来源',
    '入院日期',
    '出院日期',
    '主要诊断',
    '离院方式',
    '住院天数',
    '总费用',
  ];

  // 生成数据行
  const rows: string[][] = [];
  let index = 0;

  // 首页未匹配记录
  for (const record of unmatchedHomePage) {
    index++;
    rows.push([
      String(index),
      record.patientId,
      String(record.visitNo),
      '病案首页',
      record.admissionDate || '',
      record.dischargeDate || '',
      formatValue(record.mainDiagnosis),
      record.dischargeWay || '',
      String(record.hospitalDays || ''),
      String(record.totalCost ?? ''),
    ]);
  }

  // 结算清单未匹配记录
  for (const record of unmatchedInsurance) {
    index++;
    rows.push([
      String(index),
      record.patientId,
      String(record.visitNo),
      '医保结算清单',
      record.admissionDate || '',
      record.dischargeDate || '',
      formatValue(record.diagnoses?.[0] || ''),
      record.dischargeWay || '',
      '', // 结算清单没有住院天数字段
      String(record.totalCost ?? ''),
    ]);
  }

  // 如果没有未匹配记录，仍然生成表头
  if (rows.length === 0) {
    rows.push(['', '', '', '', '', '', '', '', '', '']);
  }

  // 生成 CSV 内容
  let csvContent = generateCsvContent(headers, rows);
  if (includeBom) {
    csvContent = addBom(csvContent);
  }

  // 确定输出路径
  const finalPath = outputPath || generateDefaultPath('unmatched');
  const outputDir = path.dirname(finalPath);

  // 确保输出目录存在
  if (!fs.existsSync(outputDir)) {
    fs.mkdirSync(outputDir, { recursive: true });
  }

  // 写入文件
  fs.writeFileSync(finalPath, csvContent, 'utf-8');

  return {
    filePath: finalPath,
    recordCount: rows.length,
    exportedAt: new Date().toISOString(),
  };
}

/**
 * 同时导出差异记录和未匹配记录
 * @param comparisonResult - 比对结果
 * @param outputDir - 输出目录
 * @param options - 导出选项
 * @returns 包含两个导出结果的数组
 */
export function exportAllCsv(
  comparisonResult: ComparisonEngineResult,
  outputDir: string = './output',
  options: CsvExporterOptions = {}
): { differences: ExportResult; unmatched: ExportResult } {
  const diffResult = exportDifferencesCsv(
    comparisonResult,
    path.join(outputDir, 'differences.csv'),
    options
  );

  const unmatchedResult = exportUnmatchedCsv(
    comparisonResult.alignment.unmatchedHomePage,
    comparisonResult.alignment.unmatchedInsurance,
    path.join(outputDir, 'unmatched.csv'),
    options
  );

  return {
    differences: diffResult,
    unmatched: unmatchedResult,
  };
}

/**
 * 获取差异严重程度
 */
function getSeverity(differenceType: DifferenceType): string {
  if (
    differenceType === DifferenceType.TYPE_MISMATCH ||
    differenceType === DifferenceType.NUMERIC_OUT_OF_TOLERANCE ||
    differenceType === DifferenceType.TEXT_MISMATCH ||
    differenceType === DifferenceType.LIST_NO_OVERLAP
  ) {
    return '严重';
  }

  if (
    differenceType === DifferenceType.MISSING_IN_HOME ||
    differenceType === DifferenceType.MISSING_IN_INSURANCE ||
    differenceType === DifferenceType.LIST_COUNT_DIFF ||
    differenceType === DifferenceType.LIST_PARTIAL_OVERLAP
  ) {
    return '中等';
  }

  return '轻微';
}

/**
 * 生成默认输出路径
 */
function generateDefaultPath(type: 'differences' | 'unmatched'): string {
  const timestamp = new Date().toISOString().slice(0, 10).replace(/-/g, '');
  return `./output/${type}_${timestamp}.csv`;
}

// ============ 导出 ============

export default exportDifferencesCsv;