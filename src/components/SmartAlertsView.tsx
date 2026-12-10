import React, { useMemo, useState } from 'react';
import {
  AlertOctagon,
  AlertTriangle,
  ArrowDownRight,
  ArrowUpRight,
  Info,
  PackageCheck,
  RefreshCw,
} from 'lucide-react';
import type { AlertType, SmartAlert } from '../types/bi';
import { formatNumber } from '../utils/formatters';

interface SmartAlertsViewProps {
  alerts: SmartAlert[];
}

const ALERT_TYPE_LABELS: { id: 'ALL' | AlertType; label: string }[] = [
  { id: 'ALL', label: 'Todos' },
  { id: 'risco_ruptura', label: 'Possível Ruptura' },
  { id: 'necessidade_reposicao', label: 'Necessidade de Reposição' },
  { id: 'demanda_crescente', label: 'Demanda Crescente' },
  { id: 'queda_vendas', label: 'Queda nas Vendas' },
  { id: 'baixo_giro', label: 'Baixo Giro' },
];

export const SmartAlertsView: React.FC<SmartAlertsViewProps> = ({ alerts }) => {
  const [typeFilter, setTypeFilter] = useState<'ALL' | AlertType>('ALL');
  const [severityFilter, setSeverityFilter] = useState<'ALL' | 'alta' | 'media' | 'informativa'>('ALL');

  const countsByType = useMemo(() => {
    const map: Record<string, number> = { ALL: alerts.length };
    for (const a of alerts) {
      map[a.type] = (map[a.type] ?? 0) + 1;
    }
    return map;
  }, [alerts]);

  const filtered = useMemo(() => {
    return alerts.filter((a) => {
      if (typeFilter !== 'ALL' && a.type !== typeFilter) return false;
      if (severityFilter !== 'ALL' && a.severity !== severityFilter) return false;
      return true;
    });
  }, [alerts, typeFilter, severityFilter]);

  const getIcon = (type: AlertType) => {
    switch (type) {
      case 'demanda_crescente':
        return <ArrowUpRight className="w-4 h-4 text-emerald-700" />;
      case 'queda_vendas':
        return <ArrowDownRight className="w-4 h-4 text-red-700" />;
      case 'risco_ruptura':
        return <AlertOctagon className="w-4 h-4 text-red-700" />;
      case 'necessidade_reposicao':
        return <RefreshCw className="w-4 h-4 text-sky-700" />;
      case 'baixo_giro':
        return <Info className="w-4 h-4 text-amber-700" />;
    }
  };

  return (
    <div className="space-y-6">
      {/* Header & Filter Bar */}
      <div className="bg-white border border-slate-200 rounded-xl p-6">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
          <div>
            <h2 className="text-base font-bold text-slate-900">
              Central de Alertas Inteligentes
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Monitoramento automático de aceleração de demanda, riscos de ruptura, retração de vendas e necessidade de compra.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <label className="text-xs text-slate-500">Prioridade:</label>
            <select
              value={severityFilter}
              onChange={(e) => setSeverityFilter(e.target.value as typeof severityFilter)}
              className="text-xs border border-slate-300 rounded-lg px-2.5 py-1.5 bg-white text-slate-800"
            >
              <option value="ALL">Todas ({formatNumber(alerts.length)})</option>
              <option value="alta">Alta Criticidade</option>
              <option value="media">Atenção Média</option>
              <option value="informativa">Informativo</option>
            </select>
          </div>
        </div>

        {/* Segmented Type Filter Buttons */}
        <div className="mt-5 flex flex-wrap items-center gap-1 p-1 bg-slate-100 rounded-lg w-fit">
          {ALERT_TYPE_LABELS.map((tab) => {
            const active = typeFilter === tab.id;
            const count = countsByType[tab.id] ?? 0;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setTypeFilter(tab.id)}
                className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                  active ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {tab.label} ({formatNumber(count)})
              </button>
            );
          })}
        </div>
      </div>

      {/* Alert List */}
      {filtered.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-xl p-10 text-center">
          <PackageCheck className="w-8 h-8 text-emerald-700 mx-auto" />
          <h3 className="mt-3 text-sm font-bold text-slate-900">Nenhum alerta para os filtros selecionados</h3>
          <p className="mt-1 text-xs text-slate-500">
            Ajuste o filtro de tipo ou prioridade para visualizar outros eventos operacionais.
          </p>
        </div>
      ) : (
        <div className="bg-white border border-slate-200 rounded-xl divide-y divide-slate-100">
          {filtered.map((alert) => {
            const severityText =
              alert.severity === 'alta'
                ? 'text-red-700'
                : alert.severity === 'media'
                  ? 'text-amber-700'
                  : 'text-slate-600';
            const severityLabel =
              alert.severity === 'alta'
                ? 'Prioridade Alta'
                : alert.severity === 'media'
                  ? 'Prioridade Média'
                  : 'Informativo';

            return (
              <div key={alert.id} className="p-5 flex flex-col lg:flex-row lg:items-start lg:justify-between gap-4">
                <div className="space-y-1.5 max-w-3xl">
                  <div className="flex flex-wrap items-center gap-2 text-xs">
                    {getIcon(alert.type)}
                    <span className="font-bold text-slate-900">{alert.typeLabel}</span>
                    <span aria-hidden="true" className="text-slate-300">·</span>
                    <span className={`font-semibold ${severityText}`}>{severityLabel}</span>
                    <span aria-hidden="true" className="text-slate-300">·</span>
                    <span className="font-mono text-slate-500">{alert.productId}</span>
                    <span aria-hidden="true" className="text-slate-300">·</span>
                    <span className="text-slate-500">{alert.category}</span>
                  </div>
                  <h4 className="text-sm font-bold text-slate-900">{alert.productName}</h4>
                  <p className="text-xs text-slate-600 leading-relaxed">{alert.description}</p>
                  <p className="text-xs text-sky-800 font-medium pt-0.5">
                    Ação recomendada: {alert.recommendation}
                  </p>
                </div>

                <div className="lg:text-right shrink-0">
                  <p className="text-[11px] text-slate-500">Indicador Apurado</p>
                  <p className="mt-0.5 text-sm font-bold font-mono tabular-nums text-slate-900">
                    {alert.metricSummary}
                  </p>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {alerts.some((a) => a.severity === 'alta') && (
        <div className="bg-slate-50 border border-slate-200 rounded-xl p-4 flex items-center gap-3 text-xs text-slate-600">
          <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
          <span>
            Todos os alertas acima são derivados exclusivamente das séries temporais e atributos cadastrais carregados na sessão atual.
          </span>
        </div>
      )}
    </div>
  );
};
