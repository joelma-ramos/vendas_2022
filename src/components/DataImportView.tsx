import React, { useRef, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Database,
  Download,
  FileSpreadsheet,
  RefreshCw,
  SlidersHorizontal,
  Upload,
} from 'lucide-react';
import type {
  DataQualityReport,
  ProductColumnMapping,
  RawDataset,
  SalesColumnMapping,
} from '../types/bi';
import { parseSpreadsheetFile } from '../utils/dataIngestion';
import { downloadSampleTemplates } from '../utils/demoData';
import { formatNumber } from '../utils/formatters';

interface DataImportViewProps {
  rawProducts: RawDataset | null;
  rawSales: RawDataset | null;
  productMapping: ProductColumnMapping | null;
  salesMapping: SalesColumnMapping | null;
  quality: DataQualityReport | null;
  isDemoData: boolean;
  onProductsLoaded: (dataset: RawDataset) => void;
  onSalesLoaded: (dataset: RawDataset) => void;
  onUpdateProductMapping: (mapping: ProductColumnMapping) => void;
  onUpdateSalesMapping: (mapping: SalesColumnMapping) => void;
  onProcessData: () => void;
  onLoadDemo: () => void;
  processingError: string | null;
}

const TYPE_LABELS: Record<string, string> = {
  text: 'Texto',
  number: 'Numérico',
  currency: 'Monetário',
  date: 'Data',
  empty: 'Vazio',
};

export const DataImportView: React.FC<DataImportViewProps> = ({
  rawProducts,
  rawSales,
  productMapping,
  salesMapping,
  quality,
  isDemoData,
  onProductsLoaded,
  onSalesLoaded,
  onUpdateProductMapping,
  onUpdateSalesMapping,
  onProcessData,
  onLoadDemo,
  processingError,
}) => {
  const prodInputRef = useRef<HTMLInputElement>(null);
  const salesInputRef = useRef<HTMLInputElement>(null);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [loadingSlot, setLoadingSlot] = useState<'products' | 'sales' | null>(null);
  const [showMappingEditor, setShowMappingEditor] = useState(false);

  const handleFile = async (file: File, target: 'products' | 'sales') => {
    setUploadError(null);
    setLoadingSlot(target);
    try {
      const parsed = await parseSpreadsheetFile(file);
      if (target === 'products') {
        onProductsLoaded(parsed);
      } else {
        onSalesLoaded(parsed);
      }
    } catch (err) {
      setUploadError(err instanceof Error ? err.message : 'Erro inesperado ao ler o arquivo.');
    } finally {
      setLoadingSlot(null);
    }
  };

  const handleDrop = (e: React.DragEvent, target: 'products' | 'sales') => {
    e.preventDefault();
    const file = e.dataTransfer.files?.[0];
    if (file) void handleFile(file, target);
  };

  return (
    <div className="space-y-6">
      {/* Intro / Action Header */}
      <div className="bg-white border border-slate-200 rounded-xl p-6">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
          <div className="max-w-3xl">
            <h2 className="text-xl font-bold text-slate-900">
              Importação e Integração das Bases de Dados
            </h2>
            <p className="mt-1.5 text-sm text-slate-600 leading-relaxed">
              Carregue as planilhas <strong className="font-semibold text-slate-800">Cadastro Produtos</strong> e{' '}
              <strong className="font-semibold text-slate-800">Base Vendas - 2022</strong> nos formatos{' '}
              <span className="font-mono text-xs text-slate-700">.xlsx</span>,{' '}
              <span className="font-mono text-xs text-slate-700">.xls</span> ou{' '}
              <span className="font-mono text-xs text-slate-700">.csv</span>. O sistema identifica automaticamente as
              colunas, infere tipos de dados, remove duplicidades e executa o cruzamento relacional pelo código do
              produto.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={downloadSampleTemplates}
              className="inline-flex items-center gap-2 px-4 py-2.5 text-xs font-semibold text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 transition-colors whitespace-nowrap cursor-pointer"
            >
              <Download className="w-4 h-4 text-slate-500" />
              Baixar Planilhas Modelo
            </button>
            <button
              type="button"
              onClick={onLoadDemo}
              className="inline-flex items-center gap-2 px-4 py-2.5 text-xs font-semibold text-white bg-[#0B1F3A] rounded-lg hover:bg-[#132D52] transition-colors whitespace-nowrap cursor-pointer"
            >
              <Database className="w-4 h-4 text-sky-400" />
              Carregar Base Simulada 2022
            </button>
          </div>
        </div>

        {(uploadError || processingError) && (
          <div className="mt-4 p-4 bg-red-50 border border-red-200 rounded-lg flex items-start gap-3">
            <AlertTriangle className="w-5 h-5 text-red-600 shrink-0 mt-0.5" />
            <div className="text-sm text-red-800">
              <p className="font-semibold">Erro no processamento dos dados</p>
              <p className="mt-0.5">{uploadError || processingError}</p>
            </div>
          </div>
        )}
      </div>

      {/* Dual Upload Zones */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Cadastro Produtos */}
        <div
          onDragOver={(e) => e.preventDefault()}
          onDrop={(e) => handleDrop(e, 'products')}
          className="bg-white border border-slate-200 rounded-xl p-6 flex flex-col justify-between"
        >
          <div>
            <div className="flex items-start justify-between gap-4">
              <div>
                <p className="text-xs font-medium text-sky-700">Base 01 · Dimensão de Catálogo</p>
                <h3 className="mt-1 text-base font-bold text-slate-900">Cadastro Produtos</h3>
              </div>
              {rawProducts && (
                <span className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-700">
                  <CheckCircle2 className="w-4 h-4" />
                  Arquivo carregado
                </span>
              )}
            </div>

            <p className="mt-2 text-xs text-slate-500 leading-relaxed">
              Deve conter o código/ID do produto e descrição/nome. Opcionalmente inclui categoria, preço unitário,
              custo, estoque atual e prazo de reposição.
            </p>

            <input
              ref={prodInputRef}
              type="file"
              accept=".xlsx,.xls,.csv"
              className="hidden"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) void handleFile(f, 'products');
                e.target.value = '';
              }}
            />

            <button
              type="button"
              onClick={() => prodInputRef.current?.click()}
              className="mt-4 w-full border border-dashed border-slate-300 hover:border-sky-500 hover:bg-sky-50/40 rounded-lg p-5 text-center transition-colors cursor-pointer"
            >
              <Upload className="w-6 h-6 text-sky-600 mx-auto" />
              <p className="mt-2 text-sm font-semibold text-slate-800">
                {loadingSlot === 'products'
                  ? 'Lendo planilha...'
                  : rawProducts
                    ? 'Substituir arquivo de Cadastro Produtos'
                    : 'Selecionar ou arrastar Cadastro Produtos'}
              </p>
              <p className="mt-1 text-xs text-slate-500">Excel (.xlsx, .xls) ou CSV (.csv)</p>
            </button>
          </div>

          {rawProducts && (
            <div className="mt-5 pt-4 border-t border-slate-100 space-y-3">
              <div className="flex items-center justify-between text-xs text-slate-600">
                <span className="font-medium text-slate-900 truncate max-w-[65%] flex items-center gap-1.5">
                  <FileSpreadsheet className="w-4 h-4 text-sky-600 shrink-0" />
                  {rawProducts.fileName}
                </span>
                <span className="font-mono tabular-nums text-slate-500">
                  {formatNumber(rawProducts.rawRowCount)} linhas · {rawProducts.headers.length} colunas
                </span>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-xs">
                  <thead>
                    <tr className="border-b border-slate-100 text-slate-500">
                      <th className="py-1.5 text-left font-medium">Coluna Detectada</th>
                      <th className="py-1.5 text-left font-medium">Tipo</th>
                      <th className="py-1.5 text-right font-medium">Preenchidos</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-50">
                    {rawProducts.columns.slice(0, 6).map((col) => (
                      <tr key={col.name}>
                        <td className="py-1.5 font-medium text-slate-800 truncate max-w-[160px]">{col.name}</td>
                        <td className="py-1.5 text-slate-500">{TYPE_LABELS[col.inferredType]}</td>
                        <td className="py-1.5 text-right font-mono tabular-nums text-slate-600">
                          {formatNumber(col.nonNullCount)}/{formatNumber(rawProducts.rawRowCount)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>

        {/* Base Vendas - 2022 */}
        <div
          onDragOver={(e) => e.preventDefault()}
          onDrop={(e) => handleDrop(e, 'sales')}
          className="bg-white border border-slate-200 rounded-xl p-6 flex flex-col justify-between"
        >
          <div>
            <div className="flex items-start justify-between gap-4">
              <div>
                <p className="text-xs font-medium text-sky-700">Base 02 · Fato Transacional</p>
                <h3 className="mt-1 text-base font-bold text-slate-900">Base Vendas - 2022</h3>
              </div>
              {rawSales && (
                <span className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-700">
                  <CheckCircle2 className="w-4 h-4" />
                  Arquivo carregado
                </span>
              )}
            </div>

            <p className="mt-2 text-xs text-slate-500 leading-relaxed">
              Deve conter data da venda, código do produto e quantidade vendida. Campos como ID do pedido, valor total,
              preço unitário e canal são aproveitados automaticamente quando disponíveis.
            </p>

            <input
              ref={salesInputRef}
              type="file"
              accept=".xlsx,.xls,.csv"
              className="hidden"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) void handleFile(f, 'sales');
                e.target.value = '';
              }}
            />

            <button
              type="button"
              onClick={() => salesInputRef.current?.click()}
              className="mt-4 w-full border border-dashed border-slate-300 hover:border-sky-500 hover:bg-sky-50/40 rounded-lg p-5 text-center transition-colors cursor-pointer"
            >
              <Upload className="w-6 h-6 text-sky-600 mx-auto" />
              <p className="mt-2 text-sm font-semibold text-slate-800">
                {loadingSlot === 'sales'
                  ? 'Lendo planilha...'
                  : rawSales
                    ? 'Substituir arquivo Base Vendas - 2022'
                    : 'Selecionar ou arrastar Base Vendas - 2022'}
              </p>
              <p className="mt-1 text-xs text-slate-500">Excel (.xlsx, .xls) ou CSV (.csv)</p>
            </button>
          </div>

          {rawSales && (
            <div className="mt-5 pt-4 border-t border-slate-100 space-y-3">
              <div className="flex items-center justify-between text-xs text-slate-600">
                <span className="font-medium text-slate-900 truncate max-w-[65%] flex items-center gap-1.5">
                  <FileSpreadsheet className="w-4 h-4 text-sky-600 shrink-0" />
                  {rawSales.fileName}
                </span>
                <span className="font-mono tabular-nums text-slate-500">
                  {formatNumber(rawSales.rawRowCount)} linhas · {rawSales.headers.length} colunas
                </span>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-xs">
                  <thead>
                    <tr className="border-b border-slate-100 text-slate-500">
                      <th className="py-1.5 text-left font-medium">Coluna Detectada</th>
                      <th className="py-1.5 text-left font-medium">Tipo</th>
                      <th className="py-1.5 text-right font-medium">Preenchidos</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-50">
                    {rawSales.columns.slice(0, 6).map((col) => (
                      <tr key={col.name}>
                        <td className="py-1.5 font-medium text-slate-800 truncate max-w-[160px]">{col.name}</td>
                        <td className="py-1.5 text-slate-500">{TYPE_LABELS[col.inferredType]}</td>
                        <td className="py-1.5 text-right font-mono tabular-nums text-slate-600">
                          {formatNumber(col.nonNullCount)}/{formatNumber(rawSales.rawRowCount)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Column Mapping Configuration */}
      {rawProducts && rawSales && productMapping && salesMapping && (
        <div className="bg-white border border-slate-200 rounded-xl p-6">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
            <div>
              <h3 className="text-base font-bold text-slate-900">
                Mapeamento Relacional das Colunas
              </h3>
              <p className="text-xs text-slate-500 mt-1">
                Chave de relacionamento: <span className="font-mono text-slate-800">{productMapping.productId || '—'}</span>{' '}
                (Produtos) ↔ <span className="font-mono text-slate-800">{salesMapping.productId || '—'}</span> (Vendas)
              </p>
            </div>
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={() => setShowMappingEditor((v) => !v)}
                className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-semibold text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 cursor-pointer whitespace-nowrap"
              >
                <SlidersHorizontal className="w-3.5 h-3.5" />
                {showMappingEditor ? 'Ocultar Mapeamento' : 'Ajustar Colunas'}
              </button>
              <button
                type="button"
                onClick={onProcessData}
                className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-sky-600 hover:bg-sky-700 rounded-lg transition-colors cursor-pointer whitespace-nowrap"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                Reprocessar e Atualizar Painéis
              </button>
            </div>
          </div>

          {showMappingEditor && (
            <div className="mt-6 pt-5 border-t border-slate-100 grid grid-cols-1 lg:grid-cols-2 gap-8">
              <div className="space-y-3">
                <h4 className="text-xs font-semibold text-slate-700">Colunas de Cadastro Produtos</h4>
                {(
                  [
                    ['productId', 'Código / ID do Produto *'],
                    ['productName', 'Nome / Descrição do Produto'],
                    ['category', 'Categoria'],
                    ['unitPrice', 'Preço Unitário'],
                    ['costPrice', 'Custo Unitário'],
                    ['currentStock', 'Estoque Atual'],
                    ['leadTimeDays', 'Prazo de Reposição (dias)'],
                  ] as [keyof ProductColumnMapping, string][]
                ).map(([field, label]) => (
                  <div key={field} className="grid grid-cols-2 items-center gap-3">
                    <label className="text-xs text-slate-600">{label}</label>
                    <select
                      value={productMapping[field]}
                      onChange={(e) => onUpdateProductMapping({ ...productMapping, [field]: e.target.value })}
                      className="text-xs border border-slate-300 rounded-lg px-2.5 py-1.5 bg-white text-slate-800"
                    >
                      <option value="">Não disponível</option>
                      {rawProducts.headers.map((h) => (
                        <option key={h} value={h}>
                          {h}
                        </option>
                      ))}
                    </select>
                  </div>
                ))}
              </div>

              <div className="space-y-3">
                <h4 className="text-xs font-semibold text-slate-700">Colunas de Base Vendas</h4>
                {(
                  [
                    ['orderDate', 'Data da Venda *'],
                    ['productId', 'Código / ID do Produto *'],
                    ['quantity', 'Quantidade Vendida *'],
                    ['totalRevenue', 'Faturamento / Valor Total'],
                    ['unitPrice', 'Preço Unitário na Venda'],
                    ['saleId', 'ID do Pedido / NF'],
                    ['channel', 'Canal de Venda'],
                  ] as [keyof SalesColumnMapping, string][]
                ).map(([field, label]) => (
                  <div key={field} className="grid grid-cols-2 items-center gap-3">
                    <label className="text-xs text-slate-600">{label}</label>
                    <select
                      value={salesMapping[field]}
                      onChange={(e) => onUpdateSalesMapping({ ...salesMapping, [field]: e.target.value })}
                      className="text-xs border border-slate-300 rounded-lg px-2.5 py-1.5 bg-white text-slate-800"
                    >
                      <option value="">Não disponível</option>
                      {rawSales.headers.map((h) => (
                        <option key={h} value={h}>
                          {h}
                        </option>
                      ))}
                    </select>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* Data Quality & Transparency Report */}
      {quality && (
        <div className="bg-white border border-slate-200 rounded-xl p-6">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 pb-4 border-b border-slate-100">
            <div>
              <h3 className="text-base font-bold text-slate-900">
                Auditoria de Qualidade e Saneamento dos Dados
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                {isDemoData
                  ? 'Origem: Base simulada de demonstração · '
                  : 'Origem: Arquivos importados pelo usuário · '}
                Período identificado: {quality.dateRangeStart ?? '—'} até {quality.dateRangeEnd ?? '—'}
              </p>
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-6 py-5 border-b border-slate-100">
            <div>
              <p className="text-xs text-slate-500">Produtos Válidos</p>
              <p className="mt-1 text-xl font-bold font-mono tabular-nums text-slate-900">
                {formatNumber(quality.productsValidCount)}
              </p>
              <p className="mt-0.5 text-xs text-slate-500">
                {formatNumber(quality.productsDuplicatesRemoved)} duplicidade(s) removida(s)
              </p>
            </div>
            <div>
              <p className="text-xs text-slate-500">Vendas Válidas</p>
              <p className="mt-1 text-xl font-bold font-mono tabular-nums text-slate-900">
                {formatNumber(quality.salesValidCount)}
              </p>
              <p className="mt-0.5 text-xs text-slate-500">
                de {formatNumber(quality.salesRawCount)} linhas brutas
              </p>
            </div>
            <div>
              <p className="text-xs text-slate-500">Inconsistências Tratadas</p>
              <p className="mt-1 text-xl font-bold font-mono tabular-nums text-slate-900">
                {formatNumber(
                  quality.salesDuplicatesRemoved +
                    quality.salesInvalidDateCount +
                    quality.salesInvalidQtyCount +
                    quality.salesMissingProductIdCount
                )}
              </p>
              <p className="mt-0.5 text-xs text-slate-500">
                {quality.salesDuplicatesRemoved} dup · {quality.salesInvalidDateCount} datas · {quality.salesInvalidQtyCount} qtd
              </p>
            </div>
            <div>
              <p className="text-xs text-slate-500">Integridade do Cruzamento</p>
              <p className="mt-1 text-xl font-bold font-mono tabular-nums text-slate-900">
                {quality.orphanSalesCount === 0 ? '100%' : `${formatNumber(quality.orphanSalesCount)} órfãs`}
              </p>
              <p className="mt-0.5 text-xs text-slate-500">
                {formatNumber(quality.catalogProductsWithoutSalesCount)} produto(s) sem venda
              </p>
            </div>
          </div>

          <div className="pt-4 grid grid-cols-1 md:grid-cols-2 gap-6">
            <div>
              <h4 className="text-xs font-semibold text-slate-700 mb-2">Disponibilidade de Atributos</h4>
              <ul className="space-y-1.5 text-xs text-slate-600">
                <li className="flex items-center justify-between">
                  <span>Faturamento / Preço Unitário</span>
                  <span className={quality.revenueAvailable ? 'font-medium text-emerald-700' : 'font-medium text-amber-700'}>
                    {quality.revenueAvailable ? 'Disponível' : 'Ausente'}
                  </span>
                </li>
                <li className="flex items-center justify-between">
                  <span>Categoria de Produto</span>
                  <span className={quality.hasCategory ? 'font-medium text-emerald-700' : 'font-medium text-amber-700'}>
                    {quality.hasCategory ? 'Disponível' : 'Ausente'}
                  </span>
                </li>
                <li className="flex items-center justify-between">
                  <span>ID de Pedido (Ticket Médio real)</span>
                  <span className={quality.hasSaleId ? 'font-medium text-emerald-700' : 'font-medium text-amber-700'}>
                    {quality.hasSaleId ? 'Disponível' : 'Ausente (usa linha)'}
                  </span>
                </li>
                <li className="flex items-center justify-between">
                  <span>Estoque Atual</span>
                  <span className={quality.hasCurrentStock ? 'font-medium text-emerald-700' : 'font-medium text-amber-700'}>
                    {quality.hasCurrentStock ? 'Disponível' : 'Não informado'}
                  </span>
                </li>
                <li className="flex items-center justify-between">
                  <span>Prazo de Reposição (Lead Time)</span>
                  <span className={quality.hasLeadTime ? 'font-medium text-emerald-700' : 'font-medium text-amber-700'}>
                    {quality.hasLeadTime ? 'Disponível' : 'Não informado'}
                  </span>
                </li>
                <li className="flex items-center justify-between">
                  <span>Custo Unitário</span>
                  <span className={quality.hasCostPrice ? 'font-medium text-emerald-700' : 'font-medium text-amber-700'}>
                    {quality.hasCostPrice ? 'Disponível' : 'Não informado'}
                  </span>
                </li>
              </ul>
            </div>

            <div>
              <h4 className="text-xs font-semibold text-slate-700 mb-2">Observações Metodológicas de Carga</h4>
              {quality.warnings.length === 0 ? (
                <p className="text-xs text-emerald-700">
                  Todas as colunas essenciais e operacionais foram identificadas sem lacunas críticas.
                </p>
              ) : (
                <ul className="space-y-2 text-xs text-slate-600">
                  {quality.warnings.map((w, i) => (
                    <li key={i} className="flex items-start gap-2">
                      <AlertTriangle className="w-3.5 h-3.5 text-amber-600 shrink-0 mt-0.5" />
                      <span>{w}</span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
