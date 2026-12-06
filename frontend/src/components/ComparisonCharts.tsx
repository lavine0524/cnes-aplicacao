import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import type { ReactNode } from 'react';
import { Icon } from './Icon';

interface ComparisonChartDatum {
  label: string;
  estabelecimentos: number;
  leitosCirurgicos: number;
  leitosClinicos: number;
  leitosComplementares: number;
  consultoriosBasica: number;
  consultoriosEspecializada: number;
  consultoriosIndiferenciada: number;
  consultoriosNaoMedicos: number;
  consultoriosOdontologia: number;
}

const colors = ['#278c70', '#4f8cb4', '#d49b42', '#8064a2', '#d36d58'];
const formatValue = (value: unknown) => new Intl.NumberFormat('pt-BR').format(Number(Array.isArray(value) ? value[0] : value ?? 0));
const tooltipFormatter = (value: unknown, name: unknown): [string, string] => [formatValue(value), String(name)];

function ChartPanel({ icon, title, description, children }: { icon: 'building' | 'pulse'; title: string; description: string; children: ReactNode }) {
  return <article className="content-panel comparison-chart-panel">
    <div className="panel-heading"><div className="panel-heading__title-group"><div className={`panel-heading__icon${icon === 'pulse' ? ' panel-heading__icon--blue' : ''}`}><Icon name={icon} size={18} /></div><div><h2>{title}</h2><p>{description}</p></div></div></div>
    {children}
  </article>;
}

export function ComparisonCharts({ data }: { data: ComparisonChartDatum[] }) {
  const chartWidth = Math.max(540, data.length * 92);
  return <div className="comparison-chart-grid">
    <ChartPanel icon="building" title="Estabelecimentos" description="Quantidade em cada competência">
      <div className="comparison-chart-scroll"><div className="comparison-chart-canvas" style={{ minWidth: chartWidth }}><ResponsiveContainer width="100%" height={260}><BarChart data={data} margin={{ top: 8, right: 12, bottom: 2, left: 0 }}><CartesianGrid stroke="#edf2ef" strokeDasharray="3 3" vertical={false} /><XAxis dataKey="label" tick={{ fill: '#71847c', fontSize: 12 }} axisLine={false} tickLine={false} /><YAxis allowDecimals={false} width={48} tick={{ fill: '#8b9a95', fontSize: 12 }} axisLine={false} tickLine={false} /><Tooltip formatter={tooltipFormatter} contentStyle={{ fontSize: 12 }} labelStyle={{ fontSize: 12 }} itemStyle={{ fontSize: 12 }} /><Bar dataKey="estabelecimentos" name="Estabelecimentos" fill={colors[0]} radius={[5, 5, 0, 0]} maxBarSize={42} /></BarChart></ResponsiveContainer></div></div>
    </ChartPanel>
    <ChartPanel icon="pulse" title="Leitos" description="Quantidades por categoria em cada competência">
      <div className="comparison-chart-scroll"><div className="comparison-chart-canvas" style={{ minWidth: chartWidth }}><ResponsiveContainer width="100%" height={290}><BarChart data={data} margin={{ top: 8, right: 12, bottom: 2, left: 0 }}><CartesianGrid stroke="#edf2ef" strokeDasharray="3 3" vertical={false} /><XAxis dataKey="label" tick={{ fill: '#71847c', fontSize: 12 }} axisLine={false} tickLine={false} /><YAxis allowDecimals={false} width={48} tick={{ fill: '#8b9a95', fontSize: 12 }} axisLine={false} tickLine={false} /><Tooltip formatter={tooltipFormatter} contentStyle={{ fontSize: 12 }} labelStyle={{ fontSize: 12 }} itemStyle={{ fontSize: 12 }} /><Legend wrapperStyle={{ fontSize: 12 }} /><Bar dataKey="leitosCirurgicos" name="Cirúrgicos" fill={colors[0]} radius={[4, 4, 0, 0]} /><Bar dataKey="leitosClinicos" name="Clínicos" fill={colors[1]} radius={[4, 4, 0, 0]} /><Bar dataKey="leitosComplementares" name="Complementares" fill={colors[2]} radius={[4, 4, 0, 0]} /></BarChart></ResponsiveContainer></div></div>
    </ChartPanel>
    <article className="content-panel comparison-chart-panel comparison-chart-panel--wide">
      <div className="panel-heading"><div className="panel-heading__title-group"><div className="panel-heading__icon panel-heading__icon--blue"><Icon name="layers" size={18} /></div><div><h2>Consultórios</h2><p>Quantidades por categoria em cada competência</p></div></div></div>
      <div className="comparison-chart-scroll"><div className="comparison-chart-canvas" style={{ minWidth: chartWidth }}><ResponsiveContainer width="100%" height={305}><BarChart data={data} margin={{ top: 8, right: 12, bottom: 2, left: 0 }}><CartesianGrid stroke="#edf2ef" strokeDasharray="3 3" vertical={false} /><XAxis dataKey="label" tick={{ fill: '#71847c', fontSize: 12 }} axisLine={false} tickLine={false} /><YAxis allowDecimals={false} width={48} tick={{ fill: '#8b9a95', fontSize: 12 }} axisLine={false} tickLine={false} /><Tooltip formatter={tooltipFormatter} contentStyle={{ fontSize: 12 }} labelStyle={{ fontSize: 12 }} itemStyle={{ fontSize: 12 }} /><Legend wrapperStyle={{ fontSize: 12 }} /><Bar dataKey="consultoriosBasica" name="Clínica básica" fill={colors[0]} /><Bar dataKey="consultoriosEspecializada" name="Clínica especializada" fill={colors[1]} /><Bar dataKey="consultoriosIndiferenciada" name="Clínica indiferenciada" fill={colors[2]} /><Bar dataKey="consultoriosNaoMedicos" name="Não médicos" fill={colors[3]} /><Bar dataKey="consultoriosOdontologia" name="Odontologia" fill={colors[4]} /></BarChart></ResponsiveContainer></div></div>
    </article>
  </div>;
}
