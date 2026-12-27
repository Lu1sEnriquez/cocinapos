import { Image } from 'expo-image';
import { resolveProductImageSource } from '@/utils/productImage';
import {
  Check,
  Copy,
  Minus,
  Plus,
  Sparkles,
  UtensilsCrossed,
  X,
} from 'lucide-react-native';
import { useMemo, useState } from 'react';
import {
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  useWindowDimensions,
  View,
} from 'react-native';
import type { TaqueriaCatalogSnapshot } from '@/data/seed/taqueriaSeed';
import type {
  ComboSlotSelection,
  ComboSlotSelectionMode,
} from '@/domain/combos/builder';
import type { OrderItemDraft } from '@/domain/types';
import { resolveVariantConfig } from '@/domain/pricing/calculator';
import type { ModifierControlStyle } from '@/store/usePosStore';
import { ModalSafeBackdrop } from '@/ui/ModalSafeArea';
import { useAppTheme } from '@/ui/useAppTheme';
import { formatCurrencyCents } from '@/utils/format';
import {
  buildInitialModifierSelection,
  computeSelectedModifiersDeltaCents,
  mapSelectionsToGroupInputs,
  ModifierSelectorPanel,
  type SelectedModifiersMap,
} from './ModifierSelectorPanel';

interface PieceState {
  variantId: string;
  selections: SelectedModifiersMap;
}

interface SlotDraftState {
  mode: ComboSlotSelectionMode;
  activePieceIndex: number;
  groupedPiece: PieceState;
  individualPieces: PieceState[];
}

interface ComboBuilderModalProps {
  visible: boolean;
  comboProductId: string | null;
  diningOptionId: string | null;
  catalog: TaqueriaCatalogSnapshot;
  modifierControlStyle?: ModifierControlStyle;
  enableSeatSelection?: boolean;
  defaultSeatNumber?: number;
  initialItem?: OrderItemDraft | null;
  initialChildren?: readonly OrderItemDraft[];
  onChangeActiveSeat?: (seatNumber: number) => void;
  onClose: () => void;
  onConfirm: (params: {
    comboProductId: string;
    comboVariantId: string;
    slotSelections: ComboSlotSelection[];
    quantity: number;
    notes: string | null;
    seatNumber?: number;
  }) => Promise<void>;
}

interface ComboBuilderContentProps {
  comboProductId: string;
  diningOptionId: string | null;
  catalog: TaqueriaCatalogSnapshot;
  modifierControlStyle: ModifierControlStyle;
  enableSeatSelection: boolean;
  defaultSeatNumber: number;
  initialItem?: OrderItemDraft | null;
  initialChildren?: readonly OrderItemDraft[];
  onChangeActiveSeat?: (seatNumber: number) => void;
  onClose: () => void;
  onConfirm: ComboBuilderModalProps['onConfirm'];
}

function getAttachedGroupIdsForVariant(
  catalog: TaqueriaCatalogSnapshot,
  variantId: string
): string[] {
  const variant = catalog.variants.find((v) => v.id === variantId);
  if (!variant) return [];
  return catalog.productModifierGroups
    .filter((l) => l.productId === variant.productId)
    .sort((a, b) => a.sortOrder - b.sortOrder)
    .map((l) => l.modifierGroupId);
}

function buildSelectedModifiersFromOrderItem(
  item: OrderItemDraft,
  catalog: TaqueriaCatalogSnapshot
): SelectedModifiersMap {
  const modsById = new Map(catalog.modifiers.map((m) => [m.id, m]));
  const result: SelectedModifiersMap = {};
  for (const existing of item.modifiers) {
    const mod = modsById.get(existing.modifierId);
    if (!mod) continue;
    const list = result[mod.groupId] ?? [];
    if (!list.includes(mod.id)) {
      result[mod.groupId] = [...list, mod.id];
    }
  }
  return result;
}

function buildInitialSlotDrafts(
  catalog: TaqueriaCatalogSnapshot,
  comboProductId: string,
  initialChildren?: readonly OrderItemDraft[]
): Record<string, SlotDraftState> {
  const slots = catalog.comboSlots
    .filter((s) => s.comboProductId === comboProductId)
    .sort((a, b) => a.sortOrder - b.sortOrder);
  const initial: Record<string, SlotDraftState> = {};

  for (const slot of slots) {
    const options = catalog.comboSlotOptions
      .filter((o) => o.slotId === slot.id)
      .sort((a, b) => a.sortOrder - b.sortOrder);
    const defaultOpt = options.find((o) => o.isDefault) ?? options[0];
    const variantId = defaultOpt?.variantId ?? '';
    const groupIds = getAttachedGroupIdsForVariant(catalog, variantId);
    const defaultSelection = buildInitialModifierSelection(
      groupIds,
      catalog.modifierGroups,
      catalog.modifiers
    );

    const existingForSlot = (initialChildren ?? []).filter(
      (child) => child.comboSlotId === slot.id
    );
    if (existingForSlot.length > 0) {
      const expanded: PieceState[] = [];
      for (const child of existingForSlot) {
        const sel = buildSelectedModifiersFromOrderItem(child, catalog);
        const count = Math.max(1, child.quantity);
        for (let i = 0; i < count; i += 1) {
          expanded.push({ variantId: child.variantId, selections: { ...sel } });
        }
      }
      while (expanded.length < slot.requiredQty) {
        expanded.push({ variantId, selections: { ...defaultSelection } });
      }
      const pieces = expanded.slice(0, slot.requiredQty);
      const allSame =
        pieces.length <= 1 ||
        pieces.every(
          (p) =>
            p.variantId === pieces[0].variantId &&
            JSON.stringify(p.selections) === JSON.stringify(pieces[0].selections)
        );
      initial[slot.id] = {
        mode: slot.allowGroupIdentical && allSame ? 'GROUPED_IDENTICAL' : 'INDIVIDUAL',
        activePieceIndex: 0,
        groupedPiece: {
          variantId: pieces[0].variantId,
          selections: { ...pieces[0].selections },
        },
        individualPieces: pieces,
      };
      continue;
    }

    initial[slot.id] = {
      mode: slot.allowGroupIdentical ? 'GROUPED_IDENTICAL' : 'INDIVIDUAL',
      activePieceIndex: 0,
      groupedPiece: { variantId, selections: defaultSelection },
      individualPieces: Array.from({ length: slot.requiredQty }, () => ({
        variantId,
        selections: { ...defaultSelection },
      })),
    };
  }

  return initial;
}

function summarizePieceModifiers(
  catalog: TaqueriaCatalogSnapshot,
  groupIds: readonly string[],
  selections: SelectedModifiersMap
): string {
  const modsById = new Map(catalog.modifiers.map((m) => [m.id, m]));
  const names: string[] = [];
  for (const gid of groupIds) {
    const ids = selections[gid] ?? [];
    for (const id of ids) {
      const m = modsById.get(id);
      if (!m) continue;
      if (m.triggersGroupId) {
        const nestedNames = (selections[m.triggersGroupId] ?? [])
          .map((nid) => modsById.get(nid)?.name)
          .filter((n): n is string => Boolean(n));
        names.push(
          nestedNames.length > 0 ? `${m.name} (${nestedNames.join(', ')})` : m.name
        );
      } else {
        names.push(m.name);
      }
    }
  }
  return names.join(', ');
}

function ComboBuilderContent({
  comboProductId,
  diningOptionId,
  catalog,
  modifierControlStyle,
  enableSeatSelection,
  defaultSeatNumber,
  initialItem = null,
  initialChildren,
  onChangeActiveSeat,
  onClose,
  onConfirm,
}: ComboBuilderContentProps) {
  const { colors } = useAppTheme();
  const { width } = useWindowDimensions();
  const isFullScreen = width < 780;
  const isEditingExisting = Boolean(initialItem);

  const comboMeta = catalog.products.find((p) => p.product.id === comboProductId);
  const comboVariant = catalog.variants.find((v) => v.productId === comboProductId);
  const slots = useMemo(
    () =>
      catalog.comboSlots
        .filter((s) => s.comboProductId === comboProductId)
        .sort((a, b) => a.sortOrder - b.sortOrder),
    [catalog.comboSlots, comboProductId]
  );

  const [slotDrafts, setSlotDrafts] = useState<Record<string, SlotDraftState>>(() =>
    buildInitialSlotDrafts(catalog, comboProductId, initialChildren)
  );
  const [quantity, setQuantity] = useState(1);
  const [notes, setNotes] = useState(initialItem?.notes ?? '');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  if (!comboMeta || !comboVariant) return null;

  const baseComboPriceCents = resolveVariantConfig(
    comboVariant,
    catalog.overrides,
    catalog.storeId,
    diningOptionId
  ).priceCents;

  let extrasCents = 0;
  for (const slot of slots) {
    const draft = slotDrafts[slot.id];
    if (!draft) continue;
    const options = catalog.comboSlotOptions.filter((o) => o.slotId === slot.id);

    if (draft.mode === 'GROUPED_IDENTICAL') {
      const opt = options.find((o) => o.variantId === draft.groupedPiece.variantId);
      const groupIds = getAttachedGroupIdsForVariant(
        catalog,
        draft.groupedPiece.variantId
      );
      const modsDelta = computeSelectedModifiersDeltaCents(
        groupIds,
        draft.groupedPiece.selections,
        catalog.modifiers
      );
      extrasCents += ((opt?.priceDeltaCents ?? 0) + modsDelta) * slot.requiredQty;
    } else {
      for (const piece of draft.individualPieces) {
        const opt = options.find((o) => o.variantId === piece.variantId);
        const groupIds = getAttachedGroupIdsForVariant(catalog, piece.variantId);
        const modsDelta = computeSelectedModifiersDeltaCents(
          groupIds,
          piece.selections,
          catalog.modifiers
        );
        extrasCents += (opt?.priceDeltaCents ?? 0) + modsDelta;
      }
    }
  }

  const unitComboCents = baseComboPriceCents + extrasCents;
  const totalComboCents = unitComboCents * quantity;

  const updateSlot = (
    slotId: string,
    updater: (prev: SlotDraftState) => SlotDraftState
  ) => {
    setSlotDrafts((prev) => {
      const current = prev[slotId];
      if (!current) return prev;
      return { ...prev, [slotId]: updater(current) };
    });
  };

  const handlePieceVariantChange = (slotId: string, newVariantId: string) => {
    const groupIds = getAttachedGroupIdsForVariant(catalog, newVariantId);
    const freshMods = buildInitialModifierSelection(
      groupIds,
      catalog.modifierGroups,
      catalog.modifiers
    );
    updateSlot(slotId, (prev) => {
      if (prev.mode === 'GROUPED_IDENTICAL') {
        return {
          ...prev,
          groupedPiece: { variantId: newVariantId, selections: freshMods },
        };
      }
      const nextPieces = prev.individualPieces.map((p, idx) =>
        idx === prev.activePieceIndex
          ? { variantId: newVariantId, selections: freshMods }
          : p
      );
      return { ...prev, individualPieces: nextPieces };
    });
  };

  const handlePieceModifiersChange = (
    slotId: string,
    nextSelections: SelectedModifiersMap
  ) => {
    updateSlot(slotId, (prev) => {
      if (prev.mode === 'GROUPED_IDENTICAL') {
        return {
          ...prev,
          groupedPiece: { ...prev.groupedPiece, selections: nextSelections },
        };
      }
      const nextPieces = prev.individualPieces.map((p, idx) =>
        idx === prev.activePieceIndex ? { ...p, selections: nextSelections } : p
      );
      return { ...prev, individualPieces: nextPieces };
    });
  };

  const handleCopyPreviousPiece = (slotId: string) => {
    updateSlot(slotId, (prev) => {
      if (prev.activePieceIndex <= 0) return prev;
      const source = prev.individualPieces[prev.activePieceIndex - 1];
      const nextPieces = prev.individualPieces.map((p, idx) =>
        idx === prev.activePieceIndex
          ? { variantId: source.variantId, selections: { ...source.selections } }
          : p
      );
      return { ...prev, individualPieces: nextPieces };
    });
  };

  const handleConfirm = async () => {
    setErrorMsg(null);
    setSubmitting(true);
    try {
      const slotSelections: ComboSlotSelection[] = slots.map((slot) => {
        const draft = slotDrafts[slot.id];
        if (!draft) {
          throw new Error(`Falta configurar ${slot.name}.`);
        }

        if (draft.mode === 'GROUPED_IDENTICAL') {
          const groupIds = getAttachedGroupIdsForVariant(
            catalog,
            draft.groupedPiece.variantId
          );
          return {
            slotId: slot.id,
            mode: 'GROUPED_IDENTICAL',
            picks: [
              {
                variantId: draft.groupedPiece.variantId,
                quantity: slot.requiredQty,
                modifierInputs: mapSelectionsToGroupInputs(
                  groupIds,
                  draft.groupedPiece.selections,
                  catalog.modifiers
                ),
              },
            ],
          };
        }

        return {
          slotId: slot.id,
          mode: 'INDIVIDUAL',
          picks: draft.individualPieces.map((piece) => {
            const groupIds = getAttachedGroupIdsForVariant(catalog, piece.variantId);
            return {
              variantId: piece.variantId,
              quantity: 1,
              modifierInputs: mapSelectionsToGroupInputs(
                groupIds,
                piece.selections,
                catalog.modifiers
              ),
            };
          }),
        };
      });

      const effectiveSeat = enableSeatSelection ? defaultSeatNumber : 1;
      await onConfirm({
        comboProductId: comboMeta.product.id,
        comboVariantId: comboVariant.id,
        slotSelections,
        quantity,
        notes: notes.trim() || null,
        seatNumber: effectiveSeat,
      });
      if (enableSeatSelection && onChangeActiveSeat) {
        onChangeActiveSeat(effectiveSeat);
      }
      onClose();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'No se pudo agregar el combo.');
    } finally {
      setSubmitting(false);
    }
  };

  const getVariantDisplay = (variantId: string) => {
    const v = catalog.variants.find((item) => item.id === variantId);
    const meta = v
      ? catalog.products.find((p) => p.product.id === v.productId)
      : null;
    const label = v?.option1Value
      ? `${meta?.product.name ?? 'Opción'} (${v.option1Value})`
      : meta?.product.name ?? 'Opción';
    return { label, meta };
  };

  const compactSummaryLine = slots
    .map((slot) => {
      const draft = slotDrafts[slot.id];
      if (!draft) return null;
      if (draft.mode === 'GROUPED_IDENTICAL') {
        const { label } = getVariantDisplay(draft.groupedPiece.variantId);
        const gIds = getAttachedGroupIdsForVariant(catalog, draft.groupedPiece.variantId);
        const modText = summarizePieceModifiers(
          catalog,
          gIds,
          draft.groupedPiece.selections
        );
        return `${slot.requiredQty}× ${label}${modText ? ` (${modText})` : ''}`;
      }
      return `${slot.requiredQty}× ${slot.name} individuales`;
    })
    .filter(Boolean)
    .join(' · ');

  return (
    <View
      style={[
        styles.sheet,
        { backgroundColor: colors.canvas },
        isFullScreen && styles.sheetFullScreen,
      ]}>
      <View style={[styles.header, { backgroundColor: colors.primary }]}>
        <View style={styles.headerLeft}>
          <Pressable onPress={onClose} style={styles.closeIconBtn} hitSlop={8}>
            <X size={20} color="#FFFFFF" />
          </Pressable>
          <View
            style={[
              styles.comboThumb,
              { backgroundColor: comboMeta.imageUrl ? '#FFFFFF' : comboMeta.tileColor },
            ]}>
            {comboMeta.imageUrl ? (
              <Image
                source={resolveProductImageSource(comboMeta.imageUrl)}
                style={styles.thumbImg}
                contentFit="cover"
              />
            ) : (
              <Sparkles size={18} color={colors.primary} />
            )}
          </View>
          <View style={styles.headerTextCol}>
            <Text style={styles.title} numberOfLines={1}>
              {comboMeta.product.name}
            </Text>
          </View>
        </View>
      </View>

      <ScrollView style={styles.scrollFlex} contentContainerStyle={styles.body}>
        {slots.map((slot, slotIdx) => {
          const draft = slotDrafts[slot.id];
          if (!draft) return null;

          const options = catalog.comboSlotOptions
            .filter((o) => o.slotId === slot.id)
            .sort((a, b) => a.sortOrder - b.sortOrder);

          const activePiece =
            draft.mode === 'GROUPED_IDENTICAL'
              ? draft.groupedPiece
              : draft.individualPieces[draft.activePieceIndex];
          const activeGroupIds = getAttachedGroupIdsForVariant(
            catalog,
            activePiece.variantId
          );

          return (
            <View
              key={slot.id}
              style={[
                styles.slotCard,
                { backgroundColor: colors.surface, borderColor: colors.border },
              ]}>
              <View style={styles.slotHeader}>
                <View style={styles.slotTitleRow}>
                  <View
                    style={[
                      styles.slotNumberBadge,
                      { backgroundColor: colors.primarySoft },
                    ]}>
                    <Text style={[styles.slotNumberText, { color: colors.primary }]}>
                      {slotIdx + 1}
                    </Text>
                  </View>
                  <Text style={[styles.slotTitle, { color: colors.ink }]}>
                    {slot.name} ({slot.requiredQty})
                  </Text>
                </View>

                {slot.requiredQty > 1 && slot.allowGroupIdentical ? (
                  <View
                    style={[
                      styles.modeSwitch,
                      { backgroundColor: colors.surfaceMuted },
                    ]}>
                    <Pressable
                      onPress={() =>
                        updateSlot(slot.id, (p) => ({
                          ...p,
                          mode: 'GROUPED_IDENTICAL',
                        }))
                      }
                      style={[
                        styles.modePill,
                        draft.mode === 'GROUPED_IDENTICAL' && {
                          backgroundColor: colors.primary,
                        },
                      ]}>
                      <Text
                        style={[
                          styles.modePillText,
                          {
                            color:
                              draft.mode === 'GROUPED_IDENTICAL'
                                ? '#FFFFFF'
                                : colors.inkSecondary,
                          },
                        ]}>
                        Los {slot.requiredQty} iguales
                      </Text>
                    </Pressable>

                    <Pressable
                      onPress={() =>
                        updateSlot(slot.id, (p) => ({
                          ...p,
                          mode: 'INDIVIDUAL',
                        }))
                      }
                      style={[
                        styles.modePill,
                        draft.mode === 'INDIVIDUAL' && {
                          backgroundColor: colors.primary,
                        },
                      ]}>
                      <Text
                        style={[
                          styles.modePillText,
                          {
                            color:
                              draft.mode === 'INDIVIDUAL'
                                ? '#FFFFFF'
                                : colors.inkSecondary,
                          },
                        ]}>
                        Uno por uno
                      </Text>
                    </Pressable>
                  </View>
                ) : null}
              </View>

              {draft.mode === 'INDIVIDUAL' && slot.requiredQty > 1 ? (
                <View style={styles.pieceTabsRow}>
                  {draft.individualPieces.map((_, pieceIdx) => {
                    const isActive = pieceIdx === draft.activePieceIndex;
                    return (
                      <Pressable
                        key={pieceIdx}
                        onPress={() =>
                          updateSlot(slot.id, (p) => ({
                            ...p,
                            activePieceIndex: pieceIdx,
                          }))
                        }
                        style={[
                          styles.pieceTab,
                          {
                            borderColor: isActive
                              ? colors.primary
                              : colors.borderStrong,
                            backgroundColor: isActive
                              ? colors.primary
                              : colors.surfaceSubtle,
                          },
                        ]}>
                        <Text
                          style={[
                            styles.pieceTabText,
                            { color: isActive ? '#FFFFFF' : colors.inkSecondary },
                          ]}>
                          Pieza {pieceIdx + 1}
                        </Text>
                      </Pressable>
                    );
                  })}

                  {draft.activePieceIndex > 0 ? (
                    <Pressable
                      onPress={() => handleCopyPreviousPiece(slot.id)}
                      style={[
                        styles.copyBtn,
                        {
                          backgroundColor: colors.primarySoft,
                          borderColor: colors.primaryBorder,
                        },
                      ]}>
                      <Copy size={13} color={colors.primary} />
                      <Text style={[styles.copyBtnText, { color: colors.primary }]}>
                        Copiar anterior
                      </Text>
                    </Pressable>
                  ) : null}
                </View>
              ) : null}

              {options.length > 1 ? (
                <View style={styles.optionsWrap}>
                  {options.map((opt) => {
                    const { label, meta } = getVariantDisplay(opt.variantId);
                    const active = activePiece.variantId === opt.variantId;
                    return (
                      <Pressable
                        key={opt.id}
                        onPress={() => handlePieceVariantChange(slot.id, opt.variantId)}
                        style={[
                          styles.optionCard,
                          {
                            borderColor: active
                              ? colors.primary
                              : colors.borderStrong,
                            backgroundColor: active
                              ? colors.primarySoft
                              : colors.surfaceSubtle,
                          },
                        ]}>
                        <View
                          style={[
                            styles.radioOuter,
                            {
                              borderColor: active
                                ? colors.primary
                                : colors.borderStrong,
                              backgroundColor: colors.surface,
                            },
                          ]}>
                          {active ? (
                            <View
                              style={[
                                styles.radioInner,
                                { backgroundColor: colors.primary },
                              ]}
                            />
                          ) : null}
                        </View>

                        <View
                          style={[
                            styles.optionThumb,
                            {
                              backgroundColor: meta?.imageUrl
                                ? '#FFFFFF'
                                : (meta?.tileColor ?? colors.surfaceMuted),
                            },
                          ]}>
                          {meta?.imageUrl ? (
                            <Image
                              source={resolveProductImageSource(meta.imageUrl)}
                              style={styles.thumbImg}
                              contentFit="cover"
                            />
                          ) : (
                            <UtensilsCrossed size={14} color={colors.inkSecondary} />
                          )}
                        </View>

                        <View style={styles.optionBody}>
                          <Text
                            style={[
                              styles.optionChipText,
                              { color: active ? colors.primary : colors.ink },
                            ]}>
                            {label}
                          </Text>
                          <Text
                            style={[
                              styles.optionDeltaText,
                              {
                                color: active
                                  ? colors.primary
                                  : colors.inkSecondary,
                              },
                            ]}>
                            {opt.priceDeltaCents > 0
                              ? `+${formatCurrencyCents(opt.priceDeltaCents)}`
                              : 'Incluido'}
                          </Text>
                        </View>
                      </Pressable>
                    );
                  })}
                </View>
              ) : null}

              <ModifierSelectorPanel
                attachedGroupIds={activeGroupIds}
                modifierGroups={catalog.modifierGroups}
                modifiers={catalog.modifiers}
                selections={activePiece.selections}
                controlStyle={modifierControlStyle}
                onChange={(next) => handlePieceModifiersChange(slot.id, next)}
              />
            </View>
          );
        })}

        <View
          style={[
            styles.slotCard,
            { backgroundColor: colors.surface, borderColor: colors.border },
          ]}>
          <Text style={[styles.notesLabel, { color: colors.ink }]}>
            Nota del combo (opcional)
          </Text>
          <TextInput
            value={notes}
            onChangeText={setNotes}
            placeholder="Ej. Todo para llevar en un solo empaque"
            placeholderTextColor={colors.inkMuted}
            style={[
              styles.input,
              {
                borderColor: colors.borderStrong,
                backgroundColor: colors.surfaceSubtle,
                color: colors.ink,
              },
            ]}
          />
        </View>

        {errorMsg ? (
          <Text style={[styles.errorText, { color: colors.danger }]}>{errorMsg}</Text>
        ) : null}
      </ScrollView>

      <View
        style={[
          styles.footerWrap,
          { backgroundColor: colors.surface, borderTopColor: colors.border },
        ]}>
        {compactSummaryLine ? (
          <Text
            style={[styles.compactSummary, { color: colors.inkSecondary }]}
            numberOfLines={1}>
            {compactSummaryLine}
          </Text>
        ) : null}

        <View style={styles.footerRow}>
          <View
            style={[
              styles.stepper,
              {
                backgroundColor: colors.surfaceSubtle,
                borderColor: colors.borderStrong,
              },
            ]}>
            <Pressable
              onPress={() => setQuantity((q) => Math.max(1, q - 1))}
              style={[styles.stepBtn, { backgroundColor: colors.surface }]}>
              <Minus size={17} color={colors.ink} />
            </Pressable>
            <Text style={[styles.qtyText, { color: colors.ink }]}>{quantity}</Text>
            <Pressable
              onPress={() => setQuantity((q) => Math.min(20, q + 1))}
              style={[styles.stepBtn, { backgroundColor: colors.surface }]}>
              <Plus size={17} color={colors.primary} />
            </Pressable>
          </View>

          <Pressable
            disabled={submitting}
            onPress={handleConfirm}
            style={({ pressed }) => [
              styles.confirmBtn,
              { backgroundColor: colors.primary },
              pressed && { backgroundColor: colors.primaryPressed },
              submitting && styles.disabledBtn,
            ]}>
            <Check size={17} color="#FFFFFF" strokeWidth={2.5} />
            <Text style={styles.confirmBtnText}>
              {isEditingExisting ? 'Guardar combo' : 'Agregar'}
              {quantity > 1 ? ` (${quantity})` : ''} ·{' '}
              {formatCurrencyCents(totalComboCents)}
            </Text>
          </Pressable>
        </View>
      </View>
    </View>
  );
}

export function ComboBuilderModal({
  visible,
  comboProductId,
  diningOptionId,
  catalog,
  modifierControlStyle = 'CARDS_WITH_INDICATORS',
  enableSeatSelection = true,
  defaultSeatNumber = 1,
  initialItem = null,
  initialChildren,
  onChangeActiveSeat,
  onClose,
  onConfirm,
}: ComboBuilderModalProps) {
  const { width } = useWindowDimensions();
  const isFullScreen = width < 780;

  if (!visible || !comboProductId) return null;

  return (
    <Modal visible transparent animationType="fade" onRequestClose={onClose}>
      <ModalSafeBackdrop
        isFullScreen={isFullScreen}
        style={[styles.backdrop, isFullScreen && styles.backdropFullScreen]}>
        <ComboBuilderContent
          key={`${comboProductId}:${initialItem?.id ?? 'new'}:${defaultSeatNumber}`}
          comboProductId={comboProductId}
          diningOptionId={diningOptionId}
          catalog={catalog}
          modifierControlStyle={modifierControlStyle}
          enableSeatSelection={enableSeatSelection}
          defaultSeatNumber={defaultSeatNumber}
          initialItem={initialItem}
          initialChildren={initialChildren}
          onChangeActiveSeat={onChangeActiveSeat}
          onClose={onClose}
          onConfirm={onConfirm}
        />
      </ModalSafeBackdrop>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 30, 0.52)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 16,
  },
  backdropFullScreen: {
    padding: 0,
  },
  sheet: {
    width: '100%',
    maxWidth: 720,
    height: '90%',
    borderRadius: 16,
    overflow: 'hidden',
  },
  sheetFullScreen: {
    maxWidth: '100%',
    height: '100%',
    borderRadius: 0,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 14,
    paddingVertical: 12,
  },
  headerLeft: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  closeIconBtn: {
    width: 36,
    height: 36,
    borderRadius: 9,
    backgroundColor: 'rgba(255,255,255,0.16)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  comboThumb: {
    width: 38,
    height: 38,
    borderRadius: 9,
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
  },
  thumbImg: {
    width: '100%',
    height: '100%',
  },
  headerTextCol: {
    flex: 1,
  },
  title: {
    fontSize: 18,
    fontWeight: '800',
    color: '#FFFFFF',
  },
  scrollFlex: {
    flex: 1,
  },
  body: {
    padding: 16,
    gap: 14,
  },
  slotCard: {
    borderWidth: 1,
    borderRadius: 14,
    padding: 16,
    gap: 14,
  },
  slotHeader: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 10,
  },
  slotTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 9,
  },
  slotNumberBadge: {
    width: 26,
    height: 26,
    borderRadius: 999,
    alignItems: 'center',
    justifyContent: 'center',
  },
  slotNumberText: {
    fontSize: 13,
    fontWeight: '800',
  },
  slotTitle: {
    fontSize: 16,
    fontWeight: '800',
  },
  modeSwitch: {
    flexDirection: 'row',
    borderRadius: 10,
    padding: 3,
    gap: 4,
  },
  modePill: {
    paddingVertical: 7,
    paddingHorizontal: 12,
    borderRadius: 8,
  },
  modePillText: {
    fontSize: 12,
    fontWeight: '700',
  },
  pieceTabsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: 8,
  },
  pieceTab: {
    paddingVertical: 8,
    paddingHorizontal: 13,
    borderRadius: 9,
    borderWidth: 1,
  },
  pieceTabText: {
    fontSize: 13,
    fontWeight: '700',
  },
  copyBtn: {
    marginLeft: 'auto',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingVertical: 7,
    paddingHorizontal: 10,
    borderRadius: 9,
    borderWidth: 1,
  },
  copyBtnText: {
    fontSize: 12,
    fontWeight: '700',
  },
  optionsWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  optionCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 10,
    paddingHorizontal: 12,
    borderRadius: 11,
    borderWidth: 1.5,
    minWidth: 190,
    flexGrow: 1,
  },
  radioOuter: {
    width: 20,
    height: 20,
    borderRadius: 999,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  radioInner: {
    width: 10,
    height: 10,
    borderRadius: 999,
  },
  optionThumb: {
    width: 34,
    height: 34,
    borderRadius: 8,
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
  },
  optionBody: {
    flex: 1,
    gap: 1,
  },
  optionChipText: {
    fontSize: 13,
    fontWeight: '700',
  },
  optionDeltaText: {
    fontSize: 12,
    fontWeight: '600',
  },
  notesLabel: {
    fontSize: 14,
    fontWeight: '700',
  },
  input: {
    borderWidth: 1,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 14,
  },
  errorText: {
    fontSize: 13,
    fontWeight: '700',
  },
  footerWrap: {
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderTopWidth: 1,
    gap: 8,
  },
  compactSummary: {
    fontSize: 12,
    fontWeight: '600',
  },
  footerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  stepper: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    borderRadius: 11,
    borderWidth: 1,
    padding: 4,
  },
  stepBtn: {
    width: 36,
    height: 36,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  qtyText: {
    fontSize: 16,
    fontWeight: '800',
    minWidth: 22,
    textAlign: 'center',
  },
  priceMeta: {
    fontSize: 11,
    fontWeight: '600',
  },
  seatsWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 7,
  },
  seatBtn: {
    paddingVertical: 8,
    paddingHorizontal: 12,
    borderRadius: 9,
    borderWidth: 1,
  },
  seatBtnText: {
    fontSize: 13,
    fontWeight: '700',
  },
  seatPlusBtn: {
    width: 34,
    height: 34,
    borderRadius: 9,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  confirmBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
    paddingVertical: 14,
    paddingHorizontal: 16,
    borderRadius: 12,
  },
  disabledBtn: {
    opacity: 0.5,
  },
  confirmBtnText: {
    color: '#FFFFFF',
    fontSize: 15,
    fontWeight: '800',
  },
});
