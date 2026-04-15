/**
 * 批量比对模式
 * 病案首页 vs 医保结算清单 字段级差异台账
 *
 * 支持目录内多组文件自动配对，并生成总览报告
 */

import { readdirSync, existsSync, mkdirSync, writeFileSync } from 'fs';
import { join, basename, extname } from 'path';
import { loadBoth } from '../data-loader/index.js';
import { runComparison } from '../comparison/comparison-engine.js';
import { generateHtmlReport } from '../report/html-reporter.js';
import { exportDifferencesCsv, exportUnmatchedCsv } from '../report/csv-exporter.js';
import { generateRemediations, groupByPriority } from '../report/remediation-advisor.js';
import { detectDataType, type DataFormat } from '../data-loader/index.js';
import { logger } from './logger.js';

export interface FilePair {
  homepage: string;
  insurance: string;
  name: string;
}

export interface BatchResult {
  pair: FilePair;
  success: boolean;
  result?: any;
  error?: string;
  reportPath?: string;
  csvPath?: string;
  unmatchedPath?: string;
}

export interface BatchSummary {
  totalPairs: number;
  successCount: number;
  failureCount: number;
  results: BatchResult[];
  totalRecords: number;
  totalDifferences: number;
  totalMatched: number;
  totalUnmatched: number;
}

/**
 * 根据文件名判断数据类型
 */
function determineFileType(filename: string): 'homepage' | 'insurance' | 'unknown' {
  const lower = filename.toLowerCase();

  // Homepage indicators
  if (lower.includes('home') || lower.includes('首页') || lower.includes('emr') || lower.includes('病案')) {
    return 'homepage';
  }

  // Insurance indicators
  if (lower.includes('insurance') || lower.includes('保险') || lower.includes('结算') ||
      lower.includes('claim') || lower.includes('清单') || lower.includes('yi') || lower.includes('yb')) {
    return 'insurance';
  }

  return 'unknown';
}

/**
 * 提取文件对的基本名称（去除 homepage/insurance 等后缀）
 */
function extractBaseName(filename: string): string {
  let name = basename(filename, extname(filename));
  // Remove common suffixes
  name = name.replace(/[_-]?(home|首页|emr|insurance|保险|结算|claim|清单|yi|yb)[_-]?/gi, '');
  // Clean up trailing separators
  name = name.replace(/[_-]+$/, '');
  return name || 'unnamed';
}

/**
 * 扫描目录，查找所有支持的数据文件
 */
function scanDirectory(dirPath: string): string[] {
  const supportedExtensions = ['.csv', '.xlsx', '.xls', '.json'];
  const files: string[] = [];

  try {
    const entries = readdirSync(dirPath, { withFileTypes: true });

    for (const entry of entries) {
      if (entry.isFile()) {
        const ext = extname(entry.name).toLowerCase();
        if (supportedExtensions.includes(ext)) {
          files.push(join(dirPath, entry.name));
        }
      }
    }
  } catch (error) {
    throw new Error(`无法读取目录: ${dirPath}`);
  }

  return files;
}

/**
 * 自动配对文件
 * 策略：
 * 1. 提取文件名中的基础名称
 * 2. 将 Homepage 和 Insurance 文件按基础名称分组
 * 3. 每组中只有一个 Homepage 和一个 Insurance 的视为一个配对
 */
export function autoPairFiles(dirPath: string): FilePair[] {
  const files = scanDirectory(dirPath);

  if (files.length === 0) {
    throw new Error(`目录中没有找到支持的数据文件: ${dirPath}`);
  }

  // Classify files
  const homepageFiles: string[] = [];
  const insuranceFiles: string[] = [];

  for (const file of files) {
    const filename = basename(file);

    // Try to detect from filename first
    let dataType = determineFileType(filename);

    // If still unknown, try content-based detection (for files with data)
    if (dataType === 'unknown') {
      dataType = detectDataType(file);
    }

    if (dataType === 'homepage') {
      homepageFiles.push(file);
    } else if (dataType === 'insurance') {
      insuranceFiles.push(file);
    } else {
      // Default: treat files with 'home' keyword as homepage, others as insurance
      if (filename.toLowerCase().includes('home') || filename.includes('首页')) {
        homepageFiles.push(file);
      } else {
        insuranceFiles.push(file);
      }
    }
  }

  // Pair files by base name
  const pairs: FilePair[] = [];
  const usedInsurance = new Set<string>();

  for (const hp of homepageFiles) {
    const hpBase = extractBaseName(hp).toLowerCase();

    // Find matching insurance file
    let matchedInsurance: string | null = null;

    for (const ins of insuranceFiles) {
      if (usedInsurance.has(ins)) continue;

      const insBase = extractBaseName(ins).toLowerCase();

      // Check if bases match
      if (hpBase === insBase || hpBase.includes(insBase) || insBase.includes(hpBase)) {
        matchedInsurance = ins;
        usedInsurance.add(ins);
        break;
      }
    }

    if (matchedInsurance) {
      pairs.push({
        homepage: hp,
        insurance: matchedInsurance,
        name: extractBaseName(hp) || 'unnamed',
      });
    } else {
      // No matching insurance found - try to match with any unused insurance
      for (const ins of insuranceFiles) {
        if (usedInsurance.has(ins)) continue;
        usedInsurance.add(ins);
        pairs.push({
          homepage: hp,
          insurance: ins,
          name: extractBaseName(hp) || 'unnamed',
        });
        break;
      }
    }
  }

  // If no pairs found using base name matching, try simple pairing
  if (pairs.length === 0 && homepageFiles.length > 0 && insuranceFiles.length > 0) {
    const minLen = Math.min(homepageFiles.length, insuranceFiles.length);
    for (let i = 0; i < minLen; i++) {
      pairs.push({
        homepage: homepageFiles[i],
        insurance: insuranceFiles[i],
        name: extractBaseName(homepageFiles[i]) || `pair${i + 1}`,
      });
    }
  }

  return pairs;
}

/**
 * 执行单组文件比对
 */
async function runSingleComparison(
  pair: FilePair,
  outputDir: string,
  options: {
    tolerance?: number;
    checkOrder?: boolean;
    anonymize?: boolean;
  }
): Promise<BatchResult> {
  const pairOutputDir = join(outputDir, pair.name);
  mkdirSync(pairOutputDir, { recursive: true });

  try {
    // Detect formats
    const homepageFormat = detectFormatFromPath(pair.homepage);
    const insuranceFormat = detectFormatFromPath(pair.insurance);

    // Load data
    const data = await loadBoth(
      pair.homepage,
      pair.insurance,
      homepageFormat as DataFormat,
      insuranceFormat as DataFormat
    );

    // Apply anonymization if enabled
    let anonymized = false;
    if (options.anonymize) {
      const { anonymizeHomePageRecords, anonymizeInsuranceRecords } = await import('../report/anonymize.js');
      data.homePageData = anonymizeHomePageRecords(data.homePageData, { enabled: true });
      data.insuranceData = anonymizeInsuranceRecords(data.insuranceData, { enabled: true });
      anonymized = true;
    }

    // Run comparison
    const result = runComparison(data.homePageData, data.insuranceData, {
      tolerance: options.tolerance,
      checkOrder: options.checkOrder,
    });

    // Generate HTML report
    const htmlReportPath = join(pairOutputDir, 'diff-report.html');
    const htmlContent = generateHtmlReport(result, {
      title: `病案首页 vs 医保结算清单 差异台账 - ${pair.name}`,
      anonymized,
    });
    writeFileSync(htmlReportPath, htmlContent, 'utf-8');

    // Export CSV
    const csvPath = join(pairOutputDir, 'diff-details.csv');
    exportDifferencesCsv(result, csvPath);

    // Export unmatched records
    let unmatchedPath: string | undefined;
    if (result.alignment.unmatchedHomePage.length > 0 || result.alignment.unmatchedInsurance.length > 0) {
      unmatchedPath = join(pairOutputDir, 'unmatched-records.csv');
      exportUnmatchedCsv(
        result.alignment.unmatchedHomePage,
        result.alignment.unmatchedInsurance,
        unmatchedPath
      );
    }

    return {
      pair,
      success: true,
      result: {
        totalPaired: result.summary.totalPaired,
        recordsIdentical: result.summary.recordsIdentical,
        totalDifferences: result.summary.totalDifferences,
        differencesByField: result.summary.differencesByField,
        unmatchedHomePage: result.alignment.unmatchedHomePage.length,
        unmatchedInsurance: result.alignment.unmatchedInsurance.length,
      },
      reportPath: htmlReportPath,
      csvPath,
      unmatchedPath,
    };
  } catch (error) {
    return {
      pair,
      success: false,
      error: error instanceof Error ? error.message : String(error),
    };
  }
}

/**
 * 根据文件路径检测格式
 */
function detectFormatFromPath(filePath: string): string {
  const ext = extname(filePath).toLowerCase();
  switch (ext) {
    case '.csv':
      return 'csv';
    case '.xlsx':
    case '.xls':
      return 'excel';
    case '.json':
      return 'json';
    default:
      return 'csv';
  }
}

/**
 * 执行批量比对
 */
export async function runBatchComparison(
  batchDir: string,
  outputDir: string,
  options: {
    tolerance?: number;
    checkOrder?: boolean;
    anonymize?: boolean;
  } = {}
): Promise<BatchSummary> {
  // Scan and pair files
  const pairs = autoPairFiles(batchDir);

  if (pairs.length === 0) {
    throw new Error(`在目录中未找到匹配的文件对: ${batchDir}`);
  }

  logger.info(`找到 ${pairs.length} 个文件对`);
  console.log('');

  // Ensure output directory exists
  mkdirSync(outputDir, { recursive: true });

  // Execute comparisons
  const results: BatchResult[] = [];
  let totalRecords = 0;
  let totalDifferences = 0;
  let totalMatched = 0;
  let totalUnmatched = 0;

  for (let i = 0; i < pairs.length; i++) {
    const pair = pairs[i];
    logger.info(`[${i + 1}/${pairs.length}] 比对: ${pair.name}`);
    logger.kv('首页', basename(pair.homepage));
    logger.kv('结算', basename(pair.insurance));

    const result = await runSingleComparison(pair, outputDir, options);
    results.push(result);

    if (result.success) {
      totalRecords += result.result.totalPaired;
      totalDifferences += result.result.totalDifferences;
      totalMatched += result.result.recordsIdentical;
      totalUnmatched += result.result.unmatchedHomePage + result.result.unmatchedInsurance;

      logger.success(`  完成: ${result.result.totalPaired} 条记录, ${result.result.totalDifferences} 处差异`);
      if (result.reportPath) {
        logger.secondary(`  报告: ${result.reportPath}`);
      }
    } else {
      logger.error(`  失败: ${result.error}`);
    }
    console.log('');
  }

  // Generate overview report
  generateOverviewReport(results, outputDir);

  return {
    totalPairs: pairs.length,
    successCount: results.filter(r => r.success).length,
    failureCount: results.filter(r => !r.success).length,
    results,
    totalRecords,
    totalDifferences,
    totalMatched,
    totalUnmatched,
  };
}

/**
 * 生成总览 HTML 报告
 */
function generateOverviewReport(results: BatchResult[], outputDir: string): void {
  const successResults = results.filter(r => r.success);

  // Calculate statistics
  const totalPairs = results.length;
  const successfulPairs = successResults.length;
  const failedPairs = totalPairs - successfulPairs;

  let totalRecords = 0;
  let totalDifferences = 0;
  let totalMatched = 0;
  let totalUnmatched = 0;
  const fieldStats: Record<string, number> = {};

  for (const r of successResults) {
    if (r.success && r.result) {
      totalRecords += r.result.totalPaired;
      totalDifferences += r.result.totalDifferences;
      totalMatched += r.result.recordsIdentical;
      totalUnmatched += r.result.unmatchedHomePage + r.result.unmatchedInsurance;

      // Aggregate field stats
      for (const [field, count] of Object.entries(r.result.differencesByField || {})) {
        fieldStats[field] = (fieldStats[field] || 0) + (count as number);
      }
    }
  }

  // Build HTML
  const html = `<!DOCTYPE html>
<html lang="zh-CN">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>批量比对总览报告</title>
  <script src="https://cdn.jsdelivr.net/npm/echarts@5.4.3/dist/echarts.min.js"></script>
  <style>
    * { margin: 0; padding: 0; box-sizing: border-box; }
    body {
      font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif;
      background: #f5f7fa;
      padding: 20px;
      color: #333;
    }
    .container { max-width: 1200px; margin: 0 auto; }
    h1 {
      text-align: center;
      color: #1a1a2e;
      margin-bottom: 30px;
      padding-bottom: 15px;
      border-bottom: 3px solid #4a90d9;
    }
    .summary-cards {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(200px, 1fr));
      gap: 20px;
      margin-bottom: 30px;
    }
    .card {
      background: white;
      border-radius: 10px;
      padding: 20px;
      box-shadow: 0 2px 8px rgba(0,0,0,0.08);
      text-align: center;
    }
    .card-title {
      font-size: 14px;
      color: #666;
      margin-bottom: 10px;
    }
    .card-value {
      font-size: 32px;
      font-weight: bold;
      color: #1a1a2e;
    }
    .card-value.success { color: #52c41a; }
    .card-value.warning { color: #faad14; }
    .card-value.danger { color: #ff4d4f; }
    .chart-container {
      background: white;
      border-radius: 10px;
      padding: 20px;
      margin-bottom: 30px;
      box-shadow: 0 2px 8px rgba(0,0,0,0.08);
    }
    .chart-title {
      font-size: 16px;
      font-weight: 600;
      margin-bottom: 15px;
      color: #333;
    }
    .chart-wrapper { height: 300px; }
    table {
      width: 100%;
      border-collapse: collapse;
      background: white;
      border-radius: 10px;
      overflow: hidden;
      box-shadow: 0 2px 8px rgba(0,0,0,0.08);
    }
    th {
      background: #4a90d9;
      color: white;
      padding: 12px 15px;
      text-align: left;
      font-weight: 600;
    }
    td {
      padding: 12px 15px;
      border-bottom: 1px solid #f0f0f0;
    }
    tr:last-child td { border-bottom: none; }
    tr:hover { background: #fafafa; }
    .status-success {
      background: #f6ffed;
      color: #52c41a;
      padding: 4px 10px;
      border-radius: 4px;
      font-size: 12px;
    }
    .status-failure {
      background: #fff2f0;
      color: #ff4d4f;
      padding: 4px 10px;
      border-radius: 4px;
      font-size: 12px;
    }
    a { color: #4a90d9; text-decoration: none; }
    a:hover { text-decoration: underline; }
    .footer {
      text-align: center;
      margin-top: 30px;
      color: #999;
      font-size: 12px;
    }
  </style>
</head>
<body>
  <div class="container">
    <h1>📊 批量比对总览报告</h1>

    <div class="summary-cards">
      <div class="card">
        <div class="card-title">文件对总数</div>
        <div class="card-value">${totalPairs}</div>
      </div>
      <div class="card">
        <div class="card-title">成功</div>
        <div class="card-value success">${successfulPairs}</div>
      </div>
      <div class="card">
        <div class="card-title">失败</div>
        <div class="card-value danger">${failedPairs}</div>
      </div>
      <div class="card">
        <div class="card-title">总记录数</div>
        <div class="card-value">${totalRecords}</div>
      </div>
      <div class="card">
        <div class="card-title">完全匹配</div>
        <div class="card-value success">${totalMatched}</div>
      </div>
      <div class="card">
        <div class="card-title">总差异数</div>
        <div class="card-value warning">${totalDifferences}</div>
      </div>
    </div>

    <div class="chart-container">
      <div class="chart-title">差异类型分布</div>
      <div id="typeChart" class="chart-wrapper"></div>
    </div>

    <div class="chart-container">
      <div class="chart-title">各文件对差异数量</div>
      <div id="pairChart" class="chart-wrapper"></div>
    </div>

    <h2 style="margin: 20px 0; color: #333;">详细结果</h2>
    <table>
      <thead>
        <tr>
          <th>序号</th>
          <th>文件对名称</th>
          <th>首页文件</th>
          <th>结算文件</th>
          <th>记录数</th>
          <th>匹配数</th>
          <th>差异数</th>
          <th>状态</th>
          <th>报告</th>
        </tr>
      </thead>
      <tbody>
        ${results.map((r, i) => {
          const statusClass = r.success ? 'status-success' : 'status-failure';
          const statusText = r.success ? '成功' : '失败';
          const reportLink = r.success && r.reportPath
            ? `<a href="${encodeURIComponent(r.pair.name + '/diff-report.html')}">查看</a>`
            : '-';
          return `
          <tr>
            <td>${i + 1}</td>
            <td>${r.pair.name}</td>
            <td>${basename(r.pair.homepage)}</td>
            <td>${basename(r.pair.insurance)}</td>
            <td>${r.success ? r.result.totalPaired : '-'}</td>
            <td>${r.success ? r.result.recordsIdentical : '-'}</td>
            <td>${r.success ? r.result.totalDifferences : '-'}</td>
            <td><span class="${statusClass}">${statusText}</span></td>
            <td>${reportLink}</td>
          </tr>`;
        }).join('\n')}
      </tbody>
    </table>

    <div class="footer">
      生成时间: ${new Date().toLocaleString('zh-CN')}
    </div>
  </div>

  <script>
    // 差异类型分布饼图
    const typeChart = echarts.init(document.getElementById('typeChart'));
    typeChart.setOption({
      tooltip: { trigger: 'item' },
      legend: { bottom: 0 },
      series: [{
        type: 'pie',
        radius: ['40%', '70%'],
        avoidLabelOverlap: false,
        itemStyle: { borderRadius: 10, borderColor: '#fff', borderWidth: 2 },
        label: { show: true, formatter: '{b}: {c} ({d}%)' },
        data: [
          { value: ${totalDifferences}, name: '有差异记录', itemStyle: { color: '#faad14' } },
          { value: ${totalMatched}, name: '完全匹配', itemStyle: { color: '#52c41a' } },
          { value: ${totalUnmatched}, name: '未匹配', itemStyle: { color: '#ff4d4f' } }
        ]
      }]
    });

    // 各文件对差异数量柱状图
    const pairChart = echarts.init(document.getElementById('pairChart'));
    const pairData = ${JSON.stringify(successResults.map(r => ({
      name: r.pair.name,
      differences: r.result?.totalDifferences || 0,
      matched: r.result?.recordsIdentical || 0
    })))};
    pairChart.setOption({
      tooltip: { trigger: 'axis' },
      legend: { data: ['差异数', '匹配数'], bottom: 0 },
      xAxis: {
        type: 'category',
        data: pairData.map(d => d.name),
        axisLabel: { rotate: 30 }
      },
      yAxis: { type: 'value' },
      series: [
        { name: '差异数', type: 'bar', data: pairData.map(d => d.differences), itemStyle: { color: '#faad14' } },
        { name: '匹配数', type: 'bar', data: pairData.map(d => d.matched), itemStyle: { color: '#52c41a' } }
      ]
    });

    window.addEventListener('resize', () => {
      typeChart.resize();
      pairChart.resize();
    });
  </script>
</body>
</html>`;

  writeFileSync(join(outputDir, 'batch-overview.html'), html, 'utf-8');
}

/**
 * 打印批量比对摘要
 */
export function printBatchSummary(summary: BatchSummary): void {
  console.log('');
  logger.section('批量比对完成');
  console.log('');

  const successRate = summary.totalPairs > 0
    ? ((summary.successCount / summary.totalPairs) * 100).toFixed(1)
    : '0';

  logger.kv('文件对总数', summary.totalPairs.toString());
  logger.kv('成功', summary.successCount.toString());
  logger.kv('失败', summary.failureCount.toString());
  logger.kv('成功率', `${successRate}%`);
  console.log('');
  logger.info('─'.repeat(60));
  console.log('');

  logger.kv('总记录数', summary.totalRecords.toString());
  logger.kv('完全匹配', summary.totalMatched.toString());
  logger.kv('总差异数', summary.totalDifferences.toString());
  logger.kv('未匹配记录', summary.totalUnmatched.toString());
  console.log('');

  // Show detailed results table
  if (summary.results.length > 0) {
    logger.info('详细结果:');
    console.log('');

    for (let i = 0; i < summary.results.length; i++) {
      const r = summary.results[i];
      const icon = r.success ? '✓' : '✗';
      const status = r.success ? '成功' : '失败';
      const details = r.success
        ? `${r.result.totalPaired}条记录, ${r.result.totalDifferences}处差异`
        : r.error || '';

      console.log(`  ${icon} [${i + 1}] ${r.pair.name}: ${status} - ${details}`);
    }
  }
}
