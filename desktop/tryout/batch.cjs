const { definitions: accepted } = require('./samples.cjs');
const manifest = require('./online-mapping.json');
const { availabilityFrom } = require('./matching.cjs');
const newIds = Object.freeze([
  'azl-b36bfb850e2cff6f', // 埃吉尔 · 私密闲暇时
  'azl-7f76cef9141cdab6', // 信浓 · 白沙幽梦
  'azl-789bced6e0969a71', // 狮 · 沙滩的慵懒主宰
  'azl-de5397ce8eaa4a7b', // 武藏 · 只为你献上的应援
  'azl-604a37a57691b511', // 腓特烈·卡尔 · 午夜频道
  'azl-857e0640665c51ac' // 光辉 · 幽影徘徊之夜
]);
const enabledIds = Object.freeze([...accepted.map(s => s.id), ...newIds]);
const secondIds = Object.freeze([
  'azl-7647820b8626d38e', // 本宁顿 · 全速！盛夏逐光企划
  'azl-f5598fefde5c7120', // 不挠 · 慵懒的领航员小姐
  'azl-ab74a8ca829addf2', // 冈依沙瓦号 · 真我的显影
  'azl-5d7abeacea987e5e', // 普利茅斯 · 纯白天使的全身检查
  'azl-fd30a92007884f70', // 奥古斯特 · 与“魔女”的星夜之约
  'azl-9ff6cc392143131e', // 路易九世 · 微醺的静谧时光
  'azl-e72cfcf29902989a', // 雅努斯 · 云端的水光
  'azl-184d984f41827c47', // U-2501 · 水幕后的珍宝
  'azl-8ebb87cd4fba134f', // 葛兹 · 赤红之月的幻想
  'azl-cadc35b2951097ee', // 天城 · 碧波绮尾
  'azl-210f21bfb93a2e27', // 百眼巨人 · 特训中的威严之人
  'azl-7c4b0d221b1a4f97' // 名寄 · Electric Affection
]);
const thirdIds = Object.freeze([
  'azl-416e2fe83ed87cfd', // 怨仇 · 杯盏盈芳华
  'azl-749968b229cc3029', // 兴登堡 · 深阁舞戏
  'azl-406b71d0160fadb4', // 信浓 · 相融一梦
  'azl-8d725fe96de2792a', // 彰武 · 一枝春欲放
  'azl-692973ce96d7325e', // 高雄 · 武者的“内在”修养
  'azl-8af3c2737bbd0d73', // 欧根亲王 · 微醺与试探的距离
  'azl-2ad4ddd66b35df22', // 梅克伦堡 · 作茧自缚
  'azl-87f08799adbabb12', // 金狮 · 朦胧的宠溺时刻
  'azl-d335532af9249609', // 列克星敦II · 轻飘飘的拂拭时光
  'azl-2dbcbc32bc1051e1', // 科本斯 · 心动营养灌输中
  'azl-05232b9d2b09e4f3', // 新泽西 · 漆黑的超极速前奏
  'azl-3cfc009681f68109' // 珍珠号 · 魔堡中的堕天使
]);
const fourthIds = Object.freeze([
  'azl-7e15b2e8441d49ae', // 安妮女王复仇号 · 隐秘之拥的呼唤
  'azl-cd105e96cd063c05', // 阿尔萨斯 · 圣宵之鬼的微醺
  'azl-1a4e89150098bbc6', // 关岛 · 女忍者的危险综艺秀
  'azl-4655f806ce385d28', // 云仙 · 万船集怀
  'azl-b6a043888b8e3e62', // 近江 · 逃脱失败……？
  'azl-1932ba423d357740', // 浅间 · 绽放于至深之夜
  'azl-c7227ff3e079db17', // 安克雷奇 · 香甜牛奶味之夜
  'azl-297ec8e17f819eb4', // 贝劳森林 · 水色疗愈
  'azl-a8cd090091c8ec64', // 马塞纳 · 醉甜之泉
  'azl-d544f5986c9e95bf', // 企业 · 雨霁于心晴之时
  'azl-4f5f4bc7e9d0a3d5', // 吾妻 · 心向何方的指导课
  'azl-9b55443b7f67aba2' // 腓特烈·卡尔 · 夏日防晒计划
]);
// Page-by-page verification of the skins the September audit left in review or never saw
// (dual forms, renamed or newly synced skins). Frozen batches 1-4 keep the September manifest.
const supplement = require('./online-mapping-supplement.json');
const merged = Object.freeze({
  ...manifest,
  records: [...manifest.records.filter(r => !supplement.records.some(s => s.id === r.id)), ...supplement.records]
});
// Records the gallery verified on this computer for skins synced after this build
// (desktop/tryout/auto-verify.cjs). They only fill gaps: a shipped record always wins.
const shipped = new Map(merged.records.map(r => [r.id, r]));
const supplementIds = new Set(supplement.records.map(r => r.id));
const usedModels = new Map(
  merged.records.filter(r => r.status === 'matched').flatMap(r => r.candidates.map(c => [c.onlineId, r.id]))
);
function modelInUse(onlineId, id, records) {
  const owner = usedModels.get(onlineId);
  return (
    (owner && owner !== id) ||
    records.some(
      r =>
        r?.id !== id &&
        !shipped.has(r?.id) &&
        r?.status === 'matched' &&
        Array.isArray(r.candidates) &&
        r.candidates.some(c => c?.onlineId === onlineId)
    )
  );
}
// Ignore corrupt, obsolete and ambiguous local entries without hiding the rest of the gallery.
function validLocalRecords(catalog, records) {
  if (!records.length) return [];
  const skins = new Map(catalog.skins.map(s => [s.id, s]));
  const valid = records.filter(r => {
    const skin = skins.get(r?.id);
    if (
      !skin ||
      shipped.has(r.id) ||
      r.status !== 'matched' ||
      !['character', 'name', 'type'].every(key => skin[key] === r[key])
    )
      return false;
    const list = r.candidates;
    return (
      Array.isArray(list) &&
      list.length > 0 &&
      list.length <= 2 &&
      list.every(
        c =>
          c &&
          c.character === skin.character &&
          c.name === skin.name &&
          typeof c.onlineId === 'string' &&
          /^\d{5,8}$/.test(c.onlineId) &&
          c.isLive2d === (c.dynamicType === 'live2d')
      ) &&
      new Set(list.map(c => c.onlineId)).size === list.length &&
      formsFrom(list)
    );
  });
  return valid.filter(
    r =>
      !valid.some(other => other !== r && other.id === r.id) &&
      !r.candidates.some(c => modelInUse(c.onlineId, r.id, valid))
  );
}
function mergedWith(extraRecords = []) {
  if (!extraRecords.length) return merged;
  const known = new Set(merged.records.map(r => r.id));
  return {
    ...merged,
    records: [...merged.records, ...extraRecords.filter(r => r && !known.has(r.id) && r.status === 'matched')]
  };
}
const fullRelease = 5;
const releases = Object.freeze([
  { label: '第一批', version: '1.3.0-batch.1', newIds },
  { label: '第二批', version: '1.4.0-batch.2', newIds: secondIds },
  { label: '第三批', version: '1.5.0-batch.3', newIds: thirdIds },
  { label: '第四批', version: '1.6.1-batch.4', newIds: fourthIds }, // 1.6.1: follows the l2d.su /azurlane/ page move
  { label: '全部皮肤', version: '1.8.7-all', all: true } // every verified skin; newly synced skins stay in review until verified
]);
const manifestFor = (number, extraRecords) => (number >= fullRelease ? mergedWith(extraRecords) : manifest);
const fixedIds = number => [
  ...accepted.map(s => s.id),
  ...releases.slice(0, Math.min(number, fullRelease - 1)).flatMap(r => r.newIds)
];
function releaseFrom(number = 1, { extraRecords = [] } = {}) {
  if (!Number.isInteger(number) || !releases[number - 1]) throw new Error('未知试玩批次');
  const definition = releases[number - 1];
  const earlier = fixedIds(number);
  const enabledIds = definition.all
    ? [
        ...earlier,
        ...mergedWith(extraRecords)
          .records.filter(r => r.status === 'matched' && !earlier.includes(r.id))
          .map(r => r.id)
      ]
    : earlier;
  const releaseNewIds = definition.all ? enabledIds.filter(id => !earlier.includes(id)) : definition.newIds;
  return {
    ...definition,
    newIds: releaseNewIds,
    number,
    scope: `batch-${number}`,
    enabledIds,
    previousNotes: number === 1 ? 'tryout-notes' : `batch-${number - 1}/tryout-notes`
  };
}
// A dual-form skin has one Live2D candidate and may add one Spine candidate; Live2D opens first.
function formsFrom(candidates) {
  const live = candidates.filter(c => c.dynamicType === 'live2d'),
    spine = candidates.filter(c => c.dynamicType === 'spine');
  if (live.length !== 1 || spine.length > 1 || live.length + spine.length !== candidates.length) return null;
  return [
    { onlineId: live[0].onlineId, kind: 'live2d', label: live[0].isLive2dPlus ? 'Live2D+' : 'Live2D' },
    ...spine.map(c => ({ onlineId: c.onlineId, kind: 'spine', label: 'Spine 动态立绘' }))
  ];
}
function batchFrom(catalog, number = 1, { extraRecords = [] } = {}) {
  extraRecords = number >= fullRelease ? validLocalRecords(catalog, extraRecords) : [];
  const release = releaseFrom(number, { extraRecords }),
    source = manifestFor(number, extraRecords);
  const availability = availabilityFrom(catalog, source, release.enabledIds).map(row => {
    if (!row.candidates.length) return row;
    const forms = formsFrom(row.candidates);
    return forms ? { ...row, url: availabilityUrl(forms[0].onlineId) } : row;
  });
  const byId = new Map(availability.map(row => [row.id, row]));
  const localById = new Map(extraRecords.map(r => [r.id, r]));
  const newSet = new Set(release.newIds);
  const samples = release.enabledIds
    .filter(id => byId.has(id) || number < fullRelease)
    .map(id => {
      const row = byId.get(id);
      const forms =
        row && number >= fullRelease
          ? formsFrom(row.candidates)
          : row?.candidates.length === 1
            ? formsFrom(row.candidates)
            : null;
      if (!row || row.status !== 'playable' || !forms)
        throw new Error('本批试玩资料不匹配，请恢复图鉴或核对映射：' + id);
      const local = localById.get(id);
      const fromSupplement = number >= fullRelease && supplementIds.has(id);
      const date =
        local?.verifiedAt ??
        (fromSupplement ? shipped.get(id)?.verifiedAt || supplement.auditedAt : manifest.auditedAt);
      return {
        ...row,
        onlineId: forms[0].onlineId,
        forms,
        label: local ? '本机自动核对' : newSet.has(id) ? '本批新增' : '已验收皮肤',
        verifiedAt: typeof date === 'string' ? date.slice(0, 10) : ''
      };
    });
  return {
    samples,
    availability,
    auditedAt: number >= fullRelease ? supplement.auditedAt : manifest.auditedAt,
    release
  };
}
const { modelUrl: availabilityUrl } = require('./samples.cjs');
module.exports = {
  validLocalRecords,
  modelInUse,
  newIds,
  enabledIds,
  secondIds,
  thirdIds,
  fourthIds,
  fullRelease,
  batchFrom,
  releaseFrom,
  formsFrom
};
