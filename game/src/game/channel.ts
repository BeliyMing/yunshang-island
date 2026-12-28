import type { Rng } from './rng';

export type ChannelTag = '世界' | '云海' | '商盟' | '爆料' | '快讯';

export interface ChannelTemplate {
  tag: ChannelTag;
  text: string;
}

export interface ChannelContext {
  name: string;
  id: string;
  talent: string;
  trait: string;
  day: number;
  cloud?: string;
}

export interface ChannelMessage {
  id: number;
  tag: ChannelTag;
  text: string;
  kind: 'pool' | 'event';
  timeLabel: string;
}

export const CHANNEL_TEMPLATES: ChannelTemplate[] = [
  { tag: '世界', text: '岛主#{id} 刚在{cloud}里钓上一窝胖鱼，云海频道瞬间安静了三秒。' },
  { tag: '云海', text: '今日云层松软，适合晒岛。气象台说傍晚有微风，记得把晾着的鱼干收一收。' },
  { tag: '商盟', text: '【商盟快讯】云华糖收购价今日上浮，手快有，手慢只能闻糖香。' },
  { tag: '爆料', text: '听说编号 1111 的云上复印行又上新了，队伍排到了云海另一头。' },
  { tag: '世界', text: '新人岛主「{name}」抽到了【{talent}】，岛心还是【{trait}】——这配置有点东西。' },
  { tag: '云海', text: '老岛主提醒：黑云虽香，收线前先看看自己的血条。' },
  { tag: '世界', text: '有人用一筐云海鱼换到了彩贝，也有人用一筐云海鱼换到了教训。' },
  { tag: '商盟', text: '商盟筹备处：本周联盟科技进度 +1，感谢各位岛主投的每一块木料。' },
  { tag: '爆料', text: '季风带最近飘来不少无名木箱，打开前记得先敲三下。' },
  { tag: '云海', text: '第 {day} 日，云海风平。愿你的绿区又宽又稳。' },
  { tag: '世界', text: '王庭巡逻艇今日例行广播：请勿在雷暴云海放风筝，更别放自己。' },
  { tag: '云海', text: '赤帆提督的船队被拍到出现在季风带边缘，商路要变天了吗？' },
  { tag: '商盟', text: '白鲸财阀又在囤货了，彩贝的价格像坐了云梯。' },
  { tag: '爆料', text: '黑潮女帝的舰队最近很安静，安静得让云海频道都不敢大声说话。' },
  { tag: '世界', text: '金翼大公的拍卖行预告：下周压轴是一枚会发光的空晶。' },
  { tag: '云海', text: '岛主「{name}」的岛心是【{trait}】，据说夜里会引来一群好奇的小云兽。' },
  { tag: '世界', text: '羡慕两个字我已经打累了：为什么别人的金云里什么都有，我的金云里只有水汽。' },
  { tag: '商盟', text: '商盟公告：大宗订单只收正品，复印品请走零售渠道。' },
  { tag: '爆料', text: '登阶之城传闻：第 25 层以上会出现天赋残卷，真假自辨。' },
  { tag: '云海', text: '极光彼岸的夜空今晚泛着青绿色，像是海把极光倒映在了天上。' },
  { tag: '世界', text: '刚看到有人把鱼汤卖成了爆款，隔壁岛主已经连夜盖厨房了。' },
  { tag: '云海', text: '天气播报：明天大概率放晴，偶尔有一阵调皮的云潮。' },
  { tag: '商盟', text: '商盟频道提示：每日订单已刷新，先到先得，过期作废。' },
  { tag: '爆料', text: '云海频道第 {id} 号观察员：今天的云团比昨天更圆了。' },
  { tag: '世界', text: '有人问没有无限复制怎么办？答：去云上复印行排队，或者老老实实钓鱼。' },
  { tag: '云海', text: '新岛主生存小贴士：入夜前备好鱼汤，Shift 弹反比硬扛体面。' },
  { tag: '世界', text: '听说先天钓圣又从彩云里拎出一筐好东西了，彩云是不是偏心？' },
  { tag: '商盟', text: '联盟收租日：占领据点后记得修防御，别只想着收钱。' },
  { tag: '云海', text: '云海夜色正好，适合钓鱼、守岛，或者在第 {day} 日发一会儿呆。' },
  { tag: '世界', text: '有岛主用复印钓竿钓了一下午，鱼没多几条，鱼竿先学会了自动上班。' },
];

export type ChannelEvent =
  | 'talent'
  | 'lvbu'
  | 'gold'
  | 'perfect'
  | 'copy'
  | 'copyRod'
  | 'build'
  | 'waveStart'
  | 'waveClear'
  | 'defenseLose'
  | 'day'
  | 'eat';

export const EVENT_TEMPLATES: Record<ChannelEvent, ChannelTemplate[]> = {
  talent: [
    {
      tag: '快讯',
      text: '【新岛主档案】「{name}」#{id} 的天赋是【{talent}】，岛心特质【{trait}】。云海频道已经开盘了。',
    },
  ],
  lvbu: [
    {
      tag: '快讯',
      text: '【号外】岛主「{name}」的金云里蹦出了英灵吕布！方天画戟一亮，附近猪人集体沉默。',
    },
  ],
  gold: [
    {
      tag: '快讯',
      text: '【号外】一颗金云在岛主「{name}」头顶炸开，满屏都是金色的鱼鳞。',
    },
  ],
  perfect: [
    {
      tag: '云海',
      text: '【云海广播】完美收线！鱼还没反应过来，就已经在「{name}」的桶里了。',
    },
  ],
  copy: [
    {
      tag: '爆料',
      text: '【爆料】岛主「{name}」按下了复印键，云海复印行的机器都跟着抖了一下。',
    },
  ],
  copyRod: [
    {
      tag: '爆料',
      text: '【爆料】复印钓竿已经学会了自己上班，岛主「{name}」在旁边看呆了。',
    },
  ],
  build: [
    {
      tag: '快讯',
      text: '【建设播报】「{name}」的岛上又响起敲敲打打的声音，邻居岛主探头看了好几次。',
    },
  ],
  waveStart: [
    {
      tag: '快讯',
      text: '【警报】夜色里传来哼唧声——第 {day} 日夜晚，猪人摸上岛了！',
    },
  ],
  waveClear: [
    {
      tag: '快讯',
      text: '【捷报】「{name}」守住了岛心，猪人连夜扛着棍子撤退。',
    },
  ],
  defenseLose: [
    {
      tag: '快讯',
      text: '【云海快讯】岛心被猪人啃了一口，「{name}」正在清点损失，准备明天把箭塔盖高一点。',
    },
  ],
  day: [
    {
      tag: '云海',
      text: '【晨报】第 {day} 日开始了。灵泉叮咚，商贩吆喝，云团们又排着队从岛边飘过。',
    },
  ],
  eat: [
    {
      tag: '云海',
      text: '【烟火气】一碗热鱼汤下肚，岛主「{name}」觉得自己又能多守一夜。',
    },
  ],
};

export function renderChannelText(text: string, ctx: ChannelContext): string {
  return text
    .replaceAll('{name}', ctx.name)
    .replaceAll('{id}', ctx.id)
    .replaceAll('{talent}', ctx.talent)
    .replaceAll('{trait}', ctx.trait)
    .replaceAll('{day}', String(ctx.day))
    .replaceAll('{cloud}', ctx.cloud ?? '白云');
}

export function timeLabel(date = new Date()): string {
  return `${String(date.getHours()).padStart(2, '0')}:${String(date.getMinutes()).padStart(2, '0')}`;
}

export function makePoolMessage(
  rng: Rng,
  ctx: ChannelContext,
  id: number,
  avoidText?: string,
): ChannelMessage {
  let template = CHANNEL_TEMPLATES[Math.floor(rng() * CHANNEL_TEMPLATES.length)];
  if (CHANNEL_TEMPLATES.length > 1 && avoidText) {
    for (let i = 0; i < 3 && renderChannelText(template.text, ctx) === avoidText; i += 1) {
      template = CHANNEL_TEMPLATES[Math.floor(rng() * CHANNEL_TEMPLATES.length)];
    }
  }
  return {
    id,
    tag: template.tag,
    text: renderChannelText(template.text, ctx),
    kind: 'pool',
    timeLabel: timeLabel(),
  };
}

export function makeEventMessage(event: ChannelEvent, ctx: ChannelContext, id: number): ChannelMessage {
  const pool = EVENT_TEMPLATES[event];
  const template = pool[Math.floor(Math.random() * pool.length)];
  return {
    id,
    tag: template.tag,
    text: renderChannelText(template.text, ctx),
    kind: 'event',
    timeLabel: timeLabel(),
  };
}
