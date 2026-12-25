#!/usr/bin/env node
// 北京时间日历。节气、农历节日和放假窗口要分别校对，来源见 references/season.md。
const annual = {
  2026: {
    // 每月两项，从小寒排到冬至。
    terms: [5,20, 4,18, 5,20, 5,20, 5,21, 5,21, 7,23, 7,23, 7,23, 8,23, 7,22, 7,22],
    lunar: {
      腊八节:'01-26', 北方小年:'02-10', 南方小年:'02-11', 除夕:'02-16', 春节:'02-17',
      元宵节:'03-03', 端午节:'06-19', 七夕:'08-19', 中秋节:'09-25', 重阳节:'10-18'
    },
    breaks: {
      元旦:['01-01','01-03'], 春节:['02-15','02-23'], 清明节:['04-04','04-06'],
      劳动节:['05-01','05-05'], 端午节:['06-19','06-21'], 中秋节:['09-25','09-27'], 国庆节:['10-01','10-07']
    }
  },
  2027: {
    terms: [5,20, 4,19, 6,21, 5,20, 6,21, 6,21, 7,23, 8,23, 8,23, 8,23, 7,22, 7,22],
    lunar: {
      腊八节:'01-15', 北方小年:'01-30', 南方小年:'01-31', 除夕:'02-05', 春节:'02-06',
      元宵节:'02-20', 端午节:'06-09', 七夕:'08-08', 中秋节:'09-15', 重阳节:'10-08'
    },
    breaks: {
      元旦:['01-01','01-03'], 春节:['02-05','02-13'], 清明节:['04-03','04-05'],
      劳动节:['05-01','05-05'], 端午节:['06-09'], 中秋节:['09-15'], 国庆节:['10-01','10-07']
    }
  }
};

const terms = [
  ['小寒','擦开窗霜，指尖露出屋里的暖灯'], ['大寒','沿冰纹滑动，冰片崩落露出游鱼'],
  ['立春','划开冻土，沿手势长出一行嫩芽'], ['雨水','拖动荷叶接雨，水珠合成一颗再滚落'],
  ['惊蛰','划过草丛，萤光沿纹路依次苏醒'], ['春分','拖动日影，让明暗恰好各占一半'],
  ['清明','牵线放纸鸢，收放线改变飞行弧度'], ['谷雨','用指尖引水，灌满层层梯田'],
  ['立夏','拖过池面，涟漪推开新荷'], ['小满','按住灌浆，让麦穗饱满且不压弯'],
  ['芒种','滑过麦田，收割线卷起金色麦浪'], ['夏至','转动太阳，把树荫移到午睡的猫身上'],
  ['小暑','长按挤出刨冰，堆高时冰屑滑落'], ['大暑','滑切冰西瓜，果肉沿切线分开'],
  ['立秋','甩出一阵风，吹起第一片黄叶'], ['处暑','拖动蒲扇，把暑气吹散露出晚霞'],
  ['白露','沿草尖拖动，让露珠汇入一只小杯'], ['秋分','拖动谷粒，让两边秤盘回到平衡'],
  ['寒露','在起雾的玻璃上写字，水痕缓慢流下'], ['霜降','轻擦柿子表面的白霜，擦出橙红亮面'],
  ['立冬','绕圈搅汤，热气卷出花纹'], ['小雪','拖指在新雪上画画，雪粒堆在笔迹两侧'],
  ['大雪','拖着雪球滚，越滚越重并留下雪辙'], ['冬至','沿面皮滑动收边，把饺子捏出花褶']
];
const fixed = {元旦:'01-01', 妇女节:'03-08', 劳动节:'05-01', 青年节:'05-04', 儿童节:'06-01', 国庆节:'10-01'};
const ideas = {
  元旦:'擦开夜色，画出新年第一束光', 妇女节:'拖动画笔，给自己画一束会绽放的花',
  劳动节:'来回打磨木纹，露出手作印章', 青年节:'蓄力甩出纸飞机，留下一条彩色航线',
  儿童节:'拖出肥皂膜，拉出最大的泡泡', 国庆节:'沿山脊拖出一幅山河长卷',
  腊八节:'搅动八宝粥，让不同颜色的谷物浮起', 北方小年:'拉伸灶糖，观察琥珀色糖丝变细',
  南方小年:'滑动扫尘，露出窗上的红色剪纸', 除夕:'滑过窗格，次第点亮万家灯火',
  春节:'按住压年糕，松手看福纹回弹', 元宵节:'拖动灯穗，把光晕串成一条灯河',
  端午节:'沿粽叶绕线，收紧时米粒鼓起', 七夕:'一笔牵引星尘，铺出跨过银河的桥',
  中秋节:'按压月饼模，松开看花纹有多完整', 重阳节:'沿山径上滑，云海逐层散开'
};

const dayMs = 86400000;
const iso = ms => new Date(ms).toISOString().slice(0, 10);
const pad = n => String(n).padStart(2, '0');
const usage = 'node scripts/season.mjs [YYYY-MM-DD] [days]  默认北京今天起 45 天，含当天。';

function run(args) {
  if (args.length === 1 && ['-h','--help'].includes(args[0])) {
    console.log(usage + '已收录 ' + Object.keys(annual).join('、') + ' 年。');
    return 0;
  }
  // 先取东八区日历日，再用 UTC 零点做整日运算，避免宿主时区和夏令时干扰。
  const [start = iso(Date.now() + 8 * 3600000), count = '45'] = args;
  const first = Date.parse(start + 'T00:00:00Z');
  if (args.length > 2 || !/^\d{4}-\d{2}-\d{2}$/.test(start) || start.startsWith('0000') ||
      !Number.isFinite(first) || iso(first) !== start) {
    console.error('请提供有效的公历日期及至多一个天数参数。' + usage);
    return 2;
  }
  const last = first + (Number(count) - 1) * dayMs;
  if (!/^[1-9]\d*$/.test(count) || last > Date.UTC(9999, 11, 31)) {
    console.error('days 必须为正整数，结束日期不得超过 9999-12-31。' + usage);
    return 2;
  }
  const end = iso(last);
  const events = [], windows = [];
  const fromYear = Number(start.slice(0, 4)), toYear = Number(end.slice(0, 4));
  const years = Object.keys(annual).filter(y => y >= fromYear && y <= toYear);
  const missing = years.length !== toYear - fromYear + 1;
  if (missing) {
    console.error(`缺少年份数据。查询 ${start} 至 ${end}，仅收录 ${Object.keys(annual).join('、')} 年。请按 references/season.md 补表，不能推断未覆盖时段。`);
    if (!years.length) return 1;
  }
  for (const year of years) {
    const {terms: dates, lunar, breaks} = annual[year];
    function add(md, kind, name, idea) {
      const date = year + '-' + md;
      if (date >= start && date <= end) events.push({date, kind, name, idea});
    }
    terms.forEach(([name, idea], i) => {
      const md = pad(1 + Math.floor(i / 2)) + '-' + pad(dates[i]);
      add(md, name === '清明' ? '节气兼节日' : '节气', name, idea);
    });
    for (const [name, md] of Object.entries(fixed)) add(md, '公历', name, ideas[name]);
    for (const [name, md] of Object.entries(lunar)) add(md, '农历', name, ideas[name]);
    add('12-24', '年末主题', '平安夜', '掌握力度捏碎平安果，获得一张专属祝福');
    add('12-25', '年末主题', '圣诞节', '滑动雪橇沿途投递礼物，点亮一条街的窗灯');
    add('12-31', '年末主题', '跨年夜', '用光轨手写新年数字，留下自己的跨年卡片');
    // 与查询区间只重叠一天的假期也保留完整起止日。
    for (const [name, [a, b = a]] of Object.entries(breaks)) {
      if (year + '-' + a <= end && year + '-' + b >= start)
        windows.push(`${year}-${a}${a === b ? '' : ' 至 ' + year + '-' + b}  ${name}假期`);
    }
  }
  console.log(`北京时间 ${start} 至 ${end}（含首尾）${missing ? ' · 仅部分覆盖' : ''} · 选题灵感，热度另查`);
  events.sort((a,b) => a.date.localeCompare(b.date));
  for (const {date, kind, name, idea} of events) {
    const delta = (Date.parse(date) - first) / dayMs;
    console.log(`${date}  ${delta ? '+' + delta + '天' : '当日'}  [${kind}] ${name} · ${idea}`);
  }
  if (!events.length) console.log('已覆盖区间内没有收录的节点。');
  if (windows.length) console.log('\n内地放假窗口（含调休，独立于节日当天）\n' + windows.join('\n'));
  return missing ? 1 : 0;
}

process.exitCode = run(process.argv.slice(2));
