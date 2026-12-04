import { useState } from 'react';
import { View } from 'react-native';
import type { FamilyGuest } from '../domain/family-sync';
import type { Baby, FamilyGroup } from '../domain/records';
import { Button, Card, Field, layout, useTheme, Words } from '../ui/components';
import { Glyph } from '../ui/icons';
import { BabyChoice } from './baby-choice';
import { CaregiverChoices } from './family-invitation';
import { FamilyBabyChip } from './family-members';
import { BabyForm } from './forms';
import { useRecordSave } from './use-record-save';

const defaultFamilyName = '我的家庭';

export function FamilyGroupForm({
  babies,
  initial,
  addingBaby,
  onAddingBabyChange,
  onCreateBaby,
  onSave,
  onDelete,
}: {
  babies: Baby[];
  initial?: FamilyGroup;
  addingBaby?: boolean;
  onAddingBabyChange: (adding: boolean) => void;
  onCreateBaby: (baby: Baby) => Promise<boolean>;
  onSave: (
    group: FamilyGroup,
    selection?: ReadonlyMap<string, boolean>,
  ) => Promise<boolean>;
  onDelete: () => void;
}) {
  const theme = useTheme();
  const [name, setName] = useState(initial?.name ?? '');
  const [caregiverName, setCaregiverName] = useState(
    initial?.caregiverName ?? '',
  );
  const [initialIds] = useState(() => new Set(babies.map(baby => baby.id)));
  const [selection, setSelection] = useState(new Map<string, boolean>());
  const { saving, saveError, submit } = useRecordSave();
  const savedName = name.trim() || (initial ? '' : defaultFamilyName);
  const isSelected = (id: string) =>
    selection.get(id) ?? (initial ? initial.babyIds.includes(id) : initialIds.has(id));
  const babyIds = babies.filter(baby => isSelected(baby.id)).map(baby => baby.id);
  if (addingBaby) {
    return (
      <FamilyBabyEditor
        onSave={async baby => {
          if (!(await onCreateBaby(baby))) return false;
          setSelection(previous => new Map(previous).set(baby.id, true));
          onAddingBabyChange(false);
          return true;
        }}
      />
    );
  }
  return (
    <>
      {initial && (
        <Words heading strong size={16}>
          家庭资料
        </Words>
      )}
      <Field
        label="家庭名称"
        value={name}
        placeholder={defaultFamilyName}
        maxLength={30}
        onChangeText={setName}
        editable={!saving}
      />
      {!initial && (
        <CaregiverChoices
          label="我的称呼（选填）"
          value={caregiverName}
          onChange={setCaregiverName}
        />
      )}
      <Words strong size={13}>
        家庭组宝宝 · 已选 {babyIds.length} 位
      </Words>
      <View style={layout.wrap}>
        {babies.map(baby => (
          <BabyChoice
            key={baby.id}
            baby={baby}
            selected={isSelected(baby.id)}
            disabled={saving}
            onPress={() =>
              setSelection(previous => new Map(previous).set(baby.id, !isSelected(baby.id)))
            }
          />
        ))}
      </View>
      <View style={layout.wrap}>
        <Button
          label="添加宝宝"
          compact
          pill
          icon={<Glyph name="plus" color={theme.green} size={16} />}
          iconPosition="leading"
          disabled={saving}
          onPress={() => onAddingBabyChange(true)}
        />
      </View>
      {!!saveError && <Words color={theme.danger}>{saveError}</Words>}
      <Button
        label={initial ? '保存家庭组' : '创建并邀请家人'}
        tone="primary"
        disabled={saving || !savedName || !babyIds.length}
        onPress={() =>
          submit(() =>
            onSave({
              name: savedName,
              caregiverName: initial
                ? initial.caregiverName
                : caregiverName.trim() || undefined,
              babyIds,
            }, initial ? selection : undefined),
          )
        }
      />
      {initial && (
        <>
          <Words muted size={13}>
            家庭资料保存在家人的设备上，通过局域网加密同步。删除家庭组会保留本机的宝宝和照护记录。
          </Words>
          <Button
            label="删除家庭组"
            tone="danger"
            disabled={saving}
            onPress={onDelete}
          />
        </>
      )}
    </>
  );
}

export function MemberFamilySettings({
  babies,
  guest,
  busy,
  onAddBaby,
  onLeave,
}: {
  babies: Baby[];
  guest: FamilyGuest;
  busy: boolean;
  onAddBaby: () => void;
  onLeave: () => void;
}) {
  const theme = useTheme();
  const shared = babies.filter(baby => guest.babyIds.includes(baby.id));
  const pending = babies.filter(baby => guest.pendingBabyIds?.includes(baby.id));
  return (
    <>
      {guest.status === 'joined' && (
        <Card tone="summary" glassTone="mint">
          <View style={[layout.row, layout.space]}>
            <View style={layout.grow}>
              <Words heading strong size={16}>共享宝宝 · {shared.length} 位</Words>
            </View>
            <Button
              label="添加宝宝"
              compact
              pill
              icon={<Glyph name="plus" color={theme.green} size={16} />}
              iconPosition="leading"
              onPress={onAddBaby}
            />
          </View>
          {!!shared.length && (
            <View style={layout.wrap}>
              {shared.map(baby => <FamilyBabyChip key={baby.id} baby={baby} />)}
            </View>
          )}
          {!!pending.length && (
            <>
              <Words strong size={13} color={theme.amber}>等待共享</Words>
              <View style={layout.wrap}>
                {pending.map(baby => <FamilyBabyChip key={baby.id} baby={baby} />)}
              </View>
            </>
          )}
          <Words muted size={12}>
            在这里添加的宝宝会在同步后共享给家人。从「我的」添加的档案保存在本机。
          </Words>
        </Card>
      )}
      <Card>
        <Words heading strong size={16}>家庭成员资格</Words>
        <Words muted size={13}>退出后，已同步的宝宝档案和照护记录会留在本机。</Words>
        <Button
          label={guest.status === 'pending' ? '取消加入' : '退出家庭组'}
          tone="danger"
          disabled={busy}
          onPress={onLeave}
        />
      </Card>
    </>
  );
}

export function FamilyBabyEditor({
  onSave,
  shared = false,
}: {
  onSave: (baby: Baby) => Promise<boolean>;
  shared?: boolean;
}) {
  const theme = useTheme();
  const { saving, saveError, submit } = useRecordSave();
  return (
    <>
      {shared && <Words muted size={13}>保存后，连上管理员即可把宝宝档案同步给家人。</Words>}
      <BabyForm saving={saving} onSave={baby => submit(() => onSave(baby))} />
      {!!saveError && <Words color={theme.danger}>{saveError}</Words>}
    </>
  );
}
