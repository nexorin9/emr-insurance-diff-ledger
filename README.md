# 病案首页 vs 医保结算清单 字段级差异台账

对病案首页与医保结算清单进行字段级逐项比对，生成差异台账和整改建议清单，辅助病案室和医保办主动发现口径不一致。

## 功能特性

- **多格式数据加载**：支持 CSV、Excel、JSON 文件以及剪贴板粘贴
- **字段映射配置**：标准映射表 + 自定义映射覆盖
- **记录对齐引擎**：按 PatientID + 住院次数自动配对
- **字段级差异检测**：数值字段（容差支持）、文本字段（标准化匹配）、列表字段（集合比对）
- **HTML 可视化报告**：汇总统计、图表可视化、差异明细、字段映射可视化
- **CSV 明细导出**：差异明细、未匹配记录（UTF-8 BOM 编码）
- **整改建议生成**：按差异类型和优先级自动生成整改建议
- **CLI 交互工具**：支持命令行参数、交互式输入、配置文件、环境变量
- **数据脱敏**：支持 PatientID 和敏感字段脱敏输出
- **顺序校验**：可选择检查诊断/手术操作的填报顺序

## 技术栈

- Node.js / TypeScript
- Commander.js (CLI 框架)
- xlsx (Excel 文件处理)
- csv-parse (CSV 文件处理)
- ECharts (图表可视化)
- chalk (彩色终端输出)
- inquirer (交互式提示)
- dotenv (环境变量支持)

## 安装

```bash
# 进入项目目录
cd emr-insurance-diff-ledger

# 安装依赖
npm install

# 编译 TypeScript
npm run build
```

## 使用方法

### 基础用法

```bash
# 使用示例数据运行（编译后）
node dist/cli/index.js --homepage data/sample_homepage.csv --insurance data/sample_insurance.csv

# 或者使用 tsx 直接运行（无需编译）
npx tsx src/cli/index.ts --homepage data/sample_homepage.csv --insurance data/sample_insurance.csv
```

### 交互式模式

```bash
# 启动交互式引导
node dist/cli/index.js --interactive
```

交互式模式会引导您完成：
1. 选择首页数据来源（文件或剪贴板）
2. 选择结算清单数据来源
3. 配置输出目录
4. 设置可选参数（容差、脱敏、顺序校验）

### 完整参数说明

| 参数 | 简写 | 说明 | 默认值 |
|------|------|------|--------|
| `--homepage <path>` | `-H` | 病案首页文件路径（CSV/Excel/JSON）或 `clipboard` | - |
| `--insurance <path>` | `-I` | 医保结算清单文件路径 | - |
| `--output <dir>` | `-O` | 报告输出目录 | `./output` |
| `--homepage-format <format>` | - | 首页文件格式：`csv`, `excel`, `json`, `clipboard` | `csv` |
| `--insurance-format <format>` | - | 结算清单文件格式 | `csv` |
| `--custom-mapping <path>` | `-M` | 自定义字段映射文件（JSON） | - |
| `--tolerance <number>` | `-T` | 数值容差（默认 0，严格相等） | `0` |
| `--anonymize` | `-A` | 对输出数据进行脱敏处理 | `false` |
| `--check-order` | - | 检查列表字段（诊断/手术）顺序 | `false` |
| `--interactive` | - | 启用交互式输入模式 | `false` |
| `--batch <dir>` | - | 批量比对模式（指定目录） | - |
| `--config <path>` | `-C` | 指定配置文件路径 | `config/default-config.json` |

### 使用示例

```bash
# CSV 文件比对
node dist/cli/index.js \
  --homepage ./data/homepage.csv \
  --insurance ./data/insurance.csv

# Excel 文件比对
node dist/cli/index.js \
  --homepage ./data/homepage.xlsx \
  --insurance ./data/insurance.xlsx \
  --homepage-format excel \
  --insurance-format excel

# 带数值容差（住院天数相差1天内不报差异）
node dist/cli/index.js \
  --homepage data/sample_homepage.csv \
  --insurance data/sample_insurance.csv \
  --tolerance 1

# 启用顺序校验（诊断顺序不一致也视为差异）
node dist/cli/index.js \
  --homepage data/sample_homepage.csv \
  --insurance data/sample_insurance.csv \
  --check-order

# 输出到指定目录
node dist/cli/index.js \
  --homepage data/sample_homepage.csv \
  --insurance data/sample_insurance.csv \
  --output ./my-report

# 使用自定义字段映射
node dist/cli/index.js \
  --homepage data/sample_homepage.csv \
  --insurance data/sample_insurance.csv \
  --custom-mapping ./config/my-mapping.json

# 启用数据脱敏
node dist/cli/index.js \
  --homepage data/sample_homepage.csv \
  --insurance data/sample_insurance.csv \
  --anonymize
```

### 配置文件

项目支持通过配置文件设置默认参数，减少命令行输入：

```bash
# 创建配置文件
cp .env.example .env
```

编辑 `.env` 或 `config/default-config.json`：

```json
{
  "output": "./output",
  "tolerance": 0,
  "homepageFormat": "csv",
  "insuranceFormat": "csv"
}
```

**配置优先级**：CLI 参数 > 配置文件 > `.env` 环境变量 > 默认值

## 字段映射说明

### 标准映射表

系统内置病案首页与医保结算清单的标准字段映射：

| 病案首页字段 | 医保结算字段 | 数据类型 | 可比性 | 说明 |
|-------------|-------------|---------|--------|------|
| patientId | patient_id | string | 完全可比 | 患者ID — 核心对齐键 |
| visitNo | visit_no | number | 完全可比 | 住院次数 — 核心对齐键 |
| admissionDate | admission_date | date | 完全可比 | 入院日期 |
| dischargeDate | discharge_date | date | 完全可比 | 出院日期 |
| mainDiagnosis | main_diagnosis | object | 部分可比 | 主要诊断（编码体系可能不同） |
| otherDiagnoses | other_diagnoses | list | 部分可比 | 其他诊断列表（数量/编码可能不一致） |
| operations | operations | list | 部分可比 | 手术操作列表（可能漏报或编码差异） |
| dischargeWay | discharge_way | string | 部分可比 | 离院方式（编码体系可能不同） |
| hospitalDays | hospitalDays | number | 完全可比 | 住院天数（应数值相等） |
| totalCost | totalCost | number | 部分可比 | 总费用（可能因结算规则不同） |

### 可比性说明

- **完全可比**：字段含义和数据格式一致，可直接比对
  - 数值字段：支持容差比对
  - 日期字段：精确比对
  - 字符串字段：精确比对或标准化比对

- **部分可比**：字段含义相同但编码体系或格式可能不同
  - 诊断编码：ICD-10 vs 医保结算编码，需标准化后比对
  - 离院方式：不同编码体系，需映射转换

- **不可比**：字段在另一方不存在，不纳入比对

### 自定义映射

如需调整标准映射，可创建自定义映射文件：

```json
{
  "fields": [
    {
      "homePageField": "mainDiagnosis",
      "insuranceField": "diagnoses",
      "comparability": "partial",
      "dataType": "list"
    }
  ]
}
```

## 输出文件说明

### HTML 差异台账报告

生成文件：`./output/diff-report.html`

报告包含：

1. **数据概览**
   - 配对记录总数
   - 完全匹配记录数
   - 有差异记录数
   - 未匹配记录数

2. **差异分布图表**
   - 差异类型分布饼图
   - 字段差异频次柱状图

3. **字段映射可视化**
   - 首页字段 ↔ 结算清单字段对应关系
   - 颜色标识可比性（绿色=完全、黄色=部分、灰色=不可比）
   - 点击字段可高亮相关差异记录

4. **差异明细表**
   - 患者ID、住院次数
   - 字段名、首页值、结算清单值
   - 差异类型、严重程度
   - 整改建议（可折叠详情）

5. **未匹配记录**
   - 首页有但结算清单无的记录
   - 结算清单有但首页无的记录

### CSV 差异明细

生成文件：`./output/diff-details.csv`

### 导出 PDF

HTML 报告支持通过浏览器打印功能导出为 PDF：

1. 在浏览器中打开 `diff-report.html`
2. 按 `Ctrl+P`（Windows）或 `Cmd+P`（Mac）打开打印对话框
3. 在「目标打印机」中选择「另存为 PDF」或「Microsoft Print to PDF」
4. 选择「横向」以获得最佳打印效果
5. 点击「保存」或「打印」

**打印优化特性**：
- 自动分页，表头在每页重复显示
- 禁止在表格行中间分页
- 彩色内容在打印时保持颜色
- 页眉显示报告标题，页脚显示生成日期和页码
- 图表和字段映射表以适合打印的布局显示

**注意**：建议使用 Chrome、Edge 或 Firefox 浏览器以获得最佳打印效果。

包含所有差异记录的完整信息：

| 列名 | 说明 |
|------|------|
| PatientID | 患者ID |
| 住院次数 | 住院次数 |
| 字段名 | 差异字段名称 |
| 首页值 | 病案首页原始值 |
| 结算清单值 | 医保结算清单原始值 |
| 差异类型 | NUMERIC / TEXT / LIST / MISSING / TYPE_MISMATCH |
| 差异描述 | 差异具体说明 |
| 严重程度 | severe / moderate / minor |

### 未匹配记录

生成文件：`./output/unmatched-records.csv`

包含未匹配记录的详细信息，便于追溯数据缺失原因。

### 整改建议

系统根据差异类型自动生成整改建议，包含：

- **优先级**：高（严重差异建议优先处理）、中、低
- **涉及部门**：病案室、医保办、临床科室等
- **核查要点**：具体需要检查的数据项和填报规范

## 示例数据

项目附带示例数据集用于测试和演示：

- `data/sample_homepage.csv`：20 条模拟病案首页记录
- `data/sample_insurance.csv`：20 条对应的医保结算清单记录

示例数据设计了以下差异场景：

| 患者ID | 差异字段 | 差异说明 |
|--------|---------|---------|
| P000001 | otherDiagnoses | 其他诊断数量不一致（首页4个，结算清单5个） |
| P000002 | mainDiagnosis | 主要诊断编码不一致（E11.900 vs E11.900） |
| P000004 | mainDiagnosis, otherDiagnoses | 主诊断和诊断列表均有差异 |
| P000005 | otherDiagnoses | 其他诊断数量差1个 |
| P000006 | otherDiagnoses | 其他诊断列表差异 |
| P000007 | operations | 手术操作漏报 |
| P000009 | otherDiagnoses | 其他诊断数量差异 |
| P000010 | mainDiagnosis | 主要诊断不一致 |
| P000013 | dischargeWay | 离院方式不一致（医嘱离院 vs 非医嘱离院） |
| P000014 | hospitalDays | 住院天数差异（5天 vs 4天，容差=0时报差异） |

## 使用真实数据

### 准备工作

使用您的真实数据前，请按以下清单检查：

#### 1. 文件格式要求

| 格式 | 要求 |
|------|------|
| CSV | UTF-8 或 GBK 编码，逗号分隔，第一行为列头 |
| Excel | .xlsx 或 .xls 格式，第一个工作表包含数据 |
| JSON | 数组格式，每个元素为一条记录 |

#### 2. 必需字段（对齐键）

**病案首页** 和 **医保结算清单** 必须同时包含以下字段：

| 字段名（CSV表头） | 说明 |
|------------------|------|
| `patient_id` 或 `patientId` | 患者ID，区分不同患者 |
| `visit_no` 或 `visitNo` | 住院次数，区分同一患者多次住院 |

#### 3. 推荐字段（比对字段）

| 病案首页字段 | 医保结算字段 | 说明 |
|-------------|-------------|------|
| `admission_date` | `admission_date` | 入院日期 |
| `discharge_date` | `discharge_date` | 出院日期 |
| `main_diagnosis` | `main_diagnosis` | 主要诊断 |
| `other_diagnoses` | `other_diagnoses` | 其他诊断（JSON数组格式） |
| `operations` | `operations` | 手术操作（JSON数组格式） |
| `discharge_way` | `discharge_way` | 离院方式 |
| `hospital_days` | `hospital_days` | 住院天数 |
| `total_cost` | `total_cost` | 总费用 |

#### 4. 数据准备检查清单

运行以下命令前，请确认：

- [ ] 文件路径正确（可用绝对路径）
- [ ] CSV/Excel 文件已包含列头行
- [ ] `patient_id` 和 `visit_no` 字段存在且非空
- [ ] 病案首页与结算清单的 `patient_id` + `visit_no` 有交集（否则全部未匹配）
- [ ] 如使用 JSON 格式，请确认 JSON 结构为数组

#### 5. 使用示例

**方式一：通过 .env 配置（推荐）**

```bash
# 1. 编辑 .env 文件
cp .env.example .env
# 编辑 .env，填入真实数据路径

# 2. 运行 CLI
node dist/cli/index.js
```

**方式二：直接指定路径**

```bash
# CSV 文件
node dist/cli/index.js \
  --homepage /path/to/your/homepage.csv \
  --insurance /path/to/your/insurance.csv

# Excel 文件
node dist/cli/index.js \
  --homepage /path/to/your/homepage.xlsx \
  --insurance /path/to//path/to/your/insurance.xlsx \
  --homepage-format excel \
  --insurance-format excel
```

**方式三：使用配置文件**

```bash
# 创建自定义配置文件
cat > config/my-config.json << 'EOF'
{
  "homepage": "/path/to/homepage.csv",
  "insurance": "/path/to/insurance.csv",
  "output": "./my-report",
  "tolerance": 0
}
EOF

# 运行
node dist/cli/index.js --config config/my-config.json
```

#### 6. 字段名不一致时

如果您的数据字段名与标准映射不一致，可使用自定义映射：

```bash
node dist/cli/index.js \
  --homepage /path/to/homepage.csv \
  --insurance /path/to/insurance.csv \
  --custom-mapping /path/to/custom-mapping.json
```

#### 7. 常见问题排查

| 症状 | 可能原因 | 解决方法 |
|------|---------|---------|
| 全部"未匹配" | 两份数据的 patient_id/visit_no 无交集 | 检查数据是否为同一批次 |
| 部分"未匹配" | 部分患者只在一边存在 | 正常现象，可接受 |
| 字段读取失败 | 列头名与预期不符 | 使用 --custom-mapping 自定义映射 |
| 编码乱码 | CSV 文件不是 UTF-8 | 转换为 UTF-8 或使用 --homepage-format 指定编码 |

## 常见问题

### Q: 编译失败怎么办？

```bash
# 检查 TypeScript 配置
cat tsconfig.json

# 手动编译
npx tsc

# 查看编译错误
npx tsc --noEmit
```

### Q: 数据加载失败？

1. 检查文件路径是否正确
2. 确认文件格式与 `--homepage-format` / `--insurance-format` 一致
3. 检查 CSV 文件编码（支持 GBK 和 UTF-8）
4. 确认必需字段存在：patient_id, visit_no

### Q: 数值容差如何使用？

`--tolerance 1` 表示允许 1 的误差：
- `--tolerance 0`：住院天数 10 vs 11 → 报差异
- `--tolerance 1`：住院天数 10 vs 11 → 不报差异
- `--tolerance 1`：住院天数 10 vs 12 → 报差异

### Q: 如何处理编码不一致？

系统内置标准化匹配，会去除：
- 前后空格
- 大小写差异
- ICD 编码前缀（如 `E11.900` vs `e11.900`）

如需更灵活的映射，可使用 `--custom-mapping` 参数。

## 项目结构

```
emr-insurance-diff-ledger/
├── src/
│   ├── data-loader/         # 多格式数据加载器
│   │   ├── csv-loader.ts    # CSV 加载器
│   │   ├── excel-loader.ts  # Excel 加载器
│   │   ├── json-loader.ts   # JSON 加载器
│   │   ├── clipboard-loader.ts  # 剪贴板加载器
│   │   └── index.ts        # 统一入口
│   ├── field-mapper/        # 字段映射配置
│   │   ├── standard-mapping.ts  # 标准映射
│   │   ├── custom-mapping.ts    # 自定义映射
│   │   └── index.ts
│   ├── comparison/          # 比对引擎
│   │   ├── aligner.ts      # 记录对齐
│   │   ├── numeric-compare.ts    # 数值比对
│   │   ├── text-compare.ts      # 文本比对
│   │   ├── list-compare.ts      # 列表比对
│   │   ├── difference-classifier.ts  # 差异分类
│   │   ├── comparison-engine.ts    # 比对编排
│   │   └── index.ts
│   ├── report/              # 报告生成器
│   │   ├── html-reporter.ts     # HTML 报告
│   │   ├── csv-exporter.ts      # CSV 导出
│   │   ├── remediation-advisor.ts  # 整改建议
│   │   └── index.ts
│   ├── cli/                 # CLI 工具
│   │   ├── index.ts        # 主入口
│   │   ├── prompt.ts        # 交互式提示
│   │   ├── logger.ts        # 日志输出
│   │   └── index.ts
│   └── types/               # 类型定义
│       └── index.ts
├── config/
│   ├── field-mapping.json   # 标准字段映射配置
│   └── default-config.json  # 默认配置
├── data/
│   ├── sample_homepage.csv  # 示例首页数据
│   ├── sample_insurance.csv # 示例结算清单
│   └── generate-sample-data.ts  # 数据生成脚本
├── bin/
│   └── cli.js              # CLI 入口点
├── .env.example             # 环境变量示例
├── package.json
├── tsconfig.json
└── README.md
```

---

## 支持作者

如果您觉得这个项目对您有帮助，欢迎打赏支持！
Wechat:gdgdmp
![Buy Me a Coffee](buymeacoffee.png)

**Buy me a coffee (crypto)**

| 币种 | 地址 |
|------|------|
| BTC | `bc1qc0f5tv577z7yt59tw8qaq3tey98xehy32frzd` |
| ETH / USDT | `0x3b7b6c47491e4778157f0756102f134d05070704` |
| SOL | `6Xuk373zc6x6XWcAAuqvbWW92zabJdCmN3CSwpsVM6sd` |
