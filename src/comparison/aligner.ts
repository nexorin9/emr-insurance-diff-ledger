/**
 * 记录对齐引擎
 * 根据 PatientID + 住院次数 将病案首页记录与医保结算清单记录配对
 */

import type {
  HomePageRecord,
  InsuranceRecord,
  AlignmentResult,
  AlignmentStatistics,
  AlignedPair,
} from '../types/index.js';

/**
 * 生成对齐键
 * @param patientId - 患者ID
 * @param visitNo - 住院次数
 * @returns 对齐键字符串
 */
export function createAlignKey(patientId: string, visitNo: number): string {
  return `${patientId}_${visitNo}`;
}

/**
 * 从记录中提取对齐键
 * @param record - 首页或结算清单记录
 * @returns 对齐键字符串
 */
export function extractAlignKey(record: HomePageRecord | InsuranceRecord): string {
  return createAlignKey(record.patientId, record.visitNo);
}

/**
 * 对齐选项
 */
export interface AlignerOptions {
  /** 是否允许重复键（true=报警并跳过，false=使用最后一条） */
  allowDuplicates?: boolean;
  /** 重复键处理策略：'warn' | 'skip' | 'useFirst' | 'useLast' */
  duplicateStrategy?: 'warn' | 'skip' | 'useFirst' | 'useLast';
}

/**
 * 对齐统计信息
 */
export interface AlignerStatistics {
  totalHomePage: number;
  totalInsurance: number;
  matchedCount: number;
  unmatchedHomePageCount: number;
  unmatchedInsuranceCount: number;
  duplicateHomePageKeys: number;
  duplicateInsuranceKeys: number;
  skippedDuplicates: number;
}

/**
 * 记录对齐引擎
 */
export class Aligner {
  private options: Required<AlignerOptions>;

  constructor(options: AlignerOptions = {}) {
    this.options = {
      allowDuplicates: options.allowDuplicates ?? false,
      duplicateStrategy: options.duplicateStrategy ?? 'warn',
    };
  }

  /**
   * 执行记录对齐
   * @param homePageRecords - 病案首页记录数组
   * @param insuranceRecords - 医保结算清单记录数组
   * @returns 对齐结果
   */
  align(
    homePageRecords: HomePageRecord[],
    insuranceRecords: InsuranceRecord[]
  ): AlignmentResult {
    const stats = this.computeStatistics(homePageRecords, insuranceRecords);

    // 构建首页记录的 Map（处理重复键）
    const homePageMap = this.buildRecordMap(homePageRecords, 'homepage', stats);
    // 构建结算清单记录的 Map（处理重复键）
    const insuranceMap = this.buildRecordMap(insuranceRecords, 'insurance', stats);

    // 执行配对
    const matchedPairs: AlignedPair[] = [];
    const processedHomePageKeys = new Set<string>();
    const processedInsuranceKeys = new Set<string>();

    // 遍历首页记录，尝试在结算清单中找到匹配
    for (const homePageRecord of homePageRecords) {
      const key = extractAlignKey(homePageRecord);
      if (processedHomePageKeys.has(key)) {
        continue; // 已被处理（可能是重复键被跳过）
      }

      const insuranceRecord = insuranceMap.get(key) as InsuranceRecord | undefined;
      if (insuranceRecord) {
        matchedPairs.push({
          alignKey: key,
          homePageRecord,
          insuranceRecord,
          differences: [],
        });
        processedHomePageKeys.add(key);
        processedInsuranceKeys.add(key);
      }
    }

    // 收集未匹配记录
    const unmatchedHomePage = homePageRecords.filter(
      (r) => !processedHomePageKeys.has(extractAlignKey(r))
    );
    const unmatchedInsurance = insuranceRecords.filter(
      (r) => !processedInsuranceKeys.has(extractAlignKey(r))
    );

    return {
      matchedPairs,
      unmatchedHomePage,
      unmatchedInsurance,
      statistics: {
        totalHomePage: stats.totalHomePage,
        totalInsurance: stats.totalInsurance,
        matchedCount: matchedPairs.length,
        unmatchedHomePageCount: unmatchedHomePage.length,
        unmatchedInsuranceCount: unmatchedInsurance.length,
      },
    };
  }

  /**
   * 构建记录 Map，处理重复键
   */
  private buildRecordMap(
    records: (HomePageRecord | InsuranceRecord)[],
    source: 'homepage' | 'insurance',
    stats: AlignerStatistics
  ): Map<string, HomePageRecord | InsuranceRecord> {
    const map = new Map<string, HomePageRecord | InsuranceRecord>();
    const prefix = source === 'homepage' ? 'duplicateHomePageKeys' : 'duplicateInsuranceKeys';

    for (const record of records) {
      const key = extractAlignKey(record);

      if (map.has(key)) {
        // 重复键
        stats[prefix]++;

        switch (this.options.duplicateStrategy) {
          case 'skip':
            stats.skippedDuplicates++;
            continue; // 跳过这条
          case 'useFirst':
            // 保留第一条，不做处理
            continue;
          case 'useLast':
            // 覆盖为最新的
            map.set(key, record);
            continue;
          case 'warn':
          default:
            // 报警并跳过（默认行为）
            stats.skippedDuplicates++;
            console.warn(
              `[对齐引擎] 警告: 发现重复${source === 'homepage' ? '首页' : '结算清单'}记录键: ${key}，已跳过`
            );
            continue;
        }
      }

      map.set(key, record);
    }

    return map;
  }

  /**
   * 计算初始统计信息
   */
  private computeStatistics(
    homePageRecords: HomePageRecord[],
    insuranceRecords: InsuranceRecord[]
  ): AlignerStatistics {
    return {
      totalHomePage: homePageRecords.length,
      totalInsurance: insuranceRecords.length,
      matchedCount: 0,
      unmatchedHomePageCount: 0,
      unmatchedInsuranceCount: 0,
      duplicateHomePageKeys: 0,
      duplicateInsuranceKeys: 0,
      skippedDuplicates: 0,
    };
  }

  /**
   * 输出对齐统计摘要
   */
  static printStatistics(stats: AlignmentStatistics | AlignerStatistics): void {
    console.log('\n========== 对齐统计 ==========');
    console.log(`病案首页记录总数: ${stats.totalHomePage}`);
    console.log(`医保结算清单记录总数: ${stats.totalInsurance}`);
    console.log(`匹配成功数: ${stats.matchedCount}`);
    console.log(`首页未匹配数: ${stats.unmatchedHomePageCount}`);
    console.log(`结算清单未匹配数: ${stats.unmatchedInsuranceCount}`);

    if ('duplicateHomePageKeys' in stats) {
      if (stats.duplicateHomePageKeys > 0) {
        console.log(`首页重复键数: ${stats.duplicateHomePageKeys}`);
      }
      if (stats.duplicateInsuranceKeys > 0) {
        console.log(`结算清单重复键数: ${stats.duplicateInsuranceKeys}`);
      }
      if (stats.skippedDuplicates > 0) {
        console.log(`因重复跳过的记录数: ${stats.skippedDuplicates}`);
      }
    }
    console.log('============================\n');
  }
}

/**
 * 便捷函数：执行记录对齐
 * @param homePageRecords - 病案首页记录数组
 * @param insuranceRecords - 医保结算清单记录数组
 * @param options - 对齐选项
 * @returns 对齐结果
 */
export function alignRecords(
  homePageRecords: HomePageRecord[],
  insuranceRecords: InsuranceRecord[],
  options?: AlignerOptions
): AlignmentResult {
  const aligner = new Aligner(options);
  return aligner.align(homePageRecords, insuranceRecords);
}
