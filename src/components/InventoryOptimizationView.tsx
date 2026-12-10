import React, { useMemo, useState } from 'react';
import {
  Bar,
  CartesianGrid,
  ComposedChart,
  Line,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { AlertTriangle, ArrowUpDown, Search } from 'lucide-react';
import type { DataQualityReport, ProductAnalytics, StockOptimizationItem, StockStatus } from '../types/bi';
import { formatNumber, formatPercent } from '../utils/formatters';

interface InventoryOptimizationViewProps {
  stockItems: StockOptimizationItem[];
  products: ProductAnalytics[];
  quality: DataQualityReport;
}

type SortField =
  | 'abcSharePct'
  | 'avgMonthlyDemand'
  | 'predictedNext3MTotal'
  | 'currentStock'
  | 'suggestedReplenishmentQty';

export const InventoryOptimizationView: React.FC<InventoryOptimizationViewProps> = ({
  stockItems,
  products,
  quality,
}) => {
  const [statusFilter, setStatusFilter] = useState<'ALL' | StockStatus>('ALL');
  const [abcFilter, setAbcFilter] = useState<'ALL' | 'A' | 'B' | 'C'>('ALL');
  const [searchTerm, setSearchTerm] = useState('');
  const [sortField, setSortField] = useState<SortField>('abcSharePct');
  const [sortAsc, setSortAsc] = useState(false);

  const counts = useMemo(() => {
    return {
      ruptura: stockItems.filter((s) => s.status === 'ruptura_risco').length,
      baixoGiro: stockItems.filter((s) => s.status === 'baixo_giro').length,
      excesso: stockItems.filter((s) => s.status === 'excesso_risco').length,
      totalReplenish: stockItems.reduce((acc, s) => acc + s.suggestedReplenishmentQty, 0),
      classA: stockItems.filter((s) => s.abcClass === 'A').length,
      classB: stockItems.filter((s) => s.abcClass === 'B').length,
      classC: stockItems.filter((s) => s.abcClass === 'C').length,
    };
  }, [stockItems]);

  // Pareto chart data (top 15 products)
  const paretoData = useMemo(() => {
    return products.slice(0, 15).map((p) => ({
      name: p.productId,
      fullName: p.productName,
      sharePct: Number(p.revenueSharePct.toFixed(2)),
      cumulativePct: Number(p.cumulativeSharePct.toFixed(2)),
      abcClass: p.abcClass,
    }));
  }, [products]);

  const filteredItems = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return stockItems
      .filter((item) => {
        if (statusFilter !== 'ALL' && item.status !== statusFilter) return false;
        if (abcFilter !== 'ALL' && item.abcClass !== abcFilter) return false;
        if (
          q &&
          !item.productName.toLowerCase().includes(q) &&
          !item.productId.toLowerCase().includes(q) &&
          !item.category.toLowerCase().includes(q)
        ) {
          return false;
        }
        return true;
      })
      .sort((a, b) => {
        const va = a[sortField] ?? -1;
        const vb = b[sortField] ?? -1;
        return sortAsc ? Number(va) - Number(vb) : Number(vb) - Number(va);
      });
  }, [stockItems, statusFilter, abcFilter, searchTerm, sortField, sortAsc]);

  const toggleSort = (f: SortField) => {
    if (sortField === f) setSortAsc((v) => !v);
    else {
      setSortField(f);
      setSortAsc(false);
    }
  };

  const missingOperational = !quality.hasCurrentStock || !quality.hasLeadTime || !quality.hasCostPrice;

  return (
    <div className="space-y-6">
      {/* Missing Operational Data Transparency Notice */}
      {missingOperational && (
        <div className="bg-amber-50/80 border border-amber-200 rounded-xl p-4 flex items-start gap-3">
          <AlertTriangle className="w-5 h-5 text-amber-700 shrink-0 mt-0.5" />
          <div className="text-xs text-amber-950 space-y-1">
            <p className="font-bold">Dados Operacionais Parciais para Recomendação Definitiva</p>
            <p>
              Os seguintes campos não constam integralmente na base importada:{' '}
              <strong>
                {[
                  !quality.hasCurrentStock && 'Estoque Atual',
                  !quality.hasLeadTime && 'Prazo de Reposição (Lead Time)',
                  !quality.hasCostPrice && 'Custo Unitário',
                ]
                  .filter(Boolean)
                  .join(', ')}
              </strong>
              . Sem o saldo físico e o prazo do fornecedor, os cálculos de Estoque de Segurança e Ponto de Pedido ficam
              sinalizados como dependentes dessas informações operacionais para decisão de compra definitiva.
            </p>
          </div>
        </div>
      )}

      {/* Inventory KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <p className="text-xs font-medium text-slate-500">Risco de Ruptura / Pressão</p>
          <p className="mt-2 text-2xl font-bold font-mono tabular-nums text-red-700">
            {formatNumber(counts.ruptura)} <span className="text-sm font-normal text-slate-500">SKUs</span>
          </p>
          <p className="mt-1.5 text-xs text-slate-500">Itens abaixo do ponto crítico ou alta pressão</p>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <p className="text-xs font-medium text-slate-500">Baixo Giro / Sem Saída</p>
          <p className="mt-2 text-2xl font-bold font-mono tabular-nums text-amber-700">
            {formatNumber(counts.baixoGiro)} <span className="text-sm font-normal text-slate-500">SKUs</span>
          </p>
          <p className="mt-1.5 text-xs text-slate-500">Movimentação muito baixa ou estagnada</p>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <p className="text-xs font-medium text-slate-500">Possibilidade de Excesso</p>
          <p className="mt-2 text-2xl font-bold font-mono tabular-nums text-slate-900">
            {formatNumber(counts.excesso)} <span className="text-sm font-normal text-slate-500">SKUs</span>
          </p>
          <p className="mt-1.5 text-xs text-slate-500">Cobertura &gt; 120 dias ou forte desaceleração</p>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <p className="text-xs font-medium text-slate-500">Reposição Sugerida (Próximo Ciclo)</p>
          <p className="mt-2 text-2xl font-bold font-mono tabular-nums text-sky-700">
            {formatNumber(counts.totalReplenish)} <span className="text-sm font-normal text-slate-500">un.</span>
          </p>
          <p className="mt-1.5 text-xs text-slate-500">
            Baseada na previsão de demanda{quality.hasCurrentStock ? ' e saldo atual' : ' (sem saldo físico)'}
          </p>
        </div>
      </div>

      {/* ABC Pareto Chart + Classification Summary */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-8 bg-white border border-slate-200 rounded-xl p-6">
          <h3 className="text-base font-bold text-slate-900">
            Curva ABC de Produtos (Princípio de Pareto)
          </h3>
          <p className="text-xs text-slate-500 mt-0.5 mb-4">
            Critério adotado: {quality.revenueAvailable ? 'Participação no Faturamento Total (R$)' : 'Participação no Volume Físico (Unidades)'}.
          </p>
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <ComposedChart data={paretoData} margin={{ top: 8, right: 16, left: 0, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                <XAxis dataKey="name" tick={{ fontSize: 11, fill: '#64748b' }} tickLine={false} />
                <YAxis
                  yAxisId="left"
                  tick={{ fontSize: 11, fill: '#64748b' }}
                  tickFormatter={(v) => `${v}%`}
                />
                <YAxis
                  yAxisId="right"
                  orientation="right"
                  domain={[0, 100]}
                  tick={{ fontSize: 11, fill: '#64748b' }}
                  tickFormatter={(v) => `${v}%`}
                />
                <Tooltip
                  contentStyle={{
                    backgroundColor: '#0b1f3a',
                    border: 'none',
                    borderRadius: '8px',
                    color: '#f8fafc',
                    fontSize: '12px',
                  }}
                  labelFormatter={(_, p) => p?.[0]?.payload?.fullName ?? ''}
                  formatter={(v: unknown, name?: string | number) => [
                    `${v}%`,
                    String(name ?? '') === 'sharePct' ? 'Participação Individual' : 'Acumulado Pareto',
                  ]}
                />
                <Bar yAxisId="left" dataKey="sharePct" fill="#0b1f3a" radius={[4, 4, 0, 0]} maxBarSize={32} />
                <Line
                  yAxisId="right"
                  type="monotone"
                  dataKey="cumulativePct"
                  stroke="#38bdf8"
                  strokeWidth={2.5}
                  dot={{ r: 3, fill: '#0284c7' }}
                />
              </ComposedChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="lg:col-span-4 bg-white border border-slate-200 rounded-xl p-6 flex flex-col justify-between">
          <div>
            <h3 className="text-base font-bold text-slate-900">Estrutura da Classificação ABC</h3>
            <p className="text-xs text-slate-500 mt-1">
              Segmentação estratégica para definição de níveis de serviço e frequência de revisão.
            </p>
            <div className="mt-5 space-y-4">
              <div className="pb-3 border-b border-slate-100">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-bold text-slate-900">Classe A (até 80% do valor)</span>
                  <span className="font-mono font-bold text-sky-700">{counts.classA} SKUs</span>
                </div>
                <p className="text-[11px] text-slate-500 mt-1">
                  Nível de serviço alvo 95% (Z = 1,65). Controle rigoroso e reposição prioritária.
                </p>
              </div>
              <div className="pb-3 border-b border-slate-100">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-bold text-slate-900">Classe B (80% a 95% do valor)</span>
                  <span className="font-mono font-bold text-slate-800">{counts.classB} SKUs</span>
                </div>
                <p className="text-[11px] text-slate-500 mt-1">
                  Nível de serviço alvo 90% (Z = 1,28). Revisão quinzenal com ponto de pedido automatizado.
                </p>
              </div>
              <div>
                <div className="flex items-center justify-between text-xs">
                  <span className="font-bold text-slate-900">Classe C (últimos 5%)</span>
                  <span className="font-mono font-bold text-slate-600">{counts.classC} SKUs</span>
                </div>
                <p className="text-[11px] text-slate-500 mt-1">
                  Nível de serviço alvo 85% (Z = 1,04). Evitar compras excessivas em itens de baixa saída.
                </p>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Inventory Management Table */}
      <div className="bg-white border border-slate-200 rounded-xl p-6">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4 mb-5">
          <div>
            <h3 className="text-base font-bold text-slate-900">
              Painel Operacional de Estoque e Sugestões de Reposição
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Estoque de Segurança (ES) e Ponto de Pedido (PP) calculados conforme demanda prevista, desvio padrão e prazo de entrega.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value as 'ALL' | StockStatus)}
              className="text-xs border border-slate-300 rounded-lg px-2.5 py-2 bg-white text-slate-800"
            >
              <option value="ALL">Todos os status</option>
              <option value="ruptura_risco">Risco de Ruptura</option>
              <option value="baixo_giro">Baixo Giro</option>
              <option value="excesso_risco">Possível Excesso</option>
              <option value="adequado">Cobertura Adequada</option>
              <option value="dados_insuficientes">Sem Saldo Físico</option>
            </select>

            <select
              value={abcFilter}
              onChange={(e) => setAbcFilter(e.target.value as 'ALL' | 'A' | 'B' | 'C')}
              className="text-xs border border-slate-300 rounded-lg px-2.5 py-2 bg-white text-slate-800"
            >
              <option value="ALL">Todas Classes ABC</option>
              <option value="A">Classe A</option>
              <option value="B">Classe B</option>
              <option value="C">Classe C</option>
            </select>

            <div className="relative w-full sm:w-56">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder="Buscar SKU..."
                className="w-full pl-8 pr-3 py-2 text-xs border border-slate-300 rounded-lg bg-white text-slate-800 focus:outline-none focus:border-sky-600"
              />
            </div>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead>
              <tr className="border-b border-slate-200 text-slate-500">
                <th className="py-2.5 text-left font-semibold">Produto</th>
                <th className="py-2.5 text-center font-semibold">
                  <button
                    type="button"
                    onClick={() => toggleSort('abcSharePct')}
                    className="inline-flex items-center gap-1 hover:text-slate-900 cursor-pointer"
                  >
                    ABC <ArrowUpDown className="w-3 h-3" />
                  </button>
                </th>
                <th className="py-2.5 text-right font-semibold">
                  <button
                    type="button"
                    onClick={() => toggleSort('avgMonthlyDemand')}
                    className="inline-flex items-center gap-1 hover:text-slate-900 cursor-pointer"
                  >
                    Média/Mês <ArrowUpDown className="w-3 h-3" />
                  </button>
                </th>
                <th className="py-2.5 text-right font-semibold">
                  <button
                    type="button"
                    onClick={() => toggleSort('predictedNext3MTotal')}
                    className="inline-flex items-center gap-1 hover:text-slate-900 cursor-pointer"
                  >
                    Prev. 3M <ArrowUpDown className="w-3 h-3" />
                  </button>
                </th>
                <th className="py-2.5 text-right font-semibold">
                  <button
                    type="button"
                    onClick={() => toggleSort('currentStock')}
                    className="inline-flex items-center gap-1 hover:text-slate-900 cursor-pointer"
                  >
                    Estoque Atual <ArrowUpDown className="w-3 h-3" />
                  </button>
                </th>
                <th className="py-2.5 text-right font-semibold">Est. Segurança</th>
                <th className="py-2.5 text-right font-semibold">Ponto Pedido</th>
                <th className="py-2.5 text-right font-semibold">
                  <button
                    type="button"
                    onClick={() => toggleSort('suggestedReplenishmentQty')}
                    className="inline-flex items-center gap-1 hover:text-slate-900 cursor-pointer"
                  >
                    Repor (Sug.) <ArrowUpDown className="w-3 h-3" />
                  </button>
                </th>
                <th className="py-2.5 text-left pl-4 font-semibold">Diagnóstico</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredItems.map((item) => {
                const statusColor =
                  item.status === 'ruptura_risco'
                    ? 'text-red-700 font-semibold'
                    : item.status === 'baixo_giro'
                      ? 'text-amber-700 font-medium'
                      : item.status === 'excesso_risco'
                        ? 'text-sky-800 font-medium'
                        : item.status === 'adequado'
                          ? 'text-emerald-700 font-medium'
                          : 'text-slate-500';

                return (
                  <tr key={item.productId} className="hover:bg-slate-50">
                    <td className="py-2.5 pr-3">
                      <p className="font-medium text-slate-900 truncate max-w-[200px]">{item.productName}</p>
                      <p className="text-[11px] text-slate-500">
                        {item.productId} · {item.category}
                      </p>
                    </td>
                    <td className="py-2.5 text-center font-mono font-bold text-slate-800">
                      {item.abcClass}
                      <span className="block text-[10px] font-normal text-slate-500">
                        {formatPercent(item.abcSharePct)}
                      </span>
                    </td>
                    <td className="py-2.5 text-right font-mono tabular-nums text-slate-700">
                      {formatNumber(item.avgMonthlyDemand, 1)}
                    </td>
                    <td className="py-2.5 text-right font-mono tabular-nums font-semibold text-slate-900">
                      {formatNumber(item.predictedNext3MTotal)}
                    </td>
                    <td className="py-2.5 text-right font-mono tabular-nums text-slate-800">
                      {item.currentStock !== null ? (
                        <>
                          {formatNumber(item.currentStock)}
                          {item.daysOfCoverage !== null && (
                            <span className="block text-[10px] text-slate-500">
                              {item.daysOfCoverage > 365 ? '>365d' : `${item.daysOfCoverage}d cob.`}
                            </span>
                          )}
                        </>
                      ) : (
                        <span className="text-slate-400">Não inf.</span>
                      )}
                    </td>
                    <td className="py-2.5 text-right font-mono tabular-nums text-slate-700">
                      {item.safetyStock !== null ? formatNumber(item.safetyStock) : '—'}
                    </td>
                    <td className="py-2.5 text-right font-mono tabular-nums text-slate-700">
                      {item.reorderPoint !== null ? formatNumber(item.reorderPoint) : '—'}
                    </td>
                    <td className="py-2.5 text-right font-mono tabular-nums font-bold text-sky-700">
                      {item.suggestedReplenishmentQty > 0 ? `+${formatNumber(item.suggestedReplenishmentQty)}` : '0'}
                    </td>
                    <td className="py-2.5 pl-4">
                      <span className={statusColor}>{item.statusLabel}</span>
                      <p className="text-[11px] text-slate-500 max-w-[230px] truncate" title={item.replenishmentNote}>
                        {item.replenishmentNote}
                      </p>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
