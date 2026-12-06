export type IconName = 'dashboard' | 'building' | 'calendar' | 'compare' | 'menu' | 'close' | 'pulse' | 'map' | 'layers';

export interface NavigationItem {
  to: string;
  label: string;
  description: string;
  icon: IconName;
}

export const navigationItems: NavigationItem[] = [
  { to: '/', label: 'Dashboard', description: 'Visão geral', icon: 'dashboard' },
  { to: '/estabelecimentos', label: 'Estabelecimentos', description: 'Consulta CNES', icon: 'building' },
  { to: '/registros-mensais', label: 'Registros Mensais', description: 'Dados por competência', icon: 'calendar' },
  { to: '/comparacao', label: 'Comparação', description: 'Análise entre períodos', icon: 'compare' },
];
