import { Image } from 'expo-image';
import {
  AlertTriangle,
  Beef,
  Check,
  ChevronDown,
  ChevronUp,
  CupSoda,
  Droplets,
  Flame,
  GitBranch,
  ImagePlus,
  Leaf,
  Minus,
  Pencil,
  Plus,
  Search,
  SlidersHorizontal,
  Snowflake,
  Sparkles,
  Trash2,
  UtensilsCrossed,
  Wand2,
  Wheat,
  X,
} from 'lucide-react-native';
import { useMemo, useState } from 'react';
import {
  Keyboard,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  useWindowDimensions,
  View,
} from 'react-native';
import type { TaqueriaCatalogSnapshot } from '@/data/seed/taqueriaSeed';
import { wouldCreateModifierCycle } from '@/domain/combos/builder';
import type { Modifier, ModifierGroup } from '@/domain/types';
import { MODIFIER_ICON_OPTIONS } from '@/features/pos/ModifierSelectorPanel';
import { ModalSafeAreaView } from '@/ui/ModalSafeArea';
import { NumericKeyboardAccessory } from '@/ui/NumericKeyboardAccessory';
import { useAppTheme } from '@/ui/useAppTheme';
import { formatCurrencyCents } from '@/utils/format';
import { pickImageAsDataUri } from '@/utils/imagePicker';
import { resolveProductImageSource } from '@/utils/productImage';

const MOD_OPT_PRICE_ACCESSORY_ID = 'cocina-mod-opt-price-kb-done';

interface DraftOption {
  tempId: string;
  name: string;
  priceDeltaCents: number;
  isDefault: boolean;
  isAllergy: boolean;
  iconName: string | null;
  imageUrl: string | null;
  triggersGroupId: string | null;
}

interface ModifierGroupEditorModalProps {
  visible: boolean;
  groupId: string | null;
  catalog: TaqueriaCatalogSnapshot;
  onClose: () => void;
  onAddGroup: (input: {
    name: string;
    isRequired: boolean;
    minSelect: number;
    maxSelect: number;
  }) => string;
  onUpdateGroup: (
    groupId: string,
    patch: {
      name?: string;
      isRequired?: boolean;
      minSelect?: number;
      maxSelect?: number;
    }
  ) => void;
  onAddModifier: (
    groupId: string,
    input: {
      name: string;
      priceDeltaCents: number;
      isDefault?: boolean;
      isAllergy?: boolean;
      iconName?: string | null;
      imageUrl?: string | null;
      triggersGroupId?: string | null;
    }
  ) => void;
  onUpdateModifier: (
    modifierId: string,
    patch: {
      name?: string;
      priceDeltaCents?: number;
      isDefault?: boolean;
      isAllergy?: boolean;
      iconName?: string | null;
      imageUrl?: string | null;
      triggersGroupId?: string | null;
    }
  ) => void;
  onDeleteModifier: (modifierId: string) => void;
  onSetGroupParentTriggers: (
    groupId: string,
    parentModifierIds: readonly string[]
  ) => void;
  onToast: (message: string) => void;
}

function renderModifierIconComponent(iconKey: string | null | undefined) {
  switch (iconKey) {
    case 'auto':
      return Wand2;
    case 'beef':
      return Beef;
    case 'flame':
      return Flame;
    case 'wheat':
      return Wheat;
    case 'leaf':
      return Leaf;
    case 'cup':
      return CupSoda;
    case 'snowflake':
      return Snowflake;
    case 'droplets':
      return Droplets;
    case 'sparkles':
      return Sparkles;
    default:
      return UtensilsCrossed;
  }
}

function formatGroupRuleLabel(g: ModifierGroup): string {
  if (g.maxSelect === 1) {
    return g.minSelect >= 1 ? 'Única · Obligatoria' : 'Única · Opcional';
  }
  const minPart = g.minSelect > 0 ? `Mín ${g.minSelect}` : 'Opcional';
  const maxPart = g.maxSelect === 0 ? 'Sin límite' : `Máx ${g.maxSelect}`;
  return `Múltiple · ${minPart} · ${maxPart}`;
}

function ModifierGroupEditorForm({
  groupId,
  catalog,
  onClose,
  onAddGroup,
  onUpdateGroup,
  onAddModifier,
  onUpdateModifier,
  onDeleteModifier,
  onSetGroupParentTriggers,
  onToast,
}: Omit<ModifierGroupEditorModalProps, 'visible'>) {
  const { colors } = useAppTheme();
  const { width } = useWindowDimensions();
  const isFullScreen = width < 780;

  const existingGroup = useMemo(
    () => (groupId ? catalog.modifierGroups.find((g) => g.id === groupId) ?? null : null),
    [catalog.modifierGroups, groupId]
  );

  const [name, setName] = useState(existingGroup?.name ?? '');
  const [selectionMode, setSelectionMode] = useState<'SINGLE' | 'MULTI'>(() =>
    existingGroup && existingGroup.maxSelect === 1 ? 'SINGLE' : 'MULTI'
  );
  const [minSelect, setMinSelect] = useState<number>(() => existingGroup?.minSelect ?? 0);
  const [maxSelect, setMaxSelect] = useState<number>(() => {
    if (!existingGroup) return 0; // 0 = unlimited default for new multi group
    return existingGroup.maxSelect === 1 ? 2 : existingGroup.maxSelect;
  });

  // Parent-trigger activation state (Direct on products vs Conditional sub-group)
  const initialParentModIds = useMemo(
    () =>
      existingGroup
        ? catalog.modifiers
            .filter((m) => m.triggersGroupId === existingGroup.id)
            .map((m) => m.id)
        : [],
    [catalog.modifiers, existingGroup]
  );
  const [activationMode, setActivationMode] = useState<'DIRECT' | 'CONDITIONAL'>(() =>
    initialParentModIds.length > 0 ? 'CONDITIONAL' : 'DIRECT'
  );
  const [selectedParentModIds, setSelectedParentModIds] = useState<string[]>(
    () => initialParentModIds
  );
  const [parentSheetOpen, setParentSheetOpen] = useState(false);
  const [draftParentModIds, setDraftParentModIds] = useState<string[]>([]);
  const [parentSearch, setParentSearch] = useState('');

  // Draft options used only when creating a brand-new group
  const [draftOptions, setDraftOptions] = useState<DraftOption[]>([]);

  // Level-2 option editor sheet/dialog state
  const [optionSheetOpen, setOptionSheetOpen] = useState(false);
  const [editingModId, setEditingModId] = useState<string | null>(null);
  const [optName, setOptName] = useState('');
  const [optPrice, setOptPrice] = useState('');
  const [optDefault, setOptDefault] = useState(false);
  const [optAllergy, setOptAllergy] = useState(false);
  const [optIcon, setOptIcon] = useState<string>('auto');
  const [optImageUrl, setOptImageUrl] = useState('');
  const [optTriggersGroupId, setOptTriggersGroupId] = useState<string | null>(null);
  const [showAdvancedOptionTrigger, setShowAdvancedOptionTrigger] = useState(false);

  const existingMods = useMemo(
    () =>
      existingGroup
        ? catalog.modifiers
            .filter((m) => m.groupId === existingGroup.id)
            .sort((a, b) => a.sortOrder - b.sortOrder)
        : [],
    [catalog.modifiers, existingGroup]
  );

  const otherGroups = useMemo(
    () => catalog.modifierGroups.filter((g) => g.id !== existingGroup?.id),
    [catalog.modifierGroups, existingGroup?.id]
  );

  // Candidate parent groups & options that can trigger this group without introducing a cycle
  const candidateParentGroups = useMemo(() => {
    const groupsById = new Map(catalog.modifierGroups.map((g) => [g.id, g]));
    return otherGroups
      .filter((g) =>
        existingGroup
          ? !wouldCreateModifierCycle(catalog.modifiers, g.id, existingGroup.id)
          : true
      )
      .map((g) => ({
        group: g,
        options: catalog.modifiers
          .filter((m) => m.groupId === g.id)
          .sort((a, b) => a.sortOrder - b.sortOrder)
          .map((m) => ({
            modifier: m,
            otherTriggeredGroupName:
              m.triggersGroupId && m.triggersGroupId !== existingGroup?.id
                ? (groupsById.get(m.triggersGroupId)?.name ?? null)
                : null,
          })),
      }))
      .filter((entry) => entry.options.length > 0);
  }, [catalog.modifierGroups, catalog.modifiers, otherGroups, existingGroup]);

  // Valid child sub-groups that an option inside this group can trigger without creating a cycle
  const validChildTargetGroups = useMemo(() => {
    const pendingParentGroupIds = new Set(
      activationMode === 'CONDITIONAL'
        ? catalog.modifiers
            .filter((m) => selectedParentModIds.includes(m.id))
            .map((m) => m.groupId)
        : []
    );
    return otherGroups.filter((og) => {
      if (pendingParentGroupIds.has(og.id)) return false;
      if (existingGroup) {
        return !wouldCreateModifierCycle(catalog.modifiers, existingGroup.id, og.id);
      }
      return true;
    });
  }, [
    activationMode,
    catalog.modifiers,
    existingGroup,
    otherGroups,
    selectedParentModIds,
  ]);

  const selectedParentSummary = useMemo(() => {
    if (selectedParentModIds.length === 0) return [];
    const groupsById = new Map(catalog.modifierGroups.map((g) => [g.id, g]));
    const selectedSet = new Set(selectedParentModIds);
    return catalog.modifiers
      .filter((m) => selectedSet.has(m.id))
      .map((m) => `${groupsById.get(m.groupId)?.name ?? 'Grupo'} → ${m.name}`);
  }, [catalog.modifierGroups, catalog.modifiers, selectedParentModIds]);

  const openParentPickerSheet = () => {
    Keyboard.dismiss();
    setDraftParentModIds([...selectedParentModIds]);
    setParentSearch('');
    setParentSheetOpen(true);
  };

  const toggleDraftParentModifier = (modId: string) => {
    setDraftParentModIds((prev) =>
      prev.includes(modId) ? prev.filter((id) => id !== modId) : [...prev, modId]
    );
  };

  const filteredParentGroups = useMemo(() => {
    const q = parentSearch.trim().toLowerCase();
    if (!q) return candidateParentGroups;
    return candidateParentGroups
      .map((entry) => {
        const groupMatches = entry.group.name.toLowerCase().includes(q);
        const matchingOptions = groupMatches
          ? entry.options
          : entry.options.filter((o) =>
              o.modifier.name.toLowerCase().includes(q)
            );
        return { ...entry, options: matchingOptions };
      })
      .filter((entry) => entry.options.length > 0);
  }, [candidateParentGroups, parentSearch]);

  const linkedProductNames = useMemo(() => {
    if (!existingGroup) return [];
    const prodMap = new Map(catalog.products.map((p) => [p.product.id, p.product.name]));
    return catalog.productModifierGroups
      .filter((l) => l.modifierGroupId === existingGroup.id)
      .map((l) => prodMap.get(l.productId))
      .filter((n): n is string => Boolean(n));
  }, [catalog.productModifierGroups, catalog.products, existingGroup]);

  const resetOptionForm = () => {
    Keyboard.dismiss();
    setOptionSheetOpen(false);
    setEditingModId(null);
    setOptName('');
    setOptPrice('');
    setOptDefault(false);
    setOptAllergy(false);
    setOptIcon('auto');
    setOptImageUrl('');
    setOptTriggersGroupId(null);
    setShowAdvancedOptionTrigger(false);
  };

  const openNewOptionSheet = () => {
    Keyboard.dismiss();
    setEditingModId(null);
    setOptName('');
    setOptPrice('');
    setOptDefault(false);
    setOptAllergy(false);
    setOptIcon('auto');
    setOptImageUrl('');
    setOptTriggersGroupId(null);
    setShowAdvancedOptionTrigger(false);
    setOptionSheetOpen(true);
  };

  const startEditExistingMod = (mod: Modifier) => {
    setEditingModId(mod.id);
    setOptName(mod.name);
    setOptPrice(mod.priceDeltaCents > 0 ? (mod.priceDeltaCents / 100).toFixed(2) : '');
    setOptDefault(mod.isDefault);
    setOptAllergy(mod.isAllergy);
    setOptIcon(mod.iconName ?? 'auto');
    setOptImageUrl(mod.imageUrl ?? '');
    setOptTriggersGroupId(mod.triggersGroupId);
    setShowAdvancedOptionTrigger(Boolean(mod.triggersGroupId));
    setOptionSheetOpen(true);
  };

  const startEditDraftMod = (mod: DraftOption) => {
    setEditingModId(mod.tempId);
    setOptName(mod.name);
    setOptPrice(mod.priceDeltaCents > 0 ? (mod.priceDeltaCents / 100).toFixed(2) : '');
    setOptDefault(mod.isDefault);
    setOptAllergy(mod.isAllergy);
    setOptIcon(mod.iconName ?? 'auto');
    setOptImageUrl(mod.imageUrl ?? '');
    setOptTriggersGroupId(mod.triggersGroupId);
    setShowAdvancedOptionTrigger(Boolean(mod.triggersGroupId));
    setOptionSheetOpen(true);
  };

  const handlePickOptionPhoto = async () => {
    try {
      const dataUri = await pickImageAsDataUri([1, 1], { quality: 0.72 });
      if (dataUri) {
        setOptImageUrl(dataUri);
        onToast('Foto de opción lista');
      }
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'No se pudo cargar la imagen.');
    }
  };

  const handleSaveOption = () => {
    const trimmed = optName.trim();
    if (!trimmed) {
      onToast('Escribe el nombre de la opción');
      return;
    }
    const parsed = Number.parseFloat((optPrice || '0').replace(',', '.'));
    const priceDeltaCents =
      Number.isFinite(parsed) && parsed > 0 ? Math.round(parsed * 100) : 0;

    if (existingGroup) {
      if (editingModId) {
        onUpdateModifier(editingModId, {
          name: trimmed,
          priceDeltaCents,
          isDefault: optDefault,
          isAllergy: optAllergy,
          iconName: optIcon,
          imageUrl: optImageUrl.trim() || null,
          triggersGroupId: optTriggersGroupId,
        });
        onToast('Opción actualizada');
      } else {
        onAddModifier(existingGroup.id, {
          name: trimmed,
          priceDeltaCents,
          isDefault: optDefault,
          isAllergy: optAllergy,
          iconName: optIcon,
          imageUrl: optImageUrl.trim() || null,
          triggersGroupId: optTriggersGroupId,
        });
        onToast('Opción agregada');
      }
    } else if (editingModId) {
      setDraftOptions((prev) =>
        prev.map((d) =>
          d.tempId === editingModId
            ? {
                ...d,
                name: trimmed,
                priceDeltaCents,
                isDefault: optDefault,
                isAllergy: optAllergy,
                iconName: optIcon,
                imageUrl: optImageUrl.trim() || null,
                triggersGroupId: optTriggersGroupId,
              }
            : d
        )
      );
    } else {
      setDraftOptions((prev) => [
        ...prev,
        {
          tempId: `draft-${Date.now()}-${prev.length}`,
          name: trimmed,
          priceDeltaCents,
          isDefault: optDefault,
          isAllergy: optAllergy,
          iconName: optIcon,
          imageUrl: optImageUrl.trim() || null,
          triggersGroupId: optTriggersGroupId,
        },
      ]);
    }
    resetOptionForm();
  };

  const effectiveMaxSelect = selectionMode === 'SINGLE' ? 1 : maxSelect;
  const effectiveMinSelect =
    selectionMode === 'SINGLE'
      ? Math.min(1, Math.max(0, minSelect))
      : effectiveMaxSelect > 0
        ? Math.min(minSelect, effectiveMaxSelect)
        : Math.max(0, minSelect);

  const handleSaveGroup = () => {
    const trimmed = name.trim();
    if (!trimmed) {
      onToast('Escribe el nombre del grupo');
      return;
    }

    if (existingGroup) {
      onUpdateGroup(existingGroup.id, {
        name: trimmed,
        minSelect: effectiveMinSelect,
        maxSelect: effectiveMaxSelect,
        isRequired: effectiveMinSelect > 0,
      });
      onSetGroupParentTriggers(
        existingGroup.id,
        activationMode === 'CONDITIONAL' ? selectedParentModIds : []
      );
      onToast('Grupo actualizado');
      onClose();
      return;
    }

    const createdId = onAddGroup({
      name: trimmed,
      minSelect: effectiveMinSelect,
      maxSelect: effectiveMaxSelect,
      isRequired: effectiveMinSelect > 0,
    });
    for (const draft of draftOptions) {
      onAddModifier(createdId, {
        name: draft.name,
        priceDeltaCents: draft.priceDeltaCents,
        isDefault: draft.isDefault,
        isAllergy: draft.isAllergy,
        iconName: draft.iconName,
        imageUrl: draft.imageUrl,
        triggersGroupId: draft.triggersGroupId,
      });
    }
    if (activationMode === 'CONDITIONAL' && selectedParentModIds.length > 0) {
      onSetGroupParentTriggers(createdId, selectedParentModIds);
    }
    onToast('Grupo de modificadores creado');
    onClose();
  };

  const renderModeCard = (
    mode: 'SINGLE' | 'MULTI',
    title: string,
    subtitle: string
  ) => {
    const active = selectionMode === mode;
    return (
      <Pressable
        onPress={() => {
          setSelectionMode(mode);
          if (mode === 'SINGLE') {
            setMinSelect((prev) => (prev > 0 ? 1 : 0));
          } else if (maxSelect === 1) {
            setMaxSelect(0);
          }
        }}
        style={[
          styles.modeCard,
          {
            borderColor: active ? colors.primary : colors.borderStrong,
            backgroundColor: active ? colors.primarySoft : colors.surfaceSubtle,
          },
        ]}>
        <Text
          style={[
            styles.modeCardTitle,
            { color: active ? colors.primary : colors.ink },
          ]}>
          {title}
        </Text>
        <Text style={[styles.modeCardSub, { color: colors.inkSecondary }]}>
          {subtitle}
        </Text>
      </Pressable>
    );
  };

  const displayedOptions = existingGroup ? existingMods : draftOptions;

  const content = (
    <View
      style={[
        styles.sheet,
        isFullScreen
          ? [styles.sheetFull, { backgroundColor: colors.canvas }]
          : [
              styles.sheetCard,
              { backgroundColor: colors.surface, borderColor: colors.borderStrong },
            ],
      ]}>
      <View
        style={[
          styles.header,
          { backgroundColor: colors.surface, borderBottomColor: colors.border },
        ]}>
        <View style={styles.headerTitleRow}>
          <SlidersHorizontal size={18} color={colors.primary} />
          <Text style={[styles.headerTitle, { color: colors.ink }]}>
            {existingGroup ? 'Editar grupo de modificadores' : 'Nuevo grupo de modificadores'}
          </Text>
        </View>
        <Pressable
          onPress={onClose}
          hitSlop={8}
          style={[styles.closeBtn, { backgroundColor: colors.surfaceSubtle }]}>
          <X size={18} color={colors.ink} />
        </Pressable>
      </View>

      <ScrollView
        contentContainerStyle={styles.body}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag">
        {/* Group Rules Card */}
        <View
          style={[
            styles.card,
            { backgroundColor: colors.surface, borderColor: colors.border },
          ]}>
          <Text style={[styles.label, { color: colors.ink }]}>Nombre del grupo</Text>
          <TextInput
            value={name}
            onChangeText={setName}
            placeholder="Ej. Carne, Carnes mixtas, Extras, Endulzante..."
            placeholderTextColor={colors.inkMuted}
            returnKeyType="done"
            style={[
              styles.input,
              {
                borderColor: colors.borderStrong,
                backgroundColor: colors.surfaceSubtle,
                color: colors.ink,
              },
            ]}
          />

          <Text style={[styles.label, { color: colors.ink }]}>Tipo de selección</Text>
          <View style={styles.modeRow}>
            {renderModeCard('SINGLE', 'Única (Radio)', 'El cliente elige 1 opción')}
            {renderModeCard('MULTI', 'Múltiple (Check)', 'Elige mínimo y máximo')}
          </View>

          {selectionMode === 'SINGLE' ? (
            <View style={styles.stepperRow}>
              <View style={styles.stepperInfo}>
                <Text style={[styles.stepperTitle, { color: colors.ink }]}>
                  ¿Es obligatorio elegir una opción?
                </Text>
                <Text style={[styles.stepperSub, { color: colors.inkSecondary }]}>
                  {effectiveMinSelect >= 1
                    ? 'Obligatorio: debe elegir 1 opción'
                    : 'Opcional: puede dejarlo sin marcar'}
                </Text>
              </View>
              <View style={styles.inlinePills}>
                <Pressable
                  onPress={() => setMinSelect(0)}
                  style={[
                    styles.miniChip,
                    {
                      borderColor:
                        effectiveMinSelect === 0 ? colors.primary : colors.borderStrong,
                      backgroundColor:
                        effectiveMinSelect === 0 ? colors.primarySoft : colors.surfaceSubtle,
                    },
                  ]}>
                  <Text
                    style={[
                      styles.miniChipText,
                      {
                        color:
                          effectiveMinSelect === 0 ? colors.primary : colors.inkSecondary,
                      },
                    ]}>
                    Opcional
                  </Text>
                </Pressable>
                <Pressable
                  onPress={() => setMinSelect(1)}
                  style={[
                    styles.miniChip,
                    {
                      borderColor:
                        effectiveMinSelect >= 1 ? colors.primary : colors.borderStrong,
                      backgroundColor:
                        effectiveMinSelect >= 1 ? colors.primarySoft : colors.surfaceSubtle,
                    },
                  ]}>
                  <Text
                    style={[
                      styles.miniChipText,
                      {
                        color:
                          effectiveMinSelect >= 1 ? colors.primary : colors.inkSecondary,
                      },
                    ]}>
                    Obligatorio
                  </Text>
                </Pressable>
              </View>
            </View>
          ) : (
            <View style={styles.limitsStack}>
              {/* Min select stepper */}
              <View style={styles.stepperRow}>
                <View style={styles.stepperInfo}>
                  <Text style={[styles.stepperTitle, { color: colors.ink }]}>
                    Mínimo a elegir
                  </Text>
                  <Text style={[styles.stepperSub, { color: colors.inkSecondary }]}>
                    {effectiveMinSelect === 0
                      ? '0 = Opcional (no obliga selección)'
                      : `Obligatorio: al menos ${effectiveMinSelect}`}
                  </Text>
                </View>
                <View style={styles.stepperControls}>
                  <Pressable
                    onPress={() => setMinSelect((v) => Math.max(0, v - 1))}
                    style={[
                      styles.stepBtn,
                      {
                        borderColor: colors.borderStrong,
                        backgroundColor: colors.surfaceSubtle,
                      },
                    ]}>
                    <Minus size={14} color={colors.ink} />
                  </Pressable>
                  <Text style={[styles.stepVal, { color: colors.ink }]}>
                    {effectiveMinSelect}
                  </Text>
                  <Pressable
                    onPress={() =>
                      setMinSelect((v) => {
                        const next = v + 1;
                        if (maxSelect > 0 && next > maxSelect) {
                          setMaxSelect(next);
                        }
                        return next;
                      })
                    }
                    style={[
                      styles.stepBtn,
                      {
                        borderColor: colors.borderStrong,
                        backgroundColor: colors.surfaceSubtle,
                      },
                    ]}>
                    <Plus size={14} color={colors.ink} />
                  </Pressable>
                </View>
              </View>

              {/* Max select stepper + unlimited */}
              <View style={styles.stepperRow}>
                <View style={styles.stepperInfo}>
                  <Text style={[styles.stepperTitle, { color: colors.ink }]}>
                    Máximo a elegir
                  </Text>
                  <Text style={[styles.stepperSub, { color: colors.inkSecondary }]}>
                    {maxSelect === 0
                      ? 'Sin límite de opciones'
                      : `Máximo ${maxSelect} ${maxSelect === 1 ? 'opción' : 'opciones'}`}
                  </Text>
                </View>
                <View style={styles.stepperControls}>
                  <Pressable
                    onPress={() => setMaxSelect(0)}
                    style={[
                      styles.miniChip,
                      {
                        borderColor:
                          maxSelect === 0 ? colors.primary : colors.borderStrong,
                        backgroundColor:
                          maxSelect === 0 ? colors.primarySoft : colors.surfaceSubtle,
                      },
                    ]}>
                    <Text
                      style={[
                        styles.miniChipText,
                        { color: maxSelect === 0 ? colors.primary : colors.inkSecondary },
                      ]}>
                      Sin límite
                    </Text>
                  </Pressable>
                  <Pressable
                    onPress={() =>
                      setMaxSelect((v) => {
                        const base = v === 0 ? Math.max(2, effectiveMinSelect) : v - 1;
                        return Math.max(Math.max(2, effectiveMinSelect), base);
                      })
                    }
                    style={[
                      styles.stepBtn,
                      {
                        borderColor: colors.borderStrong,
                        backgroundColor: colors.surfaceSubtle,
                      },
                    ]}>
                    <Minus size={14} color={colors.ink} />
                  </Pressable>
                  <Text style={[styles.stepVal, { color: colors.ink }]}>
                    {maxSelect === 0 ? '∞' : maxSelect}
                  </Text>
                  <Pressable
                    onPress={() =>
                      setMaxSelect((v) =>
                        v === 0 ? Math.max(2, effectiveMinSelect) : v + 1
                      )
                    }
                    style={[
                      styles.stepBtn,
                      {
                        borderColor: colors.borderStrong,
                        backgroundColor: colors.surfaceSubtle,
                      },
                    ]}>
                    <Plus size={14} color={colors.ink} />
                  </Pressable>
                </View>
              </View>
            </View>
          )}

          {/* Interactive activation / parent trigger selector */}
          <View
            style={[
              styles.depBox,
              { backgroundColor: colors.surfaceSubtle, borderColor: colors.border },
            ]}>
            <View style={styles.depTitleRow}>
              <GitBranch size={14} color={colors.primary} />
              <Text style={[styles.depTitle, { color: colors.ink }]}>
                ¿Cómo se activa este grupo?
              </Text>
            </View>

            <View style={styles.modeRow}>
              <Pressable
                onPress={() => setActivationMode('DIRECT')}
                style={[
                  styles.modeCard,
                  {
                    borderColor:
                      activationMode === 'DIRECT'
                        ? colors.primary
                        : colors.borderStrong,
                    backgroundColor:
                      activationMode === 'DIRECT'
                        ? colors.primarySoft
                        : colors.surface,
                  },
                ]}>
                <Text
                  style={[
                    styles.modeCardTitle,
                    {
                      color:
                        activationMode === 'DIRECT' ? colors.primary : colors.ink,
                    },
                  ]}>
                  Directo en productos
                </Text>
                <Text style={[styles.modeCardSub, { color: colors.inkSecondary }]}>
                  Se asigna al producto (ej. Carne, Tortilla)
                </Text>
              </Pressable>

              <Pressable
                onPress={() => setActivationMode('CONDITIONAL')}
                style={[
                  styles.modeCard,
                  {
                    borderColor:
                      activationMode === 'CONDITIONAL'
                        ? colors.primary
                        : colors.borderStrong,
                    backgroundColor:
                      activationMode === 'CONDITIONAL'
                        ? colors.primarySoft
                        : colors.surface,
                  },
                ]}>
                <Text
                  style={[
                    styles.modeCardTitle,
                    {
                      color:
                        activationMode === 'CONDITIONAL'
                          ? colors.primary
                          : colors.ink,
                    },
                  ]}>
                  Subgrupo condicional
                </Text>
                <Text style={[styles.modeCardSub, { color: colors.inkSecondary }]}>
                  Se abre al elegir 1 o varias opciones padre
                </Text>
              </Pressable>
            </View>

            {activationMode === 'CONDITIONAL' ? (
              <View style={styles.parentPickerStack}>
                {candidateParentGroups.length === 0 ? (
                  <Text style={[styles.depLine, { color: colors.inkMuted }]}>
                    Crea primero un grupo padre con opciones para poder vincular este subgrupo.
                  </Text>
                ) : (
                  <>
                    {selectedParentSummary.length > 0 ? (
                      <View style={styles.chipsWrap}>
                        {selectedParentSummary.map((label) => (
                          <View
                            key={label}
                            style={[
                              styles.selectedParentPill,
                              {
                                backgroundColor: colors.warningSoft,
                                borderColor: colors.warning,
                              },
                            ]}>
                            <GitBranch size={11} color={colors.warning} />
                            <Text
                              style={[
                                styles.miniChipText,
                                { color: colors.warning },
                              ]}>
                              {label}
                            </Text>
                          </View>
                        ))}
                      </View>
                    ) : (
                      <Text style={[styles.depLine, { color: colors.inkMuted }]}>
                        Aún no eliges qué opción padre abrirá este subgrupo.
                      </Text>
                    )}

                    <Pressable
                      onPress={openParentPickerSheet}
                      style={[
                        styles.openPickerBtn,
                        {
                          borderColor: colors.primaryBorder,
                          backgroundColor: colors.primarySoft,
                        },
                      ]}>
                      <GitBranch size={14} color={colors.primary} />
                      <Text
                        style={[
                          styles.openPickerBtnText,
                          { color: colors.primary },
                        ]}>
                        {selectedParentModIds.length > 0
                          ? `Cambiar opciones padre (${selectedParentModIds.length})`
                          : 'Elegir opciones padre'}
                      </Text>
                    </Pressable>
                  </>
                )}
                {linkedProductNames.length > 0 ? (
                  <Text style={[styles.depLine, { color: colors.inkMuted }]}>
                    Nota: también está asignado directo a {linkedProductNames.length}{' '}
                    producto(s). Si solo debe aparecer como subgrupo, desmárcalo en esos productos.
                  </Text>
                ) : null}
              </View>
            ) : (
              <Text style={[styles.depLine, { color: colors.inkSecondary }]}>
                {linkedProductNames.length > 0
                  ? `Asignado directo a ${linkedProductNames.length} producto(s): ${linkedProductNames
                      .slice(0, 5)
                      .join(', ')}${linkedProductNames.length > 5 ? '…' : ''}`
                  : 'Después de guardarlo, asígnalo a los productos que lo necesiten desde la pestaña Productos.'}
              </Text>
            )}
          </View>
        </View>

        {/* Options list */}
        <View
          style={[
            styles.card,
            { backgroundColor: colors.surface, borderColor: colors.border },
          ]}>
          <View style={styles.optionsCardHeader}>
            <Text style={[styles.sectionTitle, { color: colors.ink }]}>
              Opciones ({displayedOptions.length})
            </Text>
            <Pressable
              onPress={openNewOptionSheet}
              style={[styles.addOptPillBtn, { backgroundColor: colors.primary }]}>
              <Plus size={14} color="#FFFFFF" />
              <Text style={styles.addOptPillText}>Agregar opción</Text>
            </Pressable>
          </View>

          {displayedOptions.length === 0 ? (
            <Text style={[styles.emptyHint, { color: colors.inkMuted }]}>
              Aún no hay opciones. Toca “Agregar opción” para añadir la primera.
            </Text>
          ) : (
            <View style={styles.optionsList}>
              {displayedOptions.map((opt) => {
                const isExisting = 'id' in opt;
                const optKey = isExisting ? opt.id : opt.tempId;
                const triggered = opt.triggersGroupId
                  ? catalog.modifierGroups.find((g) => g.id === opt.triggersGroupId)
                  : null;
                return (
                  <Pressable
                    key={optKey}
                    onPress={() =>
                      isExisting
                        ? startEditExistingMod(opt)
                        : startEditDraftMod(opt)
                    }
                    style={({ pressed }) => [
                      styles.optRow,
                      {
                        borderColor: colors.border,
                        backgroundColor: colors.surfaceSubtle,
                      },
                      pressed && { opacity: 0.85 },
                    ]}>
                    {opt.imageUrl ? (
                      <Image
                        source={resolveProductImageSource(opt.imageUrl)}
                        style={styles.optThumb}
                        contentFit="cover"
                      />
                    ) : (
                      (() => {
                        const OptIcon = renderModifierIconComponent(opt.iconName);
                        return (
                          <View
                            style={[
                              styles.optIconBadge,
                              {
                                backgroundColor: colors.surface,
                                borderColor: colors.border,
                              },
                            ]}>
                            <OptIcon size={16} color={colors.primary} />
                          </View>
                        );
                      })()
                    )}
                    <View style={styles.optInfo}>
                      <View style={styles.optTitleRow}>
                        <Text style={[styles.optName, { color: colors.ink }]}>
                          {opt.name}
                        </Text>
                        {opt.isDefault ? (
                          <Text
                            style={[
                              styles.badge,
                              {
                                backgroundColor: colors.primarySoft,
                                color: colors.primary,
                              },
                            ]}>
                            Default
                          </Text>
                        ) : null}
                        {opt.isAllergy ? (
                          <View
                            style={[
                              styles.allergyBadge,
                              { backgroundColor: colors.dangerSoft },
                            ]}>
                            <AlertTriangle size={10} color={colors.danger} />
                            <Text style={[styles.allergyText, { color: colors.danger }]}>
                              ALERGIA
                            </Text>
                          </View>
                        ) : null}
                        {triggered ? (
                          <Text
                            style={[
                              styles.badge,
                              {
                                backgroundColor: colors.warningSoft,
                                color: colors.warning,
                              },
                            ]}>
                            → {triggered.name}
                          </Text>
                        ) : null}
                      </View>
                      <Text style={[styles.optMeta, { color: colors.inkSecondary }]}>
                        {opt.priceDeltaCents > 0
                          ? `+${formatCurrencyCents(opt.priceDeltaCents)}`
                          : 'Sin costo extra'}
                      </Text>
                    </View>
                    <Pressable
                      onPress={() =>
                        isExisting
                          ? startEditExistingMod(opt)
                          : startEditDraftMod(opt)
                      }
                      style={[
                        styles.iconActionBtn,
                        {
                          borderColor: colors.borderStrong,
                          backgroundColor: colors.surface,
                        },
                      ]}>
                      <Pencil size={14} color={colors.ink} />
                    </Pressable>
                    <Pressable
                      onPress={() => {
                        if (editingModId === optKey) resetOptionForm();
                        if (isExisting) {
                          onDeleteModifier(opt.id);
                          onToast('Opción eliminada');
                        } else {
                          setDraftOptions((prev) =>
                            prev.filter((d) => d.tempId !== opt.tempId)
                          );
                        }
                      }}
                      style={[
                        styles.iconActionBtn,
                        {
                          borderColor: colors.dangerSoft,
                          backgroundColor: colors.dangerSoft,
                        },
                      ]}>
                      <Trash2 size={14} color={colors.danger} />
                    </Pressable>
                  </Pressable>
                );
              })}
            </View>
          )}
        </View>
      </ScrollView>

      <View
        style={[
          styles.footer,
          { backgroundColor: colors.surface, borderTopColor: colors.border },
        ]}>
        <Pressable
          onPress={onClose}
          style={[
            styles.cancelBtn,
            { borderColor: colors.borderStrong, backgroundColor: colors.surfaceSubtle },
          ]}>
          <Text style={[styles.cancelText, { color: colors.inkSecondary }]}>Cancelar</Text>
        </Pressable>
        <Pressable
          onPress={handleSaveGroup}
          style={[styles.saveBtn, { backgroundColor: colors.primary }]}>
          <Check size={16} color="#FFFFFF" />
          <Text style={styles.saveText}>
            {existingGroup ? 'Guardar cambios' : 'Crear grupo'}
          </Text>
        </Pressable>
      </View>

      {/* Level-2 Option Editor (Bottom Sheet on phone, compact centered dialog on tablet/PC) */}
      {optionSheetOpen ? (
        <View
          style={[
            styles.subSheetOverlay,
            !isFullScreen && styles.subSheetOverlayCentered,
          ]}>
          <Pressable style={styles.subSheetDismiss} onPress={resetOptionForm} />
          <View
            style={[
              styles.subSheetCard,
              !isFullScreen && styles.subSheetCardWide,
              {
                backgroundColor: colors.surface,
                borderColor: colors.borderStrong,
              },
            ]}>
            <View
              style={[
                styles.subSheetHeader,
                { borderBottomColor: colors.border },
              ]}>
              <View style={styles.headerTitleRow}>
                <SlidersHorizontal size={17} color={colors.primary} />
                <Text style={[styles.subSheetTitle, { color: colors.ink }]}>
                  {editingModId ? 'Editar opción' : 'Nueva opción'}
                </Text>
              </View>
              <Pressable
                onPress={resetOptionForm}
                hitSlop={8}
                style={[styles.closeBtn, { backgroundColor: colors.surfaceSubtle }]}>
                <X size={17} color={colors.ink} />
              </Pressable>
            </View>

            <ScrollView
              style={styles.subSheetList}
              contentContainerStyle={styles.subSheetFormContent}
              keyboardShouldPersistTaps="handled"
              keyboardDismissMode="on-drag">
              <View style={styles.inlineInputs}>
                <TextInput
                  value={optName}
                  onChangeText={setOptName}
                  placeholder="Nombre (ej. Asada, Mixta, Queso extra)"
                  placeholderTextColor={colors.inkMuted}
                  returnKeyType="done"
                  style={[
                    styles.input,
                    styles.flexInput,
                    {
                      borderColor: colors.borderStrong,
                      backgroundColor: colors.surfaceSubtle,
                      color: colors.ink,
                    },
                  ]}
                />
                <TextInput
                  value={optPrice}
                  onChangeText={setOptPrice}
                  placeholder="+$0.00"
                  placeholderTextColor={colors.inkMuted}
                  keyboardType="decimal-pad"
                  inputAccessoryViewID={MOD_OPT_PRICE_ACCESSORY_ID}
                  style={[
                    styles.input,
                    styles.priceInput,
                    {
                      borderColor: colors.borderStrong,
                      backgroundColor: colors.surfaceSubtle,
                      color: colors.ink,
                    },
                  ]}
                />
              </View>

              <View style={styles.iconGroupBlock}>
                <Text style={[styles.stepperSub, { color: colors.inkSecondary }]}>
                  Ícono:{' '}
                  <Text style={{ color: colors.ink, fontWeight: '700' }}>
                    {MODIFIER_ICON_OPTIONS.find((ic) => ic.id === optIcon)?.label ??
                      'Automático'}
                  </Text>
                </Text>
                <View style={styles.iconGridRow}>
                  {MODIFIER_ICON_OPTIONS.map((ic) => {
                    const active = optIcon === ic.id;
                    const IconComp = renderModifierIconComponent(ic.id);
                    return (
                      <Pressable
                        key={ic.id}
                        accessibilityLabel={ic.label}
                        onPress={() => setOptIcon(ic.id)}
                        style={[
                          styles.iconOnlyBtn,
                          {
                            borderColor: active ? colors.primary : colors.borderStrong,
                            backgroundColor: active
                              ? colors.primarySoft
                              : colors.surfaceSubtle,
                          },
                        ]}>
                        <IconComp
                          size={18}
                          color={active ? colors.primary : colors.inkSecondary}
                        />
                      </Pressable>
                    );
                  })}
                </View>
              </View>

              <View style={styles.chipsWrap}>
                <Pressable
                  onPress={() => setOptDefault((v) => !v)}
                  style={[
                    styles.miniChip,
                    {
                      borderColor: optDefault ? colors.primary : colors.borderStrong,
                      backgroundColor: optDefault
                        ? colors.primarySoft
                        : colors.surfaceSubtle,
                    },
                  ]}>
                  <Text
                    style={[
                      styles.miniChipText,
                      { color: optDefault ? colors.primary : colors.ink },
                    ]}>
                    Por defecto
                  </Text>
                </Pressable>

                <Pressable
                  onPress={() => setOptAllergy((v) => !v)}
                  style={[
                    styles.miniChip,
                    {
                      borderColor: optAllergy ? colors.danger : colors.borderStrong,
                      backgroundColor: optAllergy
                        ? colors.dangerSoft
                        : colors.surfaceSubtle,
                    },
                  ]}>
                  <Text
                    style={[
                      styles.miniChipText,
                      { color: optAllergy ? colors.danger : colors.ink },
                    ]}>
                    Es alergia
                  </Text>
                </Pressable>

                <Pressable
                  onPress={() => void handlePickOptionPhoto()}
                  style={[
                    styles.miniChip,
                    styles.iconChip,
                    {
                      borderColor: optImageUrl ? colors.primary : colors.borderStrong,
                      backgroundColor: colors.surfaceSubtle,
                    },
                  ]}>
                  <ImagePlus size={13} color={colors.primary} />
                  <Text style={[styles.miniChipText, { color: colors.primary }]}>
                    {optImageUrl ? 'Cambiar foto' : 'Foto opcional'}
                  </Text>
                </Pressable>
                {optImageUrl ? (
                  <Pressable
                    onPress={() => setOptImageUrl('')}
                    style={[
                      styles.miniChip,
                      {
                        borderColor: colors.borderStrong,
                        backgroundColor: colors.surfaceSubtle,
                      },
                    ]}>
                    <Text style={[styles.miniChipText, { color: colors.danger }]}>
                      Quitar foto
                    </Text>
                  </Pressable>
                ) : null}
              </View>

              {validChildTargetGroups.length > 0 ? (
                <View style={styles.triggerBlock}>
                  <Pressable
                    onPress={() => setShowAdvancedOptionTrigger((v) => !v)}
                    style={styles.advancedToggleRow}>
                    <Text
                      style={[
                        styles.stepperSub,
                        { color: colors.primary, fontWeight: '700' },
                      ]}>
                      {optTriggersGroupId
                        ? `Abre subgrupo: ${
                            validChildTargetGroups.find((g) => g.id === optTriggersGroupId)
                              ?.name ?? 'Asignado'
                          }`
                        : 'Avanzado: hacer que esta opción abra un subgrupo'}
                    </Text>
                    {showAdvancedOptionTrigger ? (
                      <ChevronUp size={15} color={colors.primary} />
                    ) : (
                      <ChevronDown size={15} color={colors.primary} />
                    )}
                  </Pressable>
                  {showAdvancedOptionTrigger ? (
                    <View style={styles.chipsWrap}>
                      <Pressable
                        onPress={() => setOptTriggersGroupId(null)}
                        style={[
                          styles.miniChip,
                          {
                            borderColor: !optTriggersGroupId
                              ? colors.primary
                              : colors.borderStrong,
                            backgroundColor: !optTriggersGroupId
                              ? colors.primarySoft
                              : colors.surfaceSubtle,
                          },
                        ]}>
                        <Text
                          style={[
                            styles.miniChipText,
                            {
                              color: !optTriggersGroupId
                                ? colors.primary
                                : colors.inkSecondary,
                            },
                          ]}>
                          Ninguno
                        </Text>
                      </Pressable>
                      {validChildTargetGroups.map((og) => {
                        const active = optTriggersGroupId === og.id;
                        return (
                          <Pressable
                            key={og.id}
                            onPress={() => setOptTriggersGroupId(og.id)}
                            style={[
                              styles.miniChip,
                              {
                                borderColor: active ? colors.primary : colors.borderStrong,
                                backgroundColor: active
                                  ? colors.primarySoft
                                  : colors.surfaceSubtle,
                              },
                            ]}>
                            <Text
                              style={[
                                styles.miniChipText,
                                { color: active ? colors.primary : colors.inkSecondary },
                              ]}>
                              {og.name} ({formatGroupRuleLabel(og)})
                            </Text>
                          </Pressable>
                        );
                      })}
                    </View>
                  ) : null}
                </View>
              ) : null}
            </ScrollView>

            <View
              style={[
                styles.footer,
                { backgroundColor: colors.surface, borderTopColor: colors.border },
              ]}>
              <Pressable
                onPress={resetOptionForm}
                style={[
                  styles.cancelBtn,
                  {
                    borderColor: colors.borderStrong,
                    backgroundColor: colors.surfaceSubtle,
                  },
                ]}>
                <Text style={[styles.cancelText, { color: colors.inkSecondary }]}>
                  Cancelar
                </Text>
              </Pressable>
              <Pressable
                onPress={handleSaveOption}
                style={[styles.saveBtn, { backgroundColor: colors.primary }]}>
                <Check size={16} color="#FFFFFF" />
                <Text style={styles.saveText}>
                  {editingModId ? 'Guardar opción' : 'Agregar opción'}
                </Text>
              </Pressable>
            </View>
          </View>
        </View>
      ) : null}

      {/* Level-2 Parent-Trigger Picker (Bottom Sheet on phone, compact centered dialog on tablet/PC) */}
      {parentSheetOpen ? (
        <View
          style={[
            styles.subSheetOverlay,
            !isFullScreen && styles.subSheetOverlayCentered,
          ]}>
          <Pressable
            style={styles.subSheetDismiss}
            onPress={() => setParentSheetOpen(false)}
          />
          <View
            style={[
              styles.subSheetCard,
              !isFullScreen && styles.subSheetCardWide,
              {
                backgroundColor: colors.surface,
                borderColor: colors.borderStrong,
              },
            ]}>
            <View
              style={[
                styles.subSheetHeader,
                { borderBottomColor: colors.border },
              ]}>
              <View style={styles.headerTitleRow}>
                <GitBranch size={17} color={colors.primary} />
                <Text
                  style={[styles.subSheetTitle, { color: colors.ink }]}
                  numberOfLines={1}>
                  Opciones padre que abren este subgrupo
                </Text>
              </View>
              <Pressable
                onPress={() => setParentSheetOpen(false)}
                hitSlop={8}
                style={[styles.closeBtn, { backgroundColor: colors.surfaceSubtle }]}>
                <X size={17} color={colors.ink} />
              </Pressable>
            </View>

            <View style={styles.subSheetSearchWrap}>
              <View
                style={[
                  styles.subSheetSearchBar,
                  {
                    backgroundColor: colors.surfaceSubtle,
                    borderColor: colors.borderStrong,
                  },
                ]}>
                <Search size={15} color={colors.inkMuted} />
                <TextInput
                  value={parentSearch}
                  onChangeText={setParentSearch}
                  placeholder="Buscar grupo u opción (ej. Mixta, Limón...)"
                  placeholderTextColor={colors.inkMuted}
                  returnKeyType="done"
                  style={[styles.subSheetSearchInput, { color: colors.ink }]}
                />
                {parentSearch ? (
                  <Pressable onPress={() => setParentSearch('')} hitSlop={8}>
                    <X size={15} color={colors.inkMuted} />
                  </Pressable>
                ) : null}
              </View>
            </View>

            <ScrollView
              style={styles.subSheetList}
              contentContainerStyle={styles.subSheetListContent}
              keyboardShouldPersistTaps="handled"
              keyboardDismissMode="on-drag">
              {filteredParentGroups.length === 0 ? (
                <Text style={[styles.emptyHint, { color: colors.inkMuted }]}>
                  No se encontraron opciones con ese filtro.
                </Text>
              ) : (
                filteredParentGroups.map(({ group: pg, options }) => (
                  <View key={pg.id} style={styles.parentGroupBlock}>
                    <Text
                      style={[
                        styles.parentGroupLabel,
                        { color: colors.inkSecondary },
                      ]}>
                      {pg.name}
                    </Text>
                    <View style={styles.subSheetOptionsCol}>
                      {options.map(({ modifier: pm, otherTriggeredGroupName }) => {
                        const checked = draftParentModIds.includes(pm.id);
                        return (
                          <Pressable
                            key={pm.id}
                            onPress={() => toggleDraftParentModifier(pm.id)}
                            style={[
                              styles.subSheetRow,
                              {
                                borderColor: checked
                                  ? colors.primary
                                  : colors.border,
                                backgroundColor: checked
                                  ? colors.primarySoft
                                  : colors.surfaceSubtle,
                              },
                            ]}>
                            <View
                              style={[
                                styles.subSheetCheck,
                                {
                                  borderColor: checked
                                    ? colors.primary
                                    : colors.borderStrong,
                                  backgroundColor: checked
                                    ? colors.primary
                                    : colors.surface,
                                },
                              ]}>
                              {checked ? (
                                <Check size={12} color="#FFFFFF" strokeWidth={3} />
                              ) : null}
                            </View>
                            <View style={styles.subSheetRowInfo}>
                              <Text
                                style={[
                                  styles.optName,
                                  { color: checked ? colors.primary : colors.ink },
                                ]}>
                                {pm.name}
                              </Text>
                              {otherTriggeredGroupName && !checked ? (
                                <Text
                                  style={[
                                    styles.optMeta,
                                    { color: colors.warning },
                                  ]}>
                                  Hoy abre: {otherTriggeredGroupName} (se reemplazará)
                                </Text>
                              ) : null}
                            </View>
                          </Pressable>
                        );
                      })}
                    </View>
                  </View>
                ))
              )}
            </ScrollView>

            <View
              style={[
                styles.footer,
                { backgroundColor: colors.surface, borderTopColor: colors.border },
              ]}>
              <Pressable
                onPress={() => setParentSheetOpen(false)}
                style={[
                  styles.cancelBtn,
                  {
                    borderColor: colors.borderStrong,
                    backgroundColor: colors.surfaceSubtle,
                  },
                ]}>
                <Text style={[styles.cancelText, { color: colors.inkSecondary }]}>
                  Cancelar
                </Text>
              </Pressable>
              <Pressable
                onPress={() => {
                  setSelectedParentModIds(draftParentModIds);
                  setParentSheetOpen(false);
                }}
                style={[styles.saveBtn, { backgroundColor: colors.primary }]}>
                <Check size={16} color="#FFFFFF" />
                <Text style={styles.saveText}>
                  Aplicar ({draftParentModIds.length})
                </Text>
              </Pressable>
            </View>
          </View>
        </View>
      ) : null}
    </View>
  );

  if (isFullScreen) {
    return (
      <ModalSafeAreaView style={[styles.fullRoot, { backgroundColor: colors.surface }]}>
        <KeyboardAvoidingView
          style={styles.fullRoot}
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
          {content}
        </KeyboardAvoidingView>
        <NumericKeyboardAccessory nativeID={MOD_OPT_PRICE_ACCESSORY_ID} />
      </ModalSafeAreaView>
    );
  }

  return (
    <KeyboardAvoidingView
      style={styles.backdrop}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      {content}
      <NumericKeyboardAccessory nativeID={MOD_OPT_PRICE_ACCESSORY_ID} />
    </KeyboardAvoidingView>
  );
}

export function ModifierGroupEditorModal(props: ModifierGroupEditorModalProps) {
  const { width } = useWindowDimensions();
  const isFullScreen = width < 780;
  if (!props.visible) return null;
  return (
    <Modal
      visible={props.visible}
      animationType={isFullScreen ? 'slide' : 'fade'}
      transparent={!isFullScreen}
      presentationStyle={isFullScreen ? 'fullScreen' : 'overFullScreen'}
      onRequestClose={props.onClose}>
      <ModifierGroupEditorForm
        key={props.groupId ?? 'new-mod-group'}
        groupId={props.groupId}
        catalog={props.catalog}
        onClose={props.onClose}
        onAddGroup={props.onAddGroup}
        onUpdateGroup={props.onUpdateGroup}
        onAddModifier={props.onAddModifier}
        onUpdateModifier={props.onUpdateModifier}
        onDeleteModifier={props.onDeleteModifier}
        onSetGroupParentTriggers={props.onSetGroupParentTriggers}
        onToast={props.onToast}
      />
    </Modal>
  );
}

const styles = StyleSheet.create({
  fullRoot: { flex: 1 },
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.56)',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
  },
  sheet: { overflow: 'hidden' },
  sheetFull: { flex: 1 },
  sheetCard: {
    width: '100%',
    maxWidth: 640,
    maxHeight: '90%',
    borderRadius: 18,
    borderWidth: 1,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 14,
    borderBottomWidth: 1,
  },
  headerTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    flex: 1,
  },
  headerTitle: {
    fontSize: 16,
    fontWeight: '800',
  },
  closeBtn: {
    width: 34,
    height: 34,
    borderRadius: 999,
    alignItems: 'center',
    justifyContent: 'center',
  },
  body: {
    padding: 16,
    gap: 14,
  },
  card: {
    borderRadius: 14,
    borderWidth: 1,
    padding: 14,
    gap: 12,
  },
  sectionTitle: {
    fontSize: 15,
    fontWeight: '800',
  },
  label: {
    fontSize: 13,
    fontWeight: '700',
  },
  input: {
    borderWidth: 1,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 14,
  },
  modeRow: {
    flexDirection: 'row',
    gap: 10,
  },
  modeCard: {
    flex: 1,
    borderRadius: 12,
    borderWidth: 1.5,
    padding: 11,
    gap: 3,
  },
  modeCardTitle: {
    fontSize: 13.5,
    fontWeight: '800',
  },
  modeCardSub: {
    fontSize: 11.5,
  },
  limitsStack: {
    gap: 12,
  },
  stepperRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
    gap: 10,
  },
  stepperInfo: {
    flex: 1,
    minWidth: 150,
    gap: 2,
  },
  stepperTitle: {
    fontSize: 13.5,
    fontWeight: '700',
  },
  stepperSub: {
    fontSize: 12,
  },
  inlinePills: {
    flexDirection: 'row',
    gap: 6,
  },
  stepperControls: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  stepBtn: {
    width: 34,
    height: 34,
    borderRadius: 9,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepVal: {
    minWidth: 26,
    textAlign: 'center',
    fontSize: 16,
    fontWeight: '800',
  },
  depBox: {
    borderRadius: 11,
    borderWidth: 1,
    padding: 10,
    gap: 4,
  },
  depTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  depTitle: {
    fontSize: 12.5,
    fontWeight: '800',
  },
  depLine: {
    fontSize: 12,
    lineHeight: 17,
  },
  parentPickerStack: {
    gap: 8,
    marginTop: 4,
  },
  parentGroupBlock: {
    gap: 5,
  },
  parentGroupLabel: {
    fontSize: 11.5,
    fontWeight: '800',
    textTransform: 'uppercase',
  },
  iconGroupBlock: {
    gap: 6,
  },
  advancedToggleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    paddingVertical: 4,
  },
  selectedParentPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 9,
    paddingVertical: 5,
    borderRadius: 999,
    borderWidth: 1,
  },
  openPickerBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
    paddingHorizontal: 12,
    paddingVertical: 9,
    borderRadius: 10,
    borderWidth: 1,
  },
  openPickerBtnText: {
    fontSize: 13,
    fontWeight: '800',
  },
  optIconBadge: {
    width: 34,
    height: 34,
    borderRadius: 8,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  iconGridRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  iconOnlyBtn: {
    width: 40,
    height: 40,
    borderRadius: 10,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
  },
  subSheetOverlay: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    backgroundColor: 'rgba(15, 23, 42, 0.56)',
    justifyContent: 'flex-end',
    alignItems: 'center',
  },
  subSheetOverlayCentered: {
    justifyContent: 'center',
    padding: 20,
  },
  optionsCardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  addOptPillBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 9,
  },
  addOptPillText: {
    color: '#FFFFFF',
    fontSize: 12.5,
    fontWeight: '800',
  },
  subSheetFormContent: {
    padding: 16,
    gap: 12,
  },
  subSheetDismiss: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
  },
  subSheetCard: {
    width: '100%',
    maxHeight: '82%',
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    borderWidth: 1,
    overflow: 'hidden',
  },
  subSheetCardWide: {
    maxWidth: 480,
    borderRadius: 18,
  },
  subSheetHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 13,
    borderBottomWidth: 1,
    gap: 8,
  },
  subSheetTitle: {
    fontSize: 15,
    fontWeight: '800',
    flex: 1,
  },
  subSheetSearchWrap: {
    paddingHorizontal: 16,
    paddingTop: 12,
    paddingBottom: 6,
  },
  subSheetSearchBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    borderWidth: 1,
    borderRadius: 10,
    paddingHorizontal: 10,
    paddingVertical: 7,
  },
  subSheetSearchInput: {
    flex: 1,
    fontSize: 13.5,
    paddingVertical: 2,
  },
  subSheetList: {
    maxHeight: 360,
  },
  subSheetListContent: {
    paddingHorizontal: 16,
    paddingVertical: 10,
    gap: 12,
  },
  subSheetOptionsCol: {
    gap: 7,
  },
  subSheetRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderRadius: 10,
    borderWidth: 1,
  },
  subSheetCheck: {
    width: 20,
    height: 20,
    borderRadius: 5,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
  },
  subSheetRowInfo: {
    flex: 1,
    gap: 2,
  },
  emptyHint: {
    fontSize: 12.5,
  },
  optionsList: {
    gap: 8,
  },
  optRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    borderRadius: 11,
    borderWidth: 1,
    padding: 10,
  },
  optThumb: {
    width: 34,
    height: 34,
    borderRadius: 8,
  },
  optInfo: {
    flex: 1,
    gap: 2,
  },
  optTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 6,
  },
  optName: {
    fontSize: 14,
    fontWeight: '700',
  },
  optMeta: {
    fontSize: 12,
  },
  badge: {
    fontSize: 10.5,
    fontWeight: '800',
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 6,
  },
  allergyBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 6,
  },
  allergyText: {
    fontSize: 10,
    fontWeight: '800',
  },
  iconActionBtn: {
    width: 32,
    height: 32,
    borderRadius: 8,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  subForm: {
    borderRadius: 12,
    borderWidth: 1,
    padding: 12,
    gap: 10,
  },
  subFormHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  clearEditText: {
    fontSize: 12.5,
    fontWeight: '700',
  },
  inlineInputs: {
    flexDirection: 'row',
    gap: 8,
  },
  flexInput: {
    flex: 1,
  },
  priceInput: {
    width: 96,
  },
  chipsWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 7,
  },
  miniChip: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 9,
    borderWidth: 1,
  },
  iconChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  miniChipText: {
    fontSize: 12,
    fontWeight: '700',
  },
  triggerBlock: {
    gap: 6,
  },
  addOptBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 10,
    borderRadius: 10,
  },
  addOptBtnText: {
    color: '#FFFFFF',
    fontSize: 13.5,
    fontWeight: '800',
  },
  footer: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'flex-end',
    gap: 10,
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderTopWidth: 1,
  },
  cancelBtn: {
    paddingHorizontal: 16,
    paddingVertical: 11,
    borderRadius: 10,
    borderWidth: 1,
  },
  cancelText: {
    fontSize: 14,
    fontWeight: '700',
  },
  saveBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 18,
    paddingVertical: 11,
    borderRadius: 10,
  },
  saveText: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '800',
  },
});
