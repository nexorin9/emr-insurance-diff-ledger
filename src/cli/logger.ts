import chalk from 'chalk';
import readline from 'readline';

// Console width for formatting
const CONSOLE_WIDTH = 120;

/**
 * ANSI color codes for terminal colors
 */
const colors = {
  info: '\x1b[36m',     // cyan
  success: '\x1b[32m',  // green
  warn: '\x1b[33m',      // yellow
  error: '\x1b[31m',    // red
  primary: '\x1b[35m',   // magenta
  secondary: '\x1b[34m', // blue
  reset: '\x1b[0m',
};

/**
 * Pad string to specified width
 */
function pad(str: string, width: number): string {
  const len = str.length;
  if (len >= width) return str;
  return str + ' '.repeat(width - len);
}

/**
 * Create a divider line
 */
function divider(char: string = '─', width: number = CONSOLE_WIDTH): string {
  return char.repeat(width);
}

/**
 * Logger class for colored console output and progress tracking
 */
export class Logger {
  private currentLine: string = '';
  private spinnerFrames: string[] = ['⠋', '⠙', '⠹', '⠸', '⠼', '⠴', '⠦', '⠧', '⠇', '⠏'];
  private spinnerIndex: number = 0;
  private spinnerInterval: NodeJS.Timeout | null = null;
  private logFile: string | null = null;

  constructor(logFile?: string) {
    if (logFile) {
      this.logFile = logFile;
    }
  }

  /**
   * Write to log file if configured
   */
  private writeToFile(message: string): void {
    if (this.logFile) {
      // Append to file - this would require fs module
      // For now, just console output
    }
  }

  /**
   * Print info message (cyan)
   */
  info(message: string): void {
    const formatted = `[${new Date().toISOString()}] [INFO]  ${message}`;
    console.log(`${colors.info}ℹ ${message}${colors.reset}`);
    this.writeToFile(formatted);
  }

  /**
   * Print success message (green)
   */
  success(message: string): void {
    const formatted = `[${new Date().toISOString()}] [SUCCESS] ${message}`;
    console.log(`${colors.success}✓ ${message}${colors.reset}`);
    this.writeToFile(formatted);
  }

  /**
   * Print warning message (yellow)
   */
  warn(message: string): void {
    const formatted = `[${new Date().toISOString()}] [WARN]  ${message}`;
    console.warn(`${colors.warn}⚠ ${message}${colors.reset}`);
    this.writeToFile(formatted);
  }

  /**
   * Print error message (red)
   */
  error(message: string): void {
    const formatted = `[${new Date().toISOString()}] [ERROR] ${message}`;
    console.error(`${colors.error}✗ ${message}${colors.reset}`);
    this.writeToFile(formatted);
  }

  /**
   * Print primary label message
   */
  primary(message: string): void {
    console.log(`${colors.primary}▶ ${message}${colors.reset}`);
  }

  /**
   * Print secondary label message
   */
  secondary(message: string): void {
    console.log(`${colors.secondary}  ${message}${colors.reset}`);
  }

  /**
   * Print a section header with divider
   */
  section(title: string): void {
    console.log('');
    console.log(`${colors.primary}${divider()}${colors.reset}`);
    console.log(`${colors.primary}  ${title}${colors.reset}`);
    console.log(`${colors.primary}${divider()}${colors.reset}`);
  }

  /**
   * Print a key-value pair
   */
  kv(key: string, value: string): void {
    const k = `${colors.secondary}${pad(key, 20)}${colors.reset}`;
    const v = `${colors.success}${value}${colors.reset}`;
    console.log(`  ${k}: ${v}`);
  }

  /**
   * Print a table row
   */
  tableRow(cells: string[]): void {
    const formatted = cells.map(c => pad(c, 25)).join(' │ ');
    console.log(`  │ ${formatted} │`);
  }

  /**
   * Start a spinner with optional message
   */
  startSpinner(message: string): void {
    this.stopSpinner();
    this.currentLine = message;
    this.spinnerIndex = 0;

    this.spinnerInterval = setInterval(() => {
      process.stdout.write(`\r${colors.info}${this.spinnerFrames[this.spinnerIndex]} ${this.currentLine}${colors.reset}`);
      this.spinnerIndex = (this.spinnerIndex + 1) % this.spinnerFrames.length;
    }, 80);
  }

  /**
   * Update spinner message
   */
  updateSpinner(message: string): void {
    this.currentLine = message;
    process.stdout.write(`\r${colors.info}${this.spinnerFrames[this.spinnerIndex]} ${message}${colors.reset}`);
  }

  /**
   * Stop spinner and print completion message
   */
  stopSpinner(message?: string): void {
    if (this.spinnerInterval) {
      clearInterval(this.spinnerInterval);
      this.spinnerInterval = null;
    }
    if (message) {
      process.stdout.write(`\r${colors.success}✓ ${message}${' '.repeat(Math.max(0, this.currentLine.length - message.length))}${colors.reset}\n`);
    } else if (this.currentLine) {
      process.stdout.write(`\r${' '.repeat(this.currentLine.length + 10)}\r`);
    }
    this.currentLine = '';
  }

  /**
   * Print progress with percentage
   */
  progress(current: number, total: number, label: string): void {
    const percent = Math.round((current / total) * 100);
    const filled = Math.round((current / total) * 40);
    const bar = '█'.repeat(filled) + '░'.repeat(40 - filled);
    process.stdout.write(`\r${colors.info}[${bar}] ${percent}% ${label}${colors.reset}`);

    if (current >= total) {
      process.stdout.write('\n');
    }
  }

  /**
   * Print comparison statistics summary
   */
  printSummary(stats: {
    totalRecords: number;
    matchedRecords: number;
    unmatchedHomePage: number;
    unmatchedInsurance: number;
    totalDifferences: number;
    severeDifferences: number;
    moderateDifferences: number;
    minorDifferences: number;
    fieldStats?: Array<{ field: string; count: number }>;
  }): void {
    console.log('');
    console.log(`${colors.primary}${divider('═', CONSOLE_WIDTH)}${colors.reset}`);
    console.log(`${colors.primary}  比对统计摘要${colors.reset}`);
    console.log(`${colors.primary}${divider('═', CONSOLE_WIDTH)}${colors.reset}`);

    console.log('');
    this.kv('总记录数', `${stats.totalRecords}`);
    this.kv('匹配记录数', `${colors.success}${stats.matchedRecords}${colors.reset}`);
    this.kv('首页未匹配', `${stats.unmatchedHomePage > 0 ? colors.warn : colors.success}${stats.unmatchedHomePage}${colors.reset}`);
    this.kv('结算清单未匹配', `${stats.unmatchedInsurance > 0 ? colors.warn : colors.success}${stats.unmatchedInsurance}${colors.reset}`);

    console.log('');
    console.log(`${colors.error}严重差异${colors.reset}: ${stats.severeDifferences}  ${colors.warn}中度差异${colors.reset}: ${stats.moderateDifferences}  ${colors.success}轻度差异${colors.reset}: ${stats.minorDifferences}`);

    console.log('');
    console.log(`${colors.primary}  字段差异分布${colors.reset}`);
    console.log(`${colors.primary}${divider('─', CONSOLE_WIDTH)}${colors.reset}`);

    if (stats.fieldStats && stats.fieldStats.length > 0) {
      console.log('');
      stats.fieldStats.forEach(({ field, count }) => {
        const bar = '█'.repeat(Math.min(count, 50));
        console.log(`  ${pad(field, 20)} ${colors.warn}${bar}${colors.reset} ${count}`);
      });
    }

    console.log('');
  }

  /**
   * Print a list of items
   */
  list(items: string[], indent: number = 2): void {
    const prefix = ' '.repeat(indent);
    items.forEach(item => {
      console.log(`${prefix}${colors.secondary}•${colors.reset} ${item}`);
    });
  }

  /**
   * Print an empty line
   */
  newline(): void {
    console.log('');
  }

  /**
   * Clear current line
   */
  clearLine(): void {
    process.stdout.write(`\r${' '.repeat(CONSOLE_WIDTH)}\r`);
  }
}

/**
 * Create a default logger instance
 */
export function createLogger(logFile?: string): Logger {
  return new Logger(logFile);
}

/**
 * Default logger export
 */
export const logger = new Logger();

// Stage-specific progress functions
export function logStage(stage: 'load' | 'align' | 'compare' | 'report' | 'anonymize' | 'trend', message: string): void {
  const stageNames = {
    load: '数据加载',
    align: '记录对齐',
    compare: '差异检测',
    report: '报告生成',
    anonymize: '数据脱敏',
    trend: '趋势分析',
  };
  console.log(`${colors.primary}[${stageNames[stage]}]${colors.reset} ${message}`);
}

export function logStageComplete(stage: 'load' | 'align' | 'compare' | 'report' | 'anonymize' | 'trend', message: string): void {
  const stageNames = {
    load: '数据加载',
    align: '记录对齐',
    compare: '差异检测',
    report: '报告生成',
    anonymize: '数据脱敏',
    trend: '趋势分析',
  };
  console.log(`${colors.success}✓ [${stageNames[stage]}] ${message}${colors.reset}`);
}

export function logDataLoaded(count: number, source: string): void {
  console.log(`${colors.success}✓ 已加载 ${count} 条记录 (${source})${colors.reset}`);
}

export function logAlignmentResult(matched: number, unmatchedHp: number, unmatchedIns: number): void {
  console.log('');
  console.log(`${colors.info}对齐结果:${colors.reset}`);
  console.log(`  ${colors.success}匹配: ${matched}${colors.reset}`);
  if (unmatchedHp > 0) {
    console.log(`  ${colors.warn}首页未匹配: ${unmatchedHp}${colors.reset}`);
  }
  if (unmatchedIns > 0) {
    console.log(`  ${colors.warn}结算清单未匹配: ${unmatchedIns}${colors.reset}`);
  }
}

export function logDifferenceFound(field: string, type: string): void {
  console.log(`  ${colors.warn}⚠ 差异: ${field} (${type})${colors.reset}`);
}

export function logReportGenerated(htmlPath: string, csvPath: string): void {
  console.log('');
  console.log(`${colors.success}✓ 报告已生成:${colors.reset}`);
  console.log(`  ${colors.info}HTML: ${htmlPath}${colors.reset}`);
  console.log(`  ${colors.info}CSV:  ${csvPath}${colors.reset}`);
}
