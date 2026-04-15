/**
 * Excel 数据加载器
 * 支持病案首页和医保结算清单 Excel 文件读取（.xlsx/.xls）
 */

import * as XLSX from 'xlsx';
import { existsSync } from 'fs';
import { Diagnosis, Operation, HomePageRecord, InsuranceRecord, InsuranceDiagnosis, InsuranceOperation } from '../types/index.js';

// Excel 列名到标准字段名的映射（首页）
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

// Excel 列名到标准字段名的映射（结算清单）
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

// 必需字段列表
const REQUIRED_FIELDS_HOME = ['patientId', 'visitNo'];
const REQUIRED_FIELDS_INSURANCE = ['patientId', 'visitNo'];

/** 检查文件是否存在 */
function checkFileExists(filePath: string): void {
  if (!existsSync(filePath)) {
    throw new Error(`文件不存在: ${filePath}`);
  }
}

/**
 * 获取 Excel 文件中第一个非空工作表的名称
 */
function getFirstNonEmptySheet(workbook: XLSX.WorkBook): string {
  for (const sheetName of workbook.SheetNames) {
    const sheet = workbook.Sheets[sheetName];
    const range = XLSX.utils.decode_range(sheet['!ref'] || 'A1');
    if (range.e.r > 0) {
      return sheetName;
    }
  }
  return workbook.SheetNames[0];
}

/** 解析诊断列表字符串 */
function parseDiagnosisList(diagnosisStr: string): Diagnosis[] {
  if (!diagnosisStr || diagnosisStr.toString().trim() === '') {
    return [];
  }

  const diagnoses: Diagnosis[] = [];
  const items = diagnosisStr.toString().split(/[;,\n]/).map(s => s.trim()).filter(s => s);

  for (const item of items) {
    const parts = item.split(/[-–]/);
    if (parts.length >= 2) {
      diagnoses.push({
        code: parts[0].trim(),
        name: parts.slice(1).join('-').trim(),
        type: 'other',
      });
    } else {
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
  if (!diagnosisStr || diagnosisStr.toString().trim() === '') {
    return { code: '', name: '', type: 'main' };
  }

  const str = diagnosisStr.toString().trim();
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
  if (!operationStr || operationStr.toString().trim() === '') {
    return [];
  }

  const operations: Operation[] = [];
  const items = operationStr.toString().split(/[;,\n]/).map(s => s.trim()).filter(s => s);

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
  if (!diagnosisStr || diagnosisStr.toString().trim() === '') {
    return [];
  }

  const diagnoses: InsuranceDiagnosis[] = [];
  const items = diagnosisStr.toString().split(/[;,\n]/).map(s => s.trim()).filter(s => s);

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
  if (!operationStr || operationStr.toString().trim() === '') {
    return [];
  }

  const operations: InsuranceOperation[] = [];
  const items = operationStr.toString().split(/[;,\n]/).map(s => s.trim()).filter(s => s);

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

/** 将单元格值转换为字符串 */
function cellToString(value: unknown): string {
  if (value === null || value === undefined) {
    return '';
  }
  if (typeof value === 'number' && !isFinite(value)) {
    return '';
  }
  return String(value);
}

/** 转换首页 Excel 行为 HomePageRecord */
function rowToHomePageRecord(row: Record<string, unknown>): HomePageRecord {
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
      (record as Record<string, unknown>)[colName] = cellToString(value);
      continue;
    }

    switch (fieldName) {
      case 'patientId':
        record.patientId = cellToString(value).trim();
        break;
      case 'visitNo':
        record.visitNo = parseInt(cellToString(value), 10) || 0;
        break;
      case 'admissionDate':
        record.admissionDate = cellToString(value).trim();
        break;
      case 'dischargeDate':
        record.dischargeDate = cellToString(value).trim();
        break;
      case 'mainDiagnosis':
        record.mainDiagnosis = parseMainDiagnosis(cellToString(value));
        break;
      case 'otherDiagnoses':
        record.otherDiagnoses = parseDiagnosisList(cellToString(value));
        break;
      case 'operations':
        record.operations = parseOperationList(cellToString(value));
        break;
      case 'dischargeWay':
        record.dischargeWay = cellToString(value).trim();
        break;
      case 'hospitalDays':
        record.hospitalDays = parseInt(cellToString(value), 10) || 0;
        break;
      case 'totalCost':
        record.totalCost = parseFloat(cellToString(value)) || 0;
        break;
    }
  }

  return record;
}

/** 转换结算清单 Excel 行为 InsuranceRecord */
function rowToInsuranceRecord(row: Record<string, unknown>): InsuranceRecord {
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
      (record as Record<string, unknown>)[colName] = cellToString(value);
      continue;
    }

    switch (fieldName) {
      case 'patientId':
        record.patientId = cellToString(value).trim();
        break;
      case 'visitNo':
        record.visitNo = parseInt(cellToString(value), 10) || 0;
        break;
      case 'admissionDate':
        record.admissionDate = cellToString(value).trim();
        break;
      case 'dischargeDate':
        record.dischargeDate = cellToString(value).trim();
        break;
      case 'diagnoses':
        record.diagnoses = parseInsuranceDiagnosisList(cellToString(value));
        break;
      case 'operations':
        record.operations = parseInsuranceOperationList(cellToString(value));
        break;
      case 'dischargeWay':
        record.dischargeWay = cellToString(value).trim();
        break;
      case 'totalCost':
        record.totalCost = parseFloat(cellToString(value)) || 0;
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
 * 加载病案首页 Excel 文件
 * @param filePath Excel 文件路径（.xlsx 或 .xls）
 * @param customColumnMap 自定义列名映射（可选）
 */
export function loadHomePageExcel(
  filePath: string,
  customColumnMap?: Record<string, string>
): HomePageRecord[] {
  checkFileExists(filePath);

  const workbook = XLSX.readFile(filePath, { cellDates: true });
  const sheetName = getFirstNonEmptySheet(workbook);
  const sheet = workbook.Sheets[sheetName];

  const records = XLSX.utils.sheet_to_json<Record<string, unknown>>(sheet, {
    defval: '',
  });

  if (records.length === 0) {
    throw new Error(`Excel 文件 ${filePath} 中没有找到数据`);
  }

  // 转换记录
  const homePageRecords: HomePageRecord[] = records.map(row => rowToHomePageRecord(row));

  // 验证必需字段
  const validation = validateRequiredFields(homePageRecords, REQUIRED_FIELDS_HOME, '病案首页');
  if (!validation.valid) {
    throw new Error(
      `病案首页 Excel 缺少必需字段: ${validation.missingFields.join(', ')}`
    );
  }

  return homePageRecords;
}

/**
 * 加载医保结算清单 Excel 文件
 * @param filePath Excel 文件路径（.xlsx 或 .xls）
 * @param customColumnMap 自定义列名映射（可选）
 */
export function loadInsuranceExcel(
  filePath: string,
  customColumnMap?: Record<string, string>
): InsuranceRecord[] {
  checkFileExists(filePath);

  const workbook = XLSX.readFile(filePath, { cellDates: true });
  const sheetName = getFirstNonEmptySheet(workbook);
  const sheet = workbook.Sheets[sheetName];

  const records = XLSX.utils.sheet_to_json<Record<string, unknown>>(sheet, {
    defval: '',
  });

  if (records.length === 0) {
    throw new Error(`Excel 文件 ${filePath} 中没有找到数据`);
  }

  // 转换记录
  const insuranceRecords: InsuranceRecord[] = records.map(row => rowToInsuranceRecord(row));

  // 验证必需字段
  const validation = validateRequiredFields(insuranceRecords, REQUIRED_FIELDS_INSURANCE, '医保结算清单');
  if (!validation.valid) {
    throw new Error(
      `医保结算清单 Excel 缺少必需字段: ${validation.missingFields.join(', ')}`
    );
  }

  return insuranceRecords;
}