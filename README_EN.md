# Medical Record Homepage vs Insurance Settlement Record Field-Level Difference Ledger

Performs field-level comparison between medical record homepages and insurance settlement records, generating a difference ledger and remediation recommendations to help medical records departments and insurance offices proactively identify calibration inconsistencies.

## Features

- **Multi-format data loading**: Supports CSV, Excel, JSON files and clipboard paste
- **Field mapping configuration**: Standard mapping table + custom mapping override
- **Record alignment engine**: Auto-pairing by PatientID + admission count
- **Field-level difference detection**: Numeric fields (with tolerance), text fields (standardized matching), list fields (set comparison)
- **HTML visual report**: Summary statistics, chart visualization, difference details, field mapping visualization
- **CSV detail export**: Difference details, unmatched records (UTF-8 BOM encoding)
- **Remediation suggestion generation**: Auto-generates remediation suggestions by difference type and priority
- **CLI interactive tool**: Supports command-line arguments, interactive input, config files, environment variables
- **Data anonymization**: Supports PatientID and sensitive field anonymization in output
- **Order validation**: Optional checking of diagnosis/operation reporting order

## Tech Stack

- Node.js / TypeScript
- Commander.js (CLI framework)
- xlsx (Excel file processing)
- csv-parse (CSV file processing)
- ECharts (chart visualization)
- chalk (colored terminal output)
- inquirer (interactive prompts)
- dotenv (environment variable support)

## Installation

```bash
# Navigate to project directory
cd emr-insurance-diff-ledger

# Install dependencies
npm install

# Compile TypeScript
npm run build
```

## Usage

### Basic Usage

```bash
# Run with sample data (after compilation)
node dist/cli/index.js --homepage data/sample_homepage.csv --insurance data/sample_insurance.csv

# Or run directly with tsx (no compilation needed)
npx tsx src/cli/index.ts --homepage data/sample_homepage.csv --insurance data/sample_insurance.csv
```

### Interactive Mode

```bash
# Start interactive wizard
node dist/cli/index.js --interactive
```

Interactive mode will guide you through:
1. Select homepage data source (file or clipboard)
2. Select settlement record data source
3. Configure output directory
4. Set optional parameters (tolerance, anonymization, order validation)

### Full Parameter Reference

| Parameter | Short | Description | Default |
|------|------|------|--------|
| `--homepage <path>` | `-H` | Medical record homepage file path (CSV/Excel/JSON) or `clipboard` | - |
| `--insurance <path>` | `-I` | Insurance settlement record file path | - |
| `--output <dir>` | `-O` | Report output directory | `./output` |
| `--homepage-format <format>` | - | Homepage file format: `csv`, `excel`, `json`, `clipboard` | `csv` |
| `--insurance-format <format>` | - | Settlement record file format | `csv` |
| `--custom-mapping <path>` | `-M` | Custom field mapping file (JSON) | - |
| `--tolerance <number>` | `-T` | Numeric tolerance (default 0, exact match) | `0` |
| `--anonymize` | `-A` | Anonymize output data | `false` |
| `--check-order` | - | Check list field (diagnosis/operation) order | `false` |
| `--interactive` | - | Enable interactive input mode | `false` |
| `--batch <dir>` | - | Batch comparison mode (specify directory) | - |
| `--config <path>` | `-C` | Specify config file path | `config/default-config.json` |

### Usage Examples

```bash
# CSV file comparison
node dist/cli/index.js \
  --homepage ./data/homepage.csv \
  --insurance ./data/insurance.csv

# Excel file comparison
node dist/cli/index.js \
  --homepage ./data/homepage.xlsx \
  --insurance ./data/insurance.xlsx \
  --homepage-format excel \
  --insurance-format excel

# With numeric tolerance (no difference reported if hospital days within 1 day)
node dist/cli/index.js \
  --homepage data/sample_homepage.csv \
  --insurance data/sample_insurance.csv \
  --tolerance 1

# Enable order validation (inconsistent diagnosis order is also treated as difference)
node dist/cli/index.js \
  --homepage data/sample_homepage.csv \
  --insurance data/sample_insurance.csv \
  --check-order

# Output to specified directory
node dist/cli/index.js \
  --homepage data/sample_homepage.csv \
  --insurance data/sample_insurance.csv \
  --output ./my-report

# Use custom field mapping
node dist/cli/index.js \
  --homepage data/sample_homepage.csv \
  --insurance data/sample_insurance.csv \
  --custom-mapping ./config/my-mapping.json

# Enable data anonymization
node dist/cli/index.js \
  --homepage data/sample_homepage.csv \
  --insurance data/sample_insurance.csv \
  --anonymize
```

### Configuration File

The project supports config files to set default parameters and reduce command-line input:

```bash
# Create config file
cp .env.example .env
```

Edit `.env` or `config/default-config.json`:

```json
{
  "output": "./output",
  "tolerance": 0,
  "homepageFormat": "csv",
  "insuranceFormat": "csv"
}
```

**Config priority**: CLI arguments > config file > `.env` environment variables > defaults

## Field Mapping

### Standard Mapping Table

The system includes standard field mapping between medical record homepages and insurance settlement records:

| Medical Record Field | Insurance Field | Data Type | Comparability | Description |
|-------------|-------------|---------|--------|------|
| patientId | patient_id | string | Fully comparable | Patient ID - core alignment key |
| visitNo | visit_no | number | Fully comparable | Admission count - core alignment key |
| admissionDate | admission_date | date | Fully comparable | Admission date |
| dischargeDate | discharge_date | date | Fully comparable | Discharge date |
| mainDiagnosis | main_diagnosis | object | Partially comparable | Main diagnosis (coding systems may differ) |
| otherDiagnoses | other_diagnoses | list | Partially comparable | Other diagnosis list (count/codes may differ) |
| operations | operations | list | Partially comparable | Surgery/operation list (may have omissions or code differences) |
| dischargeWay | discharge_way | string | Partially comparable | Discharge method (coding systems may differ) |
| hospitalDays | hospitalDays | number | Fully comparable | Hospital days (should be equal) |
| totalCost | totalCost | number | Partially comparable | Total cost (may differ due to settlement rules) |

### Comparability Description

- **Fully comparable**: Field meaning and data format are consistent, can be compared directly
  - Numeric fields: support tolerance comparison
  - Date fields: exact comparison
  - String fields: exact or standardized comparison

- **Partially comparable**: Field meaning is the same but coding system or format may differ
  - Diagnosis codes: ICD-10 vs insurance settlement codes, need standardization before comparison
  - Discharge method: different coding systems, need mapping conversion

- **Not comparable**: Field does not exist in the other party, excluded from comparison

### Custom Mapping

To adjust the standard mapping, create a custom mapping file:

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

## Output File Description

### HTML Difference Ledger Report

Generated file: `./output/diff-report.html`

Report contains:

1. **Data Overview**
   - Total paired records
   - Fully matched records
   - Records with differences
   - Unmatched records

2. **Difference Distribution Charts**
   - Difference type distribution pie chart
   - Field difference frequency bar chart

3. **Field Mapping Visualization**
   - Homepage field ↔ Settlement record field correspondence
   - Color indicates comparability (green=full, yellow=partial, gray=not comparable)
   - Click field to highlight related difference records

4. **Difference Details Table**
   - Patient ID, admission count
   - Field name, homepage value, settlement record value
   - Difference type, severity
   - Remediation suggestions (collapsible details)

5. **Unmatched Records**
   - Records only in homepage but not in settlement record
   - Records only in settlement record but not in homepage

### CSV Difference Details

Generated file: `./output/diff-details.csv`

Contains all difference records with complete information:

| Column | Description |
|------|------|
| PatientID | Patient ID |
| 住院次数 | Admission count |
| 字段名 | Difference field name |
| 首页值 | Medical record homepage original value |
| 结算清单值 | Insurance settlement record original value |
| 差异类型 | NUMERIC / TEXT / LIST / MISSING / TYPE_MISMATCH |
| 差异描述 | Difference description |
| 严重程度 | severe / moderate / minor |

### Unmatched Records

Generated file: `./output/unmatched-records.csv`

Contains detailed information about unmatched records for tracing data missing causes.

### Remediation Suggestions

The system auto-generates remediation suggestions based on difference types, including:

- **Priority**: High (severe differences recommend priority handling), Medium, Low
- **Departments involved**: Medical records department, insurance office, clinical departments, etc.
- **Key inspection points**: Specific data items and reporting standards to check

## Sample Data

The project includes sample datasets for testing and demonstration:

- `data/sample_homepage.csv`: 20 simulated medical record homepage records
- `data/sample_insurance.csv`: 20 corresponding insurance settlement records

Sample data includes the following difference scenarios:

| Patient ID | Difference Field | Description |
|--------|---------|---------|
| P000001 | otherDiagnoses | Other diagnosis count inconsistent (homepage 4, settlement 5) |
| P000002 | mainDiagnosis | Main diagnosis code inconsistent (E11.900 vs E11.900) |
| P000004 | mainDiagnosis, otherDiagnoses | Both main and other diagnoses have differences |
| P000005 | otherDiagnoses | Other diagnosis count differs by 1 |
| P000006 | otherDiagnoses | Other diagnosis list difference |
| P000007 | operations | Surgery/operation omission |
| P000009 | otherDiagnoses | Other diagnosis count difference |
| P000010 | mainDiagnosis | Main diagnosis inconsistent |
| P000013 | dischargeWay | Discharge method inconsistent (physician order discharge vs non-physician order discharge) |
| P000014 | hospitalDays | Hospital days difference (5 days vs 4 days, reported as difference when tolerance=0) |

## Using Real Data

### Preparation

Before using your real data, check the following:

#### 1. File Format Requirements

| Format | Requirements |
|------|------|
| CSV | UTF-8 or GBK encoding, comma-separated, first row is column header |
| Excel | .xlsx or .xls format, first worksheet contains data |
| JSON | Array format, each element is one record |

#### 2. Required Fields (Alignment Keys)

**Medical record homepage** and **insurance settlement record** must both contain:

| Field Name (CSV Header) | Description |
|------------------|------|
| `patient_id` or `patientId` | Patient ID, distinguishes different patients |
| `visit_no` or `visitNo` | Admission count, distinguishes multiple admissions for same patient |

#### 3. Recommended Fields (Comparison Fields)

| Medical Record Field | Insurance Field | Description |
|-------------|-------------|---------|
| `admission_date` | `admission_date` | Admission date |
| `discharge_date` | `discharge_date` | Discharge date |
| `main_diagnosis` | `main_diagnosis` | Main diagnosis |
| `other_diagnoses` | `other_diagnoses` | Other diagnoses (JSON array format) |
| `operations` | `operations` | Surgery/operations (JSON array format) |
| `discharge_way` | `discharge_way` | Discharge method |
| `hospital_days` | `hospital_days` | Hospital days |
| `total_cost` | `total_cost` | Total cost |

#### 4. Data Preparation Checklist

Before running the following commands, confirm:

- [ ] File paths are correct (absolute paths can be used)
- [ ] CSV/Excel files include header row
- [ ] `patient_id` and `visit_no` fields exist and are not empty
- [ ] Medical record homepage and settlement record have intersection in `patient_id` + `visit_no` (otherwise all unmatched)
- [ ] If using JSON format, confirm JSON structure is an array

#### 5. Usage Examples

**Method 1: Via .env config (Recommended)**

```bash
# 1. Edit .env file
cp .env.example .env
# Edit .env, fill in real data paths

# 2. Run CLI
node dist/cli/index.js
```

**Method 2: Direct path specification**

```bash
# CSV file
node dist/cli/index.js \
  --homepage /path/to/your/homepage.csv \
  --insurance /path/to/your/insurance.csv

# Excel file
node dist/cli/index.js \
  --homepage /path/to/your/homepage.xlsx \
  --insurance /path/to/your/insurance.xlsx \
  --homepage-format excel \
  --insurance-format excel
```

**Method 3: Using config file**

```bash
# Create custom config file
cat > config/my-config.json << 'EOF'
{
  "homepage": "/path/to/homepage.csv",
  "insurance": "/path/to/insurance.csv",
  "output": "./my-report",
  "tolerance": 0
}
EOF

# Run
node dist/cli/index.js --config config/my-config.json
```

#### 6. When Field Names Don't Match

If your data field names don't match the standard mapping, you can use custom mapping:

```bash
node dist/cli/index.js \
  --homepage /path/to/homepage.csv \
  --insurance /path/to/insurance.csv \
  --custom-mapping /path/to/custom-mapping.json
```

#### 7. Troubleshooting

| Symptom | Possible Cause | Solution |
|------|---------|---------|
| All "unmatched" | No intersection in patient_id/visit_no between the two datasets | Check if data is from the same batch |
| Partial "unmatched" | Some patients only exist on one side | Normal phenomenon, acceptable |
| Field read failure | Column header name doesn't match expected | Use --custom-mapping for custom mapping |
| Encoding garbled | CSV file not UTF-8 | Convert to UTF-8 or use --homepage-format to specify encoding |

## FAQ

### Q: What to do if compilation fails?

```bash
# Check TypeScript configuration
cat tsconfig.json

# Manual compilation
npx tsc

# View compilation errors
npx tsc --noEmit
```

### Q: Data loading failed?

1. Check if file path is correct
2. Confirm file format matches `--homepage-format` / `--insurance-format`
3. Check CSV file encoding (supports GBK and UTF-8)
4. Confirm required fields exist: patient_id, visit_no

### Q: How to use numeric tolerance?

`--tolerance 1` means allowing error of 1:
- `--tolerance 0`: Hospital days 10 vs 11 → Reports difference
- `--tolerance 1`: Hospital days 10 vs 11 → No difference reported
- `--tolerance 1`: Hospital days 10 vs 12 → Reports difference

### Q: How to handle encoding inconsistency?

The system includes built-in standardized matching, which removes:
- Leading and trailing spaces
- Case differences
- ICD code prefixes (e.g., `E11.900` vs `e11.900`)

For more flexible mapping, use the `--custom-mapping` parameter.

## Project Structure

```
emr-insurance-diff-ledger/
├── src/
│   ├── data-loader/         # Multi-format data loader
│   │   ├── csv-loader.ts    # CSV loader
│   │   ├── excel-loader.ts  # Excel loader
│   │   ├── json-loader.ts   # JSON loader
│   │   ├── clipboard-loader.ts  # Clipboard loader
│   │   └── index.ts        # Unified entry
│   ├── field-mapper/        # Field mapping configuration
│   │   ├── standard-mapping.ts  # Standard mapping
│   │   ├── custom-mapping.ts    # Custom mapping
│   │   └── index.ts
│   ├── comparison/          # Comparison engine
│   │   ├── aligner.ts      # Record alignment
│   │   ├── numeric-compare.ts    # Numeric comparison
│   │   ├── text-compare.ts      # Text comparison
│   │   ├── list-compare.ts      # List comparison
│   │   ├── difference-classifier.ts  # Difference classification
│   │   ├── comparison-engine.ts    # Comparison orchestration
│   │   └── index.ts
│   ├── report/              # Report generator
│   │   ├── html-reporter.ts     # HTML report
│   │   ├── csv-exporter.ts      # CSV export
│   │   ├── remediation-advisor.ts  # Remediation suggestions
│   │   └── index.ts
│   ├── cli/                 # CLI tool
│   │   ├── index.ts        # Main entry
│   │   ├── prompt.ts        # Interactive prompts
│   │   ├── logger.ts        # Log output
│   │   └── index.ts
│   └── types/               # Type definitions
│       └── index.ts
├── config/
│   ├── field-mapping.json   # Standard field mapping configuration
│   └── default-config.json  # Default configuration
├── data/
│   ├── sample_homepage.csv  # Sample homepage data
│   ├── sample_insurance.csv # Sample settlement record
│   └── generate-sample-data.ts  # Data generation script
├── bin/
│   └── cli.js              # CLI entry point
├── .env.example             # Environment variable example
├── package.json
├── tsconfig.json
└── README.md
```

---

## Support the Author

If you find this project helpful, feel free to buy me a coffee! ☕

![Buy Me a Coffee](buymeacoffee.png)

**Buy me a coffee (crypto)**

| Chain | Address |
|-------|---------|
| BTC | `bc1qc0f5tv577z7yt59tw8sqaq3tey98xehy32frzd` |
| ETH / USDT | `0x3b7b6c47491e4778157f0756102f134d05070704` |
| SOL | `6Xuk373zc6x6XWcAAuqvbWW92zabJdCmN3CSwpsVM6sd` |
