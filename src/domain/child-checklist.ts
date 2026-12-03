import {
  dateKey,
  offsetDate,
  parseDate,
  type Baby,
  type Reminder,
} from './records';

export const checklistSources = {
  visits: {
    label: '0～6 岁儿童健康管理服务规范',
    url: 'https://www.nhc.gov.cn/ewebeditor/uploadfile/2017/04/20170417104506514.pdf',
  },
  eyes: {
    label: '0～6 岁儿童眼保健及视力检查服务规范',
    url: 'https://www.nhc.gov.cn/cms-search/downFiles/b675217440a249b680a54397d55b0cde.pdf',
  },
  development: {
    label: '0～6 岁儿童孤独症筛查干预服务规范',
    url: 'https://www.nhc.gov.cn/bgt/c100251/202302/96218ad117b54853afdaccd38323d7af/files/1733795759650_44285.pdf',
  },
  screening: {
    label: '新生儿疾病筛查管理办法',
    url: 'https://www.nhc.gov.cn/wjw/c100305/202201/3109cf28f0184f8cac9dd3d75a98ab93.shtml',
  },
  hearing: {
    label: '新生儿疾病筛查技术规范',
    url: 'https://www.nhc.gov.cn/cmsresources/mohbgt/cmsrsdocument/doc11708.pdf',
  },
  heart: {
    label: '新生儿先天性心脏病筛查',
    url: 'https://www.nhc.gov.cn/jnr/xybysp/202203/43b6d585d8bc4690b8f32a2512df18e8/files/1733998182251_91009.pdf',
  },
  vaccine: {
    label: '国家免疫规划儿童免疫程序（2026 年版）',
    url: 'https://www.ndcpa.gov.cn/jbkzzx/c100014/common/content/content_2073005020766703616.html',
  },
  optionalVaccine: {
    label: '中国疾控中心非免疫规划疫苗说明',
    url: 'https://www.chinacdc.cn/jkyj/mygh02/yfjzfw/jzfw/202606/t20260617_1836820.html',
  },
  flu: {
    label: '中国流感疫苗预防接种技术指南（2026—2027）',
    url: 'https://www.chinacdc.cn/jkts/202609/W020260903464415218209.pdf',
  },
  services: {
    label: '国家政务服务平台 · 新生儿出生一件事',
    url: 'https://gjzwfw.www.gov.cn/col/col1466/index.html',
  },
  coverage: {
    label: '国家医保局 · 基本医保参保长效机制',
    url: 'https://www.nhsa.gov.cn/art/2024/8/1/art_53_13428.html',
  },
  allowance: {
    label: '育儿补贴制度管理规范（试行）',
    url: 'https://app.www.gov.cn/govdata/gov/202509/18/536944/article.html',
  },
  food: {
    label: '中国公民健康素养 · 婴幼儿喂养指导',
    url: 'https://www.nhc.gov.cn/xcs/c100123/202404/c30d31cb877749ce94ce23d2c55ad973/files/1733220375762_77083.pdf',
  },
  teeth: {
    label: '全生命周期口腔保健核心信息',
    url: 'https://www.nhc.gov.cn/ylyjs/gzdt/202409/fb0739ef18ae42329bac79154355fdf8/files/1733882287580_93496.pdf',
  },
  childcare: {
    label: '托儿所幼儿园卫生保健管理办法',
    url: 'https://www.nhc.gov.cn/wjw/c100221/202201/d9746677cea448b3bee1bfec72338709/files/%E6%89%98%E5%84%BF%E6%89%80%E5%B9%BC%E5%84%BF%E5%9B%AD%E5%8D%AB%E7%94%9F%E4%BF%9D%E5%81%A5%E7%AE%A1%E7%90%86%E5%8A%9E%E6%B3%95.pdf',
  },
  schoolVaccine: {
    label: '儿童入托、入学预防接种证查验办法',
    url: 'https://www.moe.gov.cn/jyb_xxgk/moe_1777/moe_1779/202102/t20210209_513069.html',
  },
  school: {
    label: '中华人民共和国义务教育法',
    url: 'https://www.moe.gov.cn/jyb_sjzl/sjzl_zcfg/zcfg_jyfl/202110/t20211029_575949.html',
  },
} as const;

export const checklistCategories = [
  '儿保与筛查',
  '疫苗',
  '证件与保障',
  '照护与入园',
] as const;

export interface ChecklistTemplate {
  key: string;
  category: (typeof checklistCategories)[number];
  title: string;
  when: string;
  note: string;
  sources: (keyof typeof checklistSources)[];
  age?: { months: number } | { days: number };
}

function ageLabel(months: number): string {
  return months >= 12 && months % 12 === 0
    ? `${months / 12} 岁`
    : `${months} 月龄`;
}

const commonCheck =
  '联系社区预约儿保，核对生长、体格、眼保健和心理行为发育。按检查结果与儿保医生确认后续安排。';
const checkNotes: Record<number, string> = {
  6: '可一并核对听力，以及 6–8 月龄安排的一次血常规或血红蛋白检查。',
  8: '核对 6–8 月龄是否已安排一次血常规或血红蛋白检查。',
  12: '可一并核对听力筛查。',
  18: '可一并核对血常规或血红蛋白检查。',
  24: '可一并核对听力筛查。',
  30: '可一并核对血常规或血红蛋白检查。',
  36: '可一并核对听力筛查。',
  48: '核对年度体检、视力和血常规或血红蛋白检查。',
  60: '核对年度体检、视力和血常规或血红蛋白检查。',
  72: '核对年度体检、视力和血常规或血红蛋白检查。',
};

const visits: ChecklistTemplate[] = [
  {
    key: 'newborn-home',
    category: '儿保与筛查',
    title: '联系社区安排新生儿家庭访视',
    when: '出院后 1 周内',
    note: '按实际出院日联系社区。访视时可核对母子健康手册、喂养、黄疸、脐部及眼部检查。',
    sources: ['visits', 'eyes'],
  },
  {
    key: 'newborn-tests',
    category: '儿保与筛查',
    title: '核对新生儿筛查及结果',
    when: '出生住院期间及出院后查结果',
    note: '向出生医院核对遗传代谢病血片（足跟血）、听力和当地开展的先心病筛查，问清查结果的方法和时间。',
    sources: ['screening', 'heart'],
  },
  {
    key: 'newborn-hearing-follow-up',
    category: '儿保与筛查',
    title: '核对新生儿听力复筛或转诊',
    when: '漏筛或初筛未通过时',
    note: '按医院通知复筛。常规初筛漏筛或未通过时，向机构核对出生后 42 天内的复筛安排。特殊情况按出院方案和医嘱。',
    sources: ['hearing'],
  },
  {
    key: 'screening-follow-up',
    category: '儿保与筛查',
    title: '安排筛查异常复查或儿保转诊',
    when: '收到复查、转诊或随访通知后',
    note: '按通知填写复查日期，带筛查报告和儿童保健手册。早产、低出生体重等需额外随访的宝宝，按医疗机构制定的计划设置。',
    sources: ['screening', 'visits', 'development'],
  },
  {
    key: 'visit-1',
    category: '儿保与筛查',
    title: '满月儿保与眼保健',
    when: '出生后 28–30 天',
    note: '向社区预约满月儿保，核对体重、身长、头围、喂养、黄疸和眼保健。',
    sources: ['visits', 'eyes'],
    age: { days: 28 },
  },
  ...[3, 6, 8, 12, 18, 24, 30, 36, 48, 60, 72].map(
    (months): ChecklistTemplate => ({
      key: `visit-${months}`,
      category: '儿保与筛查',
      title: `${ageLabel(months)}儿保与发育筛查`,
      when: ageLabel(months),
      note: [commonCheck, checkNotes[months]].filter(Boolean).join(' '),
      sources: ['visits', 'eyes', 'development'],
      age: { months },
    }),
  ),
];

const vaccineAges: { months: number; note: string }[] = [
  { months: 0, note: '向出生医院核对卡介苗和乙肝首剂的接种记录。' },
  { months: 1, note: '核对乙肝第 2 剂。' },
  { months: 2, note: '核对脊灰疫苗第 1 剂（IPV）和百白破第 1 剂。' },
  { months: 3, note: '核对脊灰疫苗第 2 剂（IPV）。' },
  {
    months: 4,
    note: '核对脊灰疫苗第 3 剂和百白破第 2 剂。脊灰常规程序为 bOPV，使用含 IPV 疫苗的宝宝按接种门诊确认。',
  },
  { months: 6, note: '核对乙肝第 3 剂、百白破第 3 剂和 A 群流脑第 1 剂。' },
  {
    months: 8,
    note: '核对麻腮风第 1 剂与乙脑。使用乙脑灭活疫苗时，按首剂实际日期向门诊确认间隔 7–10 天的第 2 剂预约。',
  },
  { months: 9, note: '核对 A 群流脑第 2 剂，实际预约按上一剂记录由门诊确认。' },
  {
    months: 18,
    note: '核对百白破第 4 剂、麻腮风第 2 剂和甲肝。甲肝减毒活与灭活程序由门诊确认。',
  },
  {
    months: 24,
    note: '核对乙脑减毒活第 2 剂或灭活第 3 剂。使用甲肝灭活程序的，另核对甲肝第 2 剂。',
  },
  { months: 36, note: '核对 A 群 C 群流脑程序在 3 岁的剂次。' },
  {
    months: 48,
    note: '核对脊灰疫苗第 4 剂。已完成 4 剂含 IPV 成分疫苗的宝宝，请门诊核对记录。',
  },
  {
    months: 72,
    note: '核对百白破第 5 剂和 A 群 C 群流脑 6 岁剂次。使用乙脑灭活程序的，另核对乙脑第 4 剂。',
  },
];

const vaccines: ChecklistTemplate[] = [
  ...vaccineAges.map(
    ({ months, note }): ChecklistTemplate => ({
      key: `vaccine-${months}`,
      category: '疫苗',
      title:
        months === 0 ? '核对出生时接种记录' : `${ageLabel(months)}疫苗核对`,
      when: months === 0 ? '出生时' : ageLabel(months),
      note: `${note} 带上接种证，具体剂次、补种与预约日期以接种门诊核对为准。`,
      sources: ['vaccine'],
      age: { months },
    }),
  ),
  {
    key: 'je-second',
    category: '疫苗',
    title: '确认乙脑灭活疫苗第 2 剂预约',
    when: '仅用于乙脑灭活程序，按首剂记录约期',
    note: '接种门诊确认后再填写实际预约日。减毒活疫苗按对应程序安排。',
    sources: ['vaccine'],
  },
  {
    key: 'vaccine-optional',
    category: '疫苗',
    title: '咨询本地和自愿接种疫苗',
    when: '结合宝宝年龄与所在地政策',
    note: '可向门诊了解流感、水痘、Hib、肺炎球菌、轮状病毒等。地方规划、适用月龄和产品安排以门诊为准。',
    sources: ['optionalVaccine'],
  },
  {
    key: 'vaccine-flu',
    category: '疫苗',
    title: '核对当季流感疫苗安排',
    when: '满 6 月龄后，按当季指南',
    note: '向门诊确认当季适用产品、既往接种记录和预约。每一季可按实际预约重新设定提醒。',
    sources: ['flu'],
  },
];

const services: ChecklistTemplate[] = [
  {
    key: 'birth-certificate',
    category: '证件与保障',
    title: '办理出生医学证明',
    when: '出生后尽早',
    note: '向出生医院或当地政务平台核对首签材料，可查询新生儿出生一件事。',
    sources: ['services'],
  },
  {
    key: 'birth-registration',
    category: '证件与保障',
    title: '办理新生儿落户',
    when: '出生后尽早，按属地要求',
    note: '确认当地出生登记的办理时限和材料，按户籍窗口通知设置日期。',
    sources: ['services'],
  },
  {
    key: 'first-insurance',
    category: '证件与保障',
    title: '新生儿医保参保和缴费',
    when: '出生后尽早，按参保地要求',
    note: '向当地医保经办机构核对办理时限、参保地及待遇起算时间。可查询出生一件事联办。',
    sources: ['coverage', 'services'],
  },
  {
    key: 'vaccination-certificate',
    category: '证件与保障',
    title: '办理预防接种证并核对接种档案',
    when: '出生后尽早联系接种门诊',
    note: '问清是否已建档、电子或纸质接种证的使用方式，并核对出生医院接种记录。',
    sources: ['services', 'schoolVaccine'],
  },
  {
    key: 'social-card',
    category: '证件与保障',
    title: '申领宝宝社会保障卡',
    when: '按当地联办安排',
    note: '查询是否可与出生登记、医保参保一起办理。',
    sources: ['services'],
  },
  {
    key: 'birth-reimbursement',
    category: '证件与保障',
    title: '核对生育医疗费用报销',
    when: '产后按医保和参保资格办理',
    note: '符合条件的家庭核对是否已直接结算，以及报销所需材料与时限。',
    sources: ['services'],
  },
  {
    key: 'parenting-services',
    category: '证件与保障',
    title: '查询科学育儿指导服务登记',
    when: '出生后按当地服务安排',
    note: '向社区或当地政务平台询问育儿指导、母子健康手册和儿保建档。',
    sources: ['services', 'visits'],
  },
  {
    key: 'allowance',
    category: '证件与保障',
    title: '育儿补贴申领',
    when: '符合条件的 3 周岁以下婴幼儿，按年度办理',
    note: '查看户籍地的首次申领和后续年度续领安排，已申领的可把下一次通知日期设为提醒。',
    sources: ['allowance'],
  },
  {
    key: 'insurance-renewal',
    category: '证件与保障',
    title: '查询居民医保年度续保',
    when: '按参保地每年公布的缴费期',
    note: '核对当前参保状态和下一年度缴费窗口，日期按当地通知填写。',
    sources: ['coverage'],
  },
];

const care: ChecklistTemplate[] = [
  {
    key: 'first-food',
    category: '照护与入园',
    title: '核对 6 月龄辅食和喂养准备',
    when: '满 6 月龄',
    note: '儿保时了解适龄辅食和继续奶类喂养的安排，特殊喂养情况按儿保医生指导。',
    sources: ['food', 'visits'],
    age: { months: 6 },
  },
  {
    key: 'oral-care',
    category: '照护与入园',
    title: '出牙清洁与定期口腔检查',
    when: '首颗乳牙萌出后，之后按口腔科安排',
    note: '从出牙起帮助清洁牙齿，向口腔科核对检查安排。国家卫健委建议儿童每半年进行一次口腔检查。',
    sources: ['teeth'],
  },
  {
    key: 'childcare-entry',
    category: '照护与入园',
    title: '入托或入园体检及接种证查验',
    when: '入托或入园前，按机构通知',
    note: '联系拟入托幼机构确认认可的体检机构、材料，以及接种证查验方式，按实际体检及提交日期设提醒。',
    sources: ['childcare', 'schoolVaccine'],
  },
  {
    key: 'school-entry',
    category: '照护与入园',
    title: '核对小学报名和接种证查验',
    when: '小学入学前，按属地招生通知',
    note: '查看所在地适龄入学条件、报名日期、所需资料及接种证查验要求。',
    sources: ['school', 'schoolVaccine'],
  },
];

export const childChecklist = [...visits, ...vaccines, ...services, ...care];

export function checklistTemplate(key?: string): ChecklistTemplate | undefined {
  return childChecklist.find(item => item.key === key);
}

function addMonths(birth: string, count: number): string {
  const date = parseDate(birth)!;
  const day = date.getDate();
  date.setDate(1);
  date.setMonth(date.getMonth() + count);
  const last = new Date(date.getFullYear(), date.getMonth() + 1, 0).getDate();
  date.setDate(Math.min(day, last));
  return dateKey(date);
}

export function checklistDate(
  template: ChecklistTemplate,
  birth: string,
): string | undefined {
  if (!template.age || !parseDate(birth)) return undefined;
  return 'months' in template.age
    ? addMonths(birth, template.age.months)
    : offsetDate(birth, template.age.days);
}

// Earlier versions inserted unplanned recommendations using deterministic IDs.
export function isUnplannedChecklistRecommendation(item: Reminder): boolean {
  const template = checklistTemplate(item.templateKey);
  return (
    !!template &&
    !item.userAdded &&
    !item.batchId &&
    item.completed === undefined &&
    !item.date &&
    !item.notification &&
    item.id === `${item.babyId}-checklist-${template.key}` &&
    item.title === template.title &&
    item.note === template.note
  );
}

export const recommendationTags = [
  '疫苗',
  '儿保',
  '医保',
  '证件',
  '补贴',
  '日常照护',
  '入托入学',
] as const;
export type RecommendationTag = (typeof recommendationTags)[number];

export function recommendationTag(
  template: ChecklistTemplate,
): RecommendationTag {
  if (template.category === '疫苗') return '疫苗';
  if (template.category === '儿保与筛查') return '儿保';
  if (template.category === '证件与保障') {
    if (template.key === 'allowance') return '补贴';
    if (
      ['first-insurance', 'birth-reimbursement', 'insurance-renewal'].includes(
        template.key,
      )
    )
      return '医保';
    return template.key === 'parenting-services' ? '日常照护' : '证件';
  }
  return template.key.endsWith('-entry') ? '入托入学' : '日常照护';
}

const recommendationSortDays: Record<string, number> = {
  'newborn-home': 7,
  'newborn-tests': 0,
  'newborn-hearing-follow-up': 42,
  'birth-certificate': 0,
  'birth-registration': 0,
  'first-insurance': 0,
  'vaccination-certificate': 0,
  'social-card': 0,
  'birth-reimbursement': 0,
  'parenting-services': 0,
  allowance: 0,
  'vaccine-flu': 6 * 30,
  'je-second': 8 * 30,
  'childcare-entry': 36 * 30,
  'school-entry': 72 * 30,
};

function recommendationAge(template: ChecklistTemplate): number {
  if (template.age)
    return 'days' in template.age
      ? template.age.days
      : template.age.months * 30;
  return recommendationSortDays[template.key] ?? Infinity;
}

export const orderedRecommendations = [...childChecklist].sort(
  (first, second) => recommendationAge(first) - recommendationAge(second),
);

export function recommendationAgeGroup(template: ChecklistTemplate): string {
  const days = recommendationAge(template);
  if (days < 28) return '出生后';
  if (days < 60) return '1 月龄';
  if (days === Infinity) return '按实际情况';
  return ageLabel(Math.floor(days / 30));
}

export function moveChecklistDates(
  reminders: Reminder[],
  baby: Baby,
  previousBirth: string,
  today: string,
): Reminder[] {
  return reminders.map(item => {
    if (
      item.babyId !== baby.id ||
      !item.date ||
      item.completed ||
      item.userAdded ||
      item.notification
    )
      return item;
    const template = checklistTemplate(item.templateKey);
    if (!template || item.date !== checklistDate(template, previousBirth))
      return item;
    const date = checklistDate(template, baby.birth);
    return { ...item, date: date && date >= today ? date : undefined };
  });
}
