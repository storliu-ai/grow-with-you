import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import {
  ageLabel,
  babyName,
  groupMembers,
  groupName,
  newId,
  type Baby,
  type BabyGroup,
} from '../domain/records';
import { Button, Field, layout, useTheme, Words } from '../ui/components';
import { Glyph } from '../ui/icons';
import { BabyAvatar } from './baby-avatar';
import { useRecordSave } from './use-record-save';

export const togetherLabel = (count: number) => `同记 ${count} 宝`;
export const memberNames = (members: Baby[]) =>
  members.map(babyName).join(' + ');

export function GroupAvatars({
  members,
  size = 30,
  maxVisible = 3,
  onOverflow,
  completedIds,
}: {
  members: Baby[];
  size?: number;
  maxVisible?: number;
  onOverflow?: () => void;
  completedIds?: ReadonlySet<string>;
}) {
  const theme = useTheme();
  const visible = members.slice(0, maxVisible);
  const Count = onOverflow ? Pressable : View;
  return (
    <View
      accessibilityElementsHidden={!onOverflow}
      importantForAccessibility={onOverflow ? 'auto' : 'no-hide-descendants'}
      style={styles.avatars}
    >
      {visible.map((member, index) => (
        <View
          key={member.id}
          style={[
            styles.avatar,
            index > 0 && styles.overlap,
            { borderRadius: size, borderColor: theme.card },
          ]}
        >
          <BabyAvatar {...member} name={babyName(member)} size={size} />
          {completedIds?.has(member.id) && (
            <View
              style={[
                styles.avatarCheck,
                { backgroundColor: theme.green, borderColor: theme.card },
              ]}
            >
              <Glyph name="check" size={9} color={theme.onGreen} />
            </View>
          )}
        </View>
      ))}
      {members.length > visible.length && (
        <Count
          accessibilityRole={onOverflow ? 'button' : undefined}
          accessibilityLabel={
            onOverflow ? `查看参与宝宝，共 ${members.length} 位` : undefined
          }
          onPress={onOverflow}
          hitSlop={onOverflow ? 10 : undefined}
          style={[
            styles.avatar,
            styles.overlap,
            styles.avatarCount,
            {
              width: size,
              height: size,
              borderRadius: size,
              borderColor: theme.card,
              backgroundColor: theme.greenSoft,
            },
          ]}
        >
          <Words strong size={10} color={theme.green}>
            +{members.length - visible.length}
          </Words>
        </Count>
      )}
    </View>
  );
}

export function ScopeChip({ members }: { members: Baby[] }) {
  const theme = useTheme();
  return (
    <View style={[styles.scopeChip, { backgroundColor: theme.greenSoft }]}>
      <Glyph name="group" size={13} color={theme.green} />
      <Words strong color={theme.green} size={11.5} numberOfLines={2}>
        同记 · {memberNames(members)}
      </Words>
    </View>
  );
}

export function BabyGroupRows({
  babies,
  groups,
  activeId,
  onSelect,
  onEdit,
}: {
  babies: Baby[];
  groups: BabyGroup[];
  activeId?: string;
  onSelect: (id: string) => void;
  onEdit?: (group: BabyGroup) => void;
}) {
  const theme = useTheme();
  return (
    <View style={styles.rows}>
      {groups.map(group => {
        const members = groupMembers(group, babies);
        const name = groupName(group, members);
        const active = group.id === activeId;
        const borderColor = onEdit
          ? active
            ? theme.green
            : theme.line
          : 'transparent';
        return (
          <View
            key={group.id}
            style={[
              styles.row,
              {
                backgroundColor: active
                  ? theme.greenSoft
                  : onEdit
                  ? theme.surfaceSoft
                  : theme.card,
                borderColor,
              },
            ]}
          >
            <Pressable
              accessibilityRole={onEdit ? 'button' : 'menuitem'}
              accessibilityLabel={`切换分组 ${name}，${togetherLabel(
                members.length,
              )}`}
              accessibilityHint={memberNames(members)}
              accessibilityState={{ selected: active }}
              onPress={() => onSelect(group.id)}
              style={({ pressed }) => [
                styles.rowAction,
                { opacity: pressed ? 0.72 : 1 },
              ]}
            >
              <GroupAvatars members={members} size={26} />
              <View style={styles.identity}>
                <View style={styles.rowTitle}>
                  <Words strong size={14} numberOfLines={1}>
                    {name}
                  </Words>
                  {(active || !onEdit) && (
                    <View
                      style={[
                        styles.badge,
                        {
                          backgroundColor: active
                            ? theme.green
                            : theme.greenSoft,
                        },
                      ]}
                    >
                      <Words
                        size={10}
                        strong
                        color={active ? theme.onGreen : theme.green}
                      >
                        {onEdit ? '首页当前' : togetherLabel(members.length)}
                      </Words>
                    </View>
                  )}
                </View>
                <Words muted size={11.5} numberOfLines={1}>
                  {name === memberNames(members)
                    ? `${members.length} 位`
                    : memberNames(members)}
                </Words>
              </View>
              {active && !onEdit && (
                <Glyph name="check" size={17} color={theme.green} />
              )}
            </Pressable>
            {onEdit && (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`编辑分组 ${name}`}
                onPress={() => onEdit(group)}
                hitSlop={4}
                style={({ pressed }) => [
                  styles.edit,
                  { backgroundColor: theme.card, opacity: pressed ? 0.68 : 1 },
                ]}
              >
                <Glyph name="edit" size={14} color={theme.green} />
              </Pressable>
            )}
          </View>
        );
      })}
    </View>
  );
}

export function BabyGroupForm({
  babies,
  today,
  initial,
  onSave,
  onDelete,
}: {
  babies: Baby[];
  today: string;
  initial?: BabyGroup;
  onSave: (group: BabyGroup) => Promise<boolean>;
  onDelete?: () => void;
}) {
  const theme = useTheme();
  const [name, setName] = useState(initial?.name ?? '');
  const [selected, setSelected] = useState(initial?.babyIds ?? []);
  const { submit, saving, saveError } = useRecordSave();
  const members = babies.filter(baby => selected.includes(baby.id));
  return (
    <View style={layout.stack}>
      <Words strong size={13}>
        选择同记成员（至少 2 位）
      </Words>
      <View style={styles.rows}>
        {babies.map(baby => {
          const checked = selected.includes(baby.id);
          const label = babyName(baby);
          return (
            <Pressable
              key={baby.id}
              accessibilityRole="checkbox"
              accessibilityLabel={label}
              accessibilityState={{ checked, disabled: saving }}
              disabled={saving}
              onPress={() =>
                setSelected(ids =>
                  checked
                    ? ids.filter(id => id !== baby.id)
                    : [...ids, baby.id],
                )
              }
              style={({ pressed }) => [
                styles.memberRow,
                {
                  backgroundColor: checked
                    ? theme.greenSoft
                    : theme.surfaceSoft,
                  borderColor: checked ? theme.green : theme.line,
                  opacity: pressed ? 0.76 : 1,
                },
              ]}
            >
              <BabyAvatar {...baby} name={label} size={36} />
              <View style={styles.identity}>
                <Words strong size={15}>
                  {label}
                </Words>
                <Words muted size={12}>
                  {ageLabel(baby.birth, today, 'short')}
                </Words>
              </View>
              <View
                style={[
                  styles.checkbox,
                  {
                    borderColor: checked ? theme.green : theme.line,
                    backgroundColor: checked ? theme.green : theme.card,
                  },
                ]}
              >
                {checked && (
                  <Glyph name="check" size={14} color={theme.onGreen} />
                )}
              </View>
            </Pressable>
          );
        })}
      </View>
      <Field
        label="分组名称（留空自动取小名组合）"
        value={name}
        onChangeText={setName}
        maxLength={30}
        editable={!saving}
      />
      {!!saveError && <Words color={theme.danger}>{saveError}</Words>}
      <Button
        label={`保存分组（${members.length} 位）`}
        tone="primary"
        disabled={saving || members.length < 2}
        onPress={() =>
          submit(() =>
            onSave({
              id: initial?.id ?? newId(),
              name: name.trim() || undefined,
              babyIds: members.map(baby => baby.id),
            }),
          )
        }
      />
      {onDelete && (
        <Button
          label="删除分组"
          tone="danger"
          disabled={saving}
          onPress={onDelete}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  avatars: { flexDirection: 'row', flexShrink: 0, alignItems: 'center' },
  avatar: { borderWidth: 1 },
  overlap: { marginLeft: -7 },
  avatarCheck: {
    position: 'absolute',
    right: -1,
    bottom: -2,
    borderWidth: 1,
    borderRadius: 8,
    width: 13,
    height: 13,
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 1,
  },
  avatarCount: { alignItems: 'center', justifyContent: 'center' },
  scopeChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 999,
    maxWidth: '100%',
    flexShrink: 1,
  },
  rows: { gap: 7 },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    borderRadius: 14,
  },
  rowAction: {
    flex: 1,
    minHeight: 54,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 9,
    paddingHorizontal: 9,
    paddingVertical: 6,
  },
  rowTitle: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 4,
  },
  identity: { flex: 1, minWidth: 0 },
  badge: {
    alignSelf: 'flex-start',
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 999,
  },
  edit: {
    width: 34,
    height: 34,
    borderRadius: 17,
    marginRight: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  memberRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    borderRadius: 15,
    borderWidth: 1,
    padding: 12,
  },
  checkbox: {
    width: 23,
    height: 23,
    borderRadius: 12,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
