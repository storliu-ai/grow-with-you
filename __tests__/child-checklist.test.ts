import {
  checklistDate,
  checklistTemplate,
  moveChecklistDates,
  orderedRecommendations,
  recommendationAgeGroup,
  recommendationTag,
} from '../src/domain/child-checklist';
import type { Baby, Reminder } from '../src/domain/records';

const baby: Baby = {
  id: 'baby',
  name: '宝宝',
  nickname: '',
  birth: '2026-01-31',
  sex: 'unknown',
};

test('month-end and leap-day birthdays use valid milestone dates', () => {
  expect(checklistDate(checklistTemplate('vaccine-1')!, baby.birth)).toBe(
    '2026-02-28',
  );
  expect(checklistDate(checklistTemplate('visit-72')!, '2024-02-29')).toBe(
    '2030-02-28',
  );
});

test('recommendations include newborn tasks before later milestones and expose distinct tags', () => {
  const index = (key: string) =>
    orderedRecommendations.findIndex(item => item.key === key);
  expect(index('first-insurance')).toBeLessThan(index('vaccine-1'));
  expect(index('vaccine-1')).toBeLessThan(index('vaccine-2'));
  expect(index('vaccine-2')).toBeLessThan(index('visit-72'));
  expect(recommendationAgeGroup(checklistTemplate('visit-1')!)).toBe('1 月龄');
  expect(recommendationTag(checklistTemplate('first-insurance')!)).toBe('医保');
  expect(recommendationTag(checklistTemplate('allowance')!)).toBe('补贴');
  expect(recommendationTag(checklistTemplate('vaccine-1')!)).toBe('疫苗');
});

test('a birth-date correction moves reference dates while keeping a manually planned date', () => {
  const template = checklistTemplate('vaccine-3')!;
  const derived: Reminder = {
    id: 'legacy',
    babyId: baby.id,
    title: template.title,
    templateKey: template.key,
    date: checklistDate(template, baby.birth),
  };
  const planned: Reminder = { ...derived, id: 'planned', userAdded: true };
  const actual = moveChecklistDates(
    [derived, planned],
    { ...baby, birth: '2026-02-04' },
    baby.birth,
    '2026-03-20',
  );
  expect(actual[0].date).toBe('2026-05-04');
  expect(actual[1]).toBe(planned);
});
