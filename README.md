# SheetSense

**AI data cleaning for Excel & CSV, done for you.**

Upload any messy spreadsheet and SheetSense cleans it in one pass. It finds the real header row, unmerges cells, fixes dates and typos, and flags every issue. No prompting, no configuration, no sign-up.

Download the result as a clean `.xlsx` with live Excel formulas, or open the Analytics Studio for profiling, formulas, dashboards, and Power BI export.

---

## Features

### One-click cleaning
- Drag-and-drop or click to upload: `.xlsx`, `.xls`, `.csv`, `.tsv`
- Other ways to load data: Try messy sample file, Paste rows, Google Sheets link
- Multi-sheet workbooks with a tab selector
- Automatic header row detection (skips banner titles and spacer rows)
- Unmerges cells and removes junk rows and subtotal footers
- Everything is processed locally in your browser

### What gets cleaned automatically
- **Structure:** header recovery, unmerged cells, blank rows and columns
- **Text:** trimmed spaces, Proper Case, standardized categories, fuzzy typo fixes (for example `Dehli` to `Delhi`)
- **Dates:** Excel serial numbers and US/EU date strings converted to ISO format
- **Numbers:** currency text (like `$1,178.00`) converted to numeric values
- **Emails:** normalized and repaired
- **Errors:** `#N/A`, `#DIV/0!` and similar Excel errors repaired
- **Missing values:** filled using the median
- **Outliers:** capped using the IQR method
- **Invalid values:** negative quantities fixed
- **Duplicates:** removed

### Two-tab results
- **Sheet 1: Data** shows the cleaned table
- **Sheet 2: Issues** logs every fix with the row, column, issue type, original value, and cleaned value

### Export
- **Download Clean .xlsx** exports both sheets
- Live Excel formulas instead of pasted values

---

## Analytics Studio

Click **Open Studio** or **Open Full Analytics Studio** at any time.

**Guided workflow**
1. Upload & Import
2. Data Profiling (health score and stats)
3. Auto-Clean Engine (diff preview and recipes)
4. Formula Studio (grid, AI formulas, pivot)
5. Dashboard Builder (charts, Q&A, insights)
6. Power BI & Export (DAX, M-script, `.pbids`)

**Analytics labs**
- SQL Query Lab with joins and window functions
- Python & NumPy tools for stats and Monte Carlo

**Dashboard highlights**
- Natural-language Ask AI box and AI Executive Summary
- Slicers for Region, Category, Sales Channel, Fiscal Quarter, and Top-N
- KPI cards for revenue, gross profit, orders, and data health
- Combo, area, and line charts with a rolling average
- Click-to-cross-filter charts
- Print / PDF export

**Extras**
- Quick Jump search (`Ctrl+K`)
- Dark mode
- English and Hindi interface

---

## Tech Stack

- React + TypeScript
- Tailwind CSS
- SheetJS (xlsx)

---

## Getting Started

Requires Node.js 18 or newer.

```bash
git clone https://github.com/farjadzeya29/SheetSense.git
cd SheetSense
npm install
npm run dev
```

Open the local URL shown in your terminal (usually `http://localhost:5173`).

To build for production:

```bash
npm run build
npm run preview
```

---

## How to Use

1. Drop a messy Excel or CSV file on the upload card, or click **Try messy sample file**.
2. SheetSense cleans it automatically and shows a summary of raw rows, clean rows, and issues fixed.
3. Review **Sheet 1: Data** and check **Sheet 2: Issues** to see every change.
4. Click **Download Clean .xlsx** to save the result.
5. Click **Open Full Analytics Studio** for formulas, dashboards, SQL, and more.

---

## Using with Power BI

1. Clean your file and download the `.xlsx`.
2. In Power BI Desktop, choose **Get Data > Excel workbook** and select the file.
3. Use the DAX measures, M-script, and `.pbids` file from the Studio's **Power BI & Export** step to build your reports.

---

## Contributing

1. Fork the repository
2. Create a branch: `git checkout -b feature/your-feature`
3. Commit your changes: `git commit -m "Add your feature"`
4. Push the branch: `git push origin feature/your-feature`
5. Open a Pull Request

---

## License

Add your license here (for example, MIT).

---

## Author

Made by [@farjadzeya29](https://github.com/farjadzeya29)
