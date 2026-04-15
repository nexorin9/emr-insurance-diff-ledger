/**
 * 完整比对流程编排引擎
 * 整合对齐引擎和差异检测引擎，输出完整差异报告
 * 病案首页 vs 医保结算清单 字段级差异台账
 */

import {
  HomePageRecord,
  InsuranceRecord,
  InsuranceDiagnosis,
  DifferenceRecord,
  DifferenceType,
  ComparisonSummary,
  AlignedPair,
  AlignmentResult,
  FieldMappingConfig,
} from '../types/index.js';

import {
  Aligner,
} from './aligner.js';

import {
  compareNumericField,
  compareTextField,
  compareDiagnosisCode,
  compareDischargeWay,
  compareDiagnosisList,
  compareOperationList,
  TextDifferenceType,
} from './index.js';

import {
  getStandardMapping,
} from '../field-mapper/standard-mapping.js';

import {
  getDifferenceReport,
} from './difference-classifier.js';

import {
  getListDifferenceType,
} from './list-compare.js';

// ============ 比对引擎选项 ============

export interface ComparisonEngineOptions {
  /** 字段映射配置（默认使用标准映射） */
  fieldMapping?: FieldMappingConfig;
  /** 数值容差（默认 0） */
  tolerance?: number;
  /** 是否检查列表顺序 */
  checkOrder?: boolean;
  /** 是否跳过对齐键字段的比较（默认 true） */
  skipAlignKeyFields?: boolean;
}

// ============ 比对结果类型 ============

export interface ComparisonEngineResult {
  /** 对齐结果 */
  alignment: AlignmentResult;
  /** 所有差异记录列表 */
  allDifferences: DifferenceRecord[];
  /** 按字段统计差异 */
  differencesByField: Map<string, DifferenceRecord[]>;
  /** 按患者（对齐键）统计差异 */
  differencesByPatient: Map<string, DifferenceRecord[]>;
  /** 按差异类型统计 */
  differencesByType: Map<DifferenceType, DifferenceRecord[]>;
  /** 汇总统计 */
  summary: ComparisonSummary;
  /** 差异报告 */
  report: ReturnType<typeof getDifferenceReport>;
}

// ============ 核心比对引擎类 ============

export class ComparisonEngine {
  private options: Required<ComparisonEngineOptions>;
  private fieldMapping: FieldMappingConfig;

  constructor(options: ComparisonEngineOptions = {}) {
    this.options = {
      fieldMapping: options.fieldMapping ?? getStandardMapping(),
      tolerance: options.tolerance ?? 0,
      checkOrder: options.checkOrder ?? false,
      skipAlignKeyFields: options.skipAlignKeyFields ?? true,
    };
    this.fieldMapping = this.options.fieldMapping;
  }

  /**
   * 执行完整比对流程
   * @param homePageRecords - 病案首页记录数组
   * @param insuranceRecords - 医保结算清单记录数组
   * @returns 完整比对结果
   */
  run(
    homePageRecords: HomePageRecord[],
    insuranceRecords: InsuranceRecord[]
  ): ComparisonEngineResult {
    // Step 1: 记录对齐
    const aligner = new Aligner();
    const alignment = aligner.align(homePageRecords, insuranceRecords);

    // Step 2: 对每对配对记录进行字段级差异检测
    const allDifferences: DifferenceRecord[] = [];

    for (const pair of alignment.matchedPairs) {
      const fieldDifferences = this.compareRecordPair(pair);
      pair.differences = fieldDifferences;
      allDifferences.push(...fieldDifferences);
    }

    // Step 3: 按不同维度组织差异
    const differencesByField = this.groupByField(allDifferences);
    const differencesByPatient = this.groupByPatient(allDifferences);
    const differencesByType = this.groupByType(allDifferences);

    // Step 4: 生成汇总统计
    const report = getDifferenceReport(allDifferences);
    const summary = this.buildSummary(alignment, allDifferences);

    return {
      alignment,
      allDifferences,
      differencesByField,
      differencesByPatient,
      differencesByType,
      summary,
      report,
    };
  }

  /**
   * 比较一对配对记录的字段级差异
   */
  private compareRecordPair(pair: AlignedPair): DifferenceRecord[] {
    const differences: DifferenceRecord[] = [];
    const { homePageRecord, insuranceRecord, alignKey } = pair;

    // 遍历所有映射字段
    for (const mapping of this.fieldMapping.fields) {
      // 跳过不可比的字段
      if (mapping.comparability === 'notComparable') {
        continue;
      }

      // 跳过对齐键字段（如果配置要求）
      if (this.options.skipAlignKeyFields) {
        if (mapping.homePageField === 'patientId' || mapping.homePageField === 'visitNo') {
          continue;
        }
      }

      // 获取首页和结算清单的值
      const homePageValue = this.getFieldValue(homePageRecord, mapping.homePageField);
      const insuranceValue = this.getFieldValue(insuranceRecord, mapping.insuranceField);

      // 根据数据类型选择比较函数
      const diffRecord = this.compareField(
        alignKey,
        mapping.homePageField,
        mapping.insuranceField,
        homePageValue,
        insuranceValue,
        mapping.dataType,
        mapping.homePageField // 传入字段名用于描述
      );

      if (diffRecord) {
        differences.push(diffRecord);
      }
    }

    return differences;
  }

  /**
   * 获取字段值（处理嵌套字段如 mainDiagnosis.code）
   */
  private getFieldValue(record: HomePageRecord | InsuranceRecord, fieldPath: string): unknown {
    // 特殊处理诊断和手术操作列表
    if (fieldPath === 'mainDiagnosis') {
      // 主要诊断返回整个对象，供后续比较使用
      if ('mainDiagnosis' in record) {
        // HomePageRecord
        return record.mainDiagnosis;
      } else {
        // InsuranceRecord - 取诊断列表的第一个作为主要诊断
        const diagnoses = (record as InsuranceRecord).diagnoses;
        return diagnoses && diagnoses.length > 0 ? diagnoses[0] : { code: '', name: '' };
      }
    }

    if (fieldPath === 'otherDiagnoses') {
      if ('otherDiagnoses' in record) {
        return record.otherDiagnoses ?? [];
      } else {
        // InsuranceRecord 的 diagnoses 中除第一个外都是其他诊断
        const diagnoses = (record as InsuranceRecord).diagnoses;
        return diagnoses ? diagnoses.slice(1) : [];
      }
    }

    if (fieldPath === 'operations') {
      return record.operations ?? [];
    }

    // 普通字段直接取值
    return record[fieldPath as keyof typeof record];
  }

  /**
   * 根据数据类型比较字段
   */
  private compareField(
    alignKey: string,
    homePageField: string,
    insuranceField: string,
    homePageValue: unknown,
    insuranceValue: unknown,
    dataType: string,
    displayFieldName: string
  ): DifferenceRecord | null {
    switch (dataType) {
      case 'number':
        return this.compareNumericField(
          alignKey,
          homePageField,
          homePageValue,
          insuranceValue
        );

      case 'string':
      case 'date':
        return this.compareTextField(
          alignKey,
          homePageField,
          homePageValue,
          insuranceValue
        );

      case 'list':
        return this.compareListField(
          alignKey,
          homePageField,
          homePageValue,
          insuranceValue
        );

      case 'object':
        // 主要诊断作为对象处理
        if (homePageField === 'mainDiagnosis') {
          return this.compareMainDiagnosis(
            alignKey,
            homePageValue as HomePageRecord['mainDiagnosis'],
            insuranceValue as InsuranceDiagnosis | { code: string; name: string }
          );
        }
        return null;

      default:
        // 默认作为文本比较
        return this.compareTextField(
          alignKey,
          homePageField,
          homePageValue,
          insuranceValue
        );
    }
  }

  /**
   * 比较数值字段
   */
  private compareNumericField(
    alignKey: string,
    fieldName: string,
    homePageValue: unknown,
    insuranceValue: unknown
  ): DifferenceRecord {
    const result = compareNumericField(homePageValue, insuranceValue, {
      absoluteTolerance: this.options.tolerance,
    });

    return {
      alignKey,
      fieldName,
      homePageValue,
      insuranceValue,
      differenceType: result.equal ? DifferenceType.NUMERIC_EXACT : result.differenceType,
      description: result.description,
      reviewed: false,
    };
  }

  /**
   * 比较文本字段
   */
  private compareTextField(
    alignKey: string,
    fieldName: string,
    homePageValue: unknown,
    insuranceValue: unknown
  ): DifferenceRecord {
    const hpStr = homePageValue == null ? undefined : String(homePageValue);
    const insStr = insuranceValue == null ? undefined : String(insuranceValue);

    // 离院方式使用专用比较
    if (fieldName === 'dischargeWay') {
      const result = compareDischargeWay(hpStr, insStr);
      const diffType = this.textResultToDifferenceType(result.differenceType);

      return {
        alignKey,
        fieldName,
        homePageValue,
        insuranceValue,
        differenceType: diffType,
        description: result.description,
        reviewed: false,
      };
    }

    // 诊断编码使用专用比较
    if (fieldName === 'mainDiagnosis') {
      const hpCode = typeof homePageValue === 'object' && homePageValue !== null
        ? (homePageValue as { code?: string }).code
        : undefined;
      const insCode = typeof insuranceValue === 'object' && insuranceValue !== null
        ? (insuranceValue as { code?: string }).code
        : undefined;

      const result = compareDiagnosisCode(hpCode, insCode);
      const diffType = this.textResultToDifferenceType(result.differenceType);

      return {
        alignKey,
        fieldName,
        homePageValue: hpCode,
        insuranceValue: insCode,
        differenceType: diffType,
        description: result.description,
        reviewed: false,
      };
    }

    // 其他文本字段通用比较
    const result = compareTextField(hpStr, insStr, fieldName);
    const diffType = this.textResultToDifferenceType(result.differenceType);

    return {
      alignKey,
      fieldName,
      homePageValue,
      insuranceValue,
      differenceType: diffType,
      description: result.description,
      reviewed: false,
    };
  }

  /**
   * 比较列表字段
   */
  private compareListField(
    alignKey: string,
    fieldName: string,
    homePageValue: unknown,
    insuranceValue: unknown
  ): DifferenceRecord {
    const hpList = Array.isArray(homePageValue) ? homePageValue : [];
    const insList = Array.isArray(insuranceValue) ? insuranceValue : [];

    // 其他诊断列表
    if (fieldName === 'otherDiagnoses') {
      const result = compareDiagnosisList(
        hpList as Array<{ code?: string; name?: string }>,
        insList as Array<{ code?: string; name?: string }>,
        '其他诊断',
        { checkOrder: this.options.checkOrder }
      );
      const diffType = getListDifferenceType(result);

      return {
        alignKey,
        fieldName,
        homePageValue: hpList,
        insuranceValue: insList,
        differenceType: diffType,
        description: result.description,
        reviewed: false,
      };
    }

    // 手术操作列表
    if (fieldName === 'operations') {
      const result = compareOperationList(
        hpList as Array<{ code?: string; name?: string; date?: string }>,
        insList as Array<{ code?: string; name?: string; date?: string }>,
        '手术操作',
        { checkOrder: this.options.checkOrder, compareDates: false }
      );
      const diffType = getListDifferenceType(result);

      return {
        alignKey,
        fieldName,
        homePageValue: hpList,
        insuranceValue: insList,
        differenceType: diffType,
        description: result.description,
        reviewed: false,
      };
    }

    // 其他列表字段通用比较
    const result = compareDiagnosisList(
      hpList as Array<{ code?: string; name?: string }>,
      insList as Array<{ code?: string; name?: string }>,
      fieldName,
      { checkOrder: this.options.checkOrder }
    );
    const diffType = getListDifferenceType(result);

    return {
      alignKey,
      fieldName,
      homePageValue: hpList,
      insuranceValue: insList,
      differenceType: diffType,
      description: result.description,
      reviewed: false,
    };
  }

  /**
   * 比较主要诊断
   */
  private compareMainDiagnosis(
    alignKey: string,
    homePageDiagnosis: HomePageRecord['mainDiagnosis'],
    insuranceDiagnosis: InsuranceDiagnosis | { code: string; name: string }
  ): DifferenceRecord {
    // 比较诊断编码
    const codeResult = compareDiagnosisCode(
      homePageDiagnosis?.code,
      insuranceDiagnosis?.code
    );
    const diffType = this.textResultToDifferenceType(codeResult.differenceType);

    const description = codeResult.equal
      ? `主要诊断一致：${homePageDiagnosis?.code} ${homePageDiagnosis?.name || ''}`
      : `主要诊断不一致：首页="${homePageDiagnosis?.code} ${homePageDiagnosis?.name || ''}"，结算清单="${insuranceDiagnosis?.code} ${insuranceDiagnosis?.name || ''}"`;

    return {
      alignKey,
      fieldName: 'mainDiagnosis',
      homePageValue: homePageDiagnosis,
      insuranceValue: insuranceDiagnosis,
      differenceType: diffType,
      description,
      reviewed: false,
    };
  }

  /**
   * 将文本比较结果转换为差异类型
   */
  private textResultToDifferenceType(textType: TextDifferenceType): DifferenceType {
    switch (textType) {
      case TextDifferenceType.EXACT:
        return DifferenceType.TEXT_EXACT;
      case TextDifferenceType.NORMALIZED:
        return DifferenceType.TEXT_NORMALIZED;
      case TextDifferenceType.MISMATCH:
        return DifferenceType.TEXT_MISMATCH;
      case TextDifferenceType.EMPTY:
        return DifferenceType.TEXT_EXACT;
      default:
        return DifferenceType.TEXT_MISMATCH;
    }
  }

  /**
   * 按字段分组差异
   */
  private groupByField(differences: DifferenceRecord[]): Map<string, DifferenceRecord[]> {
    const map = new Map<string, DifferenceRecord[]>();

    for (const diff of differences) {
      const existing = map.get(diff.fieldName) || [];
      existing.push(diff);
      map.set(diff.fieldName, existing);
    }

    return map;
  }

  /**
   * 按患者（对齐键）分组差异
   */
  private groupByPatient(differences: DifferenceRecord[]): Map<string, DifferenceRecord[]> {
    const map = new Map<string, DifferenceRecord[]>();

    for (const diff of differences) {
      const existing = map.get(diff.alignKey) || [];
      existing.push(diff);
      map.set(diff.alignKey, existing);
    }

    return map;
  }

  /**
   * 按差异类型分组差异
   */
  private groupByType(differences: DifferenceRecord[]): Map<DifferenceType, DifferenceRecord[]> {
    const map = new Map<DifferenceType, DifferenceRecord[]>();

    for (const diff of differences) {
      const existing = map.get(diff.differenceType) || [];
      existing.push(diff);
      map.set(diff.differenceType, existing);
    }

    return map;
  }

  /**
   * 构建汇总统计
   */
  private buildSummary(
    alignment: AlignmentResult,
    allDifferences: DifferenceRecord[]
  ): ComparisonSummary {
    // 计算有差异的记录数和无差异的记录数
    const patientsWithDifferences = new Set(
      allDifferences.map(d => d.alignKey)
    );

    const totalPaired = alignment.matchedPairs.length;
    const recordsWithDifferences = patientsWithDifferences.size;
    const recordsIdentical = totalPaired - recordsWithDifferences;

    // 按类型统计
    const differencesByType: Record<DifferenceType, number> = {} as Record<DifferenceType, number>;
    for (const diff of allDifferences) {
      differencesByType[diff.differenceType] = (differencesByType[diff.differenceType] || 0) + 1;
    }

    // 按字段统计
    const differencesByField: Record<string, number> = {};
    for (const diff of allDifferences) {
      differencesByField[diff.fieldName] = (differencesByField[diff.fieldName] || 0) + 1;
    }

    return {
      totalPaired,
      recordsWithDifferences,
      recordsIdentical,
      totalDifferences: allDifferences.length,
      differencesByType,
      differencesByField,
    };
  }
}

// ============ 便捷函数 ============

/**
 * 执行完整比对流程
 * @param homePageRecords - 病案首页记录数组
 * @param insuranceRecords - 医保结算清单记录数组
 * @param options - 比对选项
 * @returns 完整比对结果
 */
export function runComparison(
  homePageRecords: HomePageRecord[],
  insuranceRecords: InsuranceRecord[],
  options?: ComparisonEngineOptions
): ComparisonEngineResult {
  const engine = new ComparisonEngine(options);
  return engine.run(homePageRecords, insuranceRecords);
}
