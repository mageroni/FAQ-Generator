import { CopilotClient } from '@github/copilot-sdk';
import fetch from 'node-fetch';
import * as cheerio from 'cheerio';
import ExcelJS from 'exceljs';
import fs from 'fs';

const LANGUAGE_NAMES: Record<string, string> = {
  es: 'Spanish',
  en: 'English',
  fr: 'French',
  de: 'German',
  pt: 'Portuguese',
  it: 'Italian',
  ja: 'Japanese',
  zh: 'Chinese',
};

function getLanguageName(code: string): string {
  return LANGUAGE_NAMES[code] ?? 'English';
}

let copilotClient: CopilotClient | null = null;
let clientInitializing = false;

async function getCopilotClient(): Promise<CopilotClient> {
  // Wait if client is currently being initialized
  while (clientInitializing) {
    await new Promise(resolve => setTimeout(resolve, 100));
  }
  
  if (!copilotClient) {
    clientInitializing = true;
    try {
      copilotClient = new CopilotClient();
    } finally {
      clientInitializing = false;
    }
  }
  return copilotClient;
}

async function generateWithCopilot(prompt: string): Promise<string> {
  const client = await getCopilotClient();
  const session = await client.createSession({ model: 'gpt-4' });

  const response = await session.sendAndWait({ prompt }, 120000);
  return response?.data?.content || '';
}

export async function createFAQFromWebpage(urlToProcess: string, language = 'en'): Promise<string> {
  const pageResponse = await fetch(urlToProcess);
  const htmlContent = await pageResponse.text();
  const parsedDoc = cheerio.load(htmlContent);
  
  parsedDoc('script, style, nav, header, footer').remove();
  const extractedText = parsedDoc('body').text()
    .replace(/\s+/g, ' ')
    .trim()
    .substring(0, 4000);
  
  const faqPrompt = `Based on the following webpage content, generate a comprehensive FAQ section with at least 5-10 question-answer pairs. 
  
Format the FAQ as:
Q: [Question]
A: [Answer]

Webpage content:
${extractedText}

Generate a helpful FAQ that addresses common questions someone might have about this content. Provide the answer in ${getLanguageName(language)}!`;

  return await generateWithCopilot(faqPrompt);
}

export async function createFAQFromSpreadsheet(filePath: string, language = 'en'): Promise<string> {
  const workbook = new ExcelJS.Workbook();
  await workbook.xlsx.readFile(filePath);
  
  const worksheet = workbook.worksheets[0];
  if (!worksheet) {
    throw new Error('No worksheet found in Excel file');
  }
  
  const rows: string[] = [];
  let rowCount = 0;
  
  worksheet.eachRow((row, rowNumber) => {
    if (rowCount >= 50) return;
    const rowValues = row.values as any[];
    const rowText = rowValues
      .filter(val => val !== null && val !== undefined)
      .map(val => String(val))
      .join(' | ');
    if (rowText.trim()) {
      rows.push(rowText);
      rowCount++;
    }
  });
  
  const dataPreview = rows.join('\n');
  
  const faqPrompt = `Based on the following data from an Excel spreadsheet, either:
1. If it already contains FAQ data (questions and answers), format and enhance it properly
2. If it contains other data, generate relevant FAQs about the data

Excel data:
${dataPreview}

Generate or enhance the FAQ in this format:
Q: [Question]
A: [Answer] 

Provide the answer in ${getLanguageName(language)}!`;

  return await generateWithCopilot(faqPrompt);
}

export async function createFAQFromPicture(imagePath: string, language = 'en'): Promise<string> {
  const faqPrompt = `Analyze the image provided and generate a comprehensive FAQ based on what you see. 
  
If the image contains:
- Text/documents: Create FAQs about the content
- Diagrams/charts: Create FAQs explaining the information
- Screenshots: Create FAQs about what's shown
- Other visual content: Create relevant FAQs

Format the FAQ as:
Q: [Question]
A: [Answer]

Generate at least 5-10 question-answer pairs. Provide the answer in ${getLanguageName(language)}!`;

  const client = await getCopilotClient();
  const session = await client.createSession({ model: 'gpt-4o' });

  const response = await session.sendAndWait({
    prompt: faqPrompt,
    attachments: [{
      type: 'file',
      path: imagePath
    }]
  }, 120000);
  
  return response?.data?.content || '';
}
