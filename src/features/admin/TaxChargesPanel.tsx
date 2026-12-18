import {
  Check,
  ChevronDown,
  ChevronUp,
  Percent,
  Plus,
  Search,
  Trash2,
  X,
} from 'lucide-react-native';
import { useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { Switch } from 'react-native-paper';
import type {
  SeedCategory,
  SeedDiningOption,
  SeedPaymentMethod,
  SeedProductMeta,
} from '@/data/seed/taqueriaSeed';
import { formatBpsPercent, parsePercentToBps } from '@/domain/pricing/channelFees';
import type { TaxChargeRule, TaxChargeScope } from '@/domain/pricing/taxCharges';
import type { TaxType } from '@/domain/types';
import { useAppTheme } from '@/ui/useAppTheme';

interface TaxChargesPanelProps {
  rules: readonly TaxChargeRule[];
  categories: readonly SeedCategory[];
  products: readonly SeedProductMeta[];
  paymentMethods: readonly SeedPaymentMethod[];
  diningOptions: readonly SeedDiningOption[];
  onAddRule: (rule: Omit<TaxChargeRule, 'id'>) => void;
  onUpdateRule: (ruleId: string, patch: Partial<Omit<TaxChargeRule, 'id'>>) => void;
  onDeleteRule: (ruleId: string) => void;
  onToast: (message: string) => void;
}

interface RuleDraft {
  name: string;
  rateInput: string;
  taxType: TaxType;
  isActive: boolean;
  scope: TaxChargeScope;
  categoryIds: string[];
  productIds: string[];
  excludedProductIds: string[];
  paymentMethodIds: string[];
  diningOptionIds: string[];
}

function createEmptyDraft(): RuleDraft {
  return {
    name: '',
    rateInput: '',
    taxType: 'ADDED',
    isActive: true,
    scope: 'ALL_ITEMS',
    categoryIds: [],
    productIds: [],
    excludedProductIds: [],
    paymentMethodIds: [],
    diningOptionIds: [],
  };
}

function ruleToDraft(rule: TaxChargeRule): RuleDraft {
  const pct = rule.rateBps / 100;
  return {
    name: rule.name,
    rateInput: pct > 0 ? String(Number(pct.toFixed(2))) : '',
    taxType: rule.taxType,
    isActive: rule.isActive,
    scope: rule.scope,
    categoryIds: [...rule.categoryIds],
    productIds: [...rule.productIds],
    excludedProductIds: [...rule.excludedProductIds],
    paymentMethodIds: [...rule.paymentMethodIds],
    diningOptionIds: [...rule.diningOptionIds],
  };
}

function toggleId(list: readonly string[], id: string): string[] {
  return list.includes(id) ? list.filter((x) => x !== id) : [...list, id];
}

function RuleEditorForm({
  draft,
  onChange,
  categories,
  products,
  paymentMethods,
  diningOptions,
  onCancel,
  onSave,
  onDelete,
  saveLabel,
}: {
  draft: RuleDraft;
  onChange: (next: RuleDraft) => void;
  categories: readonly SeedCategory[];
  products: readonly SeedProductMeta[];
  paymentMethods: readonly SeedPaymentMethod[];
  diningOptions: readonly SeedDiningOption[];
  onCancel: () => void;
  onSave: () => void;
  onDelete?: () => void;
  saveLabel: string;
}) {
  const { colors } = useAppTheme();
  const [showExcludePicker, setShowExcludePicker] = useState(
    draft.excludedProductIds.length > 0
  );
  const [productQuery, setProductQuery] = useState('');

  const activePaymentMethods = paymentMethods.filter((m) => m.isActive !== false);
  const activeDiningOptions = diningOptions.filter((d) => d.isActive !== false);
  const normalizedQuery = productQuery.trim().toLowerCase();
  const filteredProducts = normalizedQuery
    ? products.filter((p) =>
        p.product.name.toLowerCase().includes(normalizedQuery)
      )
    : products;

  // Candidate products for exclusion: all products if ALL_ITEMS, or products in chosen categories if CATEGORIES
  const exclusionCandidates =
    draft.scope === 'CATEGORIES' && draft.categoryIds.length > 0
      ? filteredProducts.filter(
          (p) =>
            p.product.categoryId !== null &&
            draft.categoryIds.includes(p.product.categoryId)
        )
      : filteredProducts;

  return (
    <View style={styles.editorStack}>
      <View style={styles.twoColRow}>
        <View style={styles.nameCol}>
          <Text style={[styles.fieldLabel, { color: colors.inkSecondary }]}>
            Nombre
          </Text>
          <TextInput
            value={draft.name}
            onChangeText={(name) => onChange({ ...draft, name })}
            placeholder="Ej. IVA, IEPS, Servicio, Comisión"
            placeholderTextColor={colors.inkMuted}
            style={[
              styles.input,
              {
                borderColor: colors.borderStrong,
                backgroundColor: colors.surface,
                color: colors.ink,
              },
            ]}
          />
        </View>
        <View style={styles.rateCol}>
          <Text style={[styles.fieldLabel, { color: colors.inkSecondary }]}>
            Tasa (%)
          </Text>
          <View
            style={[
              styles.percentWrap,
              { borderColor: colors.borderStrong, backgroundColor: colors.surface },
            ]}>
            <TextInput
              value={draft.rateInput}
              onChangeText={(rateInput) => onChange({ ...draft, rateInput })}
              placeholder="16"
              placeholderTextColor={colors.inkMuted}
              keyboardType="decimal-pad"
              style={[styles.percentInput, { color: colors.ink }]}
            />
            <Percent size={14} color={colors.inkMuted} />
          </View>
        </View>
      </View>

      <View style={styles.fieldBlock}>
        <Text style={[styles.fieldLabel, { color: colors.inkSecondary }]}>
          Tipo de cálculo
        </Text>
        <View style={styles.pillRow}>
          {(
            [
              { id: 'ADDED', label: 'Añadido al precio' },
              { id: 'INCLUDED', label: 'Incluido en el precio' },
            ] as const
          ).map((opt) => {
            const active = draft.taxType === opt.id;
            return (
              <Pressable
                key={opt.id}
                onPress={() => onChange({ ...draft, taxType: opt.id })}
                style={[
                  styles.chip,
                  {
                    borderColor: active ? colors.primary : colors.borderStrong,
                    backgroundColor: active ? colors.primary : colors.surface,
                  },
                ]}>
                <Text
                  style={[
                    styles.chipText,
                    { color: active ? '#FFFFFF' : colors.ink },
                  ]}>
                  {opt.label}
                </Text>
              </Pressable>
            );
          })}
        </View>
      </View>

      <View style={styles.fieldBlock}>
        <Text style={[styles.fieldLabel, { color: colors.inkSecondary }]}>
          Aplicar a
        </Text>
        <View style={styles.pillRow}>
          {(
            [
              { id: 'ALL_ITEMS', label: 'Todos los artículos' },
              { id: 'CATEGORIES', label: 'Por categorías' },
              { id: 'PRODUCTS', label: 'Artículos específicos' },
            ] as const
          ).map((opt) => {
            const active = draft.scope === opt.id;
            return (
              <Pressable
                key={opt.id}
                onPress={() => onChange({ ...draft, scope: opt.id })}
                style={[
                  styles.chip,
                  {
                    borderColor: active ? colors.primary : colors.borderStrong,
                    backgroundColor: active ? colors.primary : colors.surface,
                  },
                ]}>
                <Text
                  style={[
                    styles.chipText,
                    { color: active ? '#FFFFFF' : colors.ink },
                  ]}>
                  {opt.label}
                </Text>
              </Pressable>
            );
          })}
        </View>
      </View>

      {draft.scope === 'CATEGORIES' ? (
        <View
          style={[
            styles.subPickerBox,
            { backgroundColor: colors.surface, borderColor: colors.border },
          ]}>
          <Text style={[styles.subPickerTitle, { color: colors.ink }]}>
            Selecciona categorías ({draft.categoryIds.length})
          </Text>
          <View style={styles.pillRow}>
            {categories.map((cat) => {
              const active = draft.categoryIds.includes(cat.id);
              return (
                <Pressable
                  key={cat.id}
                  onPress={() =>
                    onChange({
                      ...draft,
                      categoryIds: toggleId(draft.categoryIds, cat.id),
                    })
                  }
                  style={[
                    styles.checkChip,
                    {
                      borderColor: active ? colors.primary : colors.borderStrong,
                      backgroundColor: active
                        ? colors.primarySoft
                        : colors.surfaceSubtle,
                    },
                  ]}>
                  <View
                    style={[
                      styles.tinyBox,
                      {
                        borderColor: active ? colors.primary : colors.borderStrong,
                        backgroundColor: active ? colors.primary : colors.surface,
                      },
                    ]}>
                    {active ? <Check size={10} color="#FFFFFF" strokeWidth={3} /> : null}
                  </View>
                  <Text
                    style={[
                      styles.chipText,
                      { color: active ? colors.primary : colors.ink },
                    ]}>
                    {cat.name}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        </View>
      ) : null}

      {draft.scope === 'PRODUCTS' ? (
        <View
          style={[
            styles.subPickerBox,
            { backgroundColor: colors.surface, borderColor: colors.border },
          ]}>
          <Text style={[styles.subPickerTitle, { color: colors.ink }]}>
            Selecciona artículos ({draft.productIds.length})
          </Text>
          {products.length > 6 ? (
            <View
              style={[
                styles.searchWrap,
                { borderColor: colors.borderStrong, backgroundColor: colors.surfaceSubtle },
              ]}>
              <Search size={14} color={colors.inkMuted} />
              <TextInput
                value={productQuery}
                onChangeText={setProductQuery}
                placeholder="Buscar artículo..."
                placeholderTextColor={colors.inkMuted}
                style={[styles.searchInput, { color: colors.ink }]}
              />
            </View>
          ) : null}
          <View style={styles.pillRow}>
            {filteredProducts.map((meta) => {
              const active = draft.productIds.includes(meta.product.id);
              return (
                <Pressable
                  key={meta.product.id}
                  onPress={() =>
                    onChange({
                      ...draft,
                      productIds: toggleId(draft.productIds, meta.product.id),
                    })
                  }
                  style={[
                    styles.checkChip,
                    {
                      borderColor: active ? colors.primary : colors.borderStrong,
                      backgroundColor: active
                        ? colors.primarySoft
                        : colors.surfaceSubtle,
                    },
                  ]}>
                  <View
                    style={[
                      styles.tinyBox,
                      {
                        borderColor: active ? colors.primary : colors.borderStrong,
                        backgroundColor: active ? colors.primary : colors.surface,
                      },
                    ]}>
                    {active ? <Check size={10} color="#FFFFFF" strokeWidth={3} /> : null}
                  </View>
                  <Text
                    style={[
                      styles.chipText,
                      { color: active ? colors.primary : colors.ink },
                    ]}>
                    {meta.product.name}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        </View>
      ) : null}

      {draft.scope !== 'PRODUCTS' ? (
        <View style={styles.fieldBlock}>
          <Pressable
            onPress={() => setShowExcludePicker((v) => !v)}
            style={styles.excludeToggleRow}>
            <Text style={[styles.fieldLabel, { color: colors.inkSecondary }]}>
              Omitir artículos específicos
              {draft.excludedProductIds.length > 0
                ? ` (${draft.excludedProductIds.length} omitidos)`
                : ' (opcional)'}
            </Text>
            {showExcludePicker ? (
              <ChevronUp size={15} color={colors.inkSecondary} />
            ) : (
              <ChevronDown size={15} color={colors.inkSecondary} />
            )}
          </Pressable>

          {showExcludePicker ? (
            <View
              style={[
                styles.subPickerBox,
                { backgroundColor: colors.surface, borderColor: colors.border },
              ]}>
              <Text style={[styles.hintText, { color: colors.inkMuted }]}>
                Los artículos marcados aquí quedarán exentos de esta regla.
              </Text>
              {products.length > 6 ? (
                <View
                  style={[
                    styles.searchWrap,
                    {
                      borderColor: colors.borderStrong,
                      backgroundColor: colors.surfaceSubtle,
                    },
                  ]}>
                  <Search size={14} color={colors.inkMuted} />
                  <TextInput
                    value={productQuery}
                    onChangeText={setProductQuery}
                    placeholder="Buscar artículo a omitir..."
                    placeholderTextColor={colors.inkMuted}
                    style={[styles.searchInput, { color: colors.ink }]}
                  />
                </View>
              ) : null}
              <View style={styles.pillRow}>
                {exclusionCandidates.map((meta) => {
                  const excluded = draft.excludedProductIds.includes(meta.product.id);
                  return (
                    <Pressable
                      key={meta.product.id}
                      onPress={() =>
                        onChange({
                          ...draft,
                          excludedProductIds: toggleId(
                            draft.excludedProductIds,
                            meta.product.id
                          ),
                        })
                      }
                      style={[
                        styles.checkChip,
                        {
                          borderColor: excluded ? colors.danger : colors.borderStrong,
                          backgroundColor: excluded
                            ? colors.dangerSoft
                            : colors.surfaceSubtle,
                        },
                      ]}>
                      {excluded ? <X size={12} color={colors.danger} /> : null}
                      <Text
                        style={[
                          styles.chipText,
                          { color: excluded ? colors.danger : colors.ink },
                        ]}>
                        {meta.product.name}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
            </View>
          ) : null}
        </View>
      ) : null}

      <View style={styles.fieldBlock}>
        <Text style={[styles.fieldLabel, { color: colors.inkSecondary }]}>
          Activar en métodos de pago
        </Text>
        <View style={styles.pillRow}>
          <Pressable
            onPress={() => onChange({ ...draft, paymentMethodIds: [] })}
            style={[
              styles.chip,
              {
                borderColor:
                  draft.paymentMethodIds.length === 0
                    ? colors.primary
                    : colors.borderStrong,
                backgroundColor:
                  draft.paymentMethodIds.length === 0 ? colors.primary : colors.surface,
              },
            ]}>
            <Text
              style={[
                styles.chipText,
                { color: draft.paymentMethodIds.length === 0 ? '#FFFFFF' : colors.ink },
              ]}>
              Todos los pagos
            </Text>
          </Pressable>
          {activePaymentMethods.map((pm) => {
            const active = draft.paymentMethodIds.includes(pm.id);
            return (
              <Pressable
                key={pm.id}
                onPress={() =>
                  onChange({
                    ...draft,
                    paymentMethodIds: toggleId(draft.paymentMethodIds, pm.id),
                  })
                }
                style={[
                  styles.chip,
                  {
                    borderColor: active ? colors.primary : colors.borderStrong,
                    backgroundColor: active ? colors.primarySoft : colors.surface,
                  },
                ]}>
                <Text
                  style={[
                    styles.chipText,
                    { color: active ? colors.primary : colors.ink },
                  ]}>
                  {pm.name}
                </Text>
              </Pressable>
            );
          })}
        </View>
        {draft.paymentMethodIds.length > 0 ? (
          <Text style={[styles.hintText, { color: colors.inkMuted }]}>
            Se aplicará automáticamente en la pantalla de cobro al elegir ese método.
          </Text>
        ) : null}
      </View>

      <View style={styles.fieldBlock}>
        <Text style={[styles.fieldLabel, { color: colors.inkSecondary }]}>
          Activar en tipos de pedido
        </Text>
        <View style={styles.pillRow}>
          <Pressable
            onPress={() => onChange({ ...draft, diningOptionIds: [] })}
            style={[
              styles.chip,
              {
                borderColor:
                  draft.diningOptionIds.length === 0
                    ? colors.primary
                    : colors.borderStrong,
                backgroundColor:
                  draft.diningOptionIds.length === 0 ? colors.primary : colors.surface,
              },
            ]}>
            <Text
              style={[
                styles.chipText,
                { color: draft.diningOptionIds.length === 0 ? '#FFFFFF' : colors.ink },
              ]}>
              Todos los canales
            </Text>
          </Pressable>
          {activeDiningOptions.map((opt) => {
            const active = draft.diningOptionIds.includes(opt.id);
            return (
              <Pressable
                key={opt.id}
                onPress={() =>
                  onChange({
                    ...draft,
                    diningOptionIds: toggleId(draft.diningOptionIds, opt.id),
                  })
                }
                style={[
                  styles.chip,
                  {
                    borderColor: active ? colors.primary : colors.borderStrong,
                    backgroundColor: active ? colors.primarySoft : colors.surface,
                  },
                ]}>
                <Text
                  style={[
                    styles.chipText,
                    { color: active ? colors.primary : colors.ink },
                  ]}>
                  {opt.name}
                </Text>
              </Pressable>
            );
          })}
        </View>
      </View>

      <View style={styles.editorFooter}>
        <View style={styles.footerLeft}>
          {onDelete ? (
            <Pressable
              onPress={onDelete}
              style={[styles.dangerIconBtn, { borderColor: colors.dangerBorder }]}>
              <Trash2 size={15} color={colors.danger} />
            </Pressable>
          ) : null}
        </View>
        <View style={styles.footerRight}>
          <Pressable
            onPress={onCancel}
            style={[styles.secondaryBtn, { borderColor: colors.borderStrong }]}>
            <Text style={[styles.secondaryBtnText, { color: colors.ink }]}>
              Cancelar
            </Text>
          </Pressable>
          <Pressable
            onPress={onSave}
            style={[styles.primaryBtn, { backgroundColor: colors.primary }]}>
            <Text style={styles.primaryBtnText}>{saveLabel}</Text>
          </Pressable>
        </View>
      </View>
    </View>
  );
}

export function TaxChargesPanel({
  rules,
  categories,
  products,
  paymentMethods,
  diningOptions,
  onAddRule,
  onUpdateRule,
  onDeleteRule,
  onToast,
}: TaxChargesPanelProps) {
  const { colors } = useAppTheme();
  const [creating, setCreating] = useState(false);
  const [newDraft, setNewDraft] = useState<RuleDraft>(() => createEmptyDraft());
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editDraft, setEditDraft] = useState<RuleDraft>(() => createEmptyDraft());

  const validateAndCommit = (
    draft: RuleDraft,
    commit: (payload: Omit<TaxChargeRule, 'id'>) => void
  ): boolean => {
    const cleanName = draft.name.trim();
    const rateBps = parsePercentToBps(draft.rateInput);
    if (!cleanName) {
      onToast('Escribe un nombre (ej. IVA, Servicio o Comisión).');
      return false;
    }
    if (rateBps <= 0) {
      onToast('Ingresa una tasa mayor a 0%.');
      return false;
    }
    if (draft.scope === 'CATEGORIES' && draft.categoryIds.length === 0) {
      onToast('Selecciona al menos una categoría.');
      return false;
    }
    if (draft.scope === 'PRODUCTS' && draft.productIds.length === 0) {
      onToast('Selecciona al menos un artículo.');
      return false;
    }
    commit({
      name: cleanName,
      rateBps,
      taxType: draft.taxType,
      isActive: draft.isActive,
      scope: draft.scope,
      categoryIds: draft.scope === 'CATEGORIES' ? draft.categoryIds : [],
      productIds: draft.scope === 'PRODUCTS' ? draft.productIds : [],
      excludedProductIds: draft.scope === 'PRODUCTS' ? [] : draft.excludedProductIds,
      paymentMethodIds: draft.paymentMethodIds,
      diningOptionIds: draft.diningOptionIds,
    });
    return true;
  };

  const describeRule = (rule: TaxChargeRule): string => {
    const parts: string[] = [
      formatBpsPercent(rule.rateBps),
      rule.taxType === 'ADDED' ? 'Añadido' : 'Incluido',
    ];
    if (rule.scope === 'ALL_ITEMS') {
      parts.push(
        rule.excludedProductIds.length > 0
          ? `Todos (${rule.excludedProductIds.length} omit.)`
          : 'Todos los artículos'
      );
    } else if (rule.scope === 'CATEGORIES') {
      const catNames = rule.categoryIds
        .map((id) => categories.find((c) => c.id === id)?.name)
        .filter(Boolean);
      parts.push(catNames.length > 0 ? catNames.join(', ') : 'Categorías');
    } else {
      parts.push(
        `${rule.productIds.length} ${rule.productIds.length === 1 ? 'artículo' : 'artículos'}`
      );
    }
    if (rule.paymentMethodIds.length > 0) {
      const pmNames = rule.paymentMethodIds
        .map((id) => paymentMethods.find((m) => m.id === id)?.name)
        .filter(Boolean);
      if (pmNames.length > 0) {
        parts.push(`Solo ${pmNames.join(' / ')}`);
      }
    }
    if (rule.diningOptionIds.length > 0) {
      const doNames = rule.diningOptionIds
        .map((id) => diningOptions.find((d) => d.id === id)?.name)
        .filter(Boolean);
      if (doNames.length > 0) {
        parts.push(doNames.join(' / '));
      }
    }
    return parts.join(' · ');
  };

  return (
    <View
      style={[
        styles.card,
        { backgroundColor: colors.surface, borderColor: colors.border },
      ]}>
      <View style={styles.cardHeaderRow}>
        <View style={styles.cardTitleCol}>
          <Text style={[styles.cardTitle, { color: colors.ink }]}>
            Impuestos y cargos
          </Text>
          <Text style={[styles.cardSub, { color: colors.inkSecondary }]}>
            Crea reglas como IVA, IEPS, servicio o comisiones con tu propio nombre. Elige
            categorías o artículos, omite los que quieras y decide en qué método de pago o
            tipo de pedido se activan.
          </Text>
        </View>
        <Pressable
          onPress={() => {
            setCreating((v) => !v);
            setEditingId(null);
            setNewDraft(createEmptyDraft());
          }}
          style={[styles.addBtn, { backgroundColor: colors.primary }]}>
          <Plus size={15} color="#FFFFFF" />
          <Text style={styles.addBtnText}>Agregar</Text>
        </Pressable>
      </View>

      {creating ? (
        <View
          style={[
            styles.formBox,
            { backgroundColor: colors.surfaceSubtle, borderColor: colors.primaryBorder },
          ]}>
          <Text style={[styles.formTitle, { color: colors.ink }]}>
            Nuevo impuesto o cargo
          </Text>
          <RuleEditorForm
            draft={newDraft}
            onChange={setNewDraft}
            categories={categories}
            products={products}
            paymentMethods={paymentMethods}
            diningOptions={diningOptions}
            saveLabel="Crear regla"
            onCancel={() => {
              setCreating(false);
              setNewDraft(createEmptyDraft());
            }}
            onSave={() => {
              const ok = validateAndCommit(newDraft, (payload) => {
                onAddRule(payload);
                onToast(`"${payload.name}" creado`);
              });
              if (ok) {
                setCreating(false);
                setNewDraft(createEmptyDraft());
              }
            }}
          />
        </View>
      ) : null}

      {rules.length === 0 && !creating ? (
        <View
          style={[
            styles.emptyBox,
            { backgroundColor: colors.surfaceSubtle, borderColor: colors.border },
          ]}>
          <Percent size={24} color={colors.inkMuted} />
          <Text style={[styles.emptyTitle, { color: colors.ink }]}>
            Sin impuestos ni cargos configurados
          </Text>
          <Text style={[styles.emptySub, { color: colors.inkSecondary }]}>
            Toca &quot;Agregar&quot; para crear un IVA (16%), servicio o comisión
            personalizada y elegir exactamente a qué productos aplica.
          </Text>
        </View>
      ) : (
        <View style={styles.listStack}>
          {rules.map((rule) => {
            const isExpanded = editingId === rule.id;
            return (
              <View
                key={rule.id}
                style={[
                  styles.ruleCard,
                  {
                    borderColor: isExpanded ? colors.primary : colors.border,
                    backgroundColor: colors.surfaceSubtle,
                  },
                ]}>
                <View style={styles.ruleTopRow}>
                  <Pressable
                    onPress={() => {
                      if (isExpanded) {
                        setEditingId(null);
                      } else {
                        setCreating(false);
                        setEditingId(rule.id);
                        setEditDraft(ruleToDraft(rule));
                      }
                    }}
                    style={styles.ruleLeftPress}>
                    <View
                      style={[
                        styles.rateBadge,
                        {
                          backgroundColor: rule.isActive
                            ? colors.primarySoft
                            : colors.surfaceMuted,
                        },
                      ]}>
                      <Text
                        style={[
                          styles.rateBadgeText,
                          { color: rule.isActive ? colors.primary : colors.inkMuted },
                        ]}>
                        {formatBpsPercent(rule.rateBps)}
                      </Text>
                    </View>
                    <View style={styles.ruleInfoCol}>
                      <Text
                        style={[
                          styles.ruleName,
                          { color: rule.isActive ? colors.ink : colors.inkMuted },
                        ]}>
                        {rule.name}
                      </Text>
                      <Text
                        style={[styles.ruleMeta, { color: colors.inkSecondary }]}
                        numberOfLines={2}>
                        {describeRule(rule)}
                      </Text>
                    </View>
                  </Pressable>

                  <View style={styles.ruleRight}>
                    <Switch
                      value={rule.isActive}
                      onValueChange={(val) => {
                        onUpdateRule(rule.id, { isActive: val });
                        onToast(
                          val ? `"${rule.name}" activado` : `"${rule.name}" desactivado`
                        );
                      }}
                      color={colors.primary}
                    />
                    <Pressable
                      onPress={() => {
                        if (isExpanded) {
                          setEditingId(null);
                        } else {
                          setCreating(false);
                          setEditingId(rule.id);
                          setEditDraft(ruleToDraft(rule));
                        }
                      }}
                      style={[styles.expandBtn, { borderColor: colors.borderStrong }]}
                      hitSlop={6}>
                      {isExpanded ? (
                        <ChevronUp size={16} color={colors.ink} />
                      ) : (
                        <ChevronDown size={16} color={colors.ink} />
                      )}
                    </Pressable>
                  </View>
                </View>

                {isExpanded ? (
                  <View style={[styles.editorWrap, { borderTopColor: colors.border }]}>
                    <RuleEditorForm
                      draft={editDraft}
                      onChange={setEditDraft}
                      categories={categories}
                      products={products}
                      paymentMethods={paymentMethods}
                      diningOptions={diningOptions}
                      saveLabel="Guardar"
                      onCancel={() => setEditingId(null)}
                      onDelete={() => {
                        onDeleteRule(rule.id);
                        setEditingId(null);
                        onToast(`"${rule.name}" eliminado`);
                      }}
                      onSave={() => {
                        const ok = validateAndCommit(editDraft, (payload) => {
                          onUpdateRule(rule.id, payload);
                          onToast(`"${payload.name}" actualizado`);
                        });
                        if (ok) setEditingId(null);
                      }}
                    />
                  </View>
                ) : null}
              </View>
            );
          })}
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    borderWidth: 1,
    borderRadius: 14,
    padding: 16,
    gap: 14,
  },
  cardHeaderRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: 12,
  },
  cardTitleCol: {
    flex: 1,
    gap: 3,
  },
  cardTitle: {
    fontSize: 16,
    fontWeight: '800',
  },
  cardSub: {
    fontSize: 12,
    lineHeight: 17,
  },
  addBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 9,
  },
  addBtnText: {
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '800',
  },
  formBox: {
    borderWidth: 1,
    borderRadius: 12,
    padding: 14,
    gap: 10,
  },
  formTitle: {
    fontSize: 14,
    fontWeight: '800',
  },
  editorStack: {
    gap: 12,
  },
  twoColRow: {
    flexDirection: 'row',
    gap: 10,
  },
  nameCol: {
    flex: 1,
    gap: 5,
  },
  rateCol: {
    width: 112,
    gap: 5,
  },
  fieldBlock: {
    gap: 6,
  },
  fieldLabel: {
    fontSize: 12,
    fontWeight: '700',
  },
  input: {
    borderWidth: 1,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 9,
    fontSize: 14,
    fontWeight: '600',
  },
  percentWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    borderRadius: 10,
    paddingHorizontal: 10,
    minHeight: 40,
    gap: 4,
  },
  percentInput: {
    flex: 1,
    fontSize: 15,
    fontWeight: '800',
    paddingVertical: 6,
  },
  pillRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 7,
  },
  chip: {
    paddingHorizontal: 11,
    paddingVertical: 7,
    borderRadius: 9,
    borderWidth: 1,
  },
  checkChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 9,
    borderWidth: 1,
  },
  tinyBox: {
    width: 16,
    height: 16,
    borderRadius: 4,
    borderWidth: 1.25,
    alignItems: 'center',
    justifyContent: 'center',
  },
  chipText: {
    fontSize: 12,
    fontWeight: '700',
  },
  subPickerBox: {
    borderWidth: 1,
    borderRadius: 10,
    padding: 10,
    gap: 8,
  },
  subPickerTitle: {
    fontSize: 12,
    fontWeight: '800',
  },
  searchWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    borderRadius: 8,
    paddingHorizontal: 10,
    gap: 6,
  },
  searchInput: {
    flex: 1,
    fontSize: 13,
    paddingVertical: 6,
  },
  excludeToggleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 2,
  },
  hintText: {
    fontSize: 11,
    lineHeight: 15,
  },
  editorFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    marginTop: 2,
  },
  footerLeft: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  footerRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  primaryBtn: {
    paddingHorizontal: 15,
    paddingVertical: 9,
    borderRadius: 9,
    alignItems: 'center',
    justifyContent: 'center',
  },
  primaryBtnText: {
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '800',
  },
  secondaryBtn: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 9,
    borderWidth: 1,
  },
  secondaryBtnText: {
    fontSize: 12,
    fontWeight: '700',
  },
  dangerIconBtn: {
    width: 36,
    height: 36,
    borderRadius: 9,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  emptyBox: {
    borderWidth: 1,
    borderRadius: 12,
    padding: 22,
    alignItems: 'center',
    gap: 6,
  },
  emptyTitle: {
    fontSize: 14,
    fontWeight: '800',
    marginTop: 2,
  },
  emptySub: {
    fontSize: 12,
    textAlign: 'center',
    lineHeight: 17,
    maxWidth: 360,
  },
  listStack: {
    gap: 8,
  },
  ruleCard: {
    borderWidth: 1,
    borderRadius: 12,
    overflow: 'hidden',
  },
  ruleTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: 11,
    gap: 10,
  },
  ruleLeftPress: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  rateBadge: {
    minWidth: 48,
    paddingHorizontal: 8,
    paddingVertical: 7,
    borderRadius: 9,
    alignItems: 'center',
    justifyContent: 'center',
  },
  rateBadgeText: {
    fontSize: 13,
    fontWeight: '900',
    fontVariant: ['tabular-nums'],
  },
  ruleInfoCol: {
    flex: 1,
    gap: 2,
  },
  ruleName: {
    fontSize: 14,
    fontWeight: '800',
  },
  ruleMeta: {
    fontSize: 12,
    lineHeight: 16,
  },
  ruleRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  expandBtn: {
    width: 30,
    height: 30,
    borderRadius: 8,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  editorWrap: {
    borderTopWidth: StyleSheet.hairlineWidth,
    padding: 12,
  },
});
