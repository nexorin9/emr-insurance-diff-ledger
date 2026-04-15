/**
 * CLI 交互式比对模式
 * 病案首页 vs 医保结算清单 字段级差异台账
 *
 * 增强版交互式 CLI，支持中途返回修改和结果预览
 */

import inquirer, { QuestionCollection } from 'inquirer';
import { existsSync } from 'fs';
import { DataFormat } from '../data-loader/index.js';
import { logger } from './logger.js';
import { runComparison } from '../comparison/comparison-engine.js';
import { loadBoth } from '../data-loader/index.js';
import { generateRemediations, groupByPriority, groupByDepartment } from '../report/remediation-advisor.js';

// ============ 类型定义 ============

export interface InteractiveConfig {
  /** 病案首页文件路径或 'clipboard' */
  homepage: string;
  /** 病案首页文件格式 */
  homepageFormat: DataFormat;
  /** 医保结算清单文件路径或 'clipboard' */
  insurance: string;
  /** 医保结算清单文件格式 */
  insuranceFormat: DataFormat;
  /** 输出目录 */
  output: string;
  /** 自定义映射文件路径（可选） */
  customMapping?: string;
  /** 数值容差 */
  tolerance: number;
  /** 是否脱敏 */
  anonymize: boolean;
  /** 是否检查顺序 */
  checkOrder: boolean;
}

/** 步骤返回结果 */
interface StepResult<T = Partial<InteractiveConfig>> {
  /** 返回的配置 */
  config?: T;
  /** 是否返回上一步 */
  back?: boolean;
  /** 是否取消 */
  cancel?: boolean;
}

// ============ 工具函数 ============

function validateFilePath(path: string): boolean | string {
  if (path === 'clipboard') return true;
  if (!existsSync(path)) {
    return `文件不存在: ${path}`;
  }
  return true;
}

// ============ 步骤处理函数 ============

/**
 * 步骤1: 选择首页文件
 */
async function stepHomepage(currentConfig: Partial<InteractiveConfig>): Promise<StepResult> {
  const questions: QuestionCollection = [
    {
      type: 'list',
      name: 'homepageSource',
      message: '【步骤1/5】请选择病案首页数据输入方式：',
      choices: [
        { name: '从文件导入（CSV/Excel/JSON）', value: 'file' },
        { name: '从剪贴板粘贴 JSON 数据', value: 'clipboard' },
      ],
      default: 'file',
    },
  ];

  const { homepageSource } = await inquirer.prompt(questions);

  if (homepageSource === 'clipboard') {
    return { config: { homepage: 'clipboard', homepageFormat: 'clipboard' } };
  }

  // 文件模式
  const fileQuestions: QuestionCollection = [
    {
      type: 'input',
      name: 'homepagePath',
      message: '请输入病案首页文件路径：',
      default: currentConfig.homepage && currentConfig.homepage !== 'clipboard' ? currentConfig.homepage : undefined,
      validate: (input: string) => {
        if (!input || input.trim() === '') {
          return '请输入有效的文件路径';
        }
        return validateFilePath(input.trim());
      },
    },
    {
      type: 'list',
      name: 'homepageFormat',
      message: '请选择文件格式：',
      choices: [
        { name: 'CSV（.csv）', value: 'csv' },
        { name: 'Excel（.xlsx/.xls）', value: 'excel' },
        { name: 'JSON（.json）', value: 'json' },
      ],
      default: currentConfig.homepageFormat || 'csv',
    },
  ];

  const answers = await inquirer.prompt(fileQuestions);
  return {
    config: {
      homepage: answers.homepagePath.trim(),
      homepageFormat: answers.homepageFormat as DataFormat,
    },
  };
}

/**
 * 步骤2: 选择结算清单
 */
async function stepInsurance(currentConfig: Partial<InteractiveConfig>): Promise<StepResult> {
  const questions: QuestionCollection = [
    {
      type: 'list',
      name: 'insuranceSource',
      message: '【步骤2/5】请选择医保结算清单数据输入方式：',
      choices: [
        { name: '从文件导入（CSV/Excel/JSON）', value: 'file' },
        { name: '从剪贴板粘贴 JSON 数据', value: 'clipboard' },
        { name: '← 返回上一步', value: 'back' },
      ],
      default: 'file',
    },
  ];

  const { insuranceSource } = await inquirer.prompt(questions);

  if (insuranceSource === 'back') {
    return { back: true };
  }
  if (insuranceSource === 'clipboard') {
    return { config: { insurance: 'clipboard', insuranceFormat: 'clipboard' } };
  }

  // 文件模式
  const fileQuestions: QuestionCollection = [
    {
      type: 'input',
      name: 'insurancePath',
      message: '请输入医保结算清单文件路径：',
      default: currentConfig.insurance && currentConfig.insurance !== 'clipboard' ? currentConfig.insurance : undefined,
      validate: (input: string) => {
        if (!input || input.trim() === '') {
          return '请输入有效的文件路径';
        }
        return validateFilePath(input.trim());
      },
    },
    {
      type: 'list',
      name: 'insuranceFormat',
      message: '请选择文件格式：',
      choices: [
        { name: 'CSV（.csv）', value: 'csv' },
        { name: 'Excel（.xlsx/.xls）', value: 'excel' },
        { name: 'JSON（.json）', value: 'json' },
      ],
      default: currentConfig.insuranceFormat || 'csv',
    },
  ];

  const answers = await inquirer.prompt(fileQuestions);
  return {
    config: {
      insurance: answers.insurancePath.trim(),
      insuranceFormat: answers.insuranceFormat as DataFormat,
    },
  };
}

/**
 * 步骤3: 输出配置
 */
async function stepOutput(currentConfig: Partial<InteractiveConfig>): Promise<StepResult> {
  const questions: QuestionCollection = [
    {
      type: 'input',
      name: 'output',
      message: '【步骤3/5】请输入报告输出目录：',
      default: currentConfig.output || './output',
    },
    {
      type: 'confirm',
      name: 'hasCustomMapping',
      message: '是否需要指定自定义字段映射文件？',
      default: !!currentConfig.customMapping,
    },
    {
      type: 'input',
      name: 'customMapping',
      message: '请输入自定义映射文件路径：',
      default: currentConfig.customMapping || '',
      when: (answers: { hasCustomMapping: boolean }) => answers.hasCustomMapping,
      validate: (input: string) => {
        if (!input || input.trim() === '') {
          return '请输入有效的文件路径';
        }
        return validateFilePath(input.trim());
      },
    },
    {
      type: 'list',
      name: 'action',
      message: '请选择操作：',
      choices: [
        { name: '继续到下一步', value: 'next' },
        { name: '← 返回上一步', value: 'back' },
      ],
      default: 'next',
    },
  ];

  const answers = await inquirer.prompt(questions);
  if (answers.action === 'back') {
    return { back: true };
  }
  return {
    config: {
      output: answers.output.trim() || './output',
      customMapping: answers.hasCustomMapping ? answers.customMapping?.trim() : undefined,
    },
  };
}

/**
 * 步骤4: 高级选项
 */
async function stepOptions(currentConfig: Partial<InteractiveConfig>): Promise<StepResult> {
  const questions: QuestionCollection = [
    {
      type: 'number',
      name: 'tolerance',
      message: '【步骤4/5】请输入数值容差（用于住院天数、总费用等数值字段）：',
      default: currentConfig.tolerance || 0,
      validate: (input: number) => {
        if (input < 0) {
          return '容差值不能为负数';
        }
        return true;
      },
    },
    {
      type: 'confirm',
      name: 'anonymize',
      message: '是否对输出数据进行脱敏处理（PatientID 和患者姓名）？',
      default: currentConfig.anonymize || false,
    },
    {
      type: 'confirm',
      name: 'checkOrder',
      message: '是否检查诊断顺序和手术操作顺序？',
      default: currentConfig.checkOrder || false,
    },
    {
      type: 'list',
      name: 'action',
      message: '请选择操作：',
      choices: [
        { name: '继续到预览', value: 'next' },
        { name: '← 返回上一步', value: 'back' },
      ],
      default: 'next',
    },
  ];

  const answers = await inquirer.prompt(questions);
  if (answers.action === 'back') {
    return { back: true };
  }
  return {
    config: {
      tolerance: answers.tolerance || 0,
      anonymize: answers.anonymize || false,
      checkOrder: answers.checkOrder || false,
    },
  };
}

/**
 * 步骤5: 预览结果
 */
async function stepPreview(
  config: InteractiveConfig,
  loadDataFn: () => Promise<{ homePageData: unknown[]; insuranceData: unknown[] }>
): Promise<{ confirmed: boolean; previewResult: unknown }> {
  console.log('');
  logger.section('正在加载数据并执行比对预览...');
  console.log('');

  try {
    // 加载数据
    const data = await loadDataFn();
    console.log(`  首页记录: ${data.homePageData.length} 条`);
    console.log(`  结算清单记录: ${data.insuranceData.length} 条`);
    console.log('');

    // 执行比对
    logger.info('正在执行比对...');
    const result = runComparison(
      data.homePageData as any[],
      data.insuranceData as any[],
      {
        tolerance: config.tolerance,
        checkOrder: config.checkOrder,
      }
    );

    // 生成整改建议
    const remediations = generateRemediations(result.allDifferences);
    const byPriority = groupByPriority(remediations);

    console.log('');
    logger.section('===== 比对结果预览 =====');
    console.log('');
    logger.primary(`总配对记录: ${result.summary.totalPaired}`);
    logger.primary(`完全匹配: ${result.summary.recordsIdentical}`);
    logger.primary(`有差异记录: ${result.summary.totalPaired - result.summary.recordsIdentical}`);
    logger.primary(`未匹配（首页有）: ${result.alignment.unmatchedHomePage.length}`);
    logger.primary(`未匹配（结算清单有）: ${result.alignment.unmatchedInsurance.length}`);
    console.log('');
    logger.kv('总差异数', result.summary.totalDifferences.toString());
    logger.kv('高优先级', byPriority.high.length.toString());
    logger.kv('中优先级', byPriority.medium.length.toString());
    logger.kv('低优先级', byPriority.low.length.toString());
    console.log('');

    // 按字段统计差异
    if (Object.keys(result.summary.differencesByField).length > 0) {
      logger.info('差异字段分布：');
      for (const [field, count] of Object.entries(result.summary.differencesByField)) {
        console.log(`  ${field}: ${count} 处`);
      }
      console.log('');
    }

    const questions: QuestionCollection = [
      {
        type: 'list',
        name: 'action',
        message: '请选择操作：',
        choices: [
          { name: '确认执行，生成报告', value: 'execute' },
          { name: '← 返回修改配置', value: 'back' },
          { name: '× 取消执行', value: 'cancel' },
        ],
        default: 'execute',
      },
    ];

    const { action } = await inquirer.prompt(questions);
    return {
      confirmed: action === 'execute',
      previewResult: result,
    };
  } catch (error) {
    console.log('');
    logger.error('预览失败：');
    if (error instanceof Error) {
      console.log(`  ${error.message}`);
    }
    console.log('');

    const questions: QuestionCollection = [
      {
        type: 'list',
        name: 'action',
        message: '请选择操作：',
        choices: [
          { name: '← 返回修改配置', value: 'back' },
          { name: '× 取消执行', value: 'cancel' },
        ],
        default: 'back',
      },
    ];

    const { action } = await inquirer.prompt(questions);
    return {
      confirmed: false,
      previewResult: null,
    };
  }
}

/**
 * 显示配置摘要
 */
function showConfigSummary(config: InteractiveConfig): void {
  console.log('');
  logger.section('===== 当前配置摘要 =====');
  console.log('');
  logger.kv('病案首页', config.homepage);
  logger.kv('首页格式', config.homepageFormat);
  logger.kv('结算清单', config.insurance);
  logger.kv('结算清单格式', config.insuranceFormat);
  logger.kv('输出目录', config.output);
  if (config.customMapping) {
    logger.kv('自定义映射', config.customMapping);
  }
  logger.kv('数值容差', config.tolerance.toString());
  logger.kv('脱敏处理', config.anonymize ? '是' : '否');
  logger.kv('顺序检查', config.checkOrder ? '是' : '否');
  console.log('');
}

/**
 * 主交互式流程
 */
export async function runInteractiveComparison(): Promise<{
  config?: InteractiveConfig;
  previewResult?: unknown;
  cancelled?: boolean;
}> {
  let currentStep = 1;
  let config: Partial<InteractiveConfig> = {};

  // 显示欢迎信息
  console.log('');
  logger.section('交互式比对模式');
  logger.secondary('分步引导完成配置，中途可返回修改');
  console.log('');
  logger.info('提示：每个步骤都可以选择"返回上一步"进行修改');
  console.log('');

  while (currentStep >= 1 && currentStep <= 5) {
    switch (currentStep) {
      case 1: {
        // 步骤1: 首页文件
        const result = await stepHomepage(config);
        if (result.config) {
          config = { ...config, ...result.config };
          currentStep = 2;
        }
        break;
      }

      case 2: {
        // 步骤2: 结算清单
        const result = await stepInsurance(config);
        if (result.back) {
          currentStep = 1; // 返回上一步
        } else if (result.config) {
          config = { ...config, ...result.config };
          currentStep = 3;
        }
        break;
      }

      case 3: {
        // 步骤3: 输出配置
        const result = await stepOutput(config);
        if (result.back) {
          currentStep = 2; // 返回上一步
        } else if (result.config) {
          config = { ...config, ...result.config };
          currentStep = 4;
        }
        break;
      }

      case 4: {
        // 步骤4: 高级选项
        const result = await stepOptions(config);
        if (result.back) {
          currentStep = 3; // 返回上一步
        } else if (result.config) {
          config = { ...config, ...result.config };
          currentStep = 5;
        }
        break;
      }

      case 5: {
        // 步骤5: 预览结果
        const fullConfig = config as InteractiveConfig;

        // 检查必需的配置
        if (!fullConfig.homepage || !fullConfig.insurance) {
          logger.error('配置不完整，请重新选择文件');
          currentStep = 1;
          break;
        }

        // 定义数据加载函数
        const loadData = () => {
          return loadBoth(
            fullConfig.homepage!,
            fullConfig.insurance!,
            fullConfig.homepageFormat as DataFormat,
            fullConfig.insuranceFormat as DataFormat
          );
        };

        const { confirmed, previewResult } = await stepPreview(fullConfig, loadData);

        if (confirmed) {
          // 用户确认执行
          return { config: fullConfig, previewResult };
        } else {
          // 用户取消或返回
          const questions: QuestionCollection = [
            {
              type: 'list',
              name: 'action',
              message: '请选择操作：',
              choices: [
                { name: '← 返回修改配置', value: 'back' },
                { name: '× 退出', value: 'exit' },
              ],
              default: 'back',
            },
          ];

          const { action } = await inquirer.prompt(questions);
          if (action === 'exit') {
            return { cancelled: true };
          }
          currentStep = 1; // 返回第一步
        }
        break;
      }

      default:
        return { cancelled: true };
    }
  }

  return { cancelled: true };
}

/**
 * 快速交互式入口（简化版，不预览结果）
 */
export async function runQuickInteractive(): Promise<InteractiveConfig | null> {
  const questions: QuestionCollection = [
    {
      type: 'list',
      name: 'homepageSource',
      message: '请选择病案首页数据输入方式：',
      choices: [
        { name: '从文件导入（CSV/Excel/JSON）', value: 'file' },
        { name: '从剪贴板粘贴 JSON 数据', value: 'clipboard' },
      ],
      default: 'file',
    },
  ];

  const { homepageSource } = await inquirer.prompt(questions);

  let homepage: string;
  let homepageFormat: DataFormat;

  if (homepageSource === 'clipboard') {
    homepage = 'clipboard';
    homepageFormat = 'clipboard';
  } else {
    const fileQuestions: QuestionCollection = [
      {
        type: 'input',
        name: 'homepagePath',
        message: '请输入病案首页文件路径：',
        validate: (input: string) => {
          if (!input || input.trim() === '') {
            return '请输入有效的文件路径';
          }
          return validateFilePath(input.trim());
        },
      },
      {
        type: 'list',
        name: 'homepageFormat',
        message: '请选择文件格式：',
        choices: [
          { name: 'CSV（.csv）', value: 'csv' },
          { name: 'Excel（.xlsx/.xls）', value: 'excel' },
          { name: 'JSON（.json）', value: 'json' },
        ],
        default: 'csv',
      },
    ];
    const answers = await inquirer.prompt(fileQuestions);
    homepage = answers.homepagePath.trim();
    homepageFormat = answers.homepageFormat as DataFormat;
  }

  // 结算清单
  const insuranceQuestions: QuestionCollection = [
    {
      type: 'list',
      name: 'insuranceSource',
      message: '请选择医保结算清单数据输入方式：',
      choices: [
        { name: '从文件导入（CSV/Excel/JSON）', value: 'file' },
        { name: '从剪贴板粘贴 JSON 数据', value: 'clipboard' },
      ],
      default: 'file',
    },
  ];

  const { insuranceSource } = await inquirer.prompt(insuranceQuestions);

  let insurance: string;
  let insuranceFormat: DataFormat;

  if (insuranceSource === 'clipboard') {
    insurance = 'clipboard';
    insuranceFormat = 'clipboard';
  } else {
    const fileQuestions: QuestionCollection = [
      {
        type: 'input',
        name: 'insurancePath',
        message: '请输入医保结算清单文件路径：',
        validate: (input: string) => {
          if (!input || input.trim() === '') {
            return '请输入有效的文件路径';
          }
          return validateFilePath(input.trim());
        },
      },
      {
        type: 'list',
        name: 'insuranceFormat',
        message: '请选择文件格式：',
        choices: [
          { name: 'CSV（.csv）', value: 'csv' },
          { name: 'Excel（.xlsx/.xls）', value: 'excel' },
          { name: 'JSON（.json）', value: 'json' },
        ],
        default: 'csv',
      },
    ];
    const answers = await inquirer.prompt(fileQuestions);
    insurance = answers.insurancePath.trim();
    insuranceFormat = answers.insuranceFormat as DataFormat;
  }

  // 输出配置
  const outputQuestions: QuestionCollection = [
    {
      type: 'input',
      name: 'output',
      message: '请输入报告输出目录（默认 ./output）：',
      default: './output',
    },
  ];
  const outputAnswers = await inquirer.prompt(outputQuestions);

  return {
    homepage,
    homepageFormat,
    insurance,
    insuranceFormat,
    output: outputAnswers.output.trim() || './output',
    tolerance: 0,
    anonymize: false,
    checkOrder: false,
  };
}
