import { Image } from 'expo-image';
import { resolveProductImageSource } from '@/utils/productImage';
import {
  AlertTriangle,
  Beef,
  Check,
  CupSoda,
  Droplets,
  Flame,
  Leaf,
  Snowflake,
  Sparkles,
  UtensilsCrossed,
  Wheat,
} from 'lucide-react-native';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import type { GroupModifierInput } from '@/domain/combos/builder';
import type { Modifier, ModifierGroup } from '@/domain/types';
import type { ModifierControlStyle } from '@/store/usePosStore';
import { useAppTheme } from '@/ui/useAppTheme';
import { formatCurrencyCents } from '@/utils/format';

export const MODIFIER_ICON_OPTIONS = [
  { id: 'auto', label: 'Automático' },
  { id: 'beef', label: 'Carne' },
  { id: 'flame', label: 'Salsa / Fuego' },
  { id: 'wheat', label: 'Tortilla / Pan' },
  { id: 'leaf', label: 'Verdura' },
  { id: 'cup', label: 'Bebida' },
  { id: 'snowflake', label: 'Frío / Hielo' },
  { id: 'droplets', label: 'Extra / Sabor' },
  { id: 'sparkles', label: 'Especial' },
] as const;

export interface SelectedModifiersMap {
  /** Maps groupId -> array of selected modifierIds */
  [groupId: string]: string[];
}

export function buildInitialModifierSelection(
  attachedGroupIds: readonly string[],
  modifierGroups: readonly ModifierGroup[],
  modifiers: readonly Modifier[]
): SelectedModifiersMap {
  const result: SelectedModifiersMap = {};
  const groupsById = new Map(modifierGroups.map((g) => [g.id, g]));

  const populateGroup = (groupId: string) => {
    if (result[groupId]) return;
    const group = groupsById.get(groupId);
    if (!group) return;
    const groupMods = modifiers
      .filter((m) => m.groupId === groupId && m.isAvailable)
      .sort((a, b) => a.sortOrder - b.sortOrder);

    const defaults = groupMods.filter((m) => m.isDefault).map((m) => m.id);
    if (defaults.length > 0) {
      result[groupId] =
        group.maxSelect > 0 ? defaults.slice(0, group.maxSelect) : defaults;
    } else if (group.isRequired && groupMods.length > 0) {
      result[groupId] = [groupMods[0].id];
    } else {
      result[groupId] = [];
    }

    for (const selectedId of result[groupId]) {
      const mod = groupMods.find((m) => m.id === selectedId);
      if (mod?.triggersGroupId) {
        populateGroup(mod.triggersGroupId);
      }
    }
  };

  for (const gid of attachedGroupIds) {
    populateGroup(gid);
  }
  return result;
}

export function mapSelectionsToGroupInputs(
  attachedGroupIds: readonly string[],
  selections: SelectedModifiersMap,
  modifiers: readonly Modifier[]
): GroupModifierInput[] {
  const modifiersById = new Map(modifiers.map((m) => [m.id, m]));
  const inputs: GroupModifierInput[] = [];

  for (const groupId of attachedGroupIds) {
    const selectedIds = selections[groupId] ?? [];
    inputs.push({
      groupId,
      overrideDefaults: true,
      selections: selectedIds.map((modifierId) => {
        const mod = modifiersById.get(modifierId);
        const nestedIds = mod?.triggersGroupId
          ? (selections[mod.triggersGroupId] ?? [])
          : undefined;
        return {
          modifierId,
          quantity: 1,
          nestedSelections: nestedIds
            ? nestedIds.map((nid) => ({ modifierId: nid, quantity: 1 }))
            : undefined,
        };
      }),
    });
  }
  return inputs;
}

export function computeSelectedModifiersDeltaCents(
  attachedGroupIds: readonly string[],
  selections: SelectedModifiersMap,
  modifiers: readonly Modifier[]
): number {
  const modifiersById = new Map(modifiers.map((m) => [m.id, m]));
  let sum = 0;

  const visited = new Set<string>();
  const walkGroup = (groupId: string) => {
    if (visited.has(groupId)) return;
    visited.add(groupId);
    const ids = selections[groupId] ?? [];
    for (const id of ids) {
      const mod = modifiersById.get(id);
      if (!mod) continue;
      sum += mod.priceDeltaCents;
      if (mod.triggersGroupId) {
        walkGroup(mod.triggersGroupId);
      }
    }
  };

  for (const gid of attachedGroupIds) {
    walkGroup(gid);
  }
  return sum;
}

function resolveModifierIconKey(mod: Modifier): string {
  if (mod.iconName && mod.iconName !== 'auto') {
    return mod.iconName;
  }
  const lower = mod.name.toLowerCase();
  if (/(maíz|maiz|harina|tortilla|pan|bolillo)/.test(lower)) return 'wheat';
  if (/(asada|pastor|tripa|cabeza|suadero|birria|carne|pollo|res|cerdo)/.test(lower)) {
    return 'beef';
  }
  if (/(salsa|chile|picante|habanero|jalapeño|chipotle)/.test(lower)) return 'flame';
  if (/(cebolla|cilantro|lechuga|aguacate|limón|limon|verdura|nopales)/.test(lower)) {
    return 'leaf';
  }
  if (/(hielo|frío|frio|helado)/.test(lower)) return 'snowflake';
  if (/(horchata|jamaica|agua|refresco|jugo|café|cafe)/.test(lower)) return 'cup';
  if (/(azúcar|azucar|miel|crema|queso|endulzante)/.test(lower)) return 'droplets';
  return 'default';
}

function ModifierVisual({
  mod,
  iconColor,
  bgColor,
  compact = false,
}: {
  mod: Modifier;
  iconColor: string;
  bgColor: string;
  compact?: boolean;
}) {
  if (mod.imageUrl) {
    return (
      <View
        style={[
          compact ? styles.visualThumbCompact : styles.visualThumb,
          { backgroundColor: bgColor },
        ]}>
        <Image
          source={resolveProductImageSource(mod.imageUrl)}
          style={styles.visualImg}
          contentFit="cover"
        />
      </View>
    );
  }

  const key = resolveModifierIconKey(mod);
  const IconComp =
    key === 'wheat'
      ? Wheat
      : key === 'beef'
        ? Beef
        : key === 'flame'
          ? Flame
          : key === 'leaf'
            ? Leaf
            : key === 'snowflake'
              ? Snowflake
              : key === 'cup'
                ? CupSoda
                : key === 'droplets'
                  ? Droplets
                  : key === 'sparkles'
                    ? Sparkles
                    : UtensilsCrossed;

  return (
    <View
      style={[
        compact ? styles.visualIconWrapCompact : styles.visualIconWrap,
        { backgroundColor: bgColor },
      ]}>
      <IconComp size={compact ? 13 : 14} color={iconColor} />
    </View>
  );
}

interface ModifierSelectorPanelProps {
  attachedGroupIds: readonly string[];
  modifierGroups: readonly ModifierGroup[];
  modifiers: readonly Modifier[];
  selections: SelectedModifiersMap;
  controlStyle?: ModifierControlStyle;
  onChange: (next: SelectedModifiersMap) => void;
}

export function ModifierSelectorPanel({
  attachedGroupIds,
  modifierGroups,
  modifiers,
  selections,
  controlStyle = 'CARDS_WITH_INDICATORS',
  onChange,
}: ModifierSelectorPanelProps) {
  const { colors } = useAppTheme();
  const groupsById = new Map(modifierGroups.map((g) => [g.id, g]));

  const toggleModifier = (group: ModifierGroup, mod: Modifier) => {
    if (!mod.isAvailable) return;
    const current = selections[group.id] ?? [];
    const isSelected = current.includes(mod.id);
    let nextGroupIds: string[];

    if (group.maxSelect === 1) {
      if (isSelected && !group.isRequired && group.minSelect === 0) {
        nextGroupIds = [];
      } else {
        nextGroupIds = [mod.id];
      }
    } else if (isSelected) {
      // Allow deselecting in multi-select so groups with minSelect === maxSelect (e.g. "choose 2") can be changed;
      // submit-time validation enforces minSelect.
      nextGroupIds = current.filter((id) => id !== mod.id);
    } else {
      if (group.maxSelect > 0 && current.length >= group.maxSelect) {
        return;
      }
      nextGroupIds = [...current, mod.id];
    }

    const nextMap: SelectedModifiersMap = {
      ...selections,
      [group.id]: nextGroupIds,
    };

    // Auto-seed single-choice required nested group defaults when newly selected.
    // Leave multi-choice nested groups (minSelect >= 2, e.g. "Carnes mixtas") empty so the cashier explicitly picks them.
    if (!isSelected && mod.triggersGroupId && !nextMap[mod.triggersGroupId]?.length) {
      const nestedGroup = groupsById.get(mod.triggersGroupId);
      if (!nestedGroup || (nestedGroup.isRequired && nestedGroup.minSelect <= 1)) {
        const nestedMods = modifiers
          .filter((m) => m.groupId === mod.triggersGroupId && m.isAvailable)
          .sort((a, b) => a.sortOrder - b.sortOrder);
        const defaultNested = nestedMods.find((m) => m.isDefault) ?? nestedMods[0];
        if (defaultNested) {
          nextMap[mod.triggersGroupId] = [defaultNested.id];
        }
      }
    }

    onChange(nextMap);
  };

  const renderIndicator = (isSingle: boolean, active: boolean, isAllergy: boolean) => {
    const activeColor = isAllergy ? colors.danger : colors.primary;
    if (isSingle) {
      return (
        <View
          style={[
            styles.radioOuter,
            {
              borderColor: active ? activeColor : colors.borderStrong,
              backgroundColor: colors.surface,
            },
          ]}>
          {active ? (
            <View style={[styles.radioInner, { backgroundColor: activeColor }]} />
          ) : null}
        </View>
      );
    }

    return (
      <View
        style={[
          styles.checkboxBox,
          {
            borderColor: active ? activeColor : colors.borderStrong,
            backgroundColor: active ? activeColor : colors.surface,
          },
        ]}>
        {active ? <Check size={12} color="#FFFFFF" strokeWidth={3} /> : null}
      </View>
    );
  };

  const renderGroup = (
    groupId: string,
    isNested = false,
    visited: ReadonlySet<string> = new Set()
  ) => {
    if (visited.has(groupId)) return null;
    const group = groupsById.get(groupId);
    if (!group) return null;
    const nextVisited = new Set(visited);
    nextVisited.add(groupId);
    const groupMods = modifiers
      .filter((m) => m.groupId === groupId)
      .sort((a, b) => a.sortOrder - b.sortOrder);
    const selectedIds = selections[groupId] ?? [];
    const isSingle = group.maxSelect === 1;

    const triggeredGroupIds = selectedIds
      .map((id) => groupMods.find((m) => m.id === id)?.triggersGroupId)
      .filter((id): id is string => Boolean(id));

    return (
      <View
        key={groupId}
        style={[
          styles.groupBox,
          isNested && [styles.nestedGroupBox, { borderLeftColor: colors.primaryBorder }],
        ]}>
        <View style={styles.groupHeader}>
          <View style={styles.groupTitleRow}>
            <Text style={[styles.groupTitle, { color: colors.ink }]}>{group.name}</Text>
            <View
              style={[
                styles.typeBadge,
                {
                  backgroundColor: group.isRequired
                    ? colors.primarySoft
                    : colors.surfaceMuted,
                },
              ]}>
              <Text
                style={[
                  styles.typeBadgeText,
                  { color: group.isRequired ? colors.primary : colors.inkSecondary },
                ]}>
                {isSingle
                  ? 'Elige 1'
                  : group.minSelect > 1 && group.minSelect === group.maxSelect
                    ? `Elige ${group.minSelect} (${selectedIds.length}/${group.maxSelect})`
                    : 'Múltiple'}
              </Text>
            </View>
          </View>

          <Text style={[styles.groupMeta, { color: colors.inkMuted }]}>
            {group.isRequired ? 'Obligatorio' : 'Opcional'}
          </Text>
        </View>

        {controlStyle === 'LOYVERSE_LIST' ? (
          <View
            style={[
              styles.listContainer,
              { borderColor: colors.border, backgroundColor: colors.surface },
            ]}>
            {groupMods.map((mod, idx) => {
              const active = selectedIds.includes(mod.id);
              const accentColor = mod.isAllergy ? colors.danger : colors.primary;
              const accentSoft = mod.isAllergy ? colors.dangerSoft : colors.primarySoft;

              return (
                <Pressable
                  key={mod.id}
                  disabled={!mod.isAvailable}
                  onPress={() => toggleModifier(group, mod)}
                  style={({ pressed }) => [
                    styles.listRow,
                    idx > 0 && { borderTopWidth: 1, borderTopColor: colors.border },
                    active && { backgroundColor: accentSoft },
                    pressed && { opacity: 0.85 },
                    !mod.isAvailable && styles.disabledOption,
                  ]}>
                  <View style={styles.listRowLeft}>
                    {renderIndicator(isSingle, active, mod.isAllergy)}
                    <ModifierVisual
                      mod={mod}
                      iconColor={active ? accentColor : colors.inkSecondary}
                      bgColor={active ? colors.surface : colors.surfaceMuted}
                    />
                    <Text
                      style={[
                        styles.optionLabel,
                        { color: mod.isAllergy ? colors.danger : colors.ink },
                        active && styles.optionLabelActive,
                      ]}>
                      {mod.name}
                    </Text>
                    {mod.isAllergy ? (
                      <View
                        style={[
                          styles.allergyPill,
                          { backgroundColor: colors.dangerSoft },
                        ]}>
                        <AlertTriangle size={10} color={colors.danger} />
                        <Text style={[styles.allergyText, { color: colors.danger }]}>
                          ALERGIA
                        </Text>
                      </View>
                    ) : null}
                  </View>

                  {mod.priceDeltaCents > 0 ? (
                    <Text
                      style={[
                        styles.priceDelta,
                        { color: active ? accentColor : colors.inkSecondary },
                      ]}>
                      +{formatCurrencyCents(mod.priceDeltaCents)}
                    </Text>
                  ) : null}
                </Pressable>
              );
            })}
          </View>
        ) : (
          <View style={styles.cardsGrid}>
            {Array.from({ length: Math.ceil(groupMods.length / 2) }).map((_, rowIdx) => {
              const rowMods = groupMods.slice(rowIdx * 2, rowIdx * 2 + 2);
              return (
                <View key={`row-${rowIdx}`} style={styles.cardsRow}>
                  {rowMods.map((mod) => {
                    const active = selectedIds.includes(mod.id);
                    const accentColor = mod.isAllergy ? colors.danger : colors.primary;
                    const accentSoft = mod.isAllergy
                      ? colors.dangerSoft
                      : colors.primarySoft;
                    const accentBorder = mod.isAllergy
                      ? colors.dangerBorder
                      : colors.primary;

                    return (
                      <Pressable
                        key={mod.id}
                        disabled={!mod.isAvailable}
                        onPress={() => toggleModifier(group, mod)}
                        style={({ pressed }) => [
                          styles.optionCard,
                          {
                            borderColor: active ? accentBorder : colors.borderStrong,
                            backgroundColor: active ? accentSoft : colors.surface,
                          },
                          pressed && { opacity: 0.86 },
                          !mod.isAvailable && styles.disabledOption,
                        ]}>
                        <ModifierVisual
                          mod={mod}
                          compact
                          iconColor={active ? accentColor : colors.inkSecondary}
                          bgColor={active ? colors.surface : colors.surfaceMuted}
                        />
                        <View style={styles.optionTextCol}>
                          <Text
                            numberOfLines={2}
                            adjustsFontSizeToFit
                            minimumFontScale={0.82}
                            style={[
                              styles.gridOptionLabel,
                              { color: active ? accentColor : colors.ink },
                              active && styles.optionLabelActive,
                            ]}>
                            {mod.name}
                          </Text>
                          {mod.priceDeltaCents > 0 || mod.isAllergy ? (
                            <View style={styles.gridMetaRow}>
                              {mod.priceDeltaCents > 0 ? (
                                <Text
                                  style={[
                                    styles.cardPriceDelta,
                                    {
                                      color: active
                                        ? accentColor
                                        : colors.inkSecondary,
                                    },
                                  ]}>
                                  +{formatCurrencyCents(mod.priceDeltaCents)}
                                </Text>
                              ) : null}
                              {mod.isAllergy ? (
                                <View style={styles.subtleAllergyTag}>
                                  <AlertTriangle size={10} color={colors.danger} />
                                  <Text
                                    style={[
                                      styles.subtleAllergyText,
                                      { color: colors.danger },
                                    ]}>
                                    Alergia
                                  </Text>
                                </View>
                              ) : null}
                            </View>
                          ) : null}
                        </View>
                        {active ? (
                          <View
                            style={[
                              styles.gridActiveBadge,
                              { backgroundColor: accentColor },
                            ]}>
                            <Check size={10} color="#FFFFFF" strokeWidth={3} />
                          </View>
                        ) : null}
                      </Pressable>
                    );
                  })}
                  {rowMods.length === 1 ? <View style={styles.cardsRowSpacer} /> : null}
                </View>
              );
            })}
          </View>
        )}

        {triggeredGroupIds.map((nestedId) => renderGroup(nestedId, true, nextVisited))}
      </View>
    );
  };

  if (attachedGroupIds.length === 0) {
    return null;
  }

  return <View style={styles.container}>{attachedGroupIds.map((id) => renderGroup(id))}</View>;
}

const styles = StyleSheet.create({
  container: {
    gap: 16,
  },
  groupBox: {
    gap: 9,
  },
  nestedGroupBox: {
    marginTop: 6,
    marginLeft: 10,
    paddingLeft: 12,
    borderLeftWidth: 3,
  },
  groupHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  groupTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  groupTitle: {
    fontSize: 15,
    fontWeight: '800',
  },
  typeBadge: {
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 6,
  },
  typeBadgeText: {
    fontSize: 11,
    fontWeight: '700',
  },
  groupMeta: {
    fontSize: 12,
    fontWeight: '600',
  },
  cardsGrid: {
    gap: 8,
  },
  cardsRow: {
    flexDirection: 'row',
    gap: 8,
  },
  cardsRowSpacer: {
    flex: 1,
  },
  optionCard: {
    flex: 1,
    minWidth: 0,
    minHeight: 46,
    position: 'relative',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    paddingVertical: 9,
    paddingLeft: 9,
    paddingRight: 18,
    borderRadius: 11,
    borderWidth: 1.5,
  },
  optionTextCol: {
    flex: 1,
    minWidth: 0,
    gap: 2,
  },
  gridOptionLabel: {
    fontSize: 13,
    lineHeight: 16,
    fontWeight: '600',
  },
  gridMetaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 6,
  },
  subtleAllergyTag: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
  },
  subtleAllergyText: {
    fontSize: 10,
    fontWeight: '700',
  },
  gridActiveBadge: {
    position: 'absolute',
    top: 5,
    right: 5,
    width: 16,
    height: 16,
    borderRadius: 999,
    alignItems: 'center',
    justifyContent: 'center',
  },
  optionLabel: {
    fontSize: 14,
    fontWeight: '600',
  },
  optionLabelActive: {
    fontWeight: '800',
  },
  cardPriceDelta: {
    fontSize: 11,
    fontWeight: '700',
  },
  listContainer: {
    borderRadius: 12,
    borderWidth: 1,
    overflow: 'hidden',
  },
  listRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 12,
    paddingHorizontal: 14,
    gap: 10,
  },
  listRowLeft: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  priceDelta: {
    fontSize: 13,
    fontWeight: '700',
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
  checkboxBox: {
    width: 20,
    height: 20,
    borderRadius: 6,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  visualIconWrap: {
    width: 26,
    height: 26,
    borderRadius: 7,
    alignItems: 'center',
    justifyContent: 'center',
  },
  visualIconWrapCompact: {
    width: 22,
    height: 22,
    borderRadius: 6,
    alignItems: 'center',
    justifyContent: 'center',
  },
  visualThumb: {
    width: 26,
    height: 26,
    borderRadius: 7,
    overflow: 'hidden',
  },
  visualThumbCompact: {
    width: 22,
    height: 22,
    borderRadius: 6,
    overflow: 'hidden',
  },
  visualImg: {
    width: '100%',
    height: '100%',
  },
  allergyPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    paddingHorizontal: 5,
    paddingVertical: 2,
    borderRadius: 5,
  },
  allergyText: {
    fontSize: 9,
    fontWeight: '800',
  },
  disabledOption: {
    opacity: 0.42,
  },
});
