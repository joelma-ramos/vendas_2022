import Papa from 'papaparse';
import * as XLSX from 'xlsx';
import type {
  ColumnDataType,
  ColumnProfile,
  DataQualityReport,
  JoinedSaleRecord,
  ProductColumnMapping,
  ProductRecord,
  RawDataset,
  SalesColumnMapping,
} from '../types/bi';
import { normalizeText } from './formatters';

export function parseFlexibleNumber(raw: unknown): number | null {
  if (raw === null || raw === undefined || raw === '') return null;
  if (typeof raw === 'number') {
    return Number.isFinite(raw) ? raw : null;
  }
  if (typeof raw !== 'string') return null;

  let s = raw.trim();
  if (!s || s === '-' || s.toLowerCase() === 'null' || s.toLowerCase() === 'na' || s.toLowerCase() === 'n/a') {
    return null;
  }

  // Handle accounting negative e.g. (120,50)
  let negative = false;
  if (s.startsWith('(') && s.endsWith(')')) {
    negative = true;
    s = s.slice(1, -1).trim();
  }

  // Remove currency symbols and spaces
  s = s.replace(/R\$|\$|€|£|\s+/gi, '');
  if (!s) return null;

  const hasComma = s.includes(',');
  const hasDot = s.includes('.');

  if (hasComma && hasDot) {
    // Whichever appears last is the decimal separator
    const lastComma = s.lastIndexOf(',');
    const lastDot = s.lastIndexOf('.');
    if (lastComma > lastDot) {
      // BR style: 1.234,56
      s = s.replace(/\./g, '').replace(',', '.');
    } else {
      // US style: 1,234.56
      s = s.replace(/,/g, '');
    }
  } else if (hasComma) {
    // Only comma: check if decimal or thousands
    const parts = s.split(',');
    if (parts.length === 2 && parts[1].length <= 2) {
      s = s.replace(',', '.');
    } else if (parts.length === 2 && parts[1].length === 3 && /^\d{1,3}$/.test(parts[0])) {
      // Ambiguous like 1,250 vs 1,250 kg; in PT-BR CSVs comma is almost always decimal
      s = s.replace(',', '.');
    } else {
      s = s.replace(/,/g, '');
    }
  } else if (hasDot) {
    // Only dot: if multiple dots like 1.234.567 -> thousands
    const parts = s.split('.');
    if (parts.length > 2) {
      s = s.replace(/\./g, '');
    }
  }

  const parsed = Number(s);
  if (!Number.isFinite(parsed)) return null;
  return negative ? -parsed : parsed;
}

export function parseFlexibleDate(raw: unknown): Date | null {
  if (raw === null || raw === undefined || raw === '') return null;

  if (raw instanceof Date) {
    if (Number.isNaN(raw.getTime())) return null;
    // Normalize to local noon to avoid UTC/DST day shifts
    return new Date(raw.getFullYear(), raw.getMonth(), raw.getDate(), 12, 0, 0);
  }

  if (typeof raw === 'number') {
    // Excel serial date number (approx 1990 to 2050)
    if (raw >= 25569 && raw <= 60000) {
      const utcMs = Math.round((raw - 25569) * 86400 * 1000);
      const d = new Date(utcMs);
      return new Date(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate(), 12, 0, 0);
    }
    return null;
  }

  if (typeof raw !== 'string') return null;
  const s = raw.trim();
  if (!s) return null;

  // ISO: YYYY-MM-DD or YYYY/MM/DD (optionally with time)
  const isoMatch = s.match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})/);
  if (isoMatch) {
    const year = Number(isoMatch[1]);
    const month = Number(isoMatch[2]);
    const day = Number(isoMatch[3]);
    if (month >= 1 && month <= 12 && day >= 1 && day <= 31) {
      return new Date(year, month - 1, day, 12, 0, 0);
    }
  }

  // BR / EU: DD/MM/YYYY or DD-MM-YYYY or DD/MM/YY
  const brMatch = s.match(/^(\d{1,2})[-/](\d{1,2})[-/](\d{2,4})/);
  if (brMatch) {
    const first = Number(brMatch[1]);
    const second = Number(brMatch[2]);
    let year = Number(brMatch[3]);
    if (year < 100) year += 2000;

    // Default DD/MM/YYYY unless second > 12 (MM/DD/YYYY fallback)
    let day = first;
    let month = second;
    if (second > 12 && first <= 12) {
      month = first;
      day = second;
    }
    if (month >= 1 && month <= 12 && day >= 1 && day <= 31 && year >= 1990 && year <= 2100) {
      return new Date(year, month - 1, day, 12, 0, 0);
    }
  }

  // Fallback native Date parse for strings like "2022-03-15T10:20:00Z"
  const fallback = new Date(s);
  if (!Number.isNaN(fallback.getTime()) && fallback.getFullYear() >= 1990) {
    return new Date(fallback.getFullYear(), fallback.getMonth(), fallback.getDate(), 12, 0, 0);
  }

  return null;
}

export function normalizeProductId(raw: unknown): string {
  if (raw === null || raw === undefined) return '';
  let s = String(raw).trim();
  if (!s) return '';
  // Remove trailing .0 when numeric IDs are formatted as floats in Excel
  if (/^\d+\.0+$/.test(s)) {
    s = s.replace(/\.0+$/, '');
  }
  return s.toUpperCase();
}

function inferColumnType(values: unknown[]): ColumnDataType {
  const nonNull = values.filter((v) => v !== null && v !== undefined && String(v).trim() !== '');
  if (nonNull.length === 0) return 'empty';

  let dateHits = 0;
  let currencyHits = 0;
  let numberHits = 0;

  const sample = nonNull.slice(0, 60);
  for (const val of sample) {
    if (val instanceof Date) {
      dateHits++;
      continue;
    }
    const str = String(val).trim();
    if (/R\$|\$/i.test(str) && parseFlexibleNumber(str) !== null) {
      currencyHits++;
      continue;
    }
    if (
      (typeof val === 'string' && (/^\d{4}[-/]\d{1,2}[-/]\d{1,2}/.test(str) || /^\d{1,2}[-/]\d{1,2}[-/]\d{2,4}/.test(str))) &&
      parseFlexibleDate(val) !== null
    ) {
      dateHits++;
      continue;
    }
    if (parseFlexibleNumber(val) !== null) {
      numberHits++;
    }
  }

  const ratio = 0.7;
  if (dateHits / sample.length >= ratio) return 'date';
  if (currencyHits / sample.length >= ratio) return 'currency';
  if ((numberHits + currencyHits) / sample.length >= ratio) return 'number';
  return 'text';
}

function buildColumnProfiles(headers: string[], rows: Record<string, unknown>[]): ColumnProfile[] {
  return headers.map((header) => {
    const colVals = rows.map((r) => r[header]);
    const nonNull = colVals.filter((v) => v !== null && v !== undefined && String(v).trim() !== '');
    const samples = nonNull.slice(0, 3).map((v) => {
      if (v instanceof Date) return v.toLocaleDateString('pt-BR');
      return String(v).trim();
    });
    return {
      name: header,
      inferredType: inferColumnType(colVals),
      nonNullCount: nonNull.length,
      nullCount: rows.length - nonNull.length,
      sampleValues: samples,
    };
  });
}

function parse2DMatrixToRecords(matrix: unknown[][]): { headers: string[]; rows: Record<string, unknown>[] } {
  // Find first row with at least 2 non-empty cells to handle spreadsheets with leading blank/title rows
  let headerIdx = 0;
  for (let i = 0; i < Math.min(matrix.length, 15); i++) {
    const row = matrix[i] || [];
    const nonEmptyCells = row.filter((c) => c !== null && c !== undefined && String(c).trim() !== '');
    if (nonEmptyCells.length >= 2) {
      headerIdx = i;
      break;
    }
  }

  const rawHeaders = (matrix[headerIdx] || []).map((cell, idx) => {
    const cleaned = cell !== null && cell !== undefined ? String(cell).trim() : '';
    return cleaned || `Coluna_${idx + 1}`;
  });

  // Ensure unique header names
  const seen = new Map<string, number>();
  const headers = rawHeaders.map((h) => {
    const count = seen.get(h) || 0;
    seen.set(h, count + 1);
    return count > 0 ? `${h}_${count + 1}` : h;
  });

  const rows: Record<string, unknown>[] = [];
  for (let r = headerIdx + 1; r < matrix.length; r++) {
    const rowArr = matrix[r] || [];
    const hasAnyValue = rowArr.some((c) => c !== null && c !== undefined && String(c).trim() !== '');
    if (!hasAnyValue) continue;

    const record: Record<string, unknown> = {};
    headers.forEach((h, cIdx) => {
      record[h] = rowArr[cIdx] ?? null;
    });
    rows.push(record);
  }

  return { headers, rows };
}

export async function parseSpreadsheetFile(file: File): Promise<RawDataset> {
  const ext = file.name.split('.').pop()?.toLowerCase() || '';

  if (!['xlsx', 'xls', 'csv'].includes(ext)) {
    throw new Error(
      `Formato de arquivo inválido ("${file.name}"). Envie apenas arquivos Excel (.xlsx, .xls) ou CSV (.csv).`
    );
  }

  if (ext === 'csv') {
    const buffer = await file.arrayBuffer();
    let text = new TextDecoder('utf-8').decode(buffer);
    // Fallback to Windows-1252 if UTF-8 decoding produced replacement chars
    if (text.includes('\uFFFD')) {
      text = new TextDecoder('windows-1252').decode(buffer);
    }
    // Strip BOM if present
    text = text.replace(/^\uFEFF/, '');

    const parsed = Papa.parse<string[]>(text, {
      skipEmptyLines: 'greedy',
      delimitersToGuess: [';', ',', '\t', '|'],
    });

    if (!parsed.data || parsed.data.length < 2) {
      throw new Error(`O arquivo "${file.name}" não contém cabeçalhos ou linhas de dados suficientes.`);
    }

    const { headers, rows } = parse2DMatrixToRecords(parsed.data);
    if (rows.length === 0) {
      throw new Error(`O arquivo "${file.name}" não possui registros após a linha de cabeçalho.`);
    }

    return {
      fileName: file.name,
      fileSize: file.size,
      headers,
      rows,
      columns: buildColumnProfiles(headers, rows),
      rawRowCount: rows.length,
    };
  }

  // Excel (.xlsx / .xls)
  const buffer = await file.arrayBuffer();
  const workbook = XLSX.read(buffer, { type: 'array', cellDates: true });
  if (!workbook.SheetNames.length) {
    throw new Error(`O arquivo Excel "${file.name}" não possui abas legíveis.`);
  }

  // Pick the sheet with the most non-empty rows
  let bestSheetName = workbook.SheetNames[0];
  let bestMatrix: unknown[][] = [];

  for (const name of workbook.SheetNames) {
    const sheet = workbook.Sheets[name];
    const matrix = XLSX.utils.sheet_to_json<unknown[]>(sheet, { header: 1, defval: null });
    if (matrix.length > bestMatrix.length) {
      bestMatrix = matrix;
      bestSheetName = name;
    }
  }

  if (bestMatrix.length < 2) {
    throw new Error(`A planilha "${file.name}" está vazia ou não possui cabeçalho e linhas de dados.`);
  }

  const { headers, rows } = parse2DMatrixToRecords(bestMatrix);
  if (rows.length === 0) {
    throw new Error(`A planilha "${file.name}" não possui registros de dados válidos.`);
  }

  return {
    fileName: file.name,
    fileSize: file.size,
    sheetName: bestSheetName,
    headers,
    rows,
    columns: buildColumnProfiles(headers, rows),
    rawRowCount: rows.length,
  };
}

function findMatchingHeader(headers: string[], candidates: string[], exclude: string[] = []): string {
  const normalized = headers.map((h) => ({ raw: h, norm: normalizeText(h) }));

  // Exact normalized match first
  for (const cand of candidates) {
    const found = normalized.find((h) => h.norm === cand && !exclude.includes(h.raw));
    if (found) return found.raw;
  }
  // Substring match second
  for (const cand of candidates) {
    const found = normalized.find(
      (h) => (h.norm.includes(cand) || cand.includes(h.norm)) && h.norm.length >= 2 && !exclude.includes(h.raw)
    );
    if (found) return found.raw;
  }
  return '';
}

export function autoDetectProductMapping(dataset: RawDataset): ProductColumnMapping {
  const h = dataset.headers;
  const used: string[] = [];

  const pick = (candidates: string[]) => {
    const match = findMatchingHeader(h, candidates, used);
    if (match) used.push(match);
    return match;
  };

  const productId = pick([
    'id_produto',
    'codigo_produto',
    'cod_produto',
    'sku',
    'codigo',
    'cod',
    'produto_id',
    'referencia',
    'ref',
    'id',
  ]);
  const productName = pick([
    'nome_produto',
    'nome',
    'produto',
    'descricao',
    'desc_produto',
    'titulo',
    'item',
    'product_name',
  ]);
  const category = pick(['categoria', 'category', 'grupo', 'departamento', 'linha', 'segmento', 'subcategoria']);
  const unitPrice = pick([
    'preco_unitario',
    'preco_venda',
    'valor_unitario',
    'preco',
    'valor',
    'vl_unit',
    'price',
    'unit_price',
  ]);
  const costPrice = pick(['custo_unitario', 'preco_custo', 'valor_custo', 'custo', 'cost', 'cost_price']);
  const currentStock = pick([
    'estoque_atual',
    'qtd_estoque',
    'quantidade_estoque',
    'saldo_estoque',
    'estoque',
    'saldo',
    'stock',
    'current_stock',
  ]);
  const leadTimeDays = pick([
    'prazo_reposicao',
    'prazo_entrega',
    'lead_time',
    'leadtime',
    'dias_reposicao',
    'dias_entrega',
    'prazo',
  ]);
  const minStock = pick(['estoque_minimo', 'est_minimo', 'est_min', 'min_stock', 'estoque_seguranca']);

  return {
    productId,
    productName,
    category,
    unitPrice,
    costPrice,
    currentStock,
    leadTimeDays,
    minStock,
  };
}

export function autoDetectSalesMapping(dataset: RawDataset): SalesColumnMapping {
  const h = dataset.headers;
  const used: string[] = [];

  const pick = (candidates: string[]) => {
    const match = findMatchingHeader(h, candidates, used);
    if (match) used.push(match);
    return match;
  };

  const orderDate = pick([
    'data_venda',
    'data_pedido',
    'dt_venda',
    'data',
    'emissao',
    'order_date',
    'date',
    'periodo',
  ]);
  const productId = pick([
    'id_produto',
    'codigo_produto',
    'cod_produto',
    'sku',
    'produto_id',
    'codigo',
    'cod',
    'referencia',
    'ref',
  ]);
  const quantity = pick([
    'quantidade',
    'qtd_vendida',
    'qtd',
    'qtde',
    'unidades',
    'volume',
    'quantity',
    'qty',
  ]);
  const totalRevenue = pick([
    'faturamento',
    'valor_total',
    'vl_total',
    'receita',
    'total_venda',
    'total',
    'valor_venda',
    'revenue',
  ]);
  const unitPrice = pick([
    'preco_unitario',
    'valor_unitario',
    'vl_unit',
    'preco_venda',
    'preco',
    'unit_price',
    'price',
  ]);
  const saleId = pick(['id_venda', 'id_pedido', 'num_pedido', 'pedido', 'nota_fiscal', 'nf', 'order_id', 'cupom']);
  const channel = pick(['canal', 'canal_venda', 'marketplace', 'origem', 'channel', 'loja', 'regiao', 'uf']);

  return {
    saleId,
    orderDate,
    productId,
    quantity,
    unitPrice,
    totalRevenue,
    channel,
  };
}

export function processAndJoinDatasets(
  rawProducts: RawDataset,
  rawSales: RawDataset,
  productMap: ProductColumnMapping,
  salesMap: SalesColumnMapping
): {
  products: ProductRecord[];
  sales: JoinedSaleRecord[];
  quality: DataQualityReport;
} {
  if (!productMap.productId) {
    throw new Error('Selecione a coluna de Código/ID do Produto na base Cadastro Produtos.');
  }
  if (!salesMap.productId || !salesMap.orderDate || !salesMap.quantity) {
    throw new Error('Selecione as colunas obrigatórias de Data, Código do Produto e Quantidade na Base de Vendas.');
  }

  // 1. Clean and deduplicate Cadastro Produtos
  const productDict = new Map<string, ProductRecord>();
  let productsDuplicatesRemoved = 0;
  let productsMissingValuesCount = 0;

  for (const row of rawProducts.rows) {
    const pid = normalizeProductId(row[productMap.productId]);
    if (!pid) {
      productsMissingValuesCount++;
      continue;
    }

    if (productDict.has(pid)) {
      productsDuplicatesRemoved++;
      continue;
    }

    const nameRaw = productMap.productName ? row[productMap.productName] : null;
    const productName = nameRaw !== null && nameRaw !== undefined && String(nameRaw).trim() !== ''
      ? String(nameRaw).trim()
      : `Produto ${pid}`;
    if (!nameRaw || String(nameRaw).trim() === '') productsMissingValuesCount++;

    const catRaw = productMap.category ? row[productMap.category] : null;
    const category = catRaw !== null && catRaw !== undefined && String(catRaw).trim() !== ''
      ? String(catRaw).trim()
      : null;
    if (productMap.category && category === null) productsMissingValuesCount++;

    const unitPrice = productMap.unitPrice ? parseFlexibleNumber(row[productMap.unitPrice]) : null;
    if (productMap.unitPrice && unitPrice === null) productsMissingValuesCount++;

    const costPrice = productMap.costPrice ? parseFlexibleNumber(row[productMap.costPrice]) : null;
    const currentStock = productMap.currentStock ? parseFlexibleNumber(row[productMap.currentStock]) : null;
    const leadTimeDays = productMap.leadTimeDays ? parseFlexibleNumber(row[productMap.leadTimeDays]) : null;
    const minStock = productMap.minStock ? parseFlexibleNumber(row[productMap.minStock]) : null;

    productDict.set(pid, {
      productId: pid,
      productName,
      category,
      unitPrice,
      costPrice,
      currentStock,
      leadTimeDays,
      minStock,
    });
  }

  const products = Array.from(productDict.values());
  if (products.length === 0) {
    throw new Error('Nenhum produto válido encontrado na base Cadastro Produtos após verificação da coluna de ID.');
  }

  // 2. Clean, deduplicate and join Base Vendas
  const seenSaleKeys = new Set<string>();
  const joinedSales: JoinedSaleRecord[] = [];
  let salesDuplicatesRemoved = 0;
  let salesInvalidDateCount = 0;
  let salesInvalidQtyCount = 0;
  let salesMissingProductIdCount = 0;
  let revenueEstimatedCount = 0;
  const orphanProductIdSet = new Set<string>();
  const matchedProductIds = new Set<string>();
  let minDate: Date | null = null;
  let maxDate: Date | null = null;

  rawSales.rows.forEach((row, idx) => {
    const pid = normalizeProductId(row[salesMap.productId]);
    if (!pid) {
      salesMissingProductIdCount++;
      return;
    }

    const orderDate = parseFlexibleDate(row[salesMap.orderDate]);
    if (!orderDate) {
      salesInvalidDateCount++;
      return;
    }

    const qty = parseFlexibleNumber(row[salesMap.quantity]);
    if (qty === null || qty <= 0) {
      salesInvalidQtyCount++;
      return;
    }

    const year = orderDate.getFullYear();
    const month = String(orderDate.getMonth() + 1).padStart(2, '0');
    const day = String(orderDate.getDate()).padStart(2, '0');
    const dateISO = `${year}-${month}-${day}`;
    const yearMonth = `${year}-${month}`;

    const saleIdRaw = salesMap.saleId ? row[salesMap.saleId] : null;
    const saleId = saleIdRaw !== null && saleIdRaw !== undefined && String(saleIdRaw).trim() !== ''
      ? String(saleIdRaw).trim()
      : null;

    const saleUnitPrice = salesMap.unitPrice ? parseFlexibleNumber(row[salesMap.unitPrice]) : null;
    const rawRevenue = salesMap.totalRevenue ? parseFlexibleNumber(row[salesMap.totalRevenue]) : null;
    const channelRaw = salesMap.channel ? row[salesMap.channel] : null;
    const channel = channelRaw !== null && channelRaw !== undefined && String(channelRaw).trim() !== ''
      ? String(channelRaw).trim()
      : null;

    // Deduplication: if saleId exists, key by saleId + pid + dateISO + qty; else exact full row fingerprint
    const dedupKey = saleId
      ? `ID:${saleId}|${pid}|${dateISO}|${qty}`
      : `ROW:${dateISO}|${pid}|${qty}|${rawRevenue ?? ''}|${saleUnitPrice ?? ''}|${channel ?? ''}`;

    if (seenSaleKeys.has(dedupKey)) {
      salesDuplicatesRemoved++;
      return;
    }
    seenSaleKeys.add(dedupKey);

    const catalogProduct = productDict.get(pid);
    const matchedInCatalog = Boolean(catalogProduct);
    if (!matchedInCatalog) {
      orphanProductIdSet.add(pid);
    } else {
      matchedProductIds.add(pid);
    }

    const effectiveUnitPrice =
      saleUnitPrice !== null && saleUnitPrice > 0
        ? saleUnitPrice
        : catalogProduct?.unitPrice !== null && catalogProduct?.unitPrice !== undefined && catalogProduct.unitPrice > 0
          ? catalogProduct.unitPrice
          : rawRevenue !== null && rawRevenue > 0
            ? rawRevenue / qty
            : null;

    let totalRevenue: number | null = null;
    let revenueEstimatedFromCatalog = false;

    if (rawRevenue !== null && rawRevenue >= 0) {
      totalRevenue = rawRevenue;
    } else if (effectiveUnitPrice !== null) {
      totalRevenue = qty * effectiveUnitPrice;
      if (saleUnitPrice === null) {
        revenueEstimatedFromCatalog = true;
        revenueEstimatedCount++;
      }
    }

    if (!minDate || orderDate < minDate) minDate = orderDate;
    if (!maxDate || orderDate > maxDate) maxDate = orderDate;

    joinedSales.push({
      rowIndex: idx + 1,
      saleId,
      orderDate,
      dateISO,
      yearMonth,
      monthIndex: orderDate.getMonth(),
      dayOfWeek: orderDate.getDay(),
      productId: pid,
      productName: catalogProduct?.productName ?? `SKU não cadastrado (${pid})`,
      category: catalogProduct?.category ?? null,
      quantity: qty,
      unitPrice: effectiveUnitPrice,
      totalRevenue,
      revenueEstimatedFromCatalog,
      channel,
      matchedInCatalog,
    });
  });

  if (joinedSales.length === 0) {
    throw new Error(
      'Nenhuma linha de venda válida restou após o tratamento. Verifique se as colunas de Data, Produto e Quantidade estão mapeadas corretamente.'
    );
  }

  // Sort chronologically
  joinedSales.sort((a, b) => a.orderDate.getTime() - b.orderDate.getTime());

  const revenueAvailable = joinedSales.some((s) => s.totalRevenue !== null);
  const hasCategory = products.some((p) => p.category !== null);
  const hasSaleId = joinedSales.some((s) => s.saleId !== null);
  const hasCurrentStock = products.some((p) => p.currentStock !== null);
  const hasLeadTime = products.some((p) => p.leadTimeDays !== null);
  const hasCostPrice = products.some((p) => p.costPrice !== null);

  const catalogProductsWithoutSalesCount = products.filter((p) => !matchedProductIds.has(p.productId)).length;

  const warnings: string[] = [];
  if (orphanProductIdSet.size > 0) {
    warnings.push(
      `${orphanProductIdSet.size} código(s) de produto presentes nas vendas não constam no Cadastro de Produtos (mantidos como não cadastrados para preservar o total vendido).`
    );
  }
  if (!hasSaleId) {
    warnings.push(
      'Coluna de ID do Pedido/Venda não identificada: o Ticket Médio representa a média por registro/linha de venda, e não por pedido agrupado.'
    );
  }
  if (!hasCurrentStock || !hasLeadTime) {
    const missing: string[] = [];
    if (!hasCurrentStock) missing.push('Estoque Atual');
    if (!hasLeadTime) missing.push('Prazo de Reposição (Lead Time)');
    if (!hasCostPrice) missing.push('Custo Unitário');
    warnings.push(
      `Campos operacionais ausentes no cadastro (${missing.join(', ')}): Estoque de Segurança e Ponto de Pedido definitivos dependem dessas variáveis.`
    );
  }
  if (!revenueAvailable) {
    warnings.push(
      'Nenhuma coluna de Faturamento ou Preço Unitário foi encontrada: análises financeiras de receita e Curva ABC por faturamento ficam indisponíveis (Curva ABC será calculada por volume físico).'
    );
  }

  const formatDateBR = (d: Date | null) =>
    d
      ? `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}/${d.getFullYear()}`
      : null;

  return {
    products,
    sales: joinedSales,
    quality: {
      productsRawCount: rawProducts.rawRowCount,
      productsValidCount: products.length,
      productsDuplicatesRemoved,
      productsMissingValuesCount,
      salesRawCount: rawSales.rawRowCount,
      salesValidCount: joinedSales.length,
      salesDuplicatesRemoved,
      salesInvalidDateCount,
      salesInvalidQtyCount,
      salesMissingProductIdCount,
      orphanSalesCount: joinedSales.filter((s) => !s.matchedInCatalog).length,
      orphanProductIds: Array.from(orphanProductIdSet),
      catalogProductsWithoutSalesCount,
      revenueAvailable,
      revenueEstimatedCount,
      hasCategory,
      hasSaleId,
      hasCurrentStock,
      hasLeadTime,
      hasCostPrice,
      dateRangeStart: formatDateBR(minDate),
      dateRangeEnd: formatDateBR(maxDate),
      warnings,
    },
  };
}
