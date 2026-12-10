import React, { useMemo, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ComposedChart,
  Line,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { ArrowUpDown, Search } from 'lucide-react';
import type {
  CategoryAggregate,
  DashboardKPIs,
  DataQualityReport,
  MonthlyAggregate,
  ProductAnalytics,
  WeekdayAggregate,
} from '../types/bi';
import { formatBRL, formatNumber, formatPercent } from '../utils/formatters';

interface HistoricalAnalysisViewProps {
  kpis: DashboardKPIs;
  monthly: MonthlyAggregate[];
  weekdays: WeekdayAggregate[];
  categories: CategoryAggregate[];
  products: ProductAnalytics[];
  quality: DataQualityReport;
}

type SortKey = 'totalQuantity' | 'totalRevenue' | 'monthlyAvgQuantity' | 'growthRatePct' | 'productName';

export const HistoricalAnalysisView: React.FC<HistoricalAnalysisViewProps> = ({
  kpis,
  monthly,
  weekdays,
  categories,
  products,
  quality,
}) => {
  const [chartMetric, setChartMetric] = useState<'quantity' | 'revenue'>(
    quality.revenueAvailable ? 'revenue' : 'quantity'
  );
  const [searchTerm, setSearchTerm] = useState('');
  const [sortKey, setSortKey] = useState<SortKey>('totalQuantity');
  const [sortAsc, setSortAsc] = useState(false);

  const soldProducts = useMemo(() => products.filter((p) => p.totalQuantity > 0), [products]);
  const top10Chart = useMemo(
    () =>
      [...soldProducts]
        .sort((a, b) => b.totalQuantity - a.totalQuantity)
        .slice(0, 10)
        .map((p) => ({
          name: p.productName.length > 26 ? p.productName.slice(0, 24) + '…' : p.productName,
          fullName: p.productName,
          quantity: p.totalQuantity,
          revenue: p.totalRevenue,
        })),
    [soldProducts]
  );

  const bottom10Chart = useMemo(
    () =>
      [...soldProducts]
        .sort((a, b) => a.totalQuantity - b.totalQuantity)
        .slice(0, 10)
        .map((p) => ({
          name: p.productName.length > 26 ? p.productName.slice(0, 24) + '…' : p.productName,
          fullName: p.productName,
          quantity: p.totalQuantity,
          revenue: p.totalRevenue,
        })),
    [soldProducts]
  );

  const filteredTableProducts = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    const list = products.filter(
      (p) =>
        !q ||
        p.productName.toLowerCase().includes(q) ||
        p.productId.toLowerCase().includes(q) ||
        p.category.toLowerCase().includes(q)
    );
    return list.sort((a, b) => {
      if (sortKey === 'productName') {
        return sortAsc
          ? a.productName.localeCompare(b.productName, 'pt-BR')
          : b.productName.localeCompare(a.productName, 'pt-BR');
      }
      const va = a[sortKey] ?? -Infinity;
      const vb = b[sortKey] ?? -Infinity;
      return sortAsc ? Number(va) - Number(vb) : Number(vb) - Number(va);
    });
  }, [products, searchTerm, sortKey, sortAsc]);

  const toggleSort = (key: SortKey) => {
    if (sortKey === key) setSortAsc((v) => !v);
    else {
      setSortKey(key);
      setSortAsc(false);
    }
  };

  const maxWeekdayQty = Math.max(...weekdays.map((w) => w.quantity), 0);
  const minWeekdayQty = Math.min(...weekdays.filter((w) => w.quantity > 0).map((w) => w.quantity), Infinity);

  return (
    <div className="space-y-6">
      {/* Monthly Sales & Revenue Evolution */}
      <div className="bg-white border border-slate-200 rounded-xl p-6">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 mb-5">
          <div>
            <h2 className="text-base font-bold text-slate-900">
              Vendas por Mês, Faturamento Mensal e Evolução Anual
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Comparação entre volume mensal (barras) e faturamento/tendência mensal ao longo do período.
            </p>
          </div>
          {quality.revenueAvailable && (
            <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg self-start">
              <button
                type="button"
                onClick={() => setChartMetric('revenue')}
                className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                  chartMetric === 'revenue'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Faturamento (R$) + Unidades
              </button>
              <button
                type="button"
                onClick={() => setChartMetric('quantity')}
                className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                  chartMetric === 'quantity'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Apenas Unidades
              </button>
            </div>
          )}
        </div>

        <div className="h-80 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <ComposedChart data={monthly} margin={{ top: 10, right: 16, left: 4, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
              <XAxis dataKey="label" tick={{ fontSize: 12, fill: '#64748b' }} tickLine={false} />
              <YAxis
                yAxisId="left"
                tick={{ fontSize: 12, fill: '#64748b' }}
                axisLine={false}
                tickLine={false}
                tickFormatter={(v) => formatNumber(v)}
              />
              {chartMetric === 'revenue' && quality.revenueAvailable && (
                <YAxis
                  yAxisId="right"
                  orientation="right"
                  tick={{ fontSize: 11, fill: '#64748b' }}
                  axisLine={false}
                  tickLine={false}
                  tickFormatter={(v) => `R$ ${(Number(v) / 1000).toFixed(0)}k`}
                />
              )}
              <Tooltip
                contentStyle={{
                  backgroundColor: '#0b1f3a',
                  border: 'none',
                  borderRadius: '8px',
                  color: '#f8fafc',
                  fontSize: '12px',
                }}
                formatter={(value: unknown, name?: string | number) => {
                  const key = String(name ?? '');
                  if (key === 'quantity') return [`${formatNumber(Number(value))} un.`, 'Unidades Vendidas'];
                  if (key === 'revenue') return [formatBRL(Number(value)), 'Faturamento Mensal'];
                  return [String(value), key];
                }}
              />
              <Bar
                yAxisId="left"
                dataKey="quantity"
                name="quantity"
                fill="#0b1f3a"
                radius={[4, 4, 0, 0]}
                maxBarSize={42}
              />
              {chartMetric === 'revenue' && quality.revenueAvailable && (
                <Line
                  yAxisId="right"
                  type="monotone"
                  dataKey="revenue"
                  name="revenue"
                  stroke="#38bdf8"
                  strokeWidth={2.5}
                  dot={{ r: 4, fill: '#0284c7', strokeWidth: 2, stroke: '#ffffff' }}
                />
              )}
            </ComposedChart>
          </ResponsiveContainer>
        </div>

        {/* Monthly variation strip */}
        <div className="mt-5 pt-4 border-t border-slate-100 grid grid-cols-1 sm:grid-cols-3 gap-4 text-xs">
          <div>
            <span className="text-slate-500">Mês de Pico:</span>{' '}
            <span className="font-semibold text-slate-900">
              {kpis.peakMonth ? `${kpis.peakMonth.label} (${formatNumber(kpis.peakMonth.quantity)} un.)` : '—'}
            </span>
          </div>
          <div>
            <span className="text-slate-500">Mês de Menor Demanda:</span>{' '}
            <span className="font-semibold text-slate-900">
              {kpis.troughMonth ? `${kpis.troughMonth.label} (${formatNumber(kpis.troughMonth.quantity)} un.)` : '—'}
            </span>
          </div>
          <div>
            <span className="text-slate-500">Amplitude Mensal:</span>{' '}
            <span className="font-semibold font-mono tabular-nums text-slate-900">
              {kpis.peakMonth && kpis.troughMonth && kpis.troughMonth.quantity > 0
                ? `${formatNumber(kpis.peakMonth.quantity / kpis.troughMonth.quantity, 2)}x`
                : '—'}
            </span>
          </div>
        </div>
      </div>

      {/* Weekday Pattern & Category Comparison */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Vendas por Dia da Semana */}
        <div className="bg-white border border-slate-200 rounded-xl p-6">
          <h3 className="text-base font-bold text-slate-900">Vendas por Dia da Semana</h3>
          <p className="text-xs text-slate-500 mt-0.5 mb-4">
            {kpis.peakWeekday && kpis.troughWeekday
              ? `Maior movimento: ${kpis.peakWeekday.dayName} (${formatPercent(kpis.peakWeekday.sharePct)}) · Menor movimento: ${kpis.troughWeekday.dayName} (${formatPercent(kpis.troughWeekday.sharePct)})`
              : 'Distribuição semanal das vendas'}
          </p>

          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={weekdays} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                <XAxis dataKey="shortName" tick={{ fontSize: 12, fill: '#64748b' }} tickLine={false} />
                <YAxis tick={{ fontSize: 12, fill: '#64748b' }} axisLine={false} tickLine={false} />
                <Tooltip
                  contentStyle={{
                    backgroundColor: '#0b1f3a',
                    border: 'none',
                    borderRadius: '8px',
                    color: '#f8fafc',
                    fontSize: '12px',
                  }}
                  formatter={(value: unknown) => [`${formatNumber(Number(value))} un.`, 'Quantidade']}
                  labelFormatter={(_, payload) => payload?.[0]?.payload?.dayName ?? ''}
                />
                <Bar dataKey="quantity" radius={[4, 4, 0, 0]} maxBarSize={44}>
                  {weekdays.map((w) => {
                    let fill = '#0284c7';
                    if (w.quantity === maxWeekdayQty && w.quantity > 0) fill = '#0b1f3a';
                    else if (w.quantity === minWeekdayQty && w.quantity > 0) fill = '#94a3b8';
                    return <Cell key={w.dayIndex} fill={fill} />;
                  })}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>

          <div className="mt-3 flex items-center gap-5 text-[11px] text-slate-500">
            <span className="flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-xs bg-[#0b1f3a] inline-block" /> Dia de maior movimento
            </span>
            <span className="flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-xs bg-[#94a3b8] inline-block" /> Dia de menor movimento
            </span>
          </div>
        </div>

        {/* Comparação entre Categorias */}
        <div className="bg-white border border-slate-200 rounded-xl p-6">
          <h3 className="text-base font-bold text-slate-900">Desempenho por Categoria de Produto</h3>
          <p className="text-xs text-slate-500 mt-0.5 mb-4">
            {quality.hasCategory
              ? `Comparativo entre as ${categories.length} categorias identificadas no Cadastro de Produtos`
              : 'Atributo de categoria ausente no Cadastro de Produtos importado'}
          </p>

          {!quality.hasCategory ? (
            <div className="h-64 flex items-center justify-center border border-dashed border-slate-200 rounded-lg p-6 text-center">
              <p className="text-xs text-slate-500 max-w-sm">
                Não foi encontrada nenhuma coluna de Categoria no arquivo Cadastro Produtos. Adicione a coluna para
                habilitar a comparação segmentada por categoria.
              </p>
            </div>
          ) : (
            <div className="h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={categories}
                  layout="vertical"
                  margin={{ top: 4, right: 16, left: 10, bottom: 0 }}
                >
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" horizontal={false} />
                  <XAxis
                    type="number"
                    tick={{ fontSize: 11, fill: '#64748b' }}
                    tickFormatter={(v) =>
                      quality.revenueAvailable ? `R$ ${(Number(v) / 1000).toFixed(0)}k` : formatNumber(v)
                    }
                  />
                  <YAxis
                    type="category"
                    dataKey="category"
                    width={110}
                    tick={{ fontSize: 11, fill: '#334155' }}
                    tickLine={false}
                  />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: '#0b1f3a',
                      border: 'none',
                      borderRadius: '8px',
                      color: '#f8fafc',
                      fontSize: '12px',
                    }}
                    formatter={(value: unknown) =>
                      quality.revenueAvailable
                        ? [formatBRL(Number(value)), 'Faturamento']
                        : [`${formatNumber(Number(value))} un.`, 'Quantidade']
                    }
                  />
                  <Bar
                    dataKey={quality.revenueAvailable ? 'revenue' : 'quantity'}
                    fill="#0284c7"
                    radius={[0, 4, 4, 0]}
                    maxBarSize={26}
                  />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>
      </div>

      {/* Top 10 & Bottom 10 Products Bar Charts */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-white border border-slate-200 rounded-xl p-6">
          <h3 className="text-base font-bold text-slate-900">Produtos Mais Vendidos (Top 10)</h3>
          <p className="text-xs text-slate-500 mt-0.5 mb-4">Ranking por quantidade total vendida</p>
          <div className="h-72 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={top10Chart} layout="vertical" margin={{ top: 0, right: 16, left: 4, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" horizontal={false} />
                <XAxis type="number" tick={{ fontSize: 11, fill: '#64748b' }} />
                <YAxis type="category" dataKey="name" width={145} tick={{ fontSize: 11, fill: '#334155' }} />
                <Tooltip
                  contentStyle={{
                    backgroundColor: '#0b1f3a',
                    border: 'none',
                    borderRadius: '8px',
                    color: '#f8fafc',
                    fontSize: '12px',
                  }}
                  formatter={(v: unknown) => [`${formatNumber(Number(v))} un.`, 'Quantidade']}
                  labelFormatter={(_, p) => p?.[0]?.payload?.fullName ?? ''}
                />
                <Bar dataKey="quantity" fill="#0b1f3a" radius={[0, 4, 4, 0]} maxBarSize={20} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-6">
          <h3 className="text-base font-bold text-slate-900">Produtos Menos Vendidos (10 Menores)</h3>
          <p className="text-xs text-slate-500 mt-0.5 mb-4">Itens comercializados com menor volume no período</p>
          <div className="h-72 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={bottom10Chart} layout="vertical" margin={{ top: 0, right: 16, left: 4, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" horizontal={false} />
                <XAxis type="number" tick={{ fontSize: 11, fill: '#64748b' }} />
                <YAxis type="category" dataKey="name" width={145} tick={{ fontSize: 11, fill: '#334155' }} />
                <Tooltip
                  contentStyle={{
                    backgroundColor: '#0b1f3a',
                    border: 'none',
                    borderRadius: '8px',
                    color: '#f8fafc',
                    fontSize: '12px',
                  }}
                  formatter={(v: unknown) => [`${formatNumber(Number(v))} un.`, 'Quantidade']}
                  labelFormatter={(_, p) => p?.[0]?.payload?.fullName ?? ''}
                />
                <Bar dataKey="quantity" fill="#64748b" radius={[0, 4, 4, 0]} maxBarSize={20} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Searchable & Sortable Full Product Analytics Table */}
      <div className="bg-white border border-slate-200 rounded-xl p-6">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 mb-4">
          <div>
            <h3 className="text-base font-bold text-slate-900">Detalhamento Completo por Produto</h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Pesquisa e ordenação por volume, faturamento, média mensal e variação de tendência.
            </p>
          </div>
          <div className="relative w-full sm:w-72">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Buscar código, produto ou categoria..."
              className="w-full pl-9 pr-3 py-2 text-xs border border-slate-300 rounded-lg bg-white text-slate-800 focus:outline-none focus:border-sky-600"
            />
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead>
              <tr className="border-b border-slate-200 text-slate-500">
                <th className="py-2.5 text-left font-semibold">
                  <button
                    type="button"
                    onClick={() => toggleSort('productName')}
                    className="inline-flex items-center gap-1 hover:text-slate-900 cursor-pointer"
                  >
                    Produto <ArrowUpDown className="w-3 h-3" />
                  </button>
                </th>
                <th className="py-2.5 text-left font-semibold">Categoria</th>
                <th className="py-2.5 text-right font-semibold">
                  <button
                    type="button"
                    onClick={() => toggleSort('totalQuantity')}
                    className="inline-flex items-center gap-1 hover:text-slate-900 cursor-pointer"
                  >
                    Qtd. Vendida <ArrowUpDown className="w-3 h-3" />
                  </button>
                </th>
                <th className="py-2.5 text-right font-semibold">
                  <button
                    type="button"
                    onClick={() => toggleSort('totalRevenue')}
                    className="inline-flex items-center gap-1 hover:text-slate-900 cursor-pointer"
                  >
                    Faturamento <ArrowUpDown className="w-3 h-3" />
                  </button>
                </th>
                <th className="py-2.5 text-right font-semibold">
                  <button
                    type="button"
                    onClick={() => toggleSort('monthlyAvgQuantity')}
                    className="inline-flex items-center gap-1 hover:text-slate-900 cursor-pointer"
                  >
                    Média/Mês <ArrowUpDown className="w-3 h-3" />
                  </button>
                </th>
                <th className="py-2.5 text-right font-semibold">
                  <button
                    type="button"
                    onClick={() => toggleSort('growthRatePct')}
                    className="inline-flex items-center gap-1 hover:text-slate-900 cursor-pointer"
                  >
                    Tendência <ArrowUpDown className="w-3 h-3" />
                  </button>
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredTableProducts.map((p) => (
                <tr key={p.productId} className="hover:bg-slate-50">
                  <td className="py-2.5 pr-3">
                    <span className="font-medium text-slate-900">{p.productName}</span>
                    <span className="block text-[11px] font-mono text-slate-500">{p.productId}</span>
                  </td>
                  <td className="py-2.5 text-slate-600">{p.category}</td>
                  <td className="py-2.5 text-right font-mono tabular-nums font-semibold text-slate-900">
                    {formatNumber(p.totalQuantity)}
                  </td>
                  <td className="py-2.5 text-right font-mono tabular-nums text-slate-700">
                    {formatBRL(p.totalRevenue)}
                  </td>
                  <td className="py-2.5 text-right font-mono tabular-nums text-slate-700">
                    {formatNumber(p.monthlyAvgQuantity, 1)}
                  </td>
                  <td className="py-2.5 text-right font-mono tabular-nums">
                    {p.growthRatePct === null ? (
                      <span className="text-slate-400">Insuficiente</span>
                    ) : (
                      <span
                        className={
                          p.growthRatePct >= 12
                            ? 'text-emerald-700 font-semibold'
                            : p.growthRatePct <= -12
                              ? 'text-red-700 font-semibold'
                              : 'text-slate-600'
                        }
                      >
                        {formatPercent(p.growthRatePct, true)}
                      </span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
