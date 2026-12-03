import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import {
  checklistSources,
  orderedRecommendations,
  recommendationAgeGroup,
  recommendationTag,
  recommendationTags,
  type ChecklistTemplate,
} from '../domain/child-checklist';
import { Button, Card, layout, Words } from '../ui/components';
import { ReminderTag } from './reminder-tag';

export function ChildChecklist({
  onAdd,
}: {
  onAdd: (template: ChecklistTemplate) => void;
}) {
  const [tag, setTag] = useState<(typeof recommendationTags)[number]>();
  const templates = orderedRecommendations.filter(
    template => !tag || recommendationTag(template) === tag,
  );
  const sources = [...new Set(templates.flatMap(item => item.sources))];
  return (
    <>
      <View style={layout.wrap}>
        <Button
          label="全部标签"
          pill
          selected={!tag}
          onPress={() => setTag(undefined)}
        />
        {recommendationTags.map(item => (
          <Button
            key={item}
            label={item}
            pill
            selected={item === tag}
            onPress={() => setTag(item)}
          />
        ))}
      </View>
      {templates.map((template, index) => {
        const group = recommendationAgeGroup(template);
        return (
          <View key={template.key} style={layout.stack}>
            {(index === 0 ||
              recommendationAgeGroup(templates[index - 1]) !== group) && (
              <Words heading strong size={16}>
                {group}
              </Words>
            )}
            <Card>
              <View style={[layout.row, layout.space]}>
                <View style={layout.grow}>
                  <Words strong>{template.title}</Words>
                </View>
                <ReminderTag tag={recommendationTag(template)} />
              </View>
              <Words muted size={13}>
                {template.when}
              </Words>
              <Words size={13}>{template.note}</Words>
              <View style={styles.addButton}>
                <Button
                  label="添加"
                  pill
                  compact
                  accessibilityLabel={`${template.title}，添加`}
                  onPress={() => onAdd(template)}
                />
              </View>
            </Card>
          </View>
        );
      })}
      <Words heading strong>
        官方来源
      </Words>
      {sources.map(key => (
        <Words key={key} muted size={13}>
          {checklistSources[key].label}
        </Words>
      ))}
    </>
  );
}

const styles = StyleSheet.create({
  addButton: { alignSelf: 'flex-end' },
});
