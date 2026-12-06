import type { ReactNode } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { Icon } from './Icon';
import type { DashboardResponse } from '../types/dashboard';

type UfData = DashboardResponse['indicadores']['estabelecimentos_por_uf'];
type TypeData = DashboardResponse['indicadores']['estabelecimentos_por_tipo_unidade'];

const numberFormatter = new Intl.NumberFormat('pt-BR');

interface ChartPanelProps {
  title: string;
  description: string;
  icon: 'map' | 'layers';
  children: ReactNode;
}

function ChartPanel({ title, description, icon, children }: ChartPanelProps) {
  return (
    <article className="content-panel dashboard-chart-panel">
      <div className="panel-heading">
        <div className="panel-heading__title-group">
          <div className={`panel-heading__icon${icon === 'layers' ? ' panel-heading__icon--blue' : ''}`}>
            <Icon name={icon} size={19} />
          </div>
          <div><h2>{title}</h2><p>{description}</p></div>
        </div>
      </div>
      {children}
    </article>
  );
}

function ChartEmptyState() {
  return (
    <div className="dashboard-chart-empty">
      <Icon name="layers" size={20} />
      <span>Não há dados para exibir nesta competência.</span>
    </div>
  );
}

export function DashboardCharts({ byUf, byType }: { byUf: UfData; byType: TypeData }) {
  const ufData = byUf.map((item) => ({ label: item.uf ?? 'Não informado', quantidade: item.quantidade }));
  const typeData = byType.map((item, index) => ({
    key: item.id_tipo_unidade === null ? `sem-tipo-${index}` : String(item.id_tipo_unidade),
    label: item.descricao ?? 'Tipo não informado',
    quantidade: item.quantidade,
  }));
  const chartHeight = (count: number) => Math.max(300, count * 29 + 72);
  const tooltipFormatter = (value: unknown): [string, string] => [
    numberFormatter.format(Number(Array.isArray(value) ? value[0] : value ?? 0)),
    'Estabelecimentos',
  ];
  const typeTickFormatter = (value: string) => value.length > 23 ? `${value.slice(0, 21)}…` : value;

  return (
    <section className="dashboard-chart-grid" aria-label="Distribuição dos estabelecimentos">
      <ChartPanel title="Estabelecimentos por UF" description="Quantidade em cada unidade federativa" icon="map">
        {ufData.length === 0 ? <ChartEmptyState /> : (
          <div className="dashboard-chart-viewport">
            <ResponsiveContainer width="100%" height={chartHeight(ufData.length)}>
              <BarChart data={ufData} layout="vertical" margin={{ top: 10, right: 20, bottom: 8, left: 0 }}>
                <CartesianGrid stroke="#edf2ef" strokeDasharray="3 3" horizontal={false} />
                <XAxis type="number" allowDecimals={false} tick={{ fill: '#8b9a95', fontSize: 12 }} axisLine={false} tickLine={false} />
                <YAxis type="category" dataKey="label" width={52} tick={{ fill: '#667a73', fontSize: 12 }} axisLine={false} tickLine={false} />
                <Tooltip formatter={tooltipFormatter} cursor={{ fill: '#f3f8f5' }} contentStyle={{ fontSize: 12 }} labelStyle={{ fontSize: 12 }} itemStyle={{ fontSize: 12 }} />
                <Bar dataKey="quantidade" name="Estabelecimentos" fill="#278c70" radius={[0, 5, 5, 0]} maxBarSize={18} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        )}
      </ChartPanel>

      <ChartPanel title="Estabelecimentos por tipo" description="Quantidade em cada tipo de unidade" icon="layers">
        {typeData.length === 0 ? <ChartEmptyState /> : (
          <div className="dashboard-chart-viewport">
            <ResponsiveContainer width="100%" height={chartHeight(typeData.length)}>
              <BarChart data={typeData} layout="vertical" margin={{ top: 10, right: 18, bottom: 8, left: 0 }}>
                <CartesianGrid stroke="#edf2ef" strokeDasharray="3 3" horizontal={false} />
                <XAxis type="number" allowDecimals={false} tick={{ fill: '#8b9a95', fontSize: 12 }} axisLine={false} tickLine={false} />
                <YAxis type="category" dataKey="label" width={158} tick={{ fill: '#667a73', fontSize: 12 }} tickFormatter={typeTickFormatter} axisLine={false} tickLine={false} />
                <Tooltip formatter={tooltipFormatter} cursor={{ fill: '#f3f8f5' }} contentStyle={{ fontSize: 12 }} labelStyle={{ fontSize: 12 }} itemStyle={{ fontSize: 12 }} />
                <Bar dataKey="quantidade" name="Estabelecimentos" fill="#4f8cb4" radius={[0, 5, 5, 0]} maxBarSize={18} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        )}
      </ChartPanel>
    </section>
  );
}
