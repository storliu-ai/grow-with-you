import { useState } from 'react';
import { View } from 'react-native';
import type { Baby, FamilyGroup } from '../domain/records';
import { Button, Field, layout, useTheme, Words } from '../ui/components';
import { BabyChoice } from './baby-choice';
import { useRecordSave } from './use-record-save';

const defaultFamilyName = '我的家庭';

export function FamilyGroupForm({
  babies,
  initial,
  onSave,
  onDelete,
}: {
  babies: Baby[];
  initial?: FamilyGroup;
  onSave: (group: FamilyGroup) => Promise<boolean>;
  onDelete: () => void;
}) {
  const theme = useTheme();
  const [name, setName] = useState(initial?.name ?? '');
  const [caregiverName, setCaregiverName] = useState(
    initial?.caregiverName ?? '',
  );
  const [selected, setSelected] = useState(
    () => new Set(initial ? initial.babyIds : babies.map(baby => baby.id)),
  );
  const { saving, saveError, submit } = useRecordSave();
  const savedName = name.trim() || (initial ? '' : defaultFamilyName);
  const babyIds = babies
    .filter(baby => selected.has(baby.id))
    .map(baby => baby.id);
  return (
    <>
      {initial && <Words heading strong size={16}>家庭资料</Words>}
      <Field
        label="家庭名称"
        value={name}
        placeholder={defaultFamilyName}
        maxLength={30}
        onChangeText={setName}
        editable={!saving}
      />
      <Field
        label="我的称呼（选填）"
        value={caregiverName}
        maxLength={24}
        onChangeText={setCaregiverName}
        editable={!saving}
      />
      <Words strong size={13}>
        家庭组宝宝 · 已选 {babyIds.length} 位
      </Words>
      <View style={layout.wrap}>
        {babies.map(baby => (
          <BabyChoice
            key={baby.id}
            baby={baby}
            selected={selected.has(baby.id)}
            disabled={saving}
            onPress={() =>
              setSelected(previous => {
                const next = new Set(previous);
                if (next.has(baby.id)) next.delete(baby.id);
                else next.add(baby.id);
                return next;
              })
            }
          />
        ))}
      </View>
      {!!saveError && <Words color={theme.danger}>{saveError}</Words>}
      <Button
        label={initial ? '保存家庭组' : '创建家庭组'}
        tone="primary"
        disabled={saving || !savedName || !babyIds.length}
        onPress={() =>
          submit(() =>
            onSave({
              name: savedName,
              caregiverName: caregiverName.trim() || undefined,
              babyIds,
            }),
          )
        }
      />
      {initial && (
        <Button
          label="删除家庭组"
          tone="danger"
          disabled={saving}
          onPress={onDelete}
        />
      )}
    </>
  );
}
