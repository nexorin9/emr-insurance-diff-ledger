/**
 * CSV 数据加载器
 * 支持病案首页和医保结算清单 CSV 文件读取
 */

import { parse } from 'csv-parse/sync';
import { readFileSync, existsSync } from 'fs';
import { Diagnosis, Operation, HomePageRecord, InsuranceRecord, InsuranceDiagnosis, InsuranceOperation } from '../types/index.js';

// CSV 列名到标准字段名的映射（首页）
const HOME_PAGE_COLUMN_MAP: Record<string, keyof HomePageRecord> = {
  '患者ID': 'patientId',
  'patient_id': 'patientId',
  'PatientID': 'patientId',
  'patientid': 'patientId',
  '住院次数': 'visitNo',
  'visit_no': 'visitNo',
  'VisitNo': 'visitNo',
  'visitno': 'visitNo',
  '入院日期': 'admissionDate',
  'admission_date': 'admissionDate',
  'AdmissionDate': 'admissionDate',
  'admissiondate': 'admissionDate',
  '出院日期': 'dischargeDate',
  'discharge_date': 'dischargeDate',
  'DischargeDate': 'dischargeDate',
  'dischargedate': 'dischargeDate',
  '主要诊断编码': 'mainDiagnosis',
  '主要诊断': 'mainDiagnosis',
  'main_diagnosis': 'mainDiagnosis',
  'MainDiagnosis': 'mainDiagnosis',
  'maindiagnosis': 'mainDiagnosis',
  '其他诊断': 'otherDiagnoses',
  'other_diagnoses': 'otherDiagnoses',
  'OtherDiagnoses': 'otherDiagnoses',
  '其他诊断列表': 'otherDiagnoses',
  '手术操作': 'operations',
  'operations': 'operations',
  'Operations': 'operations',
  '手术操作列表': 'operations',
  '离院方式': 'dischargeWay',
  'discharge_way': 'dischargeWay',
  'DischargeWay': 'dischargeWay',
  'dischargeway': 'dischargeWay',
  '住院天数': 'hospitalDays',
  'hospital_days': 'hospitalDays',
  'HospitalDays': 'hospitalDays',
  'hospitaldays': 'hospitalDays',
  '总费用': 'totalCost',
  'total_cost': 'totalCost',
  'TotalCost': 'totalCost',
  'totalcost': 'totalCost',
};

// CSV 列名到标准字段名的映射（结算清单）
const INSURANCE_COLUMN_MAP: Record<string, keyof InsuranceRecord> = {
  '患者ID': 'patientId',
  'patient_id': 'patientId',
  'PatientID': 'patientId',
  'patientid': 'patientId',
  '住院次数': 'visitNo',
  'visit_no': 'visitNo',
  'VisitNo': 'visitNo',
  'visitno': 'visitNo',
  '入院日期': 'admissionDate',
  'admission_date': 'admissionDate',
  'AdmissionDate': 'admissionDate',
  'admissiondate': 'admissionDate',
  '出院日期': 'dischargeDate',
  'discharge_date': 'dischargeDate',
  'DischargeDate': 'dischargeDate',
  'dischargedate': 'dischargeDate',
  '诊断列表': 'diagnoses',
  'diagnoses': 'diagnoses',
  'Diagnoses': 'diagnoses',
  '主要诊断': 'diagnoses',
  '手术操作': 'operations',
  'operations': 'operations',
  'Operations': 'operations',
  '手术操作列表': 'operations',
  '离院方式': 'dischargeWay',
  'discharge_way': 'dischargeWay',
  'DischargeWay': 'dischargeWay',
  'dischargeway': 'dischargeWay',
  '总费用': 'totalCost',
  'total_cost': 'totalCost',
  'TotalCost': 'totalCost',
  'totalcost': 'totalCost',
};

/** 必需字段列表 */
const REQUIRED_FIELDS_HOME = ['patientId', 'visitNo'];
const REQUIRED_FIELDS_INSURANCE = ['patientId', 'visitNo'];

/** 尝试多种编码读取文件 */
function readFileWithEncoding(filePath: string): string {
  if (!existsSync(filePath)) {
    throw new Error(`文件不存在: ${filePath}`);
  }

  // 尝试 UTF-8
  try {
    return readFileSync(filePath, 'utf-8');
  } catch {
    // 尝试 latin1（兼容 GBK 等单字节和双字节编码）
    try {
      const buffer = readFileSync(filePath);
      return buffer.toString('latin1');
    } catch (latin1Error) {
      throw new Error(`无法读取文件 ${filePath}，尝试了 UTF-8 编码`);
    }
  }
}

/** 解析诊断列表字符串 */
function parseDiagnosisList(diagnosisStr: string): Diagnosis[] {
  if (!diagnosisStr || diagnosisStr.trim() === '') {
    return [];
  }

  const diagnoses: Diagnosis[] = [];
  // 支持多种分隔符：分号、逗号、换行
  const items = diagnosisStr.split(/[;,\n]/).map(s => s.trim()).filter(s => s);

  for (const item of items) {
    // 支持 "编码-名称" 或 "编码 名称" 格式
    const parts = item.split(/[-–]/);
    if (parts.length >= 2) {
      diagnoses.push({
        code: parts[0].trim(),
        name: parts.slice(1).join('-').trim(),
        type: 'other',
      });
    } else {
      // 只有编码或名称
      diagnoses.push({
        code: parts[0].trim(),
        name: parts[0].trim(),
        type: 'other',
      });
    }
  }

  return diagnoses;
}

/** 解析主要诊断字符串 */
function parseMainDiagnosis(diagnosisStr: string): Diagnosis {
  if (!diagnosisStr || diagnosisStr.trim() === '') {
    return { code: '', name: '', type: 'main' };
  }

  const str = diagnosisStr.trim();
  // 支持 "编码-名称" 格式
  const parts = str.split(/[-–]/);
  if (parts.length >= 2) {
    return {
      code: parts[0].trim(),
      name: parts.slice(1).join('-').trim(),
      type: 'main',
    };
  }
  return { code: str, name: str, type: 'main' };
}

/** 解析手术操作列表字符串 */
function parseOperationList(operationStr: string): Operation[] {
  if (!operationStr || operationStr.trim() === '') {
    return [];
  }

  const operations: Operation[] = [];
  const items = operationStr.split(/[;,\n]/).map(s => s.trim()).filter(s => s);

  for (const item of items) {
    const parts = item.split(/[-–]/);
    if (parts.length >= 2) {
      operations.push({
        code: parts[0].trim(),
        name: parts.slice(1).join('-').trim(),
        date: '',
      });
    } else {
      operations.push({
        code: parts[0].trim(),
        name: parts[0].trim(),
        date: '',
      });
    }
  }

  return operations;
}

/** 解析医保诊断列表字符串 */
function parseInsuranceDiagnosisList(diagnosisStr: string): InsuranceDiagnosis[] {
  if (!diagnosisStr || diagnosisStr.trim() === '') {
    return [];
  }

  const diagnoses: InsuranceDiagnosis[] = [];
  const items = diagnosisStr.split(/[;,\n]/).map(s => s.trim()).filter(s => s);

  for (const item of items) {
    const parts = item.split(/[-–]/);
    if (parts.length >= 2) {
      diagnoses.push({
        code: parts[0].trim(),
        name: parts.slice(1).join('-').trim(),
      });
    } else {
      diagnoses.push({
        code: parts[0].trim(),
        name: parts[0].trim(),
      });
    }
  }

  return diagnoses;
}

/** 解析医保手术操作列表字符串 */
function parseInsuranceOperationList(operationStr: string): InsuranceOperation[] {
  if (!operationStr || operationStr.trim() === '') {
    return [];
  }

  const operations: InsuranceOperation[] = [];
  const items = operationStr.split(/[;,\n]/).map(s => s.trim()).filter(s => s);

  for (const item of items) {
    const parts = item.split(/[-–]/);
    if (parts.length >= 2) {
      operations.push({
        code: parts[0].trim(),
        name: parts.slice(1).join('-').trim(),
        date: '',
      });
    } else {
      operations.push({
        code: parts[0].trim(),
        name: parts[0].trim(),
        date: '',
      });
    }
  }

  return operations;
}

/** 转换首页 CSV 行为 HomePageRecord */
function rowToHomePageRecord(row: Record<string, string>): HomePageRecord {
  const record: HomePageRecord = {
    patientId: '',
    visitNo: 0,
    admissionDate: '',
    dischargeDate: '',
    mainDiagnosis: { code: '', name: '', type: 'main' },
    otherDiagnoses: [],
    operations: [],
    dischargeWay: '',
    hospitalDays: 0,
  };

  for (const [colName, value] of Object.entries(row)) {
    const normalizedCol = colName.trim();
    const fieldName = HOME_PAGE_COLUMN_MAP[normalizedCol];

    if (!fieldName) {
      // 存储未知字段
      (record as Record<string, unknown>)[colName] = value;
      continue;
    }

    switch (fieldName) {
      case 'patientId':
        record.patientId = value.trim();
        break;
      case 'visitNo':
        record.visitNo = parseInt(value, 10) || 0;
        break;
      case 'admissionDate':
        record.admissionDate = value.trim();
        break;
      case 'dischargeDate':
        record.dischargeDate = value.trim();
        break;
      case 'mainDiagnosis':
        record.mainDiagnosis = parseMainDiagnosis(value);
        break;
      case 'otherDiagnoses':
        record.otherDiagnoses = parseDiagnosisList(value);
        break;
      case 'operations':
        record.operations = parseOperationList(value);
        break;
      case 'dischargeWay':
        record.dischargeWay = value.trim();
        break;
      case 'hospitalDays':
        record.hospitalDays = parseInt(value, 10) || 0;
        break;
      case 'totalCost':
        record.totalCost = parseFloat(value) || 0;
        break;
    }
  }

  return record;
}

/** 转换结算清单 CSV 行为 InsuranceRecord */
function rowToInsuranceRecord(row: Record<string, string>): InsuranceRecord {
  const record: InsuranceRecord = {
    patientId: '',
    visitNo: 0,
    admissionDate: '',
    dischargeDate: '',
    diagnoses: [],
    operations: [],
    dischargeWay: '',
    totalCost: 0,
  };

  for (const [colName, value] of Object.entries(row)) {
    const normalizedCol = colName.trim();
    const fieldName = INSURANCE_COLUMN_MAP[normalizedCol];

    if (!fieldName) {
      // 存储未知字段
      (record as Record<string, unknown>)[colName] = value;
      continue;
    }

    switch (fieldName) {
      case 'patientId':
        record.patientId = value.trim();
        break;
      case 'visitNo':
        record.visitNo = parseInt(value, 10) || 0;
        break;
      case 'admissionDate':
        record.admissionDate = value.trim();
        break;
      case 'dischargeDate':
        record.dischargeDate = value.trim();
        break;
      case 'diagnoses':
        record.diagnoses = parseInsuranceDiagnosisList(value);
        break;
      case 'operations':
        record.operations = parseInsuranceOperationList(value);
        break;
      case 'dischargeWay':
        record.dischargeWay = value.trim();
        break;
      case 'totalCost':
        record.totalCost = parseFloat(value) || 0;
        break;
    }
  }

  return record;
}

/** 验证必需字段是否存在 */
function validateRequiredFields(
  records: (HomePageRecord | InsuranceRecord)[],
  requiredFields: string[],
  recordType: string
): { valid: boolean; missingFields: string[] } {
  const missingFields: string[] = [];

  for (const record of records) {
    for (const field of requiredFields) {
      const value = (record as Record<string, unknown>)[field];
      if (value === undefined || value === null || value === '') {
        if (!missingFields.includes(field)) {
          missingFields.push(field);
        }
      }
    }
  }

  return {
    valid: missingFields.length === 0,
    missingFields,
  };
}

/**
 * 加载病案首页 CSV 文件
 * @param filePath CSV 文件路径
 * @param customColumnMap 自定义列名映射（可选）
 */
export function loadHomePageCsv(
  filePath: string,
  customColumnMap?: Record<string, string>
): HomePageRecord[] {
  const fileContent = readFileWithEncoding(filePath);

  const records = parse(fileContent, {
    columns: true,
    skip_empty_lines: true,
    trim: true,
    bom: true, // 处理 UTF-8 BOM
  }) as Record<string, string>[];

  // 应用自定义列名映射（如果有）
  let columnMap = { ...HOME_PAGE_COLUMN_MAP };
  if (customColumnMap) {
    columnMap = { ...columnMap, ...customColumnMap };
  }

  // 转换记录
  const homePageRecords: HomePageRecord[] = records.map(row => rowToHomePageRecord(row));

  // 验证必需字段
  const validation = validateRequiredFields(homePageRecords, REQUIRED_FIELDS_HOME, '病案首页');
  if (!validation.valid) {
    throw new Error(
      `病案首页 CSV 缺少必需字段: ${validation.missingFields.join(', ')}`
    );
  }

  return homePageRecords;
}

/**
 * 加载医保结算清单 CSV 文件
 * @param filePath CSV 文件路径
 * @param customColumnMap 自定义列名映射（可选）
 */
export function loadInsuranceCsv(
  filePath: string,
  customColumnMap?: Record<string, string>
): InsuranceRecord[] {
  const fileContent = readFileWithEncoding(filePath);

  const records = parse(fileContent, {
    columns: true,
    skip_empty_lines: true,
    trim: true,
    bom: true,
  }) as Record<string, string>[];

  // 应用自定义列名映射（如果有）
  let columnMap = { ...INSURANCE_COLUMN_MAP };
  if (customColumnMap) {
    columnMap = { ...columnMap, ...customColumnMap };
  }

  // 转换记录
  const insuranceRecords: InsuranceRecord[] = records.map(row => rowToInsuranceRecord(row));

  // 验证必需字段
  const validation = validateRequiredFields(insuranceRecords, REQUIRED_FIELDS_INSURANCE, '医保结算清单');
  if (!validation.valid) {
    throw new Error(
      `医保结算清单 CSV 缺少必需字段: ${validation.missingFields.join(', ')}`
    );
  }

  return insuranceRecords;
}
