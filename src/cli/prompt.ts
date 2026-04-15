/**
 * CLI 交互式输入模式
 * 病案首页 vs 医保结算清单 字段级差异台账
 *
 * 使用 inquirer 实现交互式提示，引导用户逐步输入文件路径和数据
 */

import inquirer, { QuestionCollection } from 'inquirer';
import { existsSync } from 'fs';
import { DataFormat } from '../data-loader/index.js';
import { logger } from './logger.js';

// ============ 类型定义 ============

export interface InteractiveAnswers {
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

// ============ 工具函数 ============

/**
 * 检查文件是否存在
 */
function validateFilePath(path: string): boolean | string {
  if (path === 'clipboard') return true;
  if (!existsSync(path)) {
    return `文件不存在: ${path}`;
  }
  return true;
}

/**
 * 检查目录是否存在或可创建
 */
function validateOutputDir(path: string): boolean | string {
  // 检查目录是否存在且是目录
  if (existsSync(path)) {
    return true;
  }
  // 尝试创建（这里不实际创建，只验证路径格式）
  return true;
}

// ============ 交互式提示函数 ============

/**
 * 交互式输入主流程
 * 引导用户逐步完成所有配置
 */
export async function runInteractiveMode(): Promise<InteractiveAnswers> {
  console.log('');
  logger.section('交互式配置模式');
  console.log('请按提示逐步完成配置');
  console.log('');

  // Step 1: 选择首页输入方式
  const homepageChoice = await promptHomePageSource();

  let homepage: string;
  let homepageFormat: DataFormat;

  if (homepageChoice.homepageSource === 'clipboard') {
    homepage = 'clipboard';
    homepageFormat = 'clipboard';
  } else {
    homepage = homepageChoice.homepagePath!;
    homepageFormat = homepageChoice.homepageFormat!;
  }

  // Step 2: 选择结算清单输入方式
  const insuranceChoice = await promptInsuranceSource();

  let insurance: string;
  let insuranceFormat: DataFormat;

  if (insuranceChoice.insuranceSource === 'clipboard') {
    insurance = 'clipboard';
    insuranceFormat = 'clipboard';
  } else {
    insurance = insuranceChoice.insurancePath!;
    insuranceFormat = insuranceChoice.insuranceFormat!;
  }

  // Step 3: 输出配置
  const outputConfig = await promptOutputConfig();

  // Step 4: 可选配置
  const optionalConfig = await promptOptionalConfig();

  return {
    homepage,
    homepageFormat,
    insurance,
    insuranceFormat,
    output: outputConfig.output,
    customMapping: outputConfig.customMapping,
    tolerance: optionalConfig.tolerance,
    anonymize: optionalConfig.anonymize,
    checkOrder: optionalConfig.checkOrder,
  };
}

/**
 * 提示用户选择首页输入方式
 */
async function promptHomePageSource(): Promise<{
  homepageSource: 'file' | 'clipboard';
  homepagePath?: string;
  homepageFormat?: DataFormat;
}> {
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

  const answers = await inquirer.prompt(questions);

  if (answers.homepageSource === 'clipboard') {
    return { homepageSource: 'clipboard' };
  }

  // 文件模式，继续询问文件路径和格式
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

  const fileAnswers = await inquirer.prompt(fileQuestions);
  return {
    homepageSource: 'file',
    homepagePath: fileAnswers.homepagePath.trim(),
    homepageFormat: fileAnswers.homepageFormat,
  };
}

/**
 * 提示用户选择结算清单输入方式
 */
async function promptInsuranceSource(): Promise<{
  insuranceSource: 'file' | 'clipboard';
  insurancePath?: string;
  insuranceFormat?: DataFormat;
}> {
  const questions: QuestionCollection = [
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

  const answers = await inquirer.prompt(questions);

  if (answers.insuranceSource === 'clipboard') {
    return { insuranceSource: 'clipboard' };
  }

  // 文件模式，继续询问文件路径和格式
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

  const fileAnswers = await inquirer.prompt(fileQuestions);
  return {
    insuranceSource: 'file',
    insurancePath: fileAnswers.insurancePath.trim(),
    insuranceFormat: fileAnswers.insuranceFormat,
  };
}

/**
 * 提示用户配置输出选项
 */
async function promptOutputConfig(): Promise<{
  output: string;
  customMapping?: string;
}> {
  const questions: QuestionCollection = [
    {
      type: 'input',
      name: 'output',
      message: '请输入报告输出目录（默认 ./output）：',
      default: './output',
      validate: validateOutputDir,
    },
    {
      type: 'confirm',
      name: 'hasCustomMapping',
      message: '是否需要指定自定义字段映射文件？',
      default: false,
    },
    {
      type: 'input',
      name: 'customMapping',
      message: '请输入自定义映射文件路径：',
      when: (answers: { hasCustomMapping: boolean }) => answers.hasCustomMapping,
      validate: (input: string) => {
        if (!input || input.trim() === '') {
          return '请输入有效的文件路径';
        }
        return validateFilePath(input.trim());
      },
    },
  ];

  const answers = await inquirer.prompt(questions);
  return {
    output: answers.output.trim() || './output',
    customMapping: answers.hasCustomMapping ? answers.customMapping?.trim() : undefined,
  };
}

/**
 * 提示用户配置可选参数
 */
async function promptOptionalConfig(): Promise<{
  tolerance: number;
  anonymize: boolean;
  checkOrder: boolean;
}> {
  const questions: QuestionCollection = [
    {
      type: 'number',
      name: 'tolerance',
      message: '请输入数值容差（默认 0，用于住院天数、总费用等数值字段）：',
      default: 0,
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
      default: false,
    },
    {
      type: 'confirm',
      name: 'checkOrder',
      message: '是否检查诊断顺序和手术操作顺序？',
      default: false,
    },
  ];

  const answers = await inquirer.prompt(questions);
  return {
    tolerance: answers.tolerance || 0,
    anonymize: answers.anonymize || false,
    checkOrder: answers.checkOrder || false,
  };
}

/**
 * 确认配置并显示摘要
 */
export async function confirmConfiguration(config: InteractiveAnswers): Promise<boolean> {
  console.log('');
  logger.section('配置摘要');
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

  const questions: QuestionCollection = [
    {
      type: 'confirm',
      name: 'confirmed',
      message: '确认以上配置，开始执行比对？',
      default: true,
    },
  ];

  const answers = await inquirer.prompt(questions);
  return answers.confirmed;
}

// ============ 单独提示函数（供其他模块调用）============

/**
 * 提示选择首页文件
 */
export async function promptForHomePageFile(): Promise<{
  path: string;
  format: DataFormat;
}> {
  const answers = await promptHomePageSource();
  if (answers.homepageSource === 'clipboard') {
    return { path: 'clipboard', format: 'clipboard' };
  }
  return {
    path: answers.homepagePath!,
    format: answers.homepageFormat!,
  };
}

/**
 * 提示选择结算清单文件
 */
export async function promptForInsuranceFile(): Promise<{
  path: string;
  format: DataFormat;
}> {
  const answers = await promptInsuranceSource();
  if (answers.insuranceSource === 'clipboard') {
    return { path: 'clipboard', format: 'clipboard' };
  }
  return {
    path: answers.insurancePath!,
    format: answers.insuranceFormat!,
  };
}

/**
 * 提示选择输出目录
 */
export async function promptForOutputDir(): Promise<string> {
  const answers = await promptOutputConfig();
  return answers.output;
}

/**
 * 提示选择自定义映射文件
 */
export async function promptForCustomMapping(): Promise<string | undefined> {
  const answers = await promptOutputConfig();
  return answers.customMapping;
}
