import { Check, Clock, Copy, Globe, Moon, X } from 'lucide-react-native';
import { useState } from 'react';
import {
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { Switch } from 'react-native-paper';
import {
  ESTIMATED_WAIT_PRESETS,
  formatScheduleSummary,
  formatTime24To12,
  STORE_TIMEZONE_OPTIONS,
  STRICT_TIME_SLOTS,
  WEEKDAY_ORDER,
  type OnlineMenuSchedule,
  type WeekdayKey,
} from '@/domain/online-menu/onlineMenu';
import { ModalSafeBackdrop } from '@/ui/ModalSafeArea';
import { useAppTheme } from '@/ui/useAppTheme';

interface StoreScheduleEditorProps {
  value: OnlineMenuSchedule;
  onChange: (next: OnlineMenuSchedule) => void;
  showWebOrderControls?: boolean;
}

type TimePickerTarget = {
  dayKey: WeekdayKey | 'ALL_OPEN';
  field: 'from' | 'to';
  title: string;
  current: string;
};

function isOvernightRange(from: string, to: string): boolean {
  return to <= from;
}

export function StoreScheduleEditor({
  value,
  onChange,
  showWebOrderControls = true,
}: StoreScheduleEditorProps) {
  const { colors } = useAppTheme();
  const [pickerTarget, setPickerTarget] = useState<TimePickerTarget | null>(null);
  const [bulkFrom, setBulkFrom] = useState(() => {
    const firstOpen = WEEKDAY_ORDER.find((d) => value.days[d.key]?.open);
    return firstOpen ? value.days[firstOpen.key].from : '12:00';
  });
  const [bulkTo, setBulkTo] = useState(() => {
    const firstOpen = WEEKDAY_ORDER.find((d) => value.days[d.key]?.open);
    return firstOpen ? value.days[firstOpen.key].to : '23:00';
  });

  const summary = formatScheduleSummary(value);

  const toggleDay = (dayKey: WeekdayKey) => {
    const curr = value.days[dayKey];
    onChange({
      ...value,
      enabled: true,
      days: {
        ...value.days,
        [dayKey]: { ...curr, open: !curr.open },
      },
    });
  };

  const applyTimePick = (slotValue: string) => {
    if (!pickerTarget) return;
    if (pickerTarget.dayKey === 'ALL_OPEN') {
      const nextFrom = pickerTarget.field === 'from' ? slotValue : bulkFrom;
      const nextTo = pickerTarget.field === 'to' ? slotValue : bulkTo;
      setBulkFrom(nextFrom);
      setBulkTo(nextTo);
      const nextDays = { ...value.days };
      for (const { key } of WEEKDAY_ORDER) {
        if (nextDays[key].open) {
          nextDays[key] = { ...nextDays[key], from: nextFrom, to: nextTo };
        }
      }
      onChange({ ...value, enabled: true, days: nextDays });
    } else {
      const curr = value.days[pickerTarget.dayKey];
      onChange({
        ...value,
        enabled: true,
        days: {
          ...value.days,
          [pickerTarget.dayKey]: {
            ...curr,
            [pickerTarget.field]: slotValue,
          },
        },
      });
    }
    setPickerTarget(null);
  };

  const applyBulkToOpenDays = () => {
    const nextDays = { ...value.days };
    for (const { key } of WEEKDAY_ORDER) {
      if (nextDays[key].open) {
        nextDays[key] = { ...nextDays[key], from: bulkFrom, to: bulkTo };
      }
    }
    onChange({ ...value, enabled: true, days: nextDays });
  };

  return (
    <View style={styles.root}>
      {/* Enable structured schedule toggle */}
      <View
        style={[
          styles.card,
          { backgroundColor: colors.surfaceSubtle, borderColor: colors.border },
        ]}>
        <View style={styles.toggleRow}>
          <View style={styles.toggleTextCol}>
            <Text style={[styles.toggleTitle, { color: colors.ink }]}>
              Horario estricto en vivo (Abierto / Cerrado)
            </Text>
            <Text style={[styles.toggleSub, { color: colors.inkSecondary }]}>
              Evalúa automáticamente si tu negocio está abierto y bloquea pedidos
              inmediatos fuera de horario.
            </Text>
          </View>
          <Switch
            value={value.enabled}
            onValueChange={(enabled) => onChange({ ...value, enabled })}
            color={colors.primary}
          />
        </View>

        {showWebOrderControls && value.enabled ? (
          <>
            <View style={[styles.divider, { backgroundColor: colors.border }]} />
            <View style={styles.toggleRow}>
              <View style={styles.toggleTextCol}>
                <Text style={[styles.toggleTitle, { color: colors.ink }]}>
                  Aceptando pedidos web ahora
                </Text>
                <Text style={[styles.toggleSub, { color: colors.inkSecondary }]}>
                  Apágalo si cerraste antes o te saturaste en cocina (pausa manual).
                </Text>
              </View>
              <Switch
                value={value.isOpen}
                onValueChange={(isOpen) => onChange({ ...value, isOpen })}
                color="#16A34A"
              />
            </View>

            <View style={[styles.divider, { backgroundColor: colors.border }]} />
            <View style={styles.toggleRow}>
              <View style={styles.toggleTextCol}>
                <Text style={[styles.toggleTitle, { color: colors.ink }]}>
                  Permitir agendar pedidos (cada 30 min)
                </Text>
                <Text style={[styles.toggleSub, { color: colors.inkSecondary }]}>
                  El cliente puede elegir «Lo antes posible» o programar hora dentro
                  del horario de hoy.
                </Text>
              </View>
              <Switch
                value={value.allowScheduledOrders}
                onValueChange={(allowScheduledOrders) =>
                  onChange({ ...value, allowScheduledOrders })
                }
                color={colors.primary}
              />
            </View>
          </>
        ) : null}
      </View>

      {value.enabled ? (
        <>
          {/* Summary preview */}
          <View
            style={[
              styles.summaryPill,
              {
                backgroundColor: colors.primarySoft,
                borderColor: colors.primaryBorder,
              },
            ]}>
            <Clock size={14} color={colors.primary} />
            <Text style={[styles.summaryText, { color: colors.primary }]}>
              {summary}
            </Text>
          </View>

          {/* Estimated wait time */}
          {showWebOrderControls ? (
            <View style={styles.section}>
              <Text style={[styles.sectionLabel, { color: colors.ink }]}>
                Tiempo estimado de entrega / preparación
              </Text>
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={styles.chipsRow}>
                {ESTIMATED_WAIT_PRESETS.map((preset) => {
                  const active = value.estimatedWaitMinutes === preset;
                  return (
                    <Pressable
                      key={preset}
                      onPress={() =>
                        onChange({ ...value, estimatedWaitMinutes: preset })
                      }
                      style={[
                        styles.chip,
                        {
                          borderColor: active
                            ? colors.primary
                            : colors.borderStrong,
                          backgroundColor: active
                            ? colors.primary
                            : colors.surfaceSubtle,
                        },
                      ]}>
                      <Text
                        style={[
                          styles.chipText,
                          { color: active ? '#FFFFFF' : colors.ink },
                        ]}>
                        {preset}
                      </Text>
                    </Pressable>
                  );
                })}
              </ScrollView>
            </View>
          ) : null}

          {/* Timezone selector */}
          <View style={styles.section}>
            <View style={styles.labelWithIcon}>
              <Globe size={14} color={colors.primary} />
              <Text style={[styles.sectionLabel, { color: colors.ink }]}>
                Zona horaria del negocio
              </Text>
            </View>
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.chipsRow}>
              {STORE_TIMEZONE_OPTIONS.map((tz) => {
                const active = value.timezone === tz.id;
                return (
                  <Pressable
                    key={tz.id}
                    onPress={() => onChange({ ...value, timezone: tz.id })}
                    style={[
                      styles.chip,
                      {
                        borderColor: active
                          ? colors.primary
                          : colors.borderStrong,
                        backgroundColor: active
                          ? colors.primary
                          : colors.surfaceSubtle,
                      },
                    ]}>
                    <Text
                      style={[
                        styles.chipText,
                        { color: active ? '#FFFFFF' : colors.ink },
                      ]}>
                      {tz.label}
                    </Text>
                  </Pressable>
                );
              })}
            </ScrollView>
          </View>

          {/* Quick day pills */}
          <View style={styles.section}>
            <Text style={[styles.sectionLabel, { color: colors.ink }]}>
              Días abiertos (toca para abrir o descansar)
            </Text>
            <View style={styles.daysPillRow}>
              {WEEKDAY_ORDER.map((day) => {
                const isOpenDay = value.days[day.key]?.open;
                return (
                  <Pressable
                    key={day.key}
                    onPress={() => toggleDay(day.key)}
                    style={[
                      styles.dayPill,
                      {
                        borderColor: isOpenDay
                          ? colors.primary
                          : colors.borderStrong,
                        backgroundColor: isOpenDay
                          ? colors.primary
                          : colors.surfaceSubtle,
                      },
                    ]}>
                    <Text
                      style={[
                        styles.dayPillText,
                        { color: isOpenDay ? '#FFFFFF' : colors.inkMuted },
                      ]}>
                      {day.shortLabel}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          </View>

          {/* Quick bulk apply */}
          <View
            style={[
              styles.bulkCard,
              { backgroundColor: colors.surfaceSubtle, borderColor: colors.border },
            ]}>
            <Text style={[styles.bulkLabel, { color: colors.inkSecondary }]}>
              Horario rápido para todos los días abiertos:
            </Text>
            <View style={styles.bulkControls}>
              <Pressable
                onPress={() =>
                  setPickerTarget({
                    dayKey: 'ALL_OPEN',
                    field: 'from',
                    title: 'Hora de apertura (todos los días abiertos)',
                    current: bulkFrom,
                  })
                }
                style={[
                  styles.timeBtn,
                  { backgroundColor: colors.surface, borderColor: colors.borderStrong },
                ]}>
                <Text style={[styles.timeBtnHint, { color: colors.inkMuted }]}>
                  Abre
                </Text>
                <Text style={[styles.timeBtnVal, { color: colors.ink }]}>
                  {formatTime24To12(bulkFrom)}
                </Text>
              </Pressable>

              <Pressable
                onPress={() =>
                  setPickerTarget({
                    dayKey: 'ALL_OPEN',
                    field: 'to',
                    title: 'Hora de cierre (todos los días abiertos)',
                    current: bulkTo,
                  })
                }
                style={[
                  styles.timeBtn,
                  { backgroundColor: colors.surface, borderColor: colors.borderStrong },
                ]}>
                <Text style={[styles.timeBtnHint, { color: colors.inkMuted }]}>
                  Cierra
                </Text>
                <Text style={[styles.timeBtnVal, { color: colors.ink }]}>
                  {formatTime24To12(bulkTo)}
                </Text>
              </Pressable>

              <Pressable
                onPress={applyBulkToOpenDays}
                style={[
                  styles.bulkApplyBtn,
                  { backgroundColor: colors.primarySoft, borderColor: colors.primaryBorder },
                ]}>
                <Copy size={13} color={colors.primary} />
                <Text style={[styles.bulkApplyText, { color: colors.primary }]}>
                  Aplicar
                </Text>
              </Pressable>
            </View>
          </View>

          {/* Per-day strict selectors */}
          <View
            style={[
              styles.daysListCard,
              { backgroundColor: colors.surface, borderColor: colors.border },
            ]}>
            {WEEKDAY_ORDER.map((day, idx) => {
              const entry = value.days[day.key];
              const overnight = entry.open && isOvernightRange(entry.from, entry.to);
              return (
                <View key={day.key}>
                  {idx > 0 ? (
                    <View style={[styles.divider, { backgroundColor: colors.border }]} />
                  ) : null}
                  <View style={styles.dayRow}>
                    <Pressable
                      onPress={() => toggleDay(day.key)}
                      style={styles.dayNameCol}>
                      <Text
                        style={[
                          styles.dayName,
                          { color: entry.open ? colors.ink : colors.inkMuted },
                        ]}>
                        {day.label}
                      </Text>
                      {overnight ? (
                        <View style={styles.overnightRow}>
                          <Moon size={10} color={colors.primary} />
                          <Text
                            style={[styles.overnightText, { color: colors.primary }]}>
                            Madrugada
                          </Text>
                        </View>
                      ) : !entry.open ? (
                        <Text style={[styles.closedTag, { color: colors.danger }]}>
                          Descanso
                        </Text>
                      ) : null}
                    </Pressable>

                    {entry.open ? (
                      <View style={styles.dayTimesRow}>
                        <Pressable
                          onPress={() =>
                            setPickerTarget({
                              dayKey: day.key,
                              field: 'from',
                              title: `${day.label} · Hora de apertura`,
                              current: entry.from,
                            })
                          }
                          style={[
                            styles.dayTimeChip,
                            {
                              backgroundColor: colors.surfaceSubtle,
                              borderColor: colors.borderStrong,
                            },
                          ]}>
                          <Text style={[styles.dayTimeText, { color: colors.ink }]}>
                            {formatTime24To12(entry.from)}
                          </Text>
                        </Pressable>

                        <Text style={{ color: colors.inkMuted, fontWeight: '700' }}>
                          –
                        </Text>

                        <Pressable
                          onPress={() =>
                            setPickerTarget({
                              dayKey: day.key,
                              field: 'to',
                              title: `${day.label} · Hora de cierre`,
                              current: entry.to,
                            })
                          }
                          style={[
                            styles.dayTimeChip,
                            {
                              backgroundColor: colors.surfaceSubtle,
                              borderColor: colors.borderStrong,
                            },
                          ]}>
                          <Text style={[styles.dayTimeText, { color: colors.ink }]}>
                            {formatTime24To12(entry.to)}
                          </Text>
                        </Pressable>
                      </View>
                    ) : (
                      <Pressable
                        onPress={() => toggleDay(day.key)}
                        style={[
                          styles.reopenBtn,
                          {
                            backgroundColor: colors.surfaceSubtle,
                            borderColor: colors.border,
                          },
                        ]}>
                        <Text
                          style={[styles.reopenBtnText, { color: colors.inkSecondary }]}>
                          Abrir día
                        </Text>
                      </Pressable>
                    )}
                  </View>
                </View>
              );
            })}
          </View>
        </>
      ) : null}

      {/* Strict 30-min Time Slot Picker Modal */}
      {pickerTarget ? (
        <Modal
          visible
          transparent
          animationType="fade"
          onRequestClose={() => setPickerTarget(null)}>
          <ModalSafeBackdrop isFullScreen={false} style={styles.pickerBackdrop}>
            <View
              style={[
                styles.pickerSheet,
                { backgroundColor: colors.surface, borderColor: colors.border },
              ]}>
              <View
                style={[styles.pickerHeader, { borderBottomColor: colors.border }]}>
                <Text
                  style={[styles.pickerTitle, { color: colors.ink }]}
                  numberOfLines={1}>
                  {pickerTarget.title}
                </Text>
                <Pressable
                  onPress={() => setPickerTarget(null)}
                  style={[
                    styles.pickerCloseBtn,
                    { backgroundColor: colors.surfaceSubtle },
                  ]}>
                  <X size={16} color={colors.ink} />
                </Pressable>
              </View>
              <ScrollView contentContainerStyle={styles.pickerGrid}>
                {STRICT_TIME_SLOTS.map((slot) => {
                  const selected = slot.value === pickerTarget.current;
                  return (
                    <Pressable
                      key={slot.value}
                      onPress={() => applyTimePick(slot.value)}
                      style={[
                        styles.slotBtn,
                        {
                          borderColor: selected
                            ? colors.primary
                            : colors.border,
                          backgroundColor: selected
                            ? colors.primary
                            : colors.surfaceSubtle,
                        },
                      ]}>
                      {selected ? <Check size={12} color="#FFFFFF" /> : null}
                      <Text
                        style={[
                          styles.slotBtnText,
                          { color: selected ? '#FFFFFF' : colors.ink },
                        ]}>
                        {slot.label}
                      </Text>
                    </Pressable>
                  );
                })}
              </ScrollView>
            </View>
          </ModalSafeBackdrop>
        </Modal>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    gap: 12,
  },
  card: {
    borderWidth: 1,
    borderRadius: 14,
    padding: 12,
    gap: 10,
  },
  toggleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  toggleTextCol: {
    flex: 1,
    gap: 2,
  },
  toggleTitle: {
    fontSize: 13.5,
    fontWeight: '800',
  },
  toggleSub: {
    fontSize: 11.5,
    lineHeight: 16,
  },
  divider: {
    height: 1,
  },
  summaryPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    paddingHorizontal: 11,
    paddingVertical: 8,
    borderRadius: 11,
    borderWidth: 1,
  },
  summaryText: {
    flex: 1,
    fontSize: 12,
    fontWeight: '800',
  },
  section: {
    gap: 6,
  },
  labelWithIcon: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  sectionLabel: {
    fontSize: 12.5,
    fontWeight: '800',
  },
  chipsRow: {
    flexDirection: 'row',
    gap: 7,
    paddingVertical: 2,
  },
  chip: {
    paddingHorizontal: 11,
    paddingVertical: 7,
    borderRadius: 999,
    borderWidth: 1,
  },
  chipText: {
    fontSize: 12,
    fontWeight: '700',
  },
  daysPillRow: {
    flexDirection: 'row',
    gap: 6,
  },
  dayPill: {
    flex: 1,
    paddingVertical: 8,
    borderRadius: 10,
    borderWidth: 1,
    alignItems: 'center',
  },
  dayPillText: {
    fontSize: 12,
    fontWeight: '800',
  },
  bulkCard: {
    borderWidth: 1,
    borderRadius: 12,
    padding: 10,
    gap: 8,
  },
  bulkLabel: {
    fontSize: 11.5,
    fontWeight: '700',
  },
  bulkControls: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  timeBtn: {
    flex: 1,
    borderWidth: 1,
    borderRadius: 10,
    paddingHorizontal: 10,
    paddingVertical: 7,
  },
  timeBtnHint: {
    fontSize: 10,
    fontWeight: '700',
  },
  timeBtnVal: {
    fontSize: 12.5,
    fontWeight: '800',
  },
  bulkApplyBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 11,
    paddingVertical: 11,
    borderRadius: 10,
    borderWidth: 1,
  },
  bulkApplyText: {
    fontSize: 12,
    fontWeight: '800',
  },
  daysListCard: {
    borderWidth: 1,
    borderRadius: 14,
    paddingHorizontal: 12,
  },
  dayRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 9,
    gap: 8,
  },
  dayNameCol: {
    minWidth: 82,
    gap: 1,
  },
  dayName: {
    fontSize: 13,
    fontWeight: '800',
  },
  overnightRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
  },
  overnightText: {
    fontSize: 10,
    fontWeight: '700',
  },
  closedTag: {
    fontSize: 10.5,
    fontWeight: '700',
  },
  dayTimesRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  dayTimeChip: {
    borderWidth: 1,
    borderRadius: 9,
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  dayTimeText: {
    fontSize: 12,
    fontWeight: '800',
  },
  reopenBtn: {
    borderWidth: 1,
    borderRadius: 9,
    paddingHorizontal: 11,
    paddingVertical: 6,
  },
  reopenBtnText: {
    fontSize: 12,
    fontWeight: '700',
  },
  pickerBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 30, 0.5)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 18,
  },
  pickerSheet: {
    width: '100%',
    maxWidth: 420,
    maxHeight: '72%',
    borderRadius: 16,
    borderWidth: 1,
    overflow: 'hidden',
  },
  pickerHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    paddingHorizontal: 14,
    paddingVertical: 11,
    borderBottomWidth: 1,
  },
  pickerTitle: {
    flex: 1,
    fontSize: 14,
    fontWeight: '800',
  },
  pickerCloseBtn: {
    width: 30,
    height: 30,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pickerGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    padding: 12,
  },
  slotBtn: {
    width: '30.5%',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
    paddingVertical: 9,
    borderRadius: 10,
    borderWidth: 1,
  },
  slotBtnText: {
    fontSize: 12,
    fontWeight: '800',
  },
});
