/**
 * 剪贴板数据加载器
 * 支持从标准输入读取 JSON 数据（模拟剪贴板粘贴）
 */

import * as readline from 'readline';
import {
  HomePageRecord,
  InsuranceRecord,
  Diagnosis,
  Operation,
  InsuranceDiagnosis,
  InsuranceOperation,
} from '../types/index.js';

/** JSON 字段名到标准字段名的映射（首页） */
const HOME_PAGE_FIELD_MAP: Record<string, keyof HomePageRecord> = {
  'patientId': 'patientId',
  'patient_id': 'patientId',
  'PatientID': 'patientId',
  '患者ID': 'patientId',
  'visitNo': 'visitNo',
  'visit_no': 'visitNo',
  '住院次数': 'visitNo',
  'admissionDate': 'admissionDate',
  'admission_date': 'admissionDate',
  '入院日期': 'admissionDate',
  'dischargeDate': 'dischargeDate',
  'discharge_date': 'dischargeDate',
  '出院日期': 'dischargeDate',
  'mainDiagnosis': 'mainDiagnosis',
  'main_diagnosis': 'mainDiagnosis',
  '主要诊断': 'mainDiagnosis',
  'otherDiagnoses': 'otherDiagnoses',
  'other_diagnoses': 'otherDiagnoses',
  '其他诊断': 'otherDiagnoses',
  'operations': 'operations',
  '手术操作': 'operations',
  'dischargeWay': 'dischargeWay',
  'discharge_way': 'dischargeWay',
  '离院方式': 'dischargeWay',
  'hospitalDays': 'hospitalDays',
  'hospital_days': 'hospitalDays',
  '住院天数': 'hospitalDays',
  'totalCost': 'totalCost',
  'total_cost': 'totalCost',
  '总费用': 'totalCost',
};

/** JSON 字段名到标准字段名的映射（结算清单） */
const INSURANCE_FIELD_MAP: Record<string, keyof InsuranceRecord> = {
  'patientId': 'patientId',
  'patient_id': 'patientId',
  'PatientID': 'patientId',
  '患者ID': 'patientId',
  'visitNo': 'visitNo',
  'visit_no': 'visitNo',
  '住院次数': 'visitNo',
  'admissionDate': 'admissionDate',
  'admission_date': 'admissionDate',
  '入院日期': 'admissionDate',
  'dischargeDate': 'dischargeDate',
  'discharge_date': 'dischargeDate',
  '出院日期': 'dischargeDate',
  'diagnoses': 'diagnoses',
  '诊断列表': 'diagnoses',
  'diagnosesList': 'diagnoses',
  'operations': 'operations',
  '手术操作': 'operations',
  'dischargeWay': 'dischargeWay',
  'discharge_way': 'dischargeWay',
  '离院方式': 'dischargeWay',
  'totalCost': 'totalCost',
  'total_cost': 'totalCost',
  '总费用': 'totalCost',
};

/** 必需字段列表 */
const REQUIRED_FIELDS_HOME = ['patientId', 'visitNo'];
const REQUIRED_FIELDS_INSURANCE = ['patientId', 'visitNo'];

/**
 * 从 stdin 读取全部内容
 */
function readFromStdin(): Promise<string> {
  return new Promise((resolve, reject) => {
    const rl = readline.createInterface({
      input: process.stdin,
      output: process.stdout,
      terminal: false,
    });

    const lines: string[] = [];

    rl.on('line', (line) => {
      lines.push(line);
    });

    rl.on('close', () => {
      resolve(lines.join('\n'));
    });

    rl.on('error', (err) => {
      reject(err);
    });

    // 设置超时，防止永远等待输入
    setTimeout(() => {
      reject(new Error('从剪贴板读取超时，请确保已粘贴数据并以 Ctrl+D (Unix) 或 Ctrl+Z (Windows) 结束输入'));
    }, 60000);
  });
}

/**
 * 解析诊断列表（支持多种格式）
 */
function parseDiagnosisList(data: unknown): Diagnosis[] {
  if (!data) return [];

  if (typeof data === 'string') {
    const diagnoses: Diagnosis[] = [];
    const items = data.split(/[;,\n]/).map(s => s.trim()).filter(s => s);
    for (const item of items) {
      const parts = item.split(/[-–]/);
      diagnoses.push({
        code: parts[0]?.trim() || '',
        name: parts.length >= 2 ? parts.slice(1).join('-').trim() : parts[0]?.trim() || '',
        type: 'other',
      });
    }
    return diagnoses;
  }

  if (Array.isArray(data)) {
    return data.map(item => {
      if (typeof item === 'string') {
        const parts = item.split(/[-–]/);
        return {
          code: parts[0]?.trim() || '',
          name: parts.length >= 2 ? parts.slice(1).join('-').trim() : parts[0]?.trim() || '',
          type: 'other' as const,
        };
      }
      if (typeof item === 'object' && item !== null) {
        const obj = item as Record<string, unknown>;
        return {
          code: String(obj['code'] || obj['编码'] || ''),
          name: String(obj['name'] || obj['名称'] || ''),
          type: (obj['type'] as 'main' | 'other') || 'other',
        };
      }
      return { code: '', name: String(item), type: 'other' as const };
    });
  }

  return [];
}

/**
 * 解析主要诊断
 */
function parseMainDiagnosis(data: unknown): Diagnosis {
  if (!data) return { code: '', name: '', type: 'main' };

  if (typeof data === 'string') {
    const parts = data.split(/[-–]/);
    return {
      code: parts[0]?.trim() || '',
      name: parts.length >= 2 ? parts.slice(1).join('-').trim() : parts[0]?.trim() || '',
      type: 'main',
    };
  }

  if (typeof data === 'object' && data !== null) {
    const obj = data as Record<string, unknown>;
    return {
      code: String(obj['code'] || obj['编码'] || ''),
      name: String(obj['name'] || obj['名称'] || ''),
      type: 'main',
    };
  }

  return { code: String(data), name: String(data), type: 'main' };
}

/**
 * 解析手术操作列表
 */
function parseOperationList(data: unknown): Operation[] {
  if (!data) return [];

  if (typeof data === 'string') {
    const operations: Operation[] = [];
    const items = data.split(/[;,\n]/).map(s => s.trim()).filter(s => s);
    for (const item of items) {
      const parts = item.split(/[-–]/);
      operations.push({
        code: parts[0]?.trim() || '',
        name: parts.length >= 2 ? parts.slice(1).join('-').trim() : parts[0]?.trim() || '',
        date: '',
      });
    }
    return operations;
  }

  if (Array.isArray(data)) {
    return data.map(item => {
      if (typeof item === 'string') {
        const parts = item.split(/[-–]/);
        return {
          code: parts[0]?.trim() || '',
          name: parts.length >= 2 ? parts.slice(1).join('-').trim() : parts[0]?.trim() || '',
          date: '',
        };
      }
      if (typeof item === 'object' && item !== null) {
        const obj = item as Record<string, unknown>;
        return {
          code: String(obj['code'] || obj['编码'] || ''),
          name: String(obj['name'] || obj['名称'] || ''),
          date: String(obj['date'] || obj['日期'] || ''),
        };
      }
      return { code: '', name: String(item), date: '' };
    });
  }

  return [];
}

/**
 * 解析医保诊断列表
 */
function parseInsuranceDiagnosisList(data: unknown): InsuranceDiagnosis[] {
  if (!data) return [];

  if (typeof data === 'string') {
    const diagnoses: InsuranceDiagnosis[] = [];
    const items = data.split(/[;,\n]/).map(s => s.trim()).filter(s => s);
    for (const item of items) {
      const parts = item.split(/[-–]/);
      diagnoses.push({
        code: parts[0]?.trim() || '',
        name: parts.length >= 2 ? parts.slice(1).join('-').trim() : parts[0]?.trim() || '',
      });
    }
    return diagnoses;
  }

  if (Array.isArray(data)) {
    return data.map(item => {
      if (typeof item === 'string') {
        const parts = item.split(/[-–]/);
        return {
          code: parts[0]?.trim() || '',
          name: parts.length >= 2 ? parts.slice(1).join('-').trim() : parts[0]?.trim() || '',
        };
      }
      if (typeof item === 'object' && item !== null) {
        const obj = item as Record<string, unknown>;
        return {
          code: String(obj['code'] || obj['编码'] || ''),
          name: String(obj['name'] || obj['名称'] || ''),
        };
      }
      return { code: '', name: String(item) };
    });
  }

  return [];
}

/**
 * 解析医保手术操作列表
 */
function parseInsuranceOperationList(data: unknown): InsuranceOperation[] {
  if (!data) return [];

  if (typeof data === 'string') {
    const operations: InsuranceOperation[] = [];
    const items = data.split(/[;,\n]/).map(s => s.trim()).filter(s => s);
    for (const item of items) {
      const parts = item.split(/[-–]/);
      operations.push({
        code: parts[0]?.trim() || '',
        name: parts.length >= 2 ? parts.slice(1).join('-').trim() : parts[0]?.trim() || '',
        date: '',
      });
    }
    return operations;
  }

  if (Array.isArray(data)) {
    return data.map(item => {
      if (typeof item === 'string') {
        const parts = item.split(/[-–]/);
        return {
          code: parts[0]?.trim() || '',
          name: parts.length >= 2 ? parts.slice(1).join('-').trim() : parts[0]?.trim() || '',
          date: '',
        };
      }
      if (typeof item === 'object' && item !== null) {
        const obj = item as Record<string, unknown>;
        return {
          code: String(obj['code'] || obj['编码'] || ''),
          name: String(obj['name'] || obj['名称'] || ''),
          date: String(obj['date'] || obj['日期'] || ''),
        };
      }
      return { code: '', name: String(item), date: '' };
    });
  }

  return [];
}

/**
 * 转换 JSON 对象为 HomePageRecord
 */
function jsonToHomePageRecord(json: Record<string, unknown>): HomePageRecord {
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

  for (const [key, value] of Object.entries(json)) {
    const normalizedKey = key.trim();
    const fieldName = HOME_PAGE_FIELD_MAP[normalizedKey];

    if (!fieldName) {
      record[key] = value;
      continue;
    }

    switch (fieldName) {
      case 'patientId':
        record.patientId = String(value || '').trim();
        break;
      case 'visitNo':
        record.visitNo = typeof value === 'number' ? value : parseInt(String(value), 10) || 0;
        break;
      case 'admissionDate':
        record.admissionDate = String(value || '').trim();
        break;
      case 'dischargeDate':
        record.dischargeDate = String(value || '').trim();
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
        record.dischargeWay = String(value || '').trim();
        break;
      case 'hospitalDays':
        record.hospitalDays = typeof value === 'number' ? value : parseInt(String(value), 10) || 0;
        break;
      case 'totalCost':
        record.totalCost = typeof value === 'number' ? value : parseFloat(String(value)) || 0;
        break;
    }
  }

  return record;
}

/**
 * 转换 JSON 对象为 InsuranceRecord
 */
function jsonToInsuranceRecord(json: Record<string, unknown>): InsuranceRecord {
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

  for (const [key, value] of Object.entries(json)) {
    const normalizedKey = key.trim();
    const fieldName = INSURANCE_FIELD_MAP[normalizedKey];

    if (!fieldName) {
      record[key] = value;
      continue;
    }

    switch (fieldName) {
      case 'patientId':
        record.patientId = String(value || '').trim();
        break;
      case 'visitNo':
        record.visitNo = typeof value === 'number' ? value : parseInt(String(value), 10) || 0;
        break;
      case 'admissionDate':
        record.admissionDate = String(value || '').trim();
        break;
      case 'dischargeDate':
        record.dischargeDate = String(value || '').trim();
        break;
      case 'diagnoses':
        record.diagnoses = parseInsuranceDiagnosisList(value);
        break;
      case 'operations':
        record.operations = parseInsuranceOperationList(value);
        break;
      case 'dischargeWay':
        record.dischargeWay = String(value || '').trim();
        break;
      case 'totalCost':
        record.totalCost = typeof value === 'number' ? value : parseFloat(String(value)) || 0;
        break;
    }
  }

  return record;
}

/**
 * 验证必需字段是否存在
 */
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
 * 从剪贴板加载病案首页数据
 * 使用方式: 将 JSON 数据复制到剪贴板，然后运行命令
 */
export async function loadHomePageFromClipboard(): Promise<HomePageRecord[]> {
  const content = await readFromStdin();

  if (!content.trim()) {
    throw new Error('剪贴板内容为空');
  }

  let jsonData: unknown;
  try {
    jsonData = JSON.parse(content);
  } catch {
    throw new Error('剪贴板内容不是有效的 JSON 格式');
  }

  let recordsArray: Record<string, unknown>[] = [];

  if (Array.isArray(jsonData)) {
    recordsArray = jsonData as Record<string, unknown>[];
  } else if (typeof jsonData === 'object' && jsonData !== null) {
    const obj = jsonData as Record<string, unknown>;
    if (obj['data'] && Array.isArray(obj['data'])) {
      recordsArray = obj['data'] as Record<string, unknown>[];
    } else if (obj['records'] && Array.isArray(obj['records'])) {
      recordsArray = obj['records'] as Record<string, unknown>[];
    } else if (obj['homePage'] && Array.isArray(obj['homePage'])) {
      recordsArray = obj['homePage'] as Record<string, unknown>[];
    } else if (obj['home_page'] && Array.isArray(obj['home_page'])) {
      recordsArray = obj['home_page'] as Record<string, unknown>[];
    } else {
      recordsArray = [obj];
    }
  } else {
    throw new Error('剪贴板内容格式不正确，应为 JSON 数组或对象');
  }

  const homePageRecords: HomePageRecord[] = recordsArray.map(json => jsonToHomePageRecord(json));

  const validation = validateRequiredFields(homePageRecords, REQUIRED_FIELDS_HOME, '病案首页');
  if (!validation.valid) {
    throw new Error(`病案首页数据缺少必需字段: ${validation.missingFields.join(', ')}`);
  }

  return homePageRecords;
}

/**
 * 从剪贴板加载医保结算清单数据
 */
export async function loadInsuranceFromClipboard(): Promise<InsuranceRecord[]> {
  const content = await readFromStdin();

  if (!content.trim()) {
    throw new Error('剪贴板内容为空');
  }

  let jsonData: unknown;
  try {
    jsonData = JSON.parse(content);
  } catch {
    throw new Error('剪贴板内容不是有效的 JSON 格式');
  }

  let recordsArray: Record<string, unknown>[] = [];

  if (Array.isArray(jsonData)) {
    recordsArray = jsonData as Record<string, unknown>[];
  } else if (typeof jsonData === 'object' && jsonData !== null) {
    const obj = jsonData as Record<string, unknown>;
    if (obj['data'] && Array.isArray(obj['data'])) {
      recordsArray = obj['data'] as Record<string, unknown>[];
    } else if (obj['records'] && Array.isArray(obj['records'])) {
      recordsArray = obj['records'] as Record<string, unknown>[];
    } else if (obj['insurance'] && Array.isArray(obj['insurance'])) {
      recordsArray = obj['insurance'] as Record<string, unknown>[];
    } else if (obj['insuranceList'] && Array.isArray(obj['insuranceList'])) {
      recordsArray = obj['insuranceList'] as Record<string, unknown>[];
    } else {
      recordsArray = [obj];
    }
  } else {
    throw new Error('剪贴板内容格式不正确，应为 JSON 数组或对象');
  }

  const insuranceRecords: InsuranceRecord[] = recordsArray.map(json => jsonToInsuranceRecord(json));

  const validation = validateRequiredFields(insuranceRecords, REQUIRED_FIELDS_INSURANCE, '医保结算清单');
  if (!validation.valid) {
    throw new Error(`医保结算清单数据缺少必需字段: ${validation.missingFields.join(', ')}`);
  }

  return insuranceRecords;
}
