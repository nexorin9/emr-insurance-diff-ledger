/**
 * 数据加载器统一入口
 * 根据文件扩展名自动选择加载器，同时加载首页和结算清单两份数据
 */

import { existsSync } from 'fs';
import { extname } from 'path';
import {
  HomePageRecord,
  InsuranceRecord,
  LoadedData,
} from '../types/index.js';

// 导入各格式加载器
import { loadHomePageCsv, loadInsuranceCsv } from './csv-loader.js';
import { loadHomePageExcel, loadInsuranceExcel } from './excel-loader.js';
import { loadHomePageJson, loadInsuranceJson } from './json-loader.js';
import { loadHomePageFromClipboard, loadInsuranceFromClipboard } from './clipboard-loader.js';

/** 支持的文件格式 */
export type DataFormat = 'csv' | 'excel' | 'json' | 'clipboard';

/**
 * 根据文件扩展名判断数据格式
 * @param filePath 文件路径
 * @returns 数据格式
 */
export function detectFormat(filePath: string): DataFormat {
  if (!filePath || filePath.toLowerCase() === 'clipboard') {
    return 'clipboard';
  }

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
      throw new Error(`不支持的文件格式: ${ext}，支持的格式: .csv, .xlsx, .xls, .json`);
  }
}

/**
 * 加载病案首页数据
 * @param filePath 文件路径或 'clipboard'
 * @param format 数据格式（可选，自动检测）
 * @returns 病案首页记录数组
 */
export async function loadHomePageData(
  filePath: string,
  format?: DataFormat
): Promise<HomePageRecord[]> {
  // 检查文件是否存在（非 clipboard 模式）
  if (format !== 'clipboard' && filePath !== 'clipboard') {
    if (!existsSync(filePath)) {
      throw new Error(`文件不存在: ${filePath}`);
    }
  }

  const actualFormat = format || detectFormat(filePath);

  switch (actualFormat) {
    case 'csv':
      return loadHomePageCsv(filePath);
    case 'excel':
      return loadHomePageExcel(filePath);
    case 'json':
      return loadHomePageJson(filePath);
    case 'clipboard':
      return loadHomePageFromClipboard();
    default:
      throw new Error(`不支持的数据格式: ${actualFormat}`);
  }
}

/**
 * 加载医保结算清单数据
 * @param filePath 文件路径或 'clipboard'
 * @param format 数据格式（可选，自动检测）
 * @returns 医保结算清单记录数组
 */
export async function loadInsuranceData(
  filePath: string,
  format?: DataFormat
): Promise<InsuranceRecord[]> {
  // 检查文件是否存在（非 clipboard 模式）
  if (format !== 'clipboard' && filePath !== 'clipboard') {
    if (!existsSync(filePath)) {
      throw new Error(`文件不存在: ${filePath}`);
    }
  }

  const actualFormat = format || detectFormat(filePath);

  switch (actualFormat) {
    case 'csv':
      return loadInsuranceCsv(filePath);
    case 'excel':
      return loadInsuranceExcel(filePath);
    case 'json':
      return loadInsuranceJson(filePath);
    case 'clipboard':
      return loadInsuranceFromClipboard();
    default:
      throw new Error(`不支持的数据格式: ${actualFormat}`);
  }
}

/**
 * 同时加载首页和结算清单数据
 * @param homepagePath 病案首页文件路径或 'clipboard'
 * @param insurancePath 医保结算清单文件路径或 'clipboard'
 * @param homepageFormat 首页文件格式（可选，自动检测）
 * @param insuranceFormat 结算清单文件格式（可选，自动检测）
 * @returns 包含两份数据的统一结构
 */
export async function loadBoth(
  homepagePath: string,
  insurancePath: string,
  homepageFormat?: DataFormat,
  insuranceFormat?: DataFormat
): Promise<LoadedData> {
  const homePageData = await loadHomePageData(homepagePath, homepageFormat);
  const insuranceData = await loadInsuranceData(insurancePath, insuranceFormat);

  // 验证数据数量
  if (homePageData.length === 0) {
    throw new Error('病案首页数据为空，请检查文件内容');
  }

  if (insuranceData.length === 0) {
    throw new Error('医保结算清单数据为空，请检查文件内容');
  }

  // 输出加载统计
  console.log(`[数据加载] 病案首页: ${homePageData.length} 条记录`);
  console.log(`[数据加载] 医保结算清单: ${insuranceData.length} 条记录`);

  return {
    homePageData,
    insuranceData,
    meta: {
      homePageFile: homepagePath !== 'clipboard' ? homepagePath : undefined,
      insuranceFile: insurancePath !== 'clipboard' ? insurancePath : undefined,
      recordCount: homePageData.length + insuranceData.length,
      loadedAt: new Date().toISOString(),
    },
  };
}

/**
 * 从指定路径加载数据，自动识别是首页还是结算清单
 * 根据文件名关键词判断
 * @param filePath 文件路径
 * @param format 数据格式（可选，自动检测）
 * @returns 加载的数据类型标识
 */
export function detectDataType(filePath: string): 'homepage' | 'insurance' | 'unknown' {
  if (!filePath || filePath.toLowerCase() === 'clipboard') {
    return 'unknown';
  }

  const lowerPath = filePath.toLowerCase();

  // 根据路径关键词判断数据类型
  if (
    lowerPath.includes('home') ||
    lowerPath.includes('首页') ||
    lowerPath.includes('emr') ||
    lowerPath.includes('病案')
  ) {
    return 'homepage';
  }

  if (
    lowerPath.includes('insurance') ||
    lowerPath.includes('保险') ||
    lowerPath.includes('结算') ||
    lowerPath.includes('claim') ||
    lowerPath.includes('清单')
  ) {
    return 'insurance';
  }

  return 'unknown';
}
