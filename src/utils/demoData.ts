import * as XLSX from 'xlsx';
import type { RawDataset } from '../types/bi';
import { autoDetectProductMapping, autoDetectSalesMapping } from './dataIngestion';

// Deterministic pseudo-random generator for reproducible academic demo
function mulberry32(seed: number) {
  let a = seed;
  return function () {
    let t = (a += 0x6d2b79f5);
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function createDemoDatasets(): {
  rawProducts: RawDataset;
  rawSales: RawDataset;
} {
  const rand = mulberry32(202211);

  const catalogRows: Record<string, unknown>[] = [
    { ID_Produto: 'EC-101', Nome_Produto: 'Notebook Pro 15" i7 16GB', Categoria: 'Computadores', Preco_Unitario: 4890.0, Custo_Unitario: 3650.0, Estoque_Atual: 14, Prazo_Reposicao: 15 },
    { ID_Produto: 'EC-102', Nome_Produto: 'Monitor Ultrawide 29" IPS', Categoria: 'Monitores', Preco_Unitario: 1490.0, Custo_Unitario: 1020.0, Estoque_Atual: 18, Prazo_Reposicao: 12 },
    { ID_Produto: 'EC-103', Nome_Produto: 'Teclado Mecânico Wireless RGB', Categoria: 'Periféricos', Preco_Unitario: 389.9, Custo_Unitario: 210.0, Estoque_Atual: 45, Prazo_Reposicao: 10 },
    { ID_Produto: 'EC-104', Nome_Produto: 'Mouse Ergonômico Sem Fio', Categoria: 'Periféricos', Preco_Unitario: 199.9, Custo_Unitario: 95.0, Estoque_Atual: 82, Prazo_Reposicao: 7 },
    { ID_Produto: 'EC-105', Nome_Produto: 'SSD NVMe 1TB PCIe 4.0', Categoria: 'Armazenamento', Preco_Unitario: 549.0, Custo_Unitario: 340.0, Estoque_Atual: 11, Prazo_Reposicao: 14 },
    { ID_Produto: 'EC-106', Nome_Produto: 'Headset Cancelamento de Ruído', Categoria: 'Áudio', Preco_Unitario: 679.0, Custo_Unitario: 410.0, Estoque_Atual: 29, Prazo_Reposicao: 10 },
    { ID_Produto: 'EC-107', Nome_Produto: 'Webcam Full HD 1080p Studio', Categoria: 'Periféricos', Preco_Unitario: 329.0, Custo_Unitario: 185.0, Estoque_Atual: 96, Prazo_Reposicao: 8 },
    { ID_Produto: 'EC-108', Nome_Produto: 'Hub USB-C 8 em 1 HDMI 4K', Categoria: 'Acessórios', Preco_Unitario: 249.0, Custo_Unitario: 120.0, Estoque_Atual: 120, Prazo_Reposicao: 7 },
    { ID_Produto: 'EC-109', Nome_Produto: 'Roteador Wi-Fi 6 Dual Band', Categoria: 'Redes', Preco_Unitario: 599.0, Custo_Unitario: 370.0, Estoque_Atual: 24, Prazo_Reposicao: 12 },
    { ID_Produto: 'EC-110', Nome_Produto: 'Cadeira Gamer Ergonômica Mesh', Categoria: 'Mobiliário', Preco_Unitario: 1290.0, Custo_Unitario: 820.0, Estoque_Atual: 7, Prazo_Reposicao: 20 },
    { ID_Produto: 'EC-111', Nome_Produto: 'Suporte Articulado para Monitor', Categoria: 'Acessórios', Preco_Unitario: 219.0, Custo_Unitario: 105.0, Estoque_Atual: 65, Prazo_Reposicao: 10 },
    { ID_Produto: 'EC-112', Nome_Produto: 'Caixa de Som Bluetooth Compacta', Categoria: 'Áudio', Preco_Unitario: 279.0, Custo_Unitario: 150.0, Estoque_Atual: 140, Prazo_Reposicao: 9 },
    { ID_Produto: 'EC-113', Nome_Produto: 'Placa Captura HDMI Streaming', Categoria: 'Áudio', Preco_Unitario: 449.0, Custo_Unitario: 280.0, Estoque_Atual: 52, Prazo_Reposicao: 15 },
    { ID_Produto: 'EC-114', Nome_Produto: 'Cabo DisplayPort 1.4 Blindado', Categoria: 'Acessórios', Preco_Unitario: 89.9, Custo_Unitario: 32.0, Estoque_Atual: 210, Prazo_Reposicao: 5 },
    { ID_Produto: 'EC-115', Nome_Produto: 'Leitor Biométrico USB Corporativo', Categoria: 'Periféricos', Preco_Unitario: 310.0, Custo_Unitario: 190.0, Estoque_Atual: 38, Prazo_Reposicao: 18 },
    // Intentional duplicate row in catalog to demonstrate cleaning transparency
    { ID_Produto: 'EC-104', Nome_Produto: 'Mouse Ergonômico Sem Fio', Categoria: 'Periféricos', Preco_Unitario: 199.9, Custo_Unitario: 95.0, Estoque_Atual: 82, Prazo_Reposicao: 7 },
  ];

  // Monthly base profiles (2022): growth, decline, Black Friday Nov lift, steady
  const skuBehaviors: Record<string, { baseMonthlyOrders: number; growthPerMonth: number; avgQty: number }> = {
    'EC-101': { baseMonthlyOrders: 10, growthPerMonth: 0.7, avgQty: 1.2 },
    'EC-102': { baseMonthlyOrders: 14, growthPerMonth: 0.5, avgQty: 1.3 },
    'EC-103': { baseMonthlyOrders: 26, growthPerMonth: 1.4, avgQty: 1.5 },
    'EC-104': { baseMonthlyOrders: 38, growthPerMonth: 0.6, avgQty: 1.8 },
    'EC-105': { baseMonthlyOrders: 22, growthPerMonth: 1.8, avgQty: 1.6 }, // strong growth + low stock -> rupture risk
    'EC-106': { baseMonthlyOrders: 18, growthPerMonth: 0.3, avgQty: 1.2 },
    'EC-107': { baseMonthlyOrders: 20, growthPerMonth: -0.9, avgQty: 1.1 }, // declining after remote work peak
    'EC-108': { baseMonthlyOrders: 24, growthPerMonth: 0.4, avgQty: 1.5 },
    'EC-109': { baseMonthlyOrders: 15, growthPerMonth: 0.6, avgQty: 1.2 },
    'EC-110': { baseMonthlyOrders: 8, growthPerMonth: 0.4, avgQty: 1.1 },
    'EC-111': { baseMonthlyOrders: 16, growthPerMonth: 0.2, avgQty: 1.3 },
    'EC-112': { baseMonthlyOrders: 12, growthPerMonth: -0.6, avgQty: 1.1 }, // declining + high stock -> excess
    'EC-113': { baseMonthlyOrders: 3, growthPerMonth: -0.1, avgQty: 1.0 },  // low turnover
    'EC-114': { baseMonthlyOrders: 19, growthPerMonth: 0.1, avgQty: 2.2 },
    'EC-115': { baseMonthlyOrders: 1, growthPerMonth: 0.0, avgQty: 1.0 },  // very low turnover
  };

  const monthMultipliers = [0.88, 0.85, 0.94, 0.97, 1.02, 1.0, 1.04, 1.06, 1.09, 1.14, 1.48, 1.32];
  const weekdayWeights = [1.18, 1.12, 1.22, 1.15, 1.08, 0.68, 0.57]; // Mon..Sun

  const salesRows: Record<string, unknown>[] = [];
  let orderCounter = 10001;

  for (let m = 0; m < 12; m++) {
    const daysInMonth = new Date(2022, m + 1, 0).getDate();
    const mFactor = monthMultipliers[m];

    for (const prod of catalogRows.slice(0, 15)) {
      const pid = String(prod.ID_Produto);
      const price = Number(prod.Preco_Unitario);
      const beh = skuBehaviors[pid];
      const expectedOrders = Math.max(0, (beh.baseMonthlyOrders + beh.growthPerMonth * m) * mFactor);
      const numOrders = Math.round(expectedOrders * (0.85 + rand() * 0.3));

      for (let i = 0; i < numOrders; i++) {
        // Pick a day weighted by weekday
        let chosenDay = 1;
        for (let attempt = 0; attempt < 10; attempt++) {
          const candDay = 1 + Math.floor(rand() * daysInMonth);
          const dow = new Date(2022, m, candDay).getDay(); // 0=Sun..6=Sat
          const monFirstIdx = dow === 0 ? 6 : dow - 1;
          if (rand() < weekdayWeights[monFirstIdx] / 1.25) {
            chosenDay = candDay;
            break;
          }
          chosenDay = candDay;
        }

        const qty = Math.max(1, Math.round(beh.avgQty * (0.6 + rand() * 0.9)));
        const dateStr = `${String(chosenDay).padStart(2, '0')}/${String(m + 1).padStart(2, '0')}/2022`;
        const channels = ['Site Próprio', 'Marketplace', 'B2B Corporativo'];
        const ch = channels[Math.floor(rand() * channels.length)];

        salesRows.push({
          ID_Venda: `V22-${orderCounter++}`,
          Data_Venda: dateStr,
          ID_Produto: pid,
          Quantidade: qty,
          Preco_Unitario: price,
          Valor_Total: Number((qty * price).toFixed(2)),
          Canal: ch,
        });
      }
    }
  }

  // Add 2 exact duplicate sales rows to demonstrate deduplication audit
  salesRows.push({ ...salesRows[10] });
  salesRows.push({ ...salesRows[25] });

  const prodHeaders = Object.keys(catalogRows[0]);
  const salesHeaders = Object.keys(salesRows[0]);

  const rawProducts: RawDataset = {
    fileName: 'Cadastro_Produtos_EComTech_Demo.xlsx',
    fileSize: 18420,
    sheetName: 'Produtos',
    headers: prodHeaders,
    rows: catalogRows,
    rawRowCount: catalogRows.length,
    columns: prodHeaders.map((h) => ({
      name: h,
      inferredType: h.includes('Preco') || h.includes('Custo') ? 'currency' : h.includes('Estoque') || h.includes('Prazo') ? 'number' : 'text',
      nonNullCount: catalogRows.length,
      nullCount: 0,
      sampleValues: catalogRows.slice(0, 3).map((r) => String(r[h])),
    })),
  };

  const rawSales: RawDataset = {
    fileName: 'Base_Vendas_2022_EComTech_Demo.xlsx',
    fileSize: 142600,
    sheetName: 'Vendas_2022',
    headers: salesHeaders,
    rows: salesRows,
    rawRowCount: salesRows.length,
    columns: salesHeaders.map((h) => ({
      name: h,
      inferredType: h.includes('Data') ? 'date' : h.includes('Valor') || h.includes('Preco') ? 'currency' : h.includes('Quantidade') ? 'number' : 'text',
      nonNullCount: salesRows.length,
      nullCount: 0,
      sampleValues: salesRows.slice(0, 3).map((r) => String(r[h])),
    })),
  };

  // Validate auto-detection works identically
  autoDetectProductMapping(rawProducts);
  autoDetectSalesMapping(rawSales);

  return { rawProducts, rawSales };
}

export function downloadSampleTemplates(): void {
  const { rawProducts, rawSales } = createDemoDatasets();

  const wbProd = XLSX.utils.book_new();
  const wsProd = XLSX.utils.json_to_sheet(rawProducts.rows);
  XLSX.utils.book_append_sheet(wbProd, wsProd, 'Cadastro_Produtos');
  XLSX.writeFile(wbProd, 'Exemplo_Cadastro_Produtos_EComTech.xlsx');

  const wbSales = XLSX.utils.book_new();
  const wsSales = XLSX.utils.json_to_sheet(rawSales.rows);
  XLSX.utils.book_append_sheet(wbSales, wsSales, 'Base_Vendas_2022');
  XLSX.writeFile(wbSales, 'Exemplo_Base_Vendas_2022_EComTech.xlsx');
}
