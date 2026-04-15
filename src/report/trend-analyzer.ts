/**
 * 差异趋势分析器
 * 病案首页 vs 医保结算清单 字段级差异台账
 *
 * 支持多批次比对结果的差异趋势分析
 */

import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'fs';
import { join } from 'path';
import type { ComparisonEngineResult } from '../comparison/index.js';

// ============ 类型定义 ============

/**
 * 历史比对记录
 */
export interface HistoricalResult {
  /** 记录ID */
  id: string;
  /** 比对批次名称/描述 */
  name: string;
  /** 比对时间 */
  timestamp: string;
  /** 比对摘要 */
  summary: {
    totalPaired: number;
    recordsWithDifferences: number;
    totalDifferences: number;
    differencesByField: Record<string, number>;
    differencesByType: Record<string, number>;
  };
  /** 完整比对结果引用（可选，用于生成详细报告） */
  resultPath?: string;
}

/**
 * 趋势数据点
 */
export interface TrendDataPoint {
  /** 时间戳 */
  timestamp: string;
  /** 批次名称 */
  name: string;
  /** 差异总数 */
  totalDifferences: number;
  /** 各字段差异数 */
  fieldDifferences: Record<string, number>;
}

/**
 * 字段趋势
 */
export interface FieldTrend {
  /** 字段名 */
  fieldName: string;
  /** 字段中文名 */
  fieldLabel: string;
  /** 趋势数据点 */
  dataPoints: Array<{
    timestamp: string;
    name: string;
    count: number;
    percentage: number;
  }>;
  /** 趋势方向: increasing, decreasing, stable */
  trend: 'increasing' | 'decreasing' | 'stable';
  /** 趋势强度（百分比变化） */
  changePercent: number;
  /** 平均差异数 */
  avgCount: number;
  /** 总差异数 */
  totalCount: number;
}

/**
 * 趋势分析结果
 */
export interface TrendAnalysisResult {
  /** 分析时间 */
  analyzedAt: string;
  /** 历史记录数 */
  historicalCount: number;
  /** 趋势分析结果列表 */
  fieldTrends: FieldTrend[];
  /** 整体趋势 */
  overallTrend: {
    totalTrend: 'increasing' | 'decreasing' | 'stable';
    totalChangePercent: number;
    avgDifferencesPerBatch: number;
  };
  /** 关注字段（差异数持续较高或增长较快的字段） */
  attentionFields: Array<{
    fieldName: string;
    fieldLabel: string;
    reason: string;
  }>;
}

// ============ 常量定义 ============

const TREND_DIR = 'data/trend';

/**
 * 字段中文名映射
 */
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

// ============ 核心函数 ============

/**
 * 获取字段中文名
 */
function getFieldChineseName(fieldName: string): string {
  return FIELD_NAME_MAP[fieldName] || fieldName;
}

/**
 * 生成唯一ID
 */
function generateId(): string {
  return `result_${Date.now()}_${Math.random().toString(36).substring(2, 9)}`;
}

/**
 * 确保趋势目录存在
 */
function ensureTrendDir(): void {
  if (!existsSync(TREND_DIR)) {
    mkdirSync(TREND_DIR, { recursive: true });
  }
}

/**
 * 获取历史记录文件路径
 */
function getHistoryFilePath(): string {
  return join(TREND_DIR, 'history.json');
}

/**
 * 获取历史记录列表文件
 */
function loadHistoricalRecords(): HistoricalResult[] {
  const historyFile = getHistoryFilePath();

  if (!existsSync(historyFile)) {
    return [];
  }

  try {
    const content = readFileSync(historyFile, 'utf-8');
    return JSON.parse(content);
  } catch {
    return [];
  }
}

/**
 * 保存历史记录列表
 */
function saveHistoricalRecords(records: HistoricalResult[]): void {
  ensureTrendDir();
  const historyFile = getHistoryFilePath();
  writeFileSync(historyFile, JSON.stringify(records, null, 2), 'utf-8');
}

// ============ 公开 API ============

/**
 * 保存比对结果到历史记录
 * @param result 比对结果
 * @param name 批次名称（可选，默认使用时间戳）
 * @returns 保存的记录信息
 */
export function saveResultToHistory(
  result: ComparisonEngineResult,
  name?: string
): HistoricalResult {
  ensureTrendDir();

  const id = generateId();
  const timestamp = new Date().toISOString();
  const batchName = name || `批次_${new Date().toLocaleString('zh-CN')}`;

  // 构建摘要
  const summary = {
    totalPaired: result.summary.totalPaired,
    recordsWithDifferences: result.summary.recordsWithDifferences,
    totalDifferences: result.summary.totalDifferences,
    differencesByField: result.summary.differencesByField,
    differencesByType: Object.fromEntries(
      Object.entries(result.summary.differencesByType).map(([k, v]) => [k, typeof v === 'number' ? v : 0])
    ),
  };

  const record: HistoricalResult = {
    id,
    name: batchName,
    timestamp,
    summary,
  };

  // 保存完整结果到单独文件
  const resultPath = join(TREND_DIR, `${id}.json`);
  writeFileSync(resultPath, JSON.stringify(result, null, 2), 'utf-8');
  record.resultPath = resultPath;

  // 更新历史记录列表
  const records = loadHistoricalRecords();
  records.push(record);
  saveHistoricalRecords(records);

  return record;
}

/**
 * 加载历史比对结果
 * @param id 历史记录ID（可选，加载所有历史记录）
 * @returns 历史记录列表或单条记录
 */
export function loadHistoricalResults(id?: string): HistoricalResult[] | HistoricalResult | null {
  const records = loadHistoricalRecords();

  if (id) {
    const record = records.find(r => r.id === id);
    if (!record) {
      return null;
    }

    // 如果请求单条记录且存在完整结果文件，加载完整结果
    if (record.resultPath && existsSync(record.resultPath)) {
      try {
        const content = readFileSync(record.resultPath, 'utf-8');
        return JSON.parse(content);
      } catch {
        return record;
      }
    }
    return record;
  }

  // 返回所有历史记录（按时间排序，最新的在前）
  return records.sort((a, b) =>
    new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime()
  );
}

/**
 * 删除历史记录
 * @param id 历史记录ID
 * @returns 是否删除成功
 */
export function deleteHistoricalResult(id: string): boolean {
  const records = loadHistoricalRecords();
  const recordIndex = records.findIndex(r => r.id === id);

  if (recordIndex === -1) {
    return false;
  }

  const record = records[recordIndex];

  // 删除完整结果文件
  if (record.resultPath && existsSync(record.resultPath)) {
    try {
      const { unlinkSync } = require('fs');
      unlinkSync(record.resultPath);
    } catch {
      // 忽略删除错误
    }
  }

  // 从列表中移除
  records.splice(recordIndex, 1);
  saveHistoricalRecords(records);

  return true;
}

/**
 * 计算差异趋势
 * @param records 历史记录列表
 * @returns 趋势分析结果
 */
export function computeTrends(records: HistoricalResult[]): TrendAnalysisResult {
  if (records.length === 0) {
    return {
      analyzedAt: new Date().toISOString(),
      historicalCount: 0,
      fieldTrends: [],
      overallTrend: {
        totalTrend: 'stable',
        totalChangePercent: 0,
        avgDifferencesPerBatch: 0,
      },
      attentionFields: [],
    };
  }

  // 按时间排序（最旧的在前）
  const sortedRecords = [...records].sort((a, b) =>
    new Date(a.timestamp).getTime() - new Date(b.timestamp).getTime()
  );

  // 收集所有字段名
  const allFields = new Set<string>();
  for (const record of sortedRecords) {
    Object.keys(record.summary.differencesByField).forEach(f => allFields.add(f));
  }

  // 计算每个字段的趋势
  const fieldTrends: FieldTrend[] = [];
  let totalTrendSum = 0;
  let totalChangeSum = 0;

  for (const fieldName of allFields) {
    const dataPoints = sortedRecords.map(record => {
      const count = record.summary.differencesByField[fieldName] || 0;
      const percentage = record.summary.totalDifferences > 0
        ? (count / record.summary.totalDifferences) * 100
        : 0;
      return {
        timestamp: record.timestamp,
        name: record.name,
        count,
        percentage,
      };
    });

    // 计算趋势
    const counts = dataPoints.map(d => d.count);
    const trend = calculateTrendDirection(counts);
    const changePercent = calculateChangePercent(counts);
    const avgCount = counts.reduce((a, b) => a + b, 0) / counts.length;
    const totalCount = counts.reduce((a, b) => a + b, 0);

    totalTrendSum += trend === 'increasing' ? 1 : trend === 'decreasing' ? -1 : 0;
    totalChangeSum += Math.abs(changePercent);

    fieldTrends.push({
      fieldName,
      fieldLabel: getFieldChineseName(fieldName),
      dataPoints,
      trend,
      changePercent,
      avgCount,
      totalCount,
    });
  }

  // 计算整体趋势
  const allTotalDiffs = sortedRecords.map(r => r.summary.totalDifferences);
  const overallTrend = calculateTrendDirection(allTotalDiffs);
  const overallChangePercent = calculateChangePercent(allTotalDiffs);
  const avgDifferencesPerBatch = allTotalDiffs.reduce((a, b) => a + b, 0) / allTotalDiffs.length;

  // 识别需要关注的字段
  const attentionFields = fieldTrends
    .filter(f => f.trend === 'increasing' || f.avgCount > 5)
    .map(f => {
      let reason = '';
      if (f.trend === 'increasing') {
        reason = `差异数呈上升趋势（+${f.changePercent.toFixed(1)}%）`;
      } else if (f.avgCount > 10) {
        reason = `平均差异数较高（${f.avgCount.toFixed(1)}条/批次）`;
      } else {
        reason = `差异频率较高`;
      }
      return {
        fieldName: f.fieldName,
        fieldLabel: f.fieldLabel,
        reason,
      };
    })
    .sort((a, b) => {
      // 优先显示上升趋势的字段
      const aIncreasing = fieldTrends.find(f => f.fieldName === a.fieldName)?.trend === 'increasing' ? 1 : 0;
      const bIncreasing = fieldTrends.find(f => f.fieldName === b.fieldName)?.trend === 'increasing' ? 1 : 0;
      return bIncreasing - aIncreasing;
    })
    .slice(0, 5);

  return {
    analyzedAt: new Date().toISOString(),
    historicalCount: records.length,
    fieldTrends: fieldTrends.sort((a, b) => b.totalCount - a.totalCount),
    overallTrend: {
      totalTrend: overallTrend,
      totalChangePercent: overallChangePercent,
      avgDifferencesPerBatch,
    },
    attentionFields,
  };
}

/**
 * 计算趋势方向
 */
function calculateTrendDirection(values: number[]): 'increasing' | 'decreasing' | 'stable' {
  if (values.length < 2) {
    return 'stable';
  }

  // 使用线性回归计算趋势
  const n = values.length;
  let sumX = 0;
  let sumY = 0;
  let sumXY = 0;
  let sumX2 = 0;

  for (let i = 0; i < n; i++) {
    sumX += i;
    sumY += values[i];
    sumXY += i * values[i];
    sumX2 += i * i;
  }

  const slope = (n * sumXY - sumX * sumY) / (n * sumX2 - sumX * sumX);

  // 如果斜率大于阈值，认为是上升趋势
  const avgValue = sumY / n;
  const threshold = avgValue * 0.1; // 10% 的平均值作为阈值

  if (slope > threshold) {
    return 'increasing';
  } else if (slope < -threshold) {
    return 'decreasing';
  }
  return 'stable';
}

/**
 * 计算变化百分比
 */
function calculateChangePercent(values: number[]): number {
  if (values.length < 2) {
    return 0;
  }

  const first = values[0];
  const last = values[values.length - 1];

  if (first === 0) {
    return last > 0 ? 100 : 0;
  }

  return ((last - first) / first) * 100;
}

/**
 * 生成趋势分析报告 HTML
 * @param trendResult 趋势分析结果
 * @returns HTML 字符串
 */
export function generateTrendReportHtml(trendResult: TrendAnalysisResult): string {
  const { fieldTrends, overallTrend, attentionFields, historicalCount } = trendResult;

  // 生成字段趋势图表数据
  const chartData = fieldTrends.slice(0, 10).map(field => ({
    fieldName: field.fieldLabel,
    data: field.dataPoints.map(d => d.count),
  }));

  // 生成趋势指示器
  const trendIndicator = (trend: 'increasing' | 'decreasing' | 'stable') => {
    switch (trend) {
      case 'increasing':
        return '<span style="color:#dc2626;">📈 上升</span>';
      case 'decreasing':
        return '<span style="color:#22c55e;">📉 下降</span>';
      default:
        return '<span style="color:#666;">➡️ 稳定</span>';
    }
  };

  // 构建字段趋势表格行
  const trendRows = fieldTrends.map(field => `
    <tr>
      <td>${field.fieldLabel}</td>
      <td>${field.totalCount}</td>
      <td>${field.avgCount.toFixed(1)}</td>
      <td>${trendIndicator(field.trend)}</td>
      <td>${field.changePercent >= 0 ? '+' : ''}${field.changePercent.toFixed(1)}%</td>
    </tr>
  `).join('');

  // 构建关注字段列表
  const attentionList = attentionFields.length > 0
    ? attentionFields.map(f => `<li><strong>${f.fieldLabel}</strong>：${f.reason}</li>`).join('')
    : '<li style="color:#666;">暂无需要特别关注的字段</li>';

  return `
<!DOCTYPE html>
<html lang="zh-CN">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>差异趋势分析报告</title>
  <script src="https://cdn.jsdelivr.net/npm/echarts@5.4.3/dist/echarts.min.js"></script>
  <style>
    * { margin: 0; padding: 0; box-sizing: border-box; }
    body {
      font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
      background: #f5f5f5;
      color: #333;
      line-height: 1.6;
      padding: 20px;
    }
    .container { max-width: 1200px; margin: 0 auto; }
    .header {
      background: linear-gradient(135deg, #1e3a5f 0%, #2d5a87 100%);
      color: white;
      padding: 24px;
      border-radius: 12px;
      margin-bottom: 24px;
    }
    .header h1 { font-size: 24px; margin-bottom: 8px; }
    .header .meta { font-size: 13px; opacity: 0.9; }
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
      box-shadow: 0 2px 8px rgba(0,0,0,0.08);
    }
    .summary-card .label { font-size: 13px; color: #666; margin-bottom: 8px; }
    .summary-card .value { font-size: 28px; font-weight: 700; }
    .summary-card .value.danger { color: #dc2626; }
    .summary-card .value.success { color: #22c55e; }
    .summary-card .value.warning { color: #f59e0b; }
    .card {
      background: white;
      border-radius: 12px;
      padding: 20px;
      box-shadow: 0 2px 8px rgba(0,0,0,0.08);
      margin-bottom: 24px;
    }
    .card h2 {
      font-size: 18px;
      margin-bottom: 16px;
      padding-bottom: 12px;
      border-bottom: 2px solid #f0f0f0;
    }
    .chart-container { width: 100%; height: 400px; }
    table {
      width: 100%;
      border-collapse: collapse;
      font-size: 14px;
    }
    th {
      background: #f8fafc;
      padding: 12px 16px;
      text-align: left;
      font-weight: 600;
      border-bottom: 2px solid #e5e7eb;
    }
    td {
      padding: 12px 16px;
      border-bottom: 1px solid #f0f0f0;
    }
    tr:hover { background: #f8fafc; }
    ul { padding-left: 20px; }
    ul li { margin-bottom: 8px; }
    .footer {
      text-align: center;
      padding: 20px;
      color: #666;
      font-size: 12px;
    }
    @media print {
      @page { size: A4 landscape; margin: 15mm; }
      .card { break-inside: avoid; }
    }
  </style>
</head>
<body>
  <div class="container">
    <div class="header">
      <h1>📊 差异趋势分析报告</h1>
      <div class="meta">
        分析时间：${new Date(trendResult.analyzedAt).toLocaleString('zh-CN')} |
        历史记录数：${historicalCount} 批次
      </div>
    </div>

    <div class="summary-cards">
      <div class="summary-card">
        <div class="label">历史批次</div>
        <div class="value">${historicalCount}</div>
      </div>
      <div class="summary-card">
        <div class="label">整体趋势</div>
        <div class="value ${overallTrend.totalTrend === 'increasing' ? 'danger' : overallTrend.totalTrend === 'decreasing' ? 'success' : ''}">
          ${overallTrend.totalTrend === 'increasing' ? '📈 上升' : overallTrend.totalTrend === 'decreasing' ? '📉 下降' : '➡️ 稳定'}
        </div>
      </div>
      <div class="summary-card">
        <div class="label">平均差异数/批次</div>
        <div class="value">${overallTrend.avgDifferencesPerBatch.toFixed(1)}</div>
      </div>
      <div class="summary-card">
        <div class="label">关注字段</div>
        <div class="value warning">${attentionFields.length}</div>
      </div>
    </div>

    <div class="card">
      <h2>📈 差异趋势折线图（Top 10 字段）</h2>
      <div id="chart-trend" class="chart-container"></div>
    </div>

    <div class="card">
      <h2>⚠️ 需要关注的字段</h2>
      <ul>${attentionList}</ul>
    </div>

    <div class="card">
      <h2>📋 各字段趋势详情</h2>
      <table>
        <thead>
          <tr>
            <th>字段</th>
            <th>总差异数</th>
            <th>平均差异/批次</th>
            <th>趋势方向</th>
            <th>变化率</th>
          </tr>
        </thead>
        <tbody>
          ${trendRows}
        </tbody>
      </table>
    </div>

    <div class="footer">
      病案首页 vs 医保结算清单 差异趋势分析 | 仅供内部参考
    </div>
  </div>

  <script>
    // 渲染趋势折线图
    document.addEventListener('DOMContentLoaded', function() {
      const chart = echarts.init(document.getElementById('chart-trend'));

      // 从服务器端注入的数据
      const chartData = ${JSON.stringify(chartData)};
      const timestamps = ${JSON.stringify(sortedTimestamps(fieldTrends))};

      const series = chartData.map((item, index) => ({
        name: item.fieldName,
        type: 'line',
        smooth: true,
        data: item.data,
        emphasis: { focus: 'series' }
      }));

      chart.setOption({
        tooltip: {
          trigger: 'axis',
          axisPointer: { type: 'cross' }
        },
        legend: {
          data: chartData.map(item => item.fieldName),
          top: 30
        },
        grid: {
          left: '3%',
          right: '4%',
          bottom: '10%',
          containLabel: true
        },
        xAxis: {
          type: 'category',
          boundaryGap: false,
          data: timestamps,
          axisLabel: { rotate: 30, fontSize: 11 }
        },
        yAxis: {
          type: 'value',
          name: '差异数'
        },
        dataZoom: [
          { type: 'inside', start: 0, end: 100 },
          { type: 'slider', start: 0, end: 100 }
        ],
        series
      });

      window.addEventListener('resize', function() {
        chart.resize();
      });
    });

    function sortedTimestamps(fieldTrends) {
      if (fieldTrends.length === 0) return [];
      return fieldTrends[0].dataPoints.map(d => {
        const date = new Date(d.timestamp);
        return date.toLocaleDateString('zh-CN', { month: 'short', day: 'numeric' });
      });
    }
  </script>
</body>
</html>`;
}

/**
 * 获取排序后的时间戳列表（供图表使用）
 */
function sortedTimestamps(fieldTrends: FieldTrend[]): string[] {
  if (fieldTrends.length === 0) return [];
  return fieldTrends[0].dataPoints.map(d => {
    const date = new Date(d.timestamp);
    return date.toLocaleDateString('zh-CN', { month: 'short', day: 'numeric' });
  });
}

/**
 * 导出趋势分析报告
 * @param trendResult 趋势分析结果
 * @param outputPath 输出文件路径
 */
export function exportTrendReport(
  trendResult: TrendAnalysisResult,
  outputPath: string
): void {
  const html = generateTrendReportHtml(trendResult);
  writeFileSync(outputPath, html, 'utf-8');
}