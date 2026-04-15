/**
 * CLI 入口与主命令
 * 病案首页 vs 医保结算清单 字段级差异台账
 *
 * 使用 Commander.js 定义 CLI 命令和参数
 */

import { Command } from 'commander';
import { readFileSync, writeFileSync, mkdirSync, existsSync } from 'fs';
import { join, dirname } from 'path';
import { fileURLToPath } from 'url';
import { config } from 'dotenv';
import { runInteractiveComparison } from './interactive-cli.js';
import { logger, logStage, logStageComplete, logDataLoaded, logAlignmentResult, logReportGenerated } from './logger.js';
import { runBatchComparison, printBatchSummary } from './batch.js';

// 获取当前文件目录（ESM 模式）
const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

// 版本号（从 package.json 读取）
const VERSION = '1.0.0';

// 尝试加载 .env 文件（项目根目录）
function loadEnvFile(): void {
  try {
    // 尝试从项目根目录加载 .env 文件
    const envPath = join(__dirname, '..', '..', '.env');
    if (existsSync(envPath)) {
      config({ path: envPath });
    }
  } catch {
    // .env 加载失败，不阻塞主流程
  }
}

// 初始化 dotenv（尽早加载）
loadEnvFile();

/**
 * 配置加载优先级（从低到高）：
 * 1. 默认值
 * 2. .env 环境变量
 * 3. 配置文件（config/default-config.json 或 --config 指定）
 * 4. CLI 命令行参数
 */
interface CLIConfig {
  homepage?: string;
  insurance?: string;
  output?: string;
  homepageFormat?: string;
  insuranceFormat?: string;
  tolerance?: number;
  anonymize?: boolean;
  checkOrder?: boolean;
  customMapping?: string;
  configPath?: string;
}

/**
 * 从环境变量加载配置
 */
function loadConfigFromEnv(): Partial<CLIConfig> {
  const config: Partial<CLIConfig> = {};

  // 从环境变量读取（如果有的话）
  if (process.env.HOME_PAGE_PATH) {
    config.homepage = process.env.HOME_PAGE_PATH;
  }
  if (process.env.INSURANCE_PATH) {
    config.insurance = process.env.INSURANCE_PATH;
  }
  if (process.env.OUTPUT_DIR) {
    config.output = process.env.OUTPUT_DIR;
  }
  if (process.env.HOME_PAGE_FORMAT) {
    config.homepageFormat = process.env.HOME_PAGE_FORMAT;
  }
  if (process.env.INSURANCE_FORMAT) {
    config.insuranceFormat = process.env.INSURANCE_FORMAT;
  }
  if (process.env.TOLERANCE) {
    config.tolerance = parseFloat(process.env.TOLERANCE);
  }
  if (process.env.ANONYMIZE) {
    config.anonymize = process.env.ANONYMIZE === 'true';
  }
  if (process.env.CHECK_ORDER) {
    config.checkOrder = process.env.CHECK_ORDER === 'true';
  }
  if (process.env.CUSTOM_MAPPING_PATH) {
    config.customMapping = process.env.CUSTOM_MAPPING_PATH;
  }
  if (process.env.CONFIG_PATH) {
    config.configPath = process.env.CONFIG_PATH;
  }

  return config;
}

/**
 * 从配置文件加载配置
 * @param configPath 配置文件路径（如果为 undefined，则使用默认路径）
 */
function loadConfigFromFile(configPath?: string): Partial<CLIConfig> {
  // 确定配置文件路径
  const finalPath = configPath || join(__dirname, '..', '..', 'config', 'default-config.json');

  try {
    if (existsSync(finalPath)) {
      const fileContent = readFileSync(finalPath, 'utf-8');
      const fileConfig = JSON.parse(fileContent);

      // 映射配置文件格式到 CLIConfig 格式
      const config: Partial<CLIConfig> = {};
      if (fileConfig.output) config.output = fileConfig.output;
      if (fileConfig.homepageFormat) config.homepageFormat = fileConfig.homepageFormat;
      if (fileConfig.insuranceFormat) config.insuranceFormat = fileConfig.insuranceFormat;
      if (fileConfig.tolerance !== undefined) config.tolerance = fileConfig.tolerance;
      if (fileConfig.anonymize !== undefined) config.anonymize = fileConfig.anonymize;
      if (fileConfig.checkOrder !== undefined) config.checkOrder = fileConfig.checkOrder;
      if (fileConfig.customMapping) config.customMapping = fileConfig.customMapping;

      return config;
    }
  } catch {
    // 配置文件加载失败，使用默认值
  }
  return {};
}

/**
 * 合并配置（后面的参数优先级更高）
 * 优先级：默认值 < .env < 配置文件 < CLI参数
 */
function mergeConfig(
  defaultConfig: Partial<CLIConfig>,
  envConfig: Partial<CLIConfig>,
  fileConfig: Partial<CLIConfig>,
  cliConfig: Partial<CLIConfig>
): CLIConfig {
  return {
    homepage: cliConfig.homepage ?? fileConfig.homepage ?? envConfig.homepage ?? defaultConfig.homepage,
    insurance: cliConfig.insurance ?? fileConfig.insurance ?? envConfig.insurance ?? defaultConfig.insurance,
    output: cliConfig.output ?? fileConfig.output ?? envConfig.output ?? defaultConfig.output ?? './output',
    homepageFormat: cliConfig.homepageFormat ?? fileConfig.homepageFormat ?? envConfig.homepageFormat ?? defaultConfig.homepageFormat ?? 'csv',
    insuranceFormat: cliConfig.insuranceFormat ?? fileConfig.insuranceFormat ?? envConfig.insuranceFormat ?? defaultConfig.insuranceFormat ?? 'csv',
    tolerance: cliConfig.tolerance ?? fileConfig.tolerance ?? envConfig.tolerance ?? defaultConfig.tolerance ?? 0,
    anonymize: cliConfig.anonymize ?? fileConfig.anonymize ?? envConfig.anonymize ?? defaultConfig.anonymize ?? false,
    checkOrder: cliConfig.checkOrder ?? fileConfig.checkOrder ?? envConfig.checkOrder ?? defaultConfig.checkOrder ?? false,
    customMapping: cliConfig.customMapping ?? fileConfig.customMapping ?? envConfig.customMapping ?? defaultConfig.customMapping,
    configPath: cliConfig.configPath ?? fileConfig.configPath ?? envConfig.configPath,
  };
}

/**
 * 创建 CLI 程序
 */
export function createCLI(): Command {
  const program = new Command();

  // 加载配置（优先级：CLI参数 > 配置文件 > .env > 默认值）
  // 注意：CLI 参数尚未解析，这里先加载 .env 和默认配置文件
  const envConfig = loadConfigFromEnv();
  const defaultFileConfig = loadConfigFromFile(envConfig.configPath);

  program
    .name('emr-insurance-diff')
    .description('病案首页 vs 医保结算清单 字段级差异台账\n对病案首页与医保结算清单进行字段级逐项比对，生成差异台账和整改建议清单')
    .version(VERSION)
    .option('-H, --homepage <path>', '病案首页文件路径（CSV/Excel/JSON）或 clipboard（从剪贴板读取）')
    .option('-I, --insurance <path>', '医保结算清单文件路径（CSV/Excel/JSON）或 clipboard')
    .option('-O, --output <dir>', '报告输出目录', defaultFileConfig.output || envConfig.output || './output')
    .option('--homepage-format <format>', '首页文件格式: csv, excel, json, clipboard', defaultFileConfig.homepageFormat || envConfig.homepageFormat || 'csv')
    .option('--insurance-format <format>', '结算清单文件格式: csv, excel, json, clipboard', defaultFileConfig.insuranceFormat || envConfig.insuranceFormat || 'csv')
    .option('-M, --custom-mapping <path>', '自定义字段映射文件路径（JSON）')
    .option('-T, --tolerance <number>', '数值容差（默认 0）', (val) => parseFloat(val), defaultFileConfig.tolerance ?? envConfig.tolerance ?? 0)
    .option('-A, --anonymize', '对输出数据进行脱敏处理', false)
    .option('--check-order', '检查列表字段顺序（诊断顺序、手术操作顺序）', false)
    .option('--interactive', '使用交互式输入模式', false)
    .option('--batch <dir>', '批量比对模式：指定包含多组文件的目录')
    .option('--save-trend', '保存本次比对结果到趋势历史记录')
    .option('--view-trend', '查看差异趋势分析报告')
    .option('-C, --config <path>', '指定配置文件路径（默认: config/default-config.json）', defaultFileConfig.configPath || envConfig.configPath)
    .hook('preAction', (thisCommand) => {
      // 显示欢迎信息
      console.log('');
      logger.section('病案首页 vs 医保结算清单 差异台账');
      console.log('');
    });

  return program;
}

/**
 * 解析参数并执行比对
 */
export async function runComparisonFromCLI(options: {
  homepage?: string;
  insurance?: string;
  output?: string;
  homepageFormat?: string;
  insuranceFormat?: string;
  customMapping?: string;
  tolerance?: number;
  anonymize?: boolean;
  checkOrder?: boolean;
  interactive?: boolean;
  batch?: string;
  configPath?: string;
  saveTrend?: boolean;
  viewTrend?: boolean;
}): Promise<void> {
  const {
    homepage,
    insurance,
    output = './output',
    homepageFormat = 'csv',
    insuranceFormat = 'csv',
    customMapping,
    tolerance = 0,
    anonymize = false,
    checkOrder = false,
    interactive = false,
    batch,
    configPath,
    saveTrend = false,
    viewTrend = false,
  } = options;

  // 记录配置来源（用于调试/日志）
  const configSources: string[] = [];
  if (configPath) {
    configSources.push(`配置文件: ${configPath}`);
  }
  if (process.env.HOME_PAGE_PATH || process.env.INSURANCE_PATH) {
    configSources.push('.env 环境变量');
  }

  // 交互式模式（增强版：支持中途返回和结果预览）
  if (interactive) {
    const result = await runInteractiveComparison();
    if (result.cancelled) {
      console.log('\n[取消] 用户取消了操作\n');
      return;
    }
    if (!result.config) {
      console.log('\n[错误] 交互式配置不完整\n');
      return;
    }
    // 使用交互式配置执行比对（直接使用配置对象的值）
    // 注意：交互式模式返回的配置优先于 CLI 参数
    Object.assign(options, {
      homepage: result.config.homepage,
      insurance: result.config.insurance,
      homepageFormat: result.config.homepageFormat,
      insuranceFormat: result.config.insuranceFormat,
      output: result.config.output,
      customMapping: result.config.customMapping,
      tolerance: result.config.tolerance,
      anonymize: result.config.anonymize,
      checkOrder: result.config.checkOrder,
    });
  }

  // 批量模式
  if (batch) {
    const batchOutput = output || './batch-output';
    logger.info(`批量比对模式`);
    logger.kv('目录', batch);
    logger.kv('输出', batchOutput);
    console.log('');

    try {
      const summary = await runBatchComparison(batch, batchOutput, {
        tolerance,
        checkOrder,
        anonymize,
      });
      printBatchSummary(summary);
    } catch (error) {
      logger.error('批量比对失败：');
      if (error instanceof Error) {
        logger.error(error.message);
      }
      process.exit(1);
    }
    return;
  }

  // 趋势分析模式
  if (viewTrend) {
    const { loadHistoricalResults, computeTrends, exportTrendReport } = await import('../report/index.js');

    logger.section('差异趋势分析');
    console.log('');

    const rawRecords = loadHistoricalResults();
    // 确保 records 是数组类型
    const records = Array.isArray(rawRecords) ? rawRecords : (rawRecords ? [rawRecords] : []);
    if (records.length === 0) {
      logger.warn('暂无历史记录，无法进行趋势分析');
      logger.info('请先运行比对并使用 --save-trend 保存结果');
      console.log('');
      return;
    }

    console.log(`  历史记录数：${records.length} 批次`);
    console.log('');

    const trendResult = computeTrends(records);

    logger.info('趋势分析结果：');
    console.log(`  整体趋势：${trendResult.overallTrend.totalTrend === 'increasing' ? '📈 上升' : trendResult.overallTrend.totalTrend === 'decreasing' ? '📉 下降' : '➡️ 稳定'}`);
    console.log(`  平均差异数/批次：${trendResult.overallTrend.avgDifferencesPerBatch.toFixed(1)}`);
    console.log(`  需要关注的字段：${trendResult.attentionFields.length} 个`);
    console.log('');

    if (trendResult.attentionFields.length > 0) {
      logger.info('关注字段：');
      trendResult.attentionFields.forEach(f => {
        console.log(`  - ${f.fieldLabel}：${f.reason}`);
      });
      console.log('');
    }

    // 生成趋势报告
    const trendOutputPath = join(output, 'trend-report.html');
    exportTrendReport(trendResult, trendOutputPath);
    logger.success(`趋势报告已生成：${trendOutputPath}`);

    logger.section('趋势分析完成');
    console.log('');
    return;
  }

  // 验证必需参数
  if (!homepage || !insurance) {
    console.error('[错误] 必须指定 --homepage 和 --insurance 参数');
    console.error('[用法] emr-insurance-diff --homepage <首页文件> --insurance <结算清单文件>\n');
    console.error('[帮助] 运行 emr-insurance-diff --help 查看详细用法\n');
    process.exit(1);
  }

  // 确保输出目录存在
  if (!existsSync(output)) {
    mkdirSync(output, { recursive: true });
  }

  console.log('');
    logger.section('参数配置');
    logger.kv('病案首页', homepage);
    logger.kv('结算清单', insurance);
    logger.kv('输出目录', output);
    logger.kv('首页格式', homepageFormat);
    logger.kv('结算清单格式', insuranceFormat);
    logger.kv('数值容差', tolerance.toString());
    if (customMapping) logger.kv('自定义映射', customMapping);
    if (anonymize) logger.kv('脱敏处理', '开启');
    if (checkOrder) logger.kv('顺序检查', '开启');
    console.log('');

  try {
    // 动态导入模块（延迟加载，依赖 npm install）
    const { loadBoth } = await import('../data-loader/index.js');
    const { runComparison } = await import('../comparison/comparison-engine.js');
    const { generateHtmlReport } = await import('../report/html-reporter.js');
    const { exportDifferencesCsv, exportUnmatchedCsv } = await import('../report/csv-exporter.js');
    const { generateRemediations, groupByPriority, groupByDepartment } = await import('../report/remediation-advisor.js');

    // Step 1: 加载数据
    logStage('load', '正在加载病案首页数据...');
    const data = await loadBoth(
      homepage,
      insurance,
      homepageFormat as 'csv' | 'excel' | 'json' | 'clipboard',
      insuranceFormat as 'csv' | 'excel' | 'json' | 'clipboard'
    );
    logDataLoaded(data.homePageData.length, '首页');
    logDataLoaded(data.insuranceData.length, '结算清单');
    console.log('');

    // 应用脱敏处理
    let anonymized = false;
    if (anonymize) {
      logStage('anonymize', '正在对数据进行脱敏处理...');
      const { anonymizeHomePageRecords, anonymizeInsuranceRecords } = await import('../report/anonymize.js');
      data.homePageData = anonymizeHomePageRecords(data.homePageData, { enabled: true });
      data.insuranceData = anonymizeInsuranceRecords(data.insuranceData, { enabled: true });
      anonymized = true;
      logger.success('数据脱敏完成');
      console.log('');
    }

    // Step 2: 执行比对
    logStage('align', '正在对齐记录...');
    const result = runComparison(data.homePageData, data.insuranceData, {
      tolerance,
      checkOrder,
    });
    logStageComplete('align', `对齐完成`);
    console.log('');

    logStage('compare', '正在检测字段级差异...');
    console.log(`  发现 ${result.summary.totalDifferences} 处差异`);
    logAlignmentResult(
      result.summary.totalPaired,
      result.alignment.unmatchedHomePage.length,
      result.alignment.unmatchedInsurance.length
    );
    console.log('');

    // Step 3: 生成整改建议
    logStage('compare', '正在生成整改建议...');
    const remediations = generateRemediations(result.allDifferences);
    const byPriority = groupByPriority(remediations);
    const byDepartment = groupByDepartment(remediations);
    console.log(`  生成 ${remediations.length} 条整改建议`);
    logger.list([
      `高优先级: ${byPriority.high.length} 条`,
      `中优先级: ${byPriority.medium.length} 条`,
      `低优先级: ${byPriority.low.length} 条`,
    ]);
    console.log('');

    // Step 4: 生成报告
    logStage('report', '正在生成差异台账报告...');

    // 生成 HTML 报告
    const htmlReportPath = join(output, 'diff-report.html');
    const htmlContent = generateHtmlReport(result, {
      title: '病案首页 vs 医保结算清单 差异台账',
      anonymized,
    });
    writeFileSync(htmlReportPath, htmlContent, 'utf-8');
    logger.success(`HTML 报告: ${htmlReportPath}`);

    // 导出 CSV 明细
    const csvPath = join(output, 'diff-details.csv');
    const csvResult = exportDifferencesCsv(result, csvPath);
    logger.success(`CSV 明细: ${csvPath}`);

    // 导出未匹配记录
    let unmatchedPath: string | undefined;
    if (result.alignment.unmatchedHomePage.length > 0 || result.alignment.unmatchedInsurance.length > 0) {
      unmatchedPath = join(output, 'unmatched-records.csv');
      exportUnmatchedCsv(
        result.alignment.unmatchedHomePage,
        result.alignment.unmatchedInsurance,
        unmatchedPath
      );
      logger.success(`未匹配记录: ${unmatchedPath}`);
    }

    logReportGenerated(htmlReportPath, csvPath);
    console.log('');

    // Step 5: 保存到趋势历史（如果指定了 --save-trend）
    if (saveTrend) {
      logStage('trend', '正在保存到趋势历史...');
      const { saveResultToHistory } = await import('../report/index.js');
      const trendRecord = saveResultToHistory(result);
      logger.success(`已保存到趋势历史：${trendRecord.name}`);
      console.log('');
    }

    // 打印汇总统计
    logger.printSummary({
      totalRecords: result.summary.totalPaired,
      matchedRecords: result.summary.recordsIdentical,
      unmatchedHomePage: result.alignment.unmatchedHomePage.length,
      unmatchedInsurance: result.alignment.unmatchedInsurance.length,
      totalDifferences: result.summary.totalDifferences,
      severeDifferences: byPriority.high.length,
      moderateDifferences: byPriority.medium.length,
      minorDifferences: byPriority.low.length,
      fieldStats: Object.entries(result.summary.differencesByField).map(([field, count]) => ({ field, count })),
    });

    logger.section('比对完成');
    console.log('请查看 HTML 报告获取详细差异信息和整改建议。');
    console.log('');

  } catch (error) {
    logger.error('比对执行失败：');
    if (error instanceof Error) {
      logger.error(error.message);
      // 提供可能的解决方案
      if (error.message.includes('找不到模块') || error.message.includes('Cannot find module')) {
        logger.warn('请先运行 npm install 安装依赖：');
        logger.info('  cd emr-insurance-diff-ledger && npm install');
      }
    } else {
      console.error(error);
    }
    process.exit(1);
  }
}

/**
 * 主入口
 */
async function main(): Promise<void> {
  const program = createCLI();

  // 解析命令行参数
  program.parse(process.argv);

  // 获取解析后的选项
  const options = program.opts();

  // 如果没有提供任何参数，显示帮助信息
  if (process.argv.length === 2) {
    program.help();
    return;
  }

  // 执行比对
  await runComparisonFromCLI({
    homepage: options.homepage,
    insurance: options.insurance,
    output: options.output,
    homepageFormat: options.homepageFormat,
    insuranceFormat: options.insuranceFormat,
    customMapping: options.customMapping,
    tolerance: options.tolerance,
    anonymize: options.anonymize,
    checkOrder: options.checkOrder,
    interactive: options.interactive,
    batch: options.batch,
    configPath: options.config,
    saveTrend: options.saveTrend,
    viewTrend: options.viewTrend,
  });
}

// 直接运行时执行主入口
main().catch((error) => {
  console.error('[Fatal Error]', error);
  process.exit(1);
});
