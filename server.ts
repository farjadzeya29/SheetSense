import 'dotenv/config';
import express from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI, Type } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);
const isProduction = process.env.NODE_ENV === 'production';

function getGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    throw new Error(
      'GEMINI_API_KEY is not configured. Please add your API key in Settings > Secrets to use AI Copilot features.'
    );
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

async function createServer() {
  const app = express();
  app.use(express.json({ limit: '2mb' }));

  // 1. AI Formula Copilot: Plain English -> Formula, Explain, or Fix
  app.post('/api/ai/formula', async (req, res) => {
    try {
      const { mode, prompt, formula, columns } = req.body as {
        mode?: 'generate' | 'explain' | 'fix';
        prompt?: string;
        formula?: string;
        columns?: string[];
      };

      const safeMode = mode ?? 'generate';
      const colList = Array.isArray(columns) ? columns.join(', ') : 'OrderID, OrderDate, Region, Category, Product, Channel, Quantity, UnitPrice, UnitCost, DiscountPct, NetRevenue, GrossProfit, MarginPct';

      const ai = getGeminiClient();

      let userInstruction = '';
      if (safeMode === 'explain') {
        userInstruction = `Explain this Excel formula clearly in 2-3 concise sentences and mention any edge cases:\nFormula: ${formula ?? ''}\nAvailable columns: ${colList}`;
      } else if (safeMode === 'fix') {
        userInstruction = `Diagnose and fix this broken Excel formula using the available SheetSense columns (${colList}). Return a corrected formula starting with '=' and explain what was wrong.\nBroken formula: ${formula ?? ''}\nUser context: ${prompt ?? ''}`;
      } else {
        userInstruction = `Convert this plain-English request into a working Excel formula that uses ONLY these exact column names or A-M column ranges (${colList}) and standard functions (SUM, AVERAGE, COUNT, MIN, MAX, MEDIAN, STDEV.S, IF, IFERROR, SUMIF, SUMIFS, COUNTIF, COUNTIFS, AVERAGEIF, XLOOKUP, VLOOKUP, INDEX, MATCH, ROUND, ABS, TRIM, PROPER).\nRequest: ${prompt ?? ''}`;
      }

      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: userInstruction,
        config: {
          systemInstruction:
            'You are an expert Excel formula engineer for SheetSense. Always produce concise, accurate formulas using the provided column names.',
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              formula: { type: Type.STRING, description: 'Excel formula starting with =' },
              explanation: { type: Type.STRING, description: 'Clear plain-English explanation' },
              tip: { type: Type.STRING, description: 'Short practical tip or edge-case note' },
            },
            required: ['formula', 'explanation', 'tip'],
          },
        },
      });

      const parsed = JSON.parse((response.text ?? '{}').trim());
      res.json(parsed);
    } catch (err) {
      const message = err instanceof Error ? err.message : 'AI Formula request failed';
      res.status(500).json({ error: message });
    }
  });

  // 2. AI Executive Insights: Summary, Anomalies, Trends, Forecast
  app.post('/api/ai/insights', async (req, res) => {
    try {
      const { datasetName, summaryContext } = req.body as {
        datasetName?: string;
        summaryContext?: unknown;
      };

      const ai = getGeminiClient();
      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: `Analyze this workbook profile and metrics for "${datasetName ?? 'Workbook'}":\n${JSON.stringify(summaryContext)}`,
        config: {
          systemInstruction:
            'You are a principal BI analyst. Write sharp, quantitative executive insights grounded strictly in the provided JSON numbers. Never fabricate figures.',
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              executiveSummary: { type: Type.STRING, description: '2-3 sentence executive summary' },
              keyTrends: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
                description: '3 concise trend observations with exact numbers',
              },
              anomalies: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
                description: '2-3 data quality or business anomaly findings',
              },
              recommendations: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
                description: '2-3 concrete business recommendations',
              },
            },
            required: ['executiveSummary', 'keyTrends', 'anomalies', 'recommendations'],
          },
        },
      });

      const parsed = JSON.parse((response.text ?? '{}').trim());
      res.json(parsed);
    } catch (err) {
      const message = err instanceof Error ? err.message : 'AI Insights generation failed';
      res.status(500).json({ error: message });
    }
  });

  // 3. Natural-Language Q&A -> Instant Chart Config
  app.post('/api/ai/ask', async (req, res) => {
    try {
      const { question, summaryContext } = req.body as {
        question?: string;
        summaryContext?: unknown;
      };
      if (!question?.trim()) {
        res.status(400).json({ error: 'Please enter a question about your data.' });
        return;
      }

      const ai = getGeminiClient();
      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: `Question: "${question}"\nDataset context: ${JSON.stringify(summaryContext)}`,
        config: {
          systemInstruction:
            'You translate business questions into structured chart specifications for SheetSense. Allowed groupBy values: Region, Category, Channel, Quarter, MonthKey, Product, SalesRep. Allowed metric values: NetRevenue, GrossProfit, GrossRevenue, Quantity, MarginPct. Allowed agg values: SUM, AVERAGE, COUNT. Allowed chartType values: bar, line, area, pie. Optional filterQuarter: ALL, Q1, Q2, Q3, Q4. Optional filterRegion: ALL or exact region name.',
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              title: { type: Type.STRING },
              answer: { type: Type.STRING },
              chartType: { type: Type.STRING },
              groupBy: { type: Type.STRING },
              metric: { type: Type.STRING },
              agg: { type: Type.STRING },
              topN: { type: Type.INTEGER },
              filterQuarter: { type: Type.STRING },
              filterRegion: { type: Type.STRING },
            },
            required: ['title', 'answer', 'chartType', 'groupBy', 'metric', 'agg', 'topN'],
          },
        },
      });

      const parsed = JSON.parse((response.text ?? '{}').trim());
      res.json(parsed);
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Natural-language query failed';
      res.status(500).json({ error: message });
    }
  });

  // 4. Google Sheets public link CSV proxy (strictly locked to docs.google.com/spreadsheets/d/...)
  app.post('/api/import/google-sheet', async (req, res) => {
    try {
      const { url } = req.body as { url?: string };
      if (!url || typeof url !== 'string') {
        res.status(400).json({ error: 'Please paste a Google Sheets link.' });
        return;
      }
      const match = /^https:\/\/docs\.google\.com\/spreadsheets\/d\/([a-zA-Z0-9_-]{10,80})/.exec(url.trim());
      if (!match) {
        res.status(400).json({
          error: 'Invalid link. Paste a Google Sheets URL starting with https://docs.google.com/spreadsheets/d/...',
        });
        return;
      }
      const sheetId = match[1];
      const gidMatch = /[?#&]gid=(\d+)/.exec(url);
      const gidParam = gidMatch ? `&gid=${gidMatch[1]}` : '';
      const exportUrl = `https://docs.google.com/spreadsheets/d/${sheetId}/export?format=csv${gidParam}`;

      const upstream = await fetch(exportUrl, {
        redirect: 'follow',
        headers: { 'User-Agent': 'SheetSense-Importer/1.0' },
      });
      if (!upstream.ok) {
        res.status(400).json({
          error: 'Could not read that Google Sheet. Make sure link sharing is set to "Anyone with the link can view".',
        });
        return;
      }
      const csvText = await upstream.text();
      if (/<!doctype html|<html/i.test(csvText.slice(0, 300))) {
        res.status(400).json({
          error: 'That Google Sheet is private. Set sharing to "Anyone with the link can view" and try again.',
        });
        return;
      }
      res.json({ csvText, sheetName: `GoogleSheet_${sheetId.slice(0, 6)}.csv` });
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Unable to fetch Google Sheet.';
      res.status(500).json({ error: message });
    }
  });

  if (!isProduction) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      const indexHtml = path.join(distDir, 'index.html');
      if (fs.existsSync(indexHtml)) {
        res.sendFile(indexHtml);
      } else {
        res.status(404).send('Build output not found. Run npm run build first.');
      }
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`SheetSense server listening on http://0.0.0.0:${PORT}`);
  });
}

createServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
