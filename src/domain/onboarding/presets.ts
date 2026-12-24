import type { PosLayoutPrefs } from '@/data/repository';
import type { SeedStation } from '@/data/seed/taqueriaSeed';

export type BusinessPresetId =
  | 'TAQUERIA'
  | 'RESTAURANT'
  | 'QUICK_SERVICE'
  | 'CAFE_BAR';

export interface BusinessPreset {
  id: BusinessPresetId;
  title: string;
  description: string;
  badgeText: string;
  layoutPatch: Partial<PosLayoutPrefs>;
  starterStations: { name: string; color: string }[];
  defaultMenuMode: 'DEMO' | 'BLANK';
}

export const BUSINESS_PRESETS: readonly BusinessPreset[] = [
  {
    id: 'TAQUERIA',
    title: 'Taquería / Mixto',
    description: 'Cobro rápido en mostrador, pedidos para llevar y servicio en mesas.',
    badgeText: 'TPV · Mesero · KDS · Entrega',
    layoutPatch: {
      operationMode: 'RESTAURANT',
      enableWaiterMode: true,
      enableFloorMap: true,
      enableDeliveryBoard: true,
      enableSeatSelection: false,
      enableCourses: false,
    },
    starterStations: [
      { name: 'Plancha', color: '#DC2626' },
      { name: 'Barra', color: '#0284C7' },
    ],
    defaultMenuMode: 'DEMO',
  },
  {
    id: 'RESTAURANT',
    title: 'Restaurante con mesas',
    description: 'Salas con croquis, meseros, comensales por asiento y tiempos/cursos.',
    badgeText: 'Croquis · Mesero · KDS · Cursos',
    layoutPatch: {
      operationMode: 'RESTAURANT',
      enableWaiterMode: true,
      enableFloorMap: true,
      enableDeliveryBoard: false,
      enableSeatSelection: true,
      enableCourses: true,
    },
    starterStations: [
      { name: 'Cocina', color: '#EA580C' },
      { name: 'Plancha', color: '#DC2626' },
      { name: 'Barra', color: '#0284C7' },
    ],
    defaultMenuMode: 'DEMO',
  },
  {
    id: 'QUICK_SERVICE',
    title: 'Comida rápida / Mostrador',
    description: 'Pedidos directos en caja con pantalla de entrega de turnos listos.',
    badgeText: 'TPV simple · KDS · Entrega',
    layoutPatch: {
      operationMode: 'BASIC_POS',
      enableWaiterMode: false,
      enableFloorMap: false,
      enableDeliveryBoard: true,
      enableSeatSelection: false,
      enableCourses: false,
    },
    starterStations: [
      { name: 'Cocina', color: '#EA580C' },
      { name: 'Barra', color: '#0284C7' },
    ],
    defaultMenuMode: 'BLANK',
  },
  {
    id: 'CAFE_BAR',
    title: 'Cafetería / Barra',
    description: 'Preparación ágil en barra, modificadores y cobro sin mesas obligatorias.',
    badgeText: 'TPV rápido · Barra · Entrega',
    layoutPatch: {
      operationMode: 'BASIC_POS',
      enableWaiterMode: false,
      enableFloorMap: false,
      enableDeliveryBoard: true,
      enableSeatSelection: false,
      enableCourses: false,
    },
    starterStations: [
      { name: 'Barra', color: '#0F4C5C' },
      { name: 'Cocina', color: '#D97706' },
    ],
    defaultMenuMode: 'BLANK',
  },
];

export function getBusinessPreset(id?: BusinessPresetId | null): BusinessPreset {
  return (
    BUSINESS_PRESETS.find((preset) => preset.id === id) ?? BUSINESS_PRESETS[0]
  );
}

export function buildStarterStationsForPreset(
  presetId: BusinessPresetId,
  storeId: string
): SeedStation[] {
  const preset = getBusinessPreset(presetId);
  return preset.starterStations.map((st, idx) => ({
    id: `st-onboard-${preset.id.toLowerCase()}-${idx + 1}`,
    storeId,
    name: st.name,
    color: st.color,
    sortOrder: idx + 1,
  }));
}
