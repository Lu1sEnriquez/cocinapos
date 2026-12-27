import { Check, Plus } from 'lucide-react-native';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import type { PosPageConfig } from '@/data/seed/taqueriaSeed';
import { useAppTheme } from '@/ui/useAppTheme';

interface PosPageBarProps {
  pages: readonly PosPageConfig[];
  activePageId: string;
  isEditingLayout: boolean;
  allowManagePages?: boolean;
  onSelectPage: (pageId: string) => void;
  onToggleEditLayout: () => void;
  onCreatePage: () => void;
}

export function PosPageBar({
  pages,
  activePageId,
  isEditingLayout,
  allowManagePages = true,
  onSelectPage,
  onToggleEditLayout,
  onCreatePage,
}: PosPageBarProps) {
  const { colors } = useAppTheme();
  const isCustomPage = activePageId !== 'ALL';

  return (
    <View
      style={[
        styles.bar,
        {
          backgroundColor: colors.surface,
          borderTopColor: colors.border,
        },
      ]}>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        style={styles.tabsScroll}
        contentContainerStyle={styles.tabsContent}>
        <Pressable
          onPress={() => onSelectPage('ALL')}
          style={[
            styles.tab,
            activePageId === 'ALL' && {
              backgroundColor: colors.primarySoft,
              borderColor: colors.primaryBorder,
            },
          ]}>
          <Text
            style={[
              styles.tabText,
              {
                color:
                  activePageId === 'ALL' ? colors.primary : colors.inkSecondary,
              },
              activePageId === 'ALL' && styles.tabTextActive,
            ]}>
            Todos
          </Text>
        </Pressable>

        {pages.map((page) => {
          const active = page.id === activePageId;
          return (
            <Pressable
              key={page.id}
              onPress={() => onSelectPage(page.id)}
              style={[
                styles.tab,
                active && {
                  backgroundColor: colors.primarySoft,
                  borderColor: colors.primaryBorder,
                },
              ]}>
              <Text
                style={[
                  styles.tabText,
                  { color: active ? colors.primary : colors.inkSecondary },
                  active && styles.tabTextActive,
                ]}>
                {page.name}
              </Text>
            </Pressable>
          );
        })}

        {allowManagePages ? (
          <Pressable
            onPress={onCreatePage}
            style={({ pressed }) => [
              styles.addTab,
              { borderColor: colors.borderStrong },
              pressed && { backgroundColor: colors.surfaceMuted },
            ]}>
            <Plus size={15} color={colors.inkSecondary} />
            <Text style={[styles.addTabText, { color: colors.inkSecondary }]}>
              Página
            </Text>
          </Pressable>
        ) : null}
      </ScrollView>

      {allowManagePages && isCustomPage && isEditingLayout ? (
        <Pressable
          onPress={onToggleEditLayout}
          style={({ pressed }) => [
            styles.editBtn,
            { backgroundColor: colors.primary, borderColor: colors.primary },
            pressed && { opacity: 0.8 },
          ]}>
          <Check size={14} color="#FFFFFF" />
          <Text style={[styles.editBtnText, { color: '#FFFFFF' }]}>Listo</Text>
        </Pressable>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  bar: {
    flexDirection: 'row',
    alignItems: 'center',
    borderTopWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 8,
    gap: 8,
  },
  tabsScroll: {
    flex: 1,
    flexGrow: 1,
  },
  tabsContent: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  tab: {
    paddingVertical: 8,
    paddingHorizontal: 14,
    borderRadius: 9,
    borderWidth: 1,
    borderColor: 'transparent',
  },
  tabText: {
    fontSize: 13,
    fontWeight: '600',
  },
  tabTextActive: {
    fontWeight: '700',
  },
  addTab: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingVertical: 7,
    paddingHorizontal: 11,
    borderRadius: 9,
    borderWidth: 1,
    borderStyle: 'dashed',
  },
  addTabText: {
    fontSize: 12,
    fontWeight: '600',
  },
  editBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingVertical: 8,
    paddingHorizontal: 12,
    borderRadius: 9,
    borderWidth: 1,
  },
  editBtnText: {
    fontSize: 12,
    fontWeight: '700',
  },
});
