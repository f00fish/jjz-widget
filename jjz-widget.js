// Variables used by Scriptable.
// These must be at the very top of the file. Do not edit.
// icon-color: teal; icon-glyph: car;

/**
 * 进京证助手 v3.1.4
 *
 * 在 iPhone 上查看进京证剩余天数、接收到期提醒、在线提交申请。
 *
 * - 数据：车辆、有效期、审核状态、剩余次数均来自交管局接口，保存在你自己的 Scriptable 目录（开了 iCloud 会存到你的 iCloud）。
 * - 同步：登录有效时，打开 App 或组件刷新会自动同步；登录过期后按已同步的截止日期继续倒计时。
 * - 申请：查询可办日期，校验并确认后提交，再回查结果；也可跳转支付宝京通办理。
 * - 提醒：每辆车在到期前一天和当天分别推送本地通知。
 * - App：一车一张卡片，左右滑动切换；点「上移」调整顺序，可选「白底」或「整块变色」配色。
 * - 桌面：一个组件显示一辆车，默认是排第一的车；Parameter 填 2 显示第二辆。
 * - 颜色：剩 3 天及以上为绿，剩 2 天为黄，剩 1 天或已过期为红。
 *
 * 安装
 * 1. 在 App Store 安装 Scriptable（免费）。
 * 2. 把 jjz-widget.js 发到 iPhone，点分享，选 Scriptable 导入。
 * 3. 在 Scriptable 里运行 jjz-widget，点「北京通登录」，登录后自动同步名下车辆。
 * 4. 在「提醒与组件」里点「发 5 秒测试通知」，确认能收到提醒。
 *
 * 添加到桌面
 * 1. 长按桌面空白处，添加 Scriptable 组件，推荐中号。
 * 2. 长按组件，点「编辑小组件」：Script 选 jjz-widget，When Interacting 选 Run Script。
 * 3. Parameter 留空显示第一辆车；想看第二辆，再加一个组件，Parameter 填 2。
 *
 * 日常使用
 * - 换车辆顺序：打开 App，在「名下全部车辆」里点「上移」。
 * - 换配色：在「提醒与组件」的组件预览处选择。
 * - 桌面刷新：由 iOS 安排。想马上更新，长按组件，点「编辑小组件」，再点空白处退出。
 * - 登录过期：重新点「北京通登录」，已同步的日期不会丢。
 * - 更新版本：先删掉 Scriptable 里的旧脚本，再导入新文件，然后在组件里重新选择 Script。
 */

const APP_VERSION = '3.1.4';
const STATE_FILENAME = 'jjz_assistant_state.json';
const KEYCHAIN_TOKEN_KEY = 'jjz_assistant_access_token_v1';

const API_BASE_URL = 'https://jjz.jtgl.beijing.gov.cn:1443';
const SSO_CALLBACK_URL = 'https://ssp.jtgl.beijing.gov.cn/sso/callback/userauth';
const BJT_LOGIN_URL =
  'https://bjt.beijing.gov.cn/renzheng/open/m/login/goUserLogin' +
  '?client_id=100100001423' +
  '&redirect_uri=' + SSO_CALLBACK_URL +
  '&response_type=code&scope=user_info&state=300002';
const BUSINESS_LOGIN_STATE = '101000004072';
const CLIENT_SOURCE = '6ff67657da8346ddab418205e0442a64';

const OLD_DEFAULT_ALIPAY_URLS = [
  'alipays://platformapi/startapp?appId=20000067',
  'alipays://platformapi/startapp?appId=20001003&keyword=' + encodeURIComponent('京通进京证'),
];
const DEFAULT_ALIPAY_URL = 'alipays://platformapi/startapp?appId=2021001135679870';

const WIDGET_AUTO_SYNC_INTERVAL_MS = 30 * 60 * 1000; // 小组件带有效 Token 时，每 30 分钟最多静默同步一次

// 卡片配色：桌面小组件与 App 共用这一张表。light=白底只变状态色；solid=整块变色
const CARD_STYLES = {
  light: {
    safe: { bg: '#FFFFFF', fg: '#1A1D1C', sub: '#5B6360', num: '#1B7A50', badgeBg: '#E0F3E9', badgeFg: '#1B7A50', fill: '#2FA36F', track: '#E6EAE8', todayFg: '#1A1D1C' },
    warn: { bg: '#FFFFFF', fg: '#1A1D1C', sub: '#5B6360', num: '#CC7F00', badgeBg: '#FDF0CF', badgeFg: '#946000', fill: '#F2B02C', track: '#E6EAE8', todayFg: '#1A1D1C' },
    danger: { bg: '#FFFFFF', fg: '#1A1D1C', sub: '#5B6360', num: '#C4362B', badgeBg: '#FCE5E2', badgeFg: '#C4362B', fill: '#E5564A', track: '#E6EAE8', todayFg: '#1A1D1C' },
  },
  solid: {
    safe: { bg: '#1A6B4A', fg: '#FFFFFF', sub: '#DCEBE4', num: '#FFFFFF', badgeBg: '#155A3E', badgeFg: '#FFFFFF', fill: '#FFFFFF', track: '#4A8B70', todayFg: '#1A6B4A' },
    warn: { bg: '#EBB23A', fg: '#231A05', sub: '#4A390F', num: '#231A05', badgeBg: '#F5CD75', badgeFg: '#231A05', fill: '#231A05', track: '#C6922A', todayFg: '#EBB23A' },
    danger: { bg: '#B5382D', fg: '#FFFFFF', sub: '#F8E1DE', num: '#FFFFFF', badgeBg: '#962B22', badgeFg: '#FFFFFF', fill: '#FFFFFF', track: '#CB736B', todayFg: '#B5382D' },
  },
};
const DEFAULT_CARD_STYLE = 'light';

const WIDGET_REFRESH_INTERVAL_MS = 30 * 60 * 1000;

const API_HEADERS = {
  Accept: '*/*',
  'Accept-Language': 'zh-CN,zh;q=0.9',
  'Content-Type': 'application/json',
  'User-Agent':
    'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) ' +
    'AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 MicroMessenger/8.0.50',
  Referer: 'https://servicewechat.com/wxebe8663cdfb4efbb/47/page-frame.html',
};

const DEFAULT_PURPOSES = [
  { code: '01', name: '自驾旅游' },
  { code: '02', name: '公务出差' },
  { code: '03', name: '探亲访友' },
  { code: '04', name: '学习培训' },
  { code: '05', name: '看病就医' },
  { code: '06', name: '其他' },
];

const DEFAULT_DISTRICTS = [
  { code: '001', name: '东城区' },
  { code: '002', name: '西城区' },
  { code: '005', name: '朝阳区' },
  { code: '006', name: '丰台区' },
  { code: '007', name: '石景山区' },
  { code: '008', name: '海淀区' },
  { code: '009', name: '门头沟区' },
  { code: '010', name: '房山区' },
  { code: '011', name: '通州区' },
  { code: '012', name: '顺义区' },
  { code: '013', name: '昌平区' },
  { code: '014', name: '大兴区' },
  { code: '015', name: '怀柔区' },
  { code: '016', name: '平谷区' },
  { code: '017', name: '密云区' },
  { code: '018', name: '延庆区' },
];

// ============================================================================
// 1. 纯日期、坐标与业务规则引擎（无副作用，可独立单测）
// ============================================================================

function pad2(n) {
  return String(n).padStart(2, '0');
}

function formatDateYMD(date) {
  return `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())}`;
}

function formatDateMD(dateStr) {
  if (!isValidDateStr(dateStr)) return '--/--';
  const parts = dateStr.split('-');
  return `${parts[1]}/${parts[2]}`;
}

function formatDateCN(dateStr) {
  if (!isValidDateStr(dateStr)) return '未同步';
  const parts = dateStr.split('-');
  return `${Number(parts[1])}月${Number(parts[2])}日`;
}

function formatSyncTime(isoStr) {
  if (!isoStr) return '尚未同步';
  const d = new Date(isoStr);
  if (!Number.isFinite(d.getTime())) return '尚未同步';
  return `${pad2(d.getMonth() + 1)}/${pad2(d.getDate())} ${pad2(d.getHours())}:${pad2(d.getMinutes())}`;
}

function isValidDateStr(str) {
  if (typeof str !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(str)) return false;
  const d = new Date(`${str}T00:00:00Z`);
  return Number.isFinite(d.getTime()) && d.toISOString().slice(0, 10) === str;
}

function dateStrToUtcMs(dateStr) {
  const [y, m, d] = dateStr.split('-').map(Number);
  return Date.UTC(y, m - 1, d);
}

function addDays(dateStr, days) {
  const ms = dateStrToUtcMs(dateStr) + days * 86400000;
  const d = new Date(ms);
  return `${d.getUTCFullYear()}-${pad2(d.getUTCMonth() + 1)}-${pad2(d.getUTCDate())}`;
}

function diffDays(date1Str, date2Str) {
  return Math.round((dateStrToUtcMs(date2Str) - dateStrToUtcMs(date1Str)) / 86400000);
}

function calcRemainingDaysInclusive(todayStr, endDateStr) {
  if (!isValidDateStr(todayStr) || !isValidDateStr(endDateStr)) return 0;
  const d = diffDays(todayStr, endDateStr) + 1;
  return d > 0 ? d : 0;
}

function normalizePlate(plate) {
  return String(plate || '').trim().toUpperCase().replace(/\s+/g, '');
}

function plateToIdSlug(plate) {
  const s = normalizePlate(plate) || 'DEFAULT';
  let hash = 0;
  for (let i = 0; i < s.length; i++) {
    hash = ((hash << 5) - hash + s.charCodeAt(i)) | 0;
  }
  return Math.abs(hash).toString(36);
}

/**
 * iPhone GPS (WGS-84) 转高德火星坐标系 (GCJ-02)
 */
function wgs84ToGcj02(lat, lng) {
  const a = 6378245.0;
  const ee = 0.00669342162296594323;
  const transformLat = (x, y) => {
    let r = -100.0 + 2.0 * x + 3.0 * y + 0.2 * y * y + 0.1 * x * y + 0.2 * Math.sqrt(Math.abs(x));
    r += ((20.0 * Math.sin(6.0 * x * Math.PI) + 20.0 * Math.sin(2.0 * x * Math.PI)) * 2.0) / 3.0;
    r += ((20.0 * Math.sin(y * Math.PI) + 40.0 * Math.sin((y / 3.0) * Math.PI)) * 2.0) / 3.0;
    r += ((160.0 * Math.sin((y / 12.0) * Math.PI) + 320 * Math.sin((y * Math.PI) / 30.0)) * 2.0) / 3.0;
    return r;
  };
  const transformLng = (x, y) => {
    let r = 300.0 + x + 2.0 * y + 0.1 * x * x + 0.1 * x * y + 0.1 * Math.sqrt(Math.abs(x));
    r += ((20.0 * Math.sin(6.0 * x * Math.PI) + 20.0 * Math.sin(2.0 * x * Math.PI)) * 2.0) / 3.0;
    r += ((20.0 * Math.sin(x * Math.PI) + 40.0 * Math.sin((x / 3.0) * Math.PI)) * 2.0) / 3.0;
    r += ((150.0 * Math.sin((x / 12.0) * Math.PI) + 300.0 * Math.sin((x / 30.0) * Math.PI)) * 2.0) / 3.0;
    return r;
  };
  let dLat = transformLat(lng - 105.0, lat - 35.0);
  let dLng = transformLng(lng - 105.0, lat - 35.0);
  const radLat = (lat / 180.0) * Math.PI;
  let magic = Math.sin(radLat);
  magic = 1 - ee * magic * magic;
  const sqrtMagic = Math.sqrt(magic);
  dLat = (dLat * 180.0) / (((a * (1 - ee)) / (magic * sqrtMagic)) * Math.PI);
  dLng = (dLng * 180.0) / ((a / sqrtMagic) * Math.cos(radLat) * Math.PI);
  return {
    lat: Number((lat + dLat).toFixed(6)),
    lng: Number((lng + dLng).toFixed(6)),
  };
}

function extractRawUrlParam(url, key) {
  if (typeof url !== 'string' || !url) return null;
  const qIdx = url.indexOf('?');
  const hIdx = url.indexOf('#');
  const segments = [];
  if (qIdx !== -1) {
    const end = hIdx !== -1 && hIdx > qIdx ? hIdx : url.length;
    segments.push(url.slice(qIdx + 1, end));
  }
  if (hIdx !== -1) {
    const hashPart = url.slice(hIdx + 1);
    const hashQIdx = hashPart.indexOf('?');
    segments.push(hashQIdx !== -1 ? hashPart.slice(hashQIdx + 1) : hashPart);
  }
  for (const seg of segments) {
    for (const part of seg.split('&')) {
      const eq = part.indexOf('=');
      if (eq > 0 && part.slice(0, eq) === key) {
        return part.slice(eq + 1);
      }
    }
  }
  return null;
}

function extractAlipaySchemeFromText(text) {
  const s = String(text || '').trim();
  if (!s) return '';
  if (s.startsWith('alipays://') || s.startsWith('alipay://')) return s;
  const schemeMatch = s.match(/[?&]scheme=([^&\s]+)/i);
  if (schemeMatch && schemeMatch[1]) {
    try {
      const decoded = decodeURIComponent(schemeMatch[1]);
      if (decoded.startsWith('alipays://') || decoded.startsWith('alipay://')) return decoded;
    } catch (_) {}
  }
  const directMatch = s.match(/alipays?:\/\/[^\s"'<>]+/i);
  if (directMatch) return directMatch[0];
  // 支持支付宝桌面快捷方式链接：https://render.alipay.com/p/s/shortcut/index?appId=2021001135679870...
  const appIdMatch = s.match(/alipay\.com\/[^\s]*[?&]appId=(\d+)/i);
  if (appIdMatch && appIdMatch[1]) {
    const pageMatch = s.match(/[?&]page=([^&\s]+)/i);
    return (
      `alipays://platformapi/startapp?appId=${appIdMatch[1]}` +
      (pageMatch && pageMatch[1] ? `&page=${pageMatch[1]}` : '')
    );
  }
  return '';
}

function parseApiRecord(raw) {
  if (!raw || typeof raw !== 'object') return null;
  return {
    vehicleId: raw.vId || '',
    applyId: raw.applyId || '',
    statusCode: String(raw.blzt || ''),
    statusName: raw.blztmc || '',
    validFrom: raw.yxqs || '',
    validTo: raw.yxqz || '',
    entryType: raw.jjzzl || '',
    entryTypeName: raw.jjzzlmc || (raw.jjzzl === '01' ? '六环内' : raw.jjzzl === '02' ? '六环外' : ''),
    applyTime: raw.sqsj || '',
    licenseNumber: normalizePlate(raw.hphm || ''),
  };
}

function parseStateListResponse(data) {
  if (!data || typeof data !== 'object') {
    return { idNumber: '', vehicles: [] };
  }
  return {
    idNumber: data.sfzmhm || '',
    vehicles: (data.bzclxx || []).map((v) => ({
      vId: v.vId || '',
      licensePlateType: v.hpzl || '',
      licenseNumber: normalizePlate(v.hphm || ''),
      usedTimes: Number(v.ybcs ?? 0),
      remainingTimes: v.sycs != null && v.sycs !== '' ? String(v.sycs) : '',
      remainingDaysQuota: v.syts != null && v.syts !== '' ? String(v.syts) : '',
      canApplyType1: Boolean(v.ylzsfkb),
      canApplyType2: Boolean(v.elzsfkb),
      cannotApplyReason: v.bnbzyy || '',
      vehicleType: v.cllx || '',
      records: (v.bzxx || []).map(parseApiRecord).filter(Boolean),
      secondaryRecords: (v.ecbzxx || []).map(parseApiRecord).filter(Boolean),
    })),
  };
}

function isRecordRejectedOrCancelled(rec) {
  const s = `${rec?.statusName || ''}`;
  return /不通过|失败|撤销|作废|取消/.test(s);
}

function isRecordPending(rec) {
  const s = `${rec?.statusName || ''}`;
  return /审核中|待审核|受理/.test(s);
}

function normalizeCardStyle(style) {
  return style === 'light' || style === 'solid' ? style : DEFAULT_CARD_STYLE;
}

function getCardPalette(style, urgency) {
  const set = CARD_STYLES[normalizeCardStyle(style)];
  return set[urgency] || set.safe;
}

function buildCardStyleCss() {
  const rules = [];
  for (const style of Object.keys(CARD_STYLES)) {
    for (const urgency of Object.keys(CARD_STYLES[style])) {
      const vars = Object.entries(CARD_STYLES[style][urgency])
        .map(([k, v]) => `--c-${k}: ${v};`)
        .join(' ');
      rules.push(`  .tone-${style}-${urgency} { ${vars} }`);
    }
  }
  return rules.join('\n');
}

function normalizeStateShape(rawState) {
  const base = getDefaultState();
  const state = {
    ...base,
    ...(rawState || {}),
    reminderConfig: {
      ...base.reminderConfig,
      ...(rawState?.reminderConfig || {}),
    },
    tripProfile: {
      ...base.tripProfile,
      ...(rawState?.tripProfile || {}),
    },
    dictionaries: {
      ...base.dictionaries,
      ...(rawState?.dictionaries || {}),
    },
    vehicles: Array.isArray(rawState?.vehicles) ? rawState.vehicles : [],
  };

  if (!state.alipayUrl || OLD_DEFAULT_ALIPAY_URLS.includes(state.alipayUrl)) {
    state.alipayUrl = DEFAULT_ALIPAY_URL;
  }

  state.selectedPlate = normalizePlate(state.selectedPlate);
  state.cardStyle = normalizeCardStyle(state.cardStyle);
  state.plateOrder = (Array.isArray(state.plateOrder) ? state.plateOrder : []).map(normalizePlate).filter(Boolean);
  // 只保留当前使用的字段
  delete state.manualRecord;
  delete state.manualHistory;
  delete state.manualRecords;
  delete state.customPlates;
  return state;
}

function listSyncedPlates(state) {
  const seen = new Set();
  const plates = [];
  for (const v of state.vehicles || []) {
    const p = normalizePlate(v.licenseNumber);
    if (p && !seen.has(p)) {
      seen.add(p);
      plates.push(p);
    }
  }
  // 用户自定义顺序优先；新增车辆未排过序，保持接口顺序排在最后
  const order = Array.isArray(state.plateOrder) ? state.plateOrder : [];
  const rank = (p) => (order.includes(p) ? order.indexOf(p) : order.length);
  return plates.sort((a, b) => rank(a) - rank(b));
}

// 一个组件显示一辆车：默认排序第一的车，Parameter 填 2/3… 显示对应顺序的车。不受 App 内正在查看哪辆车影响
function resolveWidgetSummary(state, widgetParam, todayStr) {
  const plates = listSyncedPlates(state);
  const n = Number(String(widgetParam || '').trim()) || 1;
  return resolvePermitSummaryForPlate(state, plates[n - 1] || plates[0], todayStr);
}

/**
 * 根据交管同步结果解析指定车辆状态
 */
function resolvePermitSummaryForPlate(state, targetPlate, todayStr) {
  const today = todayStr || formatDateYMD(new Date());
  const allPlates = listSyncedPlates(state);
  const query = normalizePlate(targetPlate);

  let plate = '';
  if (query) {
    plate =
      allPlates.find((p) => p === query) ||
      allPlates.find((p) => p.endsWith(query)) ||
      allPlates.find((p) => p.includes(query)) ||
      '';
  }
  if (!plate) {
    plate =
      (state.selectedPlate && allPlates.includes(state.selectedPlate) ? state.selectedPlate : allPlates[0]) ||
      '';
  }

  const apiVehicle =
    (state.vehicles || []).find((v) => normalizePlate(v.licenseNumber) === plate) || null;

  if (!apiVehicle) {
    return {
      hasVehicle: false,
      hasRecord: false,
      plate: '未同步车辆',
      entryTypeName: '--',
      statusLabel: '请登录同步',
      urgency: 'danger',
      remainingDays: 0,
      expiredDays: 0,
      startDate: '',
      endDate: '',
      nextSuggestStartDate: today,
      hasQueuedRenewal: false,
      isPending: false,
      remainingTimes: '',
      progress: 0,
      lastSyncAt: state.lastSyncAt || '',
      dayNodes: [],
    };
  }

  const all = [
    ...(apiVehicle.secondaryRecords || []),
    ...(apiVehicle.records || []),
  ].filter((r) => isValidDateStr(r.validFrom) && isValidDateStr(r.validTo));

  const validCandidates = all.filter((r) => !isRecordRejectedOrCancelled(r));
  validCandidates.sort((a, b) => (a.validTo < b.validTo ? 1 : a.validTo > b.validTo ? -1 : 0));

  const bestApi = validCandidates[0] || null;
  const remainingTimes = apiVehicle.remainingTimes !== '' ? apiVehicle.remainingTimes : '';

  if (!bestApi) {
    return {
      hasVehicle: true,
      hasRecord: false,
      plate: apiVehicle.licenseNumber,
      entryTypeName: '六环内',
      statusLabel: '当前无有效证',
      urgency: 'danger',
      remainingDays: 0,
      expiredDays: 0,
      startDate: '',
      endDate: '',
      nextSuggestStartDate: today,
      hasQueuedRenewal: false,
      isPending: false,
      remainingTimes,
      progress: 0,
      lastSyncAt: state.lastSyncAt || '',
      dayNodes: [],
    };
  }

  const currentCovering =
    validCandidates.find((r) => r.validFrom <= today && r.validTo >= today) || null;
  const futureOnes = validCandidates.filter((r) => r.validFrom > today);
  const queuedRenewal = futureOnes.length > 0 ? futureOnes[0] : null;
  const effective = queuedRenewal || currentCovering || bestApi;

  const startDate = currentCovering ? currentCovering.validFrom : effective.validFrom;
  const endDate = effective.validTo;
  // 接口可能返回「进京证（六环内）」这类长名称，统一成短名
  const rawTypeName = effective.entryTypeName || '六环内';
  const entryTypeName = (rawTypeName.match(/六环[内外]/) || [rawTypeName])[0];
  const pending = isRecordPending(effective);

  const remainingDays = calcRemainingDaysInclusive(today, endDate);
  const expiredDays = remainingDays === 0 ? Math.max(1, diffDays(endDate, today)) : 0;
  const startsInFuture = startDate > today;
  const daysUntilStart = startsInFuture ? diffDays(today, startDate) : 0;

  const totalSpan = Math.max(1, diffDays(startDate, endDate) + 1);
  // 已用进度（含今天）：第 1 天 1/7，到期当天及过期后为满
  const progress =
    remainingDays <= 0
      ? 1
      : startsInFuture
        ? 0
        : Math.max(0, Math.min(1, (totalSpan - remainingDays + 1) / totalSpan));

  let statusLabel = effective.statusName || '有效中';
  let urgency = 'safe';

  if (remainingDays <= 0) {
    statusLabel = '已过期';
    urgency = 'danger';
  } else if (pending) {
    statusLabel = '审核中';
    urgency = remainingDays <= 1 ? 'danger' : 'warn';
  } else if (queuedRenewal && currentCovering) {
    statusLabel = '已衔接续办';
    urgency = 'safe';
  } else if (startsInFuture) {
    statusLabel = `${daysUntilStart}天后生效`;
    urgency = 'safe';
  } else if (remainingDays === 1) {
    statusLabel = '今日到期';
    urgency = 'danger';
  } else if (remainingDays === 2) {
    statusLabel = '明日到期';
    urgency = 'warn';
  } else {
    statusLabel = '有效中';
    urgency = 'safe';
  }

  const nextSuggestStartDate = endDate >= today ? addDays(endDate, 1) : today;

  const timelineStart = addDays(endDate, -6);
  const dayNodes = [];
  for (let i = 0; i < 7; i++) {
    const dStr = addDays(timelineStart, i);
    dayNodes.push({
      date: dStr,
      label: formatDateMD(dStr),
      dayNum: i + 1,
      isPast: dStr < today,
      isToday: dStr === today,
      isReminderDay: i === 5,
      isExpiryDay: i === 6,
    });
  }

  return {
    hasVehicle: true,
    hasRecord: true,
    plate: apiVehicle.licenseNumber,
    entryTypeName,
    statusLabel,
    urgency,
    remainingDays,
    expiredDays,
    startsInFuture,
    daysUntilStart,
    startDate,
    endDate,
    nextSuggestStartDate,
    hasQueuedRenewal: Boolean(queuedRenewal && currentCovering),
    isPending: pending,
    remainingTimes,
    progress,
    lastSyncAt: state.lastSyncAt || '',
    dayNodes,
  };
}

function resolvePermitSummary(state, todayStr) {
  return resolvePermitSummaryForPlate(state, state.selectedPlate, todayStr);
}

function resolveAllVehicleSummaries(state, todayStr) {
  return listSyncedPlates(state).map((p) => resolvePermitSummaryForPlate(state, p, todayStr));
}

function shouldWidgetAutoSync(state, hasToken, nowMs) {
  if (!hasToken) return false;
  if (!state.lastSyncAt) return true;
  const lastMs = Date.parse(state.lastSyncAt);
  if (!Number.isFinite(lastMs)) return true;
  const now = nowMs || Date.now();
  return now - lastMs >= WIDGET_AUTO_SYNC_INTERVAL_MS;
}

function buildReminderPlan(summary, reminderConfig, nowDate) {
  const now = nowDate || new Date();
  if (!summary?.hasRecord || !isValidDateStr(summary.endDate)) return [];
  if (reminderConfig && reminderConfig.enabled === false) return [];

  const hoursBefore1 = reminderConfig?.hoursBefore1Day || [9, 18, 21];
  const hoursDay0 = reminderConfig?.hoursExpiryDay || [9, 18];

  const dayBeforeStr = addDays(summary.endDate, -1);
  const expiryDayStr = summary.endDate;
  const slug = plateToIdSlug(summary.plate);
  const platePrefix = summary.plate ? `[${summary.plate}] ` : '';

  const plans = [];
  const makeLocalDate = (ymd, hour, minute = 0) => {
    const [y, m, d] = ymd.split('-').map(Number);
    return new Date(y, m - 1, d, hour, minute, 0, 0);
  };

  for (const h of hoursBefore1) {
    const triggerDate = makeLocalDate(dayBeforeStr, h, 0);
    if (triggerDate.getTime() > now.getTime()) {
      plans.push({
        id: `jjz-remind-${slug}-d1-${pad2(h)}`,
        plate: summary.plate,
        dayTag: '到期前1天',
        triggerDate,
        dateLabel: `${formatDateMD(dayBeforeStr)} ${pad2(h)}:00`,
        title: `${platePrefix}进京证【明天到期】请尽快续办`,
        body: `当前${summary.entryTypeName}进京证将于明天(${formatDateCN(expiryDayStr)}) 23:59 过期，点击立即在线申请或打开京通。`,
      });
    }
  }

  for (const h of hoursDay0) {
    const triggerDate = makeLocalDate(expiryDayStr, h, 0);
    if (triggerDate.getTime() > now.getTime()) {
      plans.push({
        id: `jjz-remind-${slug}-d0-${pad2(h)}`,
        plate: summary.plate,
        dayTag: '到期当天',
        triggerDate,
        dateLabel: `${formatDateMD(expiryDayStr)} ${pad2(h)}:00`,
        title: `🚨 ${platePrefix}进京证【今晚过期】`,
        body: `今天(${formatDateCN(expiryDayStr)}) 23:59 到期！如未续办请立即打开申请，避免扣分罚款。`,
      });
    }
  }

  return plans;
}

function buildAllVehiclesReminderPlan(state, nowDate, todayStr) {
  const now = nowDate || new Date();
  const summaries = resolveAllVehicleSummaries(state, todayStr || formatDateYMD(now));
  const allPlans = [];
  for (const s of summaries) {
    allPlans.push(...buildReminderPlan(s, state.reminderConfig, now));
  }
  allPlans.sort((a, b) => a.triggerDate.getTime() - b.triggerDate.getTime());
  return allPlans;
}

function buildApplyPayload(vehicle, userInfo, applyDate, entryType, tripProfile) {
  if (!isValidDateStr(applyDate)) throw new Error('生效日期格式必须为 YYYY-MM-DD');
  if (!['六环内', '六环外'].includes(entryType)) throw new Error('进京证类型仅支持 六环内 或 六环外');
  if (!vehicle?.vId || !vehicle?.licenseNumber) throw new Error('缺少交管车辆信息，请先登录北京通同步');
  if (!userInfo?.jsrxm || !userInfo?.jszh) throw new Error('缺少驾驶人信息，请先点右上角「同步」');
  if (!tripProfile?.destinationAddress || !tripProfile?.destinationLng || !tripProfile?.destinationLat) {
    throw new Error('请先点「定位填入」填写进京目的地和坐标');
  }

  const isInside = tripProfile.locationMode !== 'outside';
  const payload = {
    sfzj: isInside ? '1' : '0',
    sqdzgdjd: '',
    sqdzgdwd: '',
    area: tripProfile.area || '北京市',
    jjdq: tripProfile.districtCode || '005',
    xxdz: tripProfile.destinationAddress,
    jjdzgdjd: String(tripProfile.destinationLng),
    jjdzgdwd: String(tripProfile.destinationLat),
    jjmd: tripProfile.purposeCode || '01',
    jjmdmc: tripProfile.purposeName || '自驾旅游',
    jjlk: '',
    jjlkmc: '',
    jjlkgdjd: '',
    jjlkgdwd: '',
    zjxxdz: '',
    zjxxdzgdjd: '',
    zjxxdzgdwd: '',
    applyIdOld: '',
    jjrq: applyDate,
    jsrxm: userInfo.jsrxm,
    jszh: userInfo.jszh,
    jjzzl: entryType === '六环内' ? '01' : '02',
    txrxx: [],
    hphm: vehicle.licenseNumber,
    hpzl: vehicle.licensePlateType || '02',
    cllx: vehicle.vehicleType || '01',
    vId: vehicle.vId,
  };

  if (isInside) {
    payload.zjxxdz = tripProfile.insideAddress || tripProfile.destinationAddress;
    payload.zjxxdzgdjd = String(tripProfile.insideLng || tripProfile.destinationLng);
    payload.zjxxdzgdwd = String(tripProfile.insideLat || tripProfile.destinationLat);
  } else {
    if (!tripProfile.outsideRoadCode || !tripProfile.outsideRoadName) {
      throw new Error('当前在京外时，请选择进京路口（可点「同步官方字典」加载路口列表）');
    }
    payload.jjlk = tripProfile.outsideRoadCode;
    payload.jjlkmc = tripProfile.outsideRoadName;
    payload.jjlkgdjd = String(tripProfile.outsideRoadLng || tripProfile.destinationLng);
    payload.jjlkgdwd = String(tripProfile.outsideRoadLat || tripProfile.destinationLat);
  }

  return payload;
}

function escapeJsonForInlineScript(obj) {
  return JSON.stringify(obj)
    .replace(/</g, '\\u003c')
    .replace(/>/g, '\\u003e')
    .replace(/\u2028/g, '\\u2028')
    .replace(/\u2029/g, '\\u2029');
}

function buildUiStatePayload(state, hasToken, todayStr, nowDate) {
  const today = todayStr || formatDateYMD(new Date());
  const now = nowDate || new Date();
  const allSummaries = resolveAllVehicleSummaries(state, today);
  const summary = resolvePermitSummary(state, today);

  const currentReminders = buildReminderPlan(summary, state.reminderConfig, now).map((r) => ({
    id: r.id,
    plate: r.plate,
    dayTag: r.dayTag,
    dateLabel: r.dateLabel,
    title: r.title,
  }));
  const allRemindersCount = buildAllVehiclesReminderPlan(state, now, today).length;

  const selectedApiVehicle =
    (state.vehicles || []).find((v) => normalizePlate(v.licenseNumber) === summary.plate) || null;

  const historyRecords = [];
  if (selectedApiVehicle) {
    const merged = [
      ...(selectedApiVehicle.secondaryRecords || []),
      ...(selectedApiVehicle.records || []),
    ];
    merged.sort((a, b) => ((a.validTo || '') < (b.validTo || '') ? 1 : -1));
    for (const r of merged) {
      historyRecords.push({
        plate: r.licenseNumber || selectedApiVehicle.licenseNumber,
        entryType: r.entryTypeName || '六环内',
        startDate: r.validFrom || '-',
        endDate: r.validTo || '-',
        statusName: r.statusName || '未知',
        rejected: isRecordRejectedOrCancelled(r),
        pending: isRecordPending(r),
      });
    }
  }

  return {
    appVersion: APP_VERSION,
    today,
    hasToken: Boolean(hasToken),
    lastSyncText: formatSyncTime(state.lastSyncAt),
    userInfo: state.userInfo || null,
    summary,
    allSummaries,
    selectedPlate: summary.plate,
    cardStyle: normalizeCardStyle(state.cardStyle),
    historyRecords: historyRecords.slice(0, 10),
    reminders: currentReminders,
    allRemindersCount,
    reminderConfig: state.reminderConfig || { enabled: true, hoursBefore1Day: [9, 18, 21], hoursExpiryDay: [9, 18] },
    tripProfile: state.tripProfile || {},
    districts: state.dictionaries?.districts?.length ? state.dictionaries.districts : DEFAULT_DISTRICTS,
    purposes: state.dictionaries?.purposes?.length ? state.dictionaries.purposes : DEFAULT_PURPOSES,
    roads: state.dictionaries?.roads || [],
    alipayUrl: state.alipayUrl || DEFAULT_ALIPAY_URL,
  };
}

// ============================================================================
// 2. App 界面（HTML）
// ============================================================================

function buildLoadingHtml(message) {
  return `<!DOCTYPE html>
<html lang="zh-CN">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover" />
<style>
  body { margin: 0; font-family: -apple-system, BlinkMacSystemFont, sans-serif; background: #F1F3F2; color: #1A1D1C;
         min-height: 100vh; display: flex; align-items: center; justify-content: center; text-align: center; padding: 24px; box-sizing: border-box; }
  .box { background: #FFFFFF; border-radius: 22px; padding: 32px 28px; max-width: 300px; width: 100%; }
  .spinner { width: 38px; height: 38px; border: 3.5px solid #E6EAE8; border-top-color: #1B7A50;
             border-radius: 50%; margin: 0 auto 16px; animation: spin 0.8s linear infinite; }
  @keyframes spin { to { transform: rotate(360deg); } }
  h3 { margin: 0 0 8px; font-size: 18px; }
  p { margin: 0; font-size: 13px; color: #5B6360; line-height: 1.5; }
</style>
</head>
<body>
  <div class="box">
    <div class="spinner"></div>
    <h3>正在处理</h3>
    <p>${String(message || '请稍候…').replace(/</g, '&lt;')}</p>
  </div>
</body>
</html>`;
}

function buildAppHtml(initialPayload, initialToast) {
  const safeInitJson = escapeJsonForInlineScript(initialPayload);
  const safeToastJson = escapeJsonForInlineScript(initialToast || null);

  return `<!DOCTYPE html>
<html lang="zh-CN">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width,initial-scale=1,maximum-scale=1,user-scalable=no,viewport-fit=cover" />
<title>进京证助手</title>
<style>
  :root {
    color-scheme: light;
    --bg: #F1F3F2;
    --card: #FFFFFF;
    --text: #1A1D1C;
    --sub: #5B6360;
    --border: #E0E5E2;
    --pill: #ECEFED;
    --primary: #1B7A50;
    --primary-soft: #E0F3E9;
    --shadow: 0 2px 10px rgba(26, 29, 28, 0.05);
  }
${buildCardStyleCss()}
  * { box-sizing: border-box; -webkit-tap-highlight-color: transparent; }
  body {
    margin: 0;
    font-family: -apple-system, BlinkMacSystemFont, "SF Pro Display", "PingFang SC", sans-serif;
    background: var(--bg);
    color: var(--text);
    /* Scriptable 全屏时 ✕ / 分享按钮悬浮在网页上方（约到 105pt），内容须从其下方开始 */
    padding: max(112px, calc(env(safe-area-inset-top) + 12px)) 16px calc(36px + env(safe-area-inset-bottom));
    line-height: 1.45;
  }
  .topbar { display: flex; align-items: center; justify-content: space-between; margin-bottom: 10px; }
  .brand { display: flex; align-items: center; gap: 8px; }
  .brand h1 { margin: 0; font-size: 20px; font-weight: 700; letter-spacing: -0.3px; }
  .auth-dot {
    font-size: 11px; padding: 3px 8px; border-radius: 999px; font-weight: 600;
    display: inline-flex; align-items: center; gap: 5px;
    background: var(--pill); color: var(--sub);
  }
  .auth-dot.on { background: var(--primary-soft); color: var(--primary); }
  .dot { width: 6px; height: 6px; border-radius: 50%; background: currentColor; display: inline-block; }
  .icon-btn {
    flex: none; white-space: nowrap;
    border: none; background: var(--card); color: var(--text);
    border-radius: 999px; padding: 7px 12px; font-size: 13px; font-weight: 600;
    box-shadow: var(--shadow); cursor: pointer;
  }
  .icon-btn:active { opacity: 0.7; transform: scale(0.97); }

  .vehicle-bar { display: flex; align-items: center; gap: 7px; overflow-x: auto; padding: 2px 0 12px; scrollbar-width: none; }
  .vehicle-bar::-webkit-scrollbar { display: none; }
  .v-pill {
    border: 1.5px solid var(--border); background: var(--card); color: var(--text);
    padding: 7px 11px; border-radius: 999px; font-size: 12px; font-weight: 700;
    cursor: pointer; white-space: nowrap; display: inline-flex; align-items: center; gap: 6px;
  }
  .v-pill.on { border-color: var(--primary); }
  .s-dot { width: 7px; height: 7px; border-radius: 50%; display: inline-block; }
  .s-dot { background: var(--c-fill); }
  .v-days { font-size: 11px; opacity: 0.78; font-weight: 600; }

  .hero {
    border-radius: 22px; padding: 18px; background: var(--c-bg); color: var(--c-fg);
    box-shadow: var(--shadow);
    flex: 0 0 100%; min-width: 0; scroll-snap-align: center;
  }
  .hero-track {
    display: flex; gap: 10px; margin: 0 -16px 4px; padding: 0 16px 10px;
    overflow-x: auto; scroll-snap-type: x mandatory; scroll-padding: 0 16px; scrollbar-width: none;
  }
  .hero-track::-webkit-scrollbar { display: none; }
  .hero-track.multi .hero { flex-basis: calc(100% - 18px); }
  .hero-top { display: flex; align-items: center; justify-content: space-between; gap: 8px; }
  .plate-row { display: flex; align-items: center; gap: 6px; }
  .plate-tag { font-size: 16px; font-weight: 800; }
  .type-pill { font-size: 12px; color: var(--c-sub); font-weight: 600; }
  .status-pill { background: var(--c-badgeBg); color: var(--c-badgeFg); padding: 4px 9px; border-radius: 8px; font-size: 12px; font-weight: 700; }
  .hero-main { display: flex; align-items: baseline; justify-content: space-between; margin: 14px 0 10px; }
  .countdown { display: flex; align-items: baseline; gap: 4px; }
  .countdown .num { color: var(--c-num); font-size: 50px; font-weight: 800; line-height: 1; }
  .countdown .unit { font-size: 15px; color: var(--c-sub); font-weight: 600; }
  .expiry-box { text-align: right; }
  .expiry-date { font-size: 15px; font-weight: 700; }
  .expiry-sub { font-size: 12px; color: var(--c-sub); margin-top: 2px; }

  .day-strip { display: grid; grid-template-columns: repeat(7, 1fr); gap: 5px; margin-top: 12px; }
  .day-cell { background: var(--c-badgeBg); border-radius: 10px; padding: 6px 2px; text-align: center; font-size: 10px; }
  .day-cell.past { color: var(--c-sub); }
  .day-cell.today { background: var(--c-fill); color: var(--c-todayFg); font-weight: 700; }
  .day-cell.remind { box-shadow: inset 0 0 0 1.5px var(--c-fill); }
  .day-cell .d-lbl { display: block; font-weight: 700; font-size: 10px; }
  .day-cell .d-tag { display: block; font-size: 10px; margin-top: 2px; }
  .hero-foot { display: flex; justify-content: space-between; font-size: 12px; color: var(--c-sub); margin-top: 12px; }

  .tabs { display: grid; grid-template-columns: repeat(3, 1fr); gap: 4px; background: var(--pill); padding: 4px; border-radius: 12px; margin-bottom: 14px; }
  .tab { border: none; background: transparent; color: var(--sub); font-size: 13px; font-weight: 600; padding: 8px 4px; border-radius: 9px; cursor: pointer; }
  .tab.active { background: var(--card); color: var(--text); box-shadow: 0 2px 6px rgba(0,0,0,0.08); }
  .pane { display: none; }
  .pane.active { display: block; }

  .card { background: var(--card); border-radius: 18px; padding: 16px; box-shadow: var(--shadow); margin-bottom: 12px; }
  .card-hd { display: flex; align-items: center; justify-content: space-between; margin-bottom: 10px; gap: 8px; }
  .card-title { font-size: 15px; font-weight: 700; margin: 0; }
  .card-sub { font-size: 12px; color: var(--sub); margin: 2px 0 0; }
  .btn-row { display: flex; gap: 8px; flex-wrap: wrap; margin-top: 10px; }
  .btn {
    flex: 1; min-width: 120px; border: none; border-radius: 12px;
    padding: 12px 14px; font-size: 14px; font-weight: 600; cursor: pointer;
    display: inline-flex; align-items: center; justify-content: center; gap: 6px;
  }
  .btn:active { opacity: 0.78; transform: scale(0.98); }
  .btn-primary { background: var(--primary); color: #FFFFFF; }
  .btn-green { background: var(--primary); color: #FFFFFF; }
  .btn-soft { background: var(--pill); color: var(--text); }
  .btn-danger { background: #FCE5E2; color: #C4362B; }
  .btn-sm { padding: 6px 10px; font-size: 12px; border-radius: 8px; flex: 0 0 auto; min-width: auto; }

  .seg { display: flex; gap: 6px; background: var(--pill); padding: 3px; border-radius: 10px; margin-bottom: 10px; }
  .seg button { flex: 1; border: none; background: transparent; color: var(--sub); padding: 7px 6px; border-radius: 8px; font-size: 13px; font-weight: 600; cursor: pointer; }
  .seg button.on { background: var(--card); color: var(--text); box-shadow: 0 1px 4px rgba(0,0,0,0.08); }
  .date-chips { display: flex; gap: 6px; flex-wrap: wrap; margin-bottom: 10px; }
  .chip {
    border: 1px solid var(--border); background: var(--pill); color: var(--text);
    border-radius: 10px; padding: 8px 11px; font-size: 12px; font-weight: 700; cursor: pointer;
  }
  .chip.on { border-color: var(--primary); background: var(--primary-soft); color: var(--primary); }

  .trip-box {
    background: var(--pill); border-radius: 12px; padding: 10px 12px; margin-bottom: 10px;
    font-size: 12px; display: flex; align-items: center; justify-content: space-between; gap: 8px;
  }
  .field { margin-bottom: 10px; }
  .field label { display: block; font-size: 12px; color: var(--sub); margin-bottom: 4px; font-weight: 600; }
  .field input, .field select {
    width: 100%; max-width: 100%; min-width: 0; display: block;
    -webkit-appearance: none; appearance: none;
    border: 1px solid var(--border); background: var(--pill); color: var(--text);
    border-radius: 10px; padding: 10px 12px; font-size: 14px; font-family: inherit;
    min-height: 42px;
  }
  .grid2 { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; }

  .list-item { display: flex; align-items: center; justify-content: space-between; padding: 10px 0; border-bottom: 1px solid var(--border); gap: 8px; }
  .list-item:last-child { border-bottom: none; padding-bottom: 0; }
  .fleet-row {
    display: flex; align-items: center; justify-content: space-between;
    padding: 10px 12px; border-radius: 12px; background: var(--pill);
    margin-bottom: 8px; cursor: pointer; border: 1.5px solid transparent;
  }
  .fleet-row.selected { border-color: var(--primary); background: var(--card); }
  .fleet-row:last-child { margin-bottom: 0; }
  .fleet-main { flex: 1; min-width: 0; }
  .move-btn { border: none; background: var(--primary-soft); color: var(--primary); border-radius: 10px; min-width: 48px; height: 44px; margin-left: 8px; font-size: 12px; font-weight: 700; cursor: pointer; }
  .badge { font-size: 11px; font-weight: 700; padding: 3px 8px; border-radius: 6px; background: var(--pill); color: var(--sub); white-space: nowrap; }
  .badge.ok { background: #E0F3E9; color: #1B7A50; }
  .badge.warn { background: #FDF0CF; color: #946000; }
  .badge.err { background: #FCE5E2; color: #C4362B; }

  .preview-wrap { display: flex; flex-direction: column; gap: 14px; align-items: center; background: #DDE3E0; border-radius: 14px; padding: 16px 12px; }
  .w-mock { border-radius: 22px; padding: 14px 15px; background: var(--c-bg); color: var(--c-fg); font-size: 11px; line-height: 16px; display: flex; flex-direction: column; justify-content: space-between; }
  .w-med { width: 100%; max-width: 338px; height: 158px; }
  .w-track { display: flex; gap: 12px; width: 100%; overflow-x: auto; scroll-snap-type: x mandatory; scrollbar-width: none; }
  .w-track::-webkit-scrollbar { display: none; }
  .w-track > div { flex: 0 0 100%; min-width: 0; scroll-snap-align: center; text-align: center; }
  .w-track .w-mock { margin: 0 auto; text-align: left; }
  .w-hd { display: flex; justify-content: space-between; align-items: center; font-size: 13px; line-height: 18px; }
  .w-badge { background: var(--c-badgeBg); color: var(--c-badgeFg); font-size: 10px; font-weight: 600; padding: 0 6px; border-radius: 6px; }
  .w-sub { color: var(--c-sub); }
  .w-count { font-size: 14px; line-height: 38px; color: var(--c-sub); white-space: nowrap; }
  .w-count b { font-size: 38px; color: var(--c-num); }
  .w-count b.txt { font-size: 22px; }
  .w-body { display: flex; align-items: center; gap: 16px; }
  .w-left { flex: 0 0 122px; }
  .w-info { flex: 1; min-width: 0; line-height: 20px; }
  .w-info div { display: flex; justify-content: space-between; gap: 6px; white-space: nowrap; }
  .pbar { height: 6px; border-radius: 99px; background: var(--c-track); overflow: hidden; margin-top: 6px; }
  .pbar > i { display: block; height: 100%; border-radius: 99px; background: var(--c-fill); }

  .modal-mask { position: fixed; inset: 0; background: rgba(0,0,0,0.45); backdrop-filter: blur(4px); z-index: 990; display: none; align-items: center; justify-content: center; padding: 20px; }
  .modal-mask.show { display: flex; }
  .modal-card { background: var(--card); color: var(--text); border-radius: 20px; padding: 20px; width: 100%; max-width: 340px; box-shadow: 0 14px 36px rgba(0,0,0,0.3); }

  .toast {
    position: fixed; top: 50%; left: 50%; z-index: 999;
    width: max-content; max-width: 84vw; min-width: 200px;
    padding: 15px 18px; border-radius: 16px; font-size: 14px; font-weight: 600; line-height: 1.55;
    color: #FFFFFF; background: #3F4744; box-shadow: 0 10px 28px rgba(26,29,28,0.22);
    transform: translate(-50%, -50%) scale(0.92); opacity: 0; pointer-events: none;
    transition: opacity 0.2s ease, transform 0.2s ease; text-align: center;
    word-break: break-word;
  }
  .toast.show { transform: translate(-50%, -50%) scale(1); opacity: 1; pointer-events: auto; }
  .toast.success { background: #1B7A50; }
  .toast.error { background: #B5382D; }

  .err-banner {
    display: none; margin-top: 10px; padding: 11px 13px; border-radius: 12px;
    background: #FCE5E2; border: 1px solid #F0B9B3;
    color: #B5382D; font-size: 13px; line-height: 1.55; word-break: break-word;
  }
  .err-banner.show { display: block; }
  .err-banner.ok {
    background: #E0F3E9; border-color: #A9DCC2; color: #1B7A50;
  }
  .loading-mask { position: fixed; inset: 0; background: rgba(0,0,0,0.45); backdrop-filter: blur(4px); z-index: 998; display: none; align-items: center; justify-content: center; }
  .loading-mask.show { display: flex; }
  .loading-card { background: var(--card); color: var(--text); border-radius: 18px; padding: 20px 26px; text-align: center; }
  .spin { width: 28px; height: 28px; border: 3px solid var(--pill); border-top-color: var(--primary); border-radius: 50%; margin: 0 auto 10px; animation: spin 0.75s linear infinite; }
  @keyframes spin { to { transform: rotate(360deg); } }
  .hint { font-size: 12px; color: var(--sub); line-height: 1.55; }
</style>
</head>
<body>
  <div id="toast" class="toast"></div>
  <div id="loading" class="loading-mask">
    <div class="loading-card">
      <div class="spin"></div>
      <div id="loadingText" style="font-size:14px;font-weight:600;">处理中…</div>
    </div>
  </div>

  <!-- Confirm Real Submission Modal -->
  <div id="confirmApplyModal" class="modal-mask" onclick="if(event.target===this)closeConfirmApply()">
    <div class="modal-card">
      <h3 style="margin:0 0 8px;font-size:17px;">确认向交管局提交真实申请</h3>
      <p class="hint" style="margin:0 0 10px;">点确认后将直接调用北京市交管局 <code>insertApplyRecord</code> 接口提交申请，并自动回查最新状态：</p>
      <div id="confirmApplyDetail" style="background:var(--pill);border-radius:12px;padding:10px 12px;font-size:13px;line-height:1.75;margin-bottom:12px;"></div>
      <div class="btn-row">
        <button class="btn btn-soft" onclick="closeConfirmApply()">取消</button>
        <button class="btn btn-green" onclick="doConfirmApply()">确认提交</button>
      </div>
    </div>
  </div>

  <div class="topbar">
    <div class="brand">
      <h1>进京证助手</h1>
      <span id="authBadge" class="auth-dot"><i class="dot"></i><span id="authText">未登录</span></span>
    </div>
    <button class="icon-btn" onclick="triggerSync()">同步</button>
  </div>

  <div id="vehicleBar" class="vehicle-bar"></div>
  <div id="heroCard" class="hero-track"></div>

  <div class="tabs">
    <button class="tab active" data-tab="flow" onclick="switchTab('flow')">同步与申请</button>
    <button class="tab" data-tab="widget" onclick="switchTab('widget')">提醒与组件</button>
    <button class="tab" data-tab="config" onclick="switchTab('config')">行程与设置</button>
  </div>

  <!-- Tab 1: Sync & Real Apply -->
  <div id="pane-flow" class="pane active">
    <div id="fleetOverviewCard" class="card" style="display:none;">
      <div class="card-hd">
        <div>
          <h3 class="card-title">名下全部车辆（交管实时数据）</h3>
          <p class="card-sub">点「上移」调整顺序，排第一的显示在桌面</p>
        </div>
      </div>
      <div id="fleetList"></div>
      <p class="hint" style="margin:10px 0 0;">调整后想让桌面马上更新：长按桌面组件 → 编辑小组件 → 点空白处退出。</p>
    </div>

    <div class="card">
      <div class="card-hd">
        <div>
          <h3 class="card-title">① 北京通登录 &amp; 自动同步</h3>
          <p class="card-sub" id="syncSub">Token 有效时打开即自动同步；过期后点左侧重登即可</p>
        </div>
      </div>
      <div class="btn-row">
        <button class="btn btn-primary" onclick="sendAction('loginBjt', {}, '正在打开北京通官方登录页…')">北京通登录</button>
      </div>
    </div>

    <div class="card">
      <div class="card-hd">
        <div>
          <h3 class="card-title" id="applyCardTitle">② 真实在线提交进京证</h3>
          <p class="card-sub">直接调用交管局接口提交，或一键打开支付宝京通办理</p>
        </div>
        <button class="btn btn-soft btn-sm" onclick="checkAllowedDates()">查可办日期</button>
      </div>

      <div class="seg">
        <button id="type-in" class="on" onclick="setEntryType('六环内')">六环内（限12次/年）</button>
        <button id="type-out" onclick="setEntryType('六环外')">六环外（不限次）</button>
      </div>

      <!-- 可办日期 -->
      <div id="allowedDatesWrap" style="display:none;">
        <div class="hint" style="margin-bottom:6px;">交管局当前允许办理的生效日期：</div>
        <div id="allowedDatesChips" class="date-chips"></div>
      </div>

      <div class="field">
        <label>申请生效日期（含当天共 7 天，截止 <strong id="calcEndLbl">--</strong> 23:59）</label>
        <input id="applyDateInput" type="date" onchange="onDateInputChange()" />
      </div>

      <!-- 行程目的地，未填时可一键定位 -->
      <div id="tripQuickBox" class="trip-box"></div>

      <div class="btn-row">
        <button class="btn btn-green" onclick="prepareRealSubmit()">提交真实申请</button>
        <button class="btn btn-soft" onclick="sendAction('openAlipay', {})">打开支付宝京通</button>
      </div>
      <div id="applyResultBanner" class="err-banner"></div>
    </div>

    <div class="card">
      <div class="card-hd">
        <h3 class="card-title" id="historyTitle">交管办证记录</h3>
        <span class="hint" id="recordCount">0 条</span>
      </div>
      <div id="historyList"></div>
    </div>
  </div>

  <!-- Tab 2: Reminders & Widget -->
  <div id="pane-widget" class="pane">
    <div class="card">
      <div class="card-hd">
        <div>
          <h3 class="card-title">前一天阶梯强提醒</h3>
          <p class="card-sub" id="remindSub">按真实到期日自动排期，所有车辆互不覆盖</p>
        </div>
        <button id="remindToggleBtn" class="icon-btn" onclick="toggleReminderEnabled()">已开启</button>
      </div>
      <div id="reminderList"></div>
      <div class="btn-row">
        <button class="btn btn-primary" onclick="sendAction('testNotify', {}, '正在发送测试提醒…')">发 5 秒测试通知</button>
        <button class="btn btn-soft" onclick="sendAction('reschedule', {}, '正在重排全车提醒…')">重排全车提醒</button>
      </div>
      <p class="hint" style="margin:10px 0 0;">开专注模式时，请在 <strong>系统设置 → 专注模式 → 允许通知的 App</strong> 加入 <strong>Scriptable</strong>。</p>
    </div>

    <div class="card">
      <div class="card-hd">
        <div>
          <h3 class="card-title">桌面小组件实时预览</h3>
          <p class="card-sub">一个组件显示一辆车，默认是排第一的车；左右滑动预览</p>
        </div>
      </div>
      <div class="seg" role="group" aria-label="卡片配色">
        <button id="style-light" onclick="setCardStyle('light')">白底</button>
        <button id="style-solid" onclick="setCardStyle('solid')">整块变色</button>
      </div>
      <div id="widgetPreview" class="preview-wrap"></div>
      <p class="hint" style="margin:10px 0 0;">要显示其他车，在桌面长按组件 → 编辑小组件，Parameter 填 <code>2</code>（第几辆就填几）。</p>
    </div>
  </div>

  <!-- Tab 3: Trip Profile & Alipay Link -->
  <div id="pane-config" class="pane">
    <div class="card">
      <div class="card-hd">
        <div>
          <h3 class="card-title">进京行程信息（交管接口必填）</h3>
          <p class="card-sub">填一次永久复用；点右侧按钮可直接用手机定位自动填</p>
        </div>
        <button class="btn btn-primary btn-sm" onclick="sendAction('locateMe', {}, '获取当前位置并转高德坐标…')">定位填入</button>
      </div>

      <div class="seg">
        <button id="loc-in" class="on" onclick="setLocMode('inside')">车辆已在京内</button>
        <button id="loc-out" onclick="setLocMode('outside')">进京前（京外）</button>
      </div>

      <div class="grid2">
        <div class="field">
          <label>目的地行政区</label>
          <select id="tpDistrict"></select>
        </div>
        <div class="field">
          <label>进京目的</label>
          <select id="tpPurpose"></select>
        </div>
      </div>

      <div class="field">
        <label>进京目的地详细地址（如：北京市朝阳区xxx）</label>
        <input id="tpAddr" type="text" placeholder="点击右上角「定位填入」自动获取" />
      </div>

      <div class="grid2">
        <div class="field">
          <label>高德经度 (Lng)</label>
          <input id="tpLng" type="text" placeholder="116.xxxx" />
        </div>
        <div class="field">
          <label>高德纬度 (Lat)</label>
          <input id="tpLat" type="text" placeholder="39.xxxx" />
        </div>
      </div>

      <div id="outsideFields" style="display:none;">
        <div class="field" id="roadSelectWrap" style="display:none;">
          <label>选择进京路口（来自官方字典）</label>
          <select id="tpRoadSelect" onchange="onRoadSelectChange()"></select>
        </div>
        <div class="grid2">
          <div class="field">
            <label>进京路口代码 (jjlk)</label>
            <input id="tpRoadCode" type="text" placeholder="点下方同步官方字典" />
          </div>
          <div class="field">
            <label>进京路口名称</label>
            <input id="tpRoadName" type="text" placeholder="例如 京港澳高速" />
          </div>
        </div>
      </div>

      <div class="btn-row">
        <button class="btn btn-primary" onclick="saveTripProfile()">保存行程信息</button>
        <button class="btn btn-soft" onclick="sendAction('loadDicts', {}, '拉取官方行政区/目的/路口字典…')">同步官方字典</button>
      </div>
    </div>

    <div class="card">
      <div class="card-hd">
        <h3 class="card-title">支付宝京通直达链接与账号</h3>
      </div>
      <div class="field">
        <label>支付宝京通直达链接（默认已直达京通小程序 2021001135679870）</label>
        <input id="cfgAlipay" type="text" placeholder="alipays://platformapi/startapp?appId=2021001135679870" />
      </div>
      <div class="btn-row">
        <button class="btn btn-primary" onclick="saveBasicSettings()">保存并解析</button>
        <button class="btn btn-soft" onclick="sendAction('openAlipay', {})">测试跳转</button>
        <button id="logoutBtn" class="btn btn-danger" onclick="sendAction('logout', {}, '正在退出登录…')">清除Token</button>
      </div>
      <p class="hint" style="margin:10px 0 0;">版本 v<span id="verTxt"></span> · 数据来自交管局 · 不上传第三方服务器。</p>
    </div>
  </div>

<script>
  let APP = ${safeInitJson};
  let INIT_TOAST = ${safeToastJson};
  let selectedEntryType = '六环内';
  let selectedLocMode = 'inside';
  let allowedDates = [];
  let pendingApplyArgs = null;
  let toastTimer = null;
  let lastHeroHtml = '';
  let swipedPlate = '';
  let heroTimer = null;

  function addDaysLocal(ymd, days) {
    if (!/^\\d{4}-\\d{2}-\\d{2}$/.test(ymd || '')) return '--';
    const p = ymd.split('-').map(Number);
    const d = new Date(Date.UTC(p[0], p[1] - 1, p[2] + days));
    return d.getUTCFullYear() + '-' + String(d.getUTCMonth() + 1).padStart(2, '0') + '-' + String(d.getUTCDate()).padStart(2, '0');
  }

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  }

  function showToast(text, type) {
    const el = document.getElementById('toast');
    el.textContent = text;
    el.className = 'toast show ' + (type || 'info');
    el.onclick = () => { el.className = 'toast'; };
    if (toastTimer) clearTimeout(toastTimer);
    const duration = type === 'error' ? 7000 : 3500;
    toastTimer = setTimeout(() => { el.className = 'toast'; }, duration);

    const banner = document.getElementById('applyResultBanner');
    if (banner) {
      if (type === 'error') {
        banner.textContent = '' + text;
        banner.className = 'err-banner show';
      } else if (type === 'success' && text.includes('受理')) {
        banner.textContent = text;
        banner.className = 'err-banner show ok';
      }
    }
  }

  function showLoading(msg) {
    document.getElementById('loadingText').textContent = msg || '处理中…';
    document.getElementById('loading').classList.add('show');
  }

  function hideLoading() {
    document.getElementById('loading').classList.remove('show');
  }

  function sendAction(action, payload, loadingMsg) {
    if (loadingMsg) showLoading(loadingMsg);
    const q = encodeURIComponent(JSON.stringify(payload || {}));
    window.location.href = 'jjz-action://' + action + '?p=' + q;
  }

  window.__onNativeResponse = function(res) {
    hideLoading();
    if (res && res.state) {
      const prevPlate = APP.selectedPlate;
      APP = res.state;
      if (prevPlate !== APP.selectedPlate) {
        allowedDates = [];
        document.getElementById('applyDateInput').value = APP.summary.nextSuggestStartDate || APP.today;
      }
      renderAll();
    }
    if (res && Array.isArray(res.allowedDates)) {
      allowedDates = res.allowedDates;
      if (allowedDates.length > 0 && !allowedDates.includes(document.getElementById('applyDateInput').value)) {
        document.getElementById('applyDateInput').value = allowedDates[0];
        onDateInputChange();
      }
      renderAllowedDates();
    }
    if (res && res.openConfirmApply) {
      openConfirmModal(res.openConfirmApply);
    }
    if (res && res.toast) {
      showToast(res.toast.text, res.toast.type);
    }
  };

  function switchTab(name) {
    document.querySelectorAll('.tab').forEach((b) => b.classList.toggle('active', b.dataset.tab === name));
    document.querySelectorAll('.pane').forEach((p) => p.classList.toggle('active', p.id === 'pane-' + name));
  }

  function triggerSync() {
    if (!APP.hasToken) {
      showToast('尚未登录北京通，正在打开登录页…', 'info');
      sendAction('loginBjt', {}, '正在打开北京通官方登录页…');
      return;
    }
    sendAction('sync', {}, '正在同步交管后台真实数据…');
  }

  function setEntryType(t) {
    selectedEntryType = t;
    document.getElementById('type-in').classList.toggle('on', t === '六环内');
    document.getElementById('type-out').classList.toggle('on', t === '六环外');
  }

  function onDateInputChange() {
    const v = document.getElementById('applyDateInput').value;
    document.getElementById('calcEndLbl').textContent = addDaysLocal(v, 6);
    renderAllowedDates();
  }

  function checkAllowedDates() {
    if (!APP.hasToken) {
      showToast('请先登录北京通', 'error');
      return;
    }
    if (!APP.summary.hasVehicle) {
      showToast('请先同步车辆状态', 'error');
      return;
    }
    sendAction('checkDates', { plate: APP.selectedPlate, entryType: selectedEntryType }, '正在向交管局查询可办日期…');
  }

  function renderAllowedDates() {
    const wrap = document.getElementById('allowedDatesWrap');
    const box = document.getElementById('allowedDatesChips');
    if (!allowedDates || allowedDates.length === 0) {
      wrap.style.display = 'none';
      return;
    }
    const cur = document.getElementById('applyDateInput').value;
    wrap.style.display = 'block';
    box.innerHTML = allowedDates.map((d) =>
      '<button class="chip ' + (d === cur ? 'on' : '') + '" onclick="pickAllowedDate(\\'' + esc(d) + '\\')">' + esc(d) + '</button>'
    ).join('');
  }

  function pickAllowedDate(d) {
    document.getElementById('applyDateInput').value = d;
    onDateInputChange();
  }

  function prepareRealSubmit() {
    const banner = document.getElementById('applyResultBanner');
    if (banner) banner.className = 'err-banner';
    if (!APP.hasToken) {
      showToast('请先登录北京通后再提交', 'error');
      return;
    }
    if (!APP.summary.hasVehicle) {
      showToast('未同步到车辆，请先点右上角「同步」', 'error');
      return;
    }
    const tp = APP.tripProfile || {};
    if (!tp.destinationAddress || !tp.destinationLng || !tp.destinationLat) {
      showToast('请先点上方「一键定位填入」获取目的地坐标，再点提交', 'error');
      return;
    }
    const applyDate = document.getElementById('applyDateInput').value;
    // 先经 checkHandle 校验，通过后再弹确认框
    sendAction(
      'precheckApply',
      { plate: APP.selectedPlate, applyDate, entryType: selectedEntryType },
      '正在向交管局校验办理资格与可办日期…'
    );
  }

  function openConfirmModal(info) {
    pendingApplyArgs = info;
    const tp = APP.tripProfile || {};
    document.getElementById('confirmApplyDetail').innerHTML =
      '<div>车牌号：<strong>' + esc(info.plate) + '</strong></div>' +
      '<div>驾驶人：<strong>' + esc(info.driverName || '已同步') + '</strong></div>' +
      '<div>证种：<strong>' + esc(info.entryType) + '</strong></div>' +
      '<div>生效周期：<strong>' + esc(info.applyDate) + ' ~ ' + esc(addDaysLocal(info.applyDate, 6)) + '</strong></div>' +
      '<div>在京状态：<strong>' + (tp.locationMode === 'outside' ? '京外进京（' + esc(tp.outsideRoadName || '-') + '）' : '已在京内') + '</strong></div>' +
      '<div>目的地：<strong>' + esc(tp.destinationAddress) + '</strong></div>' +
      '<div>高德坐标：<strong>' + esc(tp.destinationLng) + ', ' + esc(tp.destinationLat) + '</strong></div>';
    document.getElementById('confirmApplyModal').classList.add('show');
  }

  function closeConfirmApply() {
    document.getElementById('confirmApplyModal').classList.remove('show');
  }

  function doConfirmApply() {
    closeConfirmApply();
    if (!pendingApplyArgs) return;
    sendAction('applyOnline', pendingApplyArgs, '正在向北京市交管局提交真实申请…');
  }

  function toggleReminderEnabled() {
    const next = !(APP.reminderConfig && APP.reminderConfig.enabled !== false);
    sendAction('toggleReminder', { enabled: next }, '正在更新全车提醒排期…');
  }

  function setLocMode(m) {
    selectedLocMode = m;
    document.getElementById('loc-in').classList.toggle('on', m === 'inside');
    document.getElementById('loc-out').classList.toggle('on', m === 'outside');
    document.getElementById('outsideFields').style.display = m === 'outside' ? 'block' : 'none';
  }

  function onRoadSelectChange() {
    const sel = document.getElementById('tpRoadSelect');
    const code = sel.value;
    const road = (APP.roads || []).find((r) => r.code === code);
    if (road) {
      document.getElementById('tpRoadCode').value = road.code;
      document.getElementById('tpRoadName').value = road.name;
    }
  }

  function saveTripProfile() {
    const dSel = document.getElementById('tpDistrict');
    const pSel = document.getElementById('tpPurpose');
    const pOpt = pSel.options[pSel.selectedIndex];
    sendAction('saveTrip', {
      locationMode: selectedLocMode,
      districtCode: dSel.value,
      purposeCode: pSel.value,
      purposeName: pOpt ? pOpt.text.replace(/^\\d+\\s+/, '') : '自驾旅游',
      destinationAddress: document.getElementById('tpAddr').value.trim(),
      destinationLng: document.getElementById('tpLng').value.trim(),
      destinationLat: document.getElementById('tpLat').value.trim(),
      outsideRoadCode: document.getElementById('tpRoadCode').value.trim(),
      outsideRoadName: document.getElementById('tpRoadName').value.trim(),
    }, '正在保存行程信息…');
  }

  function saveBasicSettings() {
    sendAction('saveSettings', {
      alipayUrl: document.getElementById('cfgAlipay').value.trim(),
    }, '正在保存并解析链接…');
  }

  function shortDayBadge(v) {
    if (!v.hasRecord) return '无有效证';
    if (v.remainingDays > 0) return '剩' + v.remainingDays + '天';
    return '过期' + v.expiredDays + '天';
  }

  function tone(v) {
    return 'tone-' + APP.cardStyle + '-' + v.urgency;
  }

  function cardList() {
    return (APP.allSummaries && APP.allSummaries.length) ? APP.allSummaries : [APP.summary];
  }

  function pickPlate(plate) {
    swipedPlate = '';
    sendAction('selectPlate', { plate: plate });
  }

  function moveUp(plate) {
    const order = cardList().map((v) => v.plate);
    const i = order.indexOf(plate);
    if (i < 1) return;
    order.splice(i - 1, 0, order.splice(i, 1)[0]);
    sendAction('setPlateOrder', { order: order });
  }

  function scrollToSelected() {
    const track = document.getElementById('heroCard');
    const i = cardList().findIndex((v) => v.plate === APP.selectedPlate);
    const card = track.children[i];
    if (card) track.scrollLeft = card.offsetLeft - (track.clientWidth - card.offsetWidth) / 2 - track.offsetLeft;
  }

  // 滑动停稳后，把居中的那张卡设为当前车
  function onHeroSettled() {
    const track = document.getElementById('heroCard');
    if (!track.clientWidth) return;
    const mid = track.offsetLeft + track.scrollLeft + track.clientWidth / 2;
    let best = 0;
    let bestGap = Infinity;
    Array.from(track.children).forEach((c, i) => {
      const gap = Math.abs(c.offsetLeft + c.offsetWidth / 2 - mid);
      if (gap < bestGap) { bestGap = gap; best = i; }
    });
    const v = cardList()[best];
    if (v && v.hasVehicle && v.plate !== (swipedPlate || APP.selectedPlate)) {
      swipedPlate = v.plate;
      sendAction('selectPlate', { plate: v.plate });
    }
  }

  function renderHero() {
    const track = document.getElementById('heroCard');
    const cards = cardList();
    const html = cards.map(heroHtml).join('');
    track.classList.toggle('multi', cards.length > 1);
    if (html !== lastHeroHtml) {
      lastHeroHtml = html;
      track.innerHTML = html;
      swipedPlate = '';
    }
    // 由滑动触发的切换保持当前位置，避免打断手势
    if (!swipedPlate) scrollToSelected();
    if (swipedPlate === APP.selectedPlate) swipedPlate = '';
  }

  function heroHtml(s) {
    const countHtml = !s.hasVehicle
      ? '<span class="num" style="font-size:28px;">请登录同步</span>'
      : !s.hasRecord
        ? '<span class="num" style="font-size:28px;">无有效证</span>'
        : s.remainingDays > 0
          ? '<span class="unit">剩</span><span class="num">' + s.remainingDays + '</span><span class="unit">天</span>'
          : '<span class="num" style="font-size:28px;">已过期 ' + s.expiredDays + ' 天</span>';

    const dayStripHtml = (s.dayNodes && s.dayNodes.length)
      ? '<div class="day-strip">' + s.dayNodes.map((n) => {
          const cls = ['day-cell'];
          if (n.isPast) cls.push('past');
          if (n.isToday) cls.push('today');
          if (n.isReminderDay && !n.isToday) cls.push('remind');
          const tag = n.isToday ? '今天' : (n.isExpiryDay ? '到期' : (n.isReminderDay ? '提醒' : 'D' + n.dayNum));
          return '<div class="' + cls.join(' ') + '"><span class="d-lbl">' + esc(n.label) + '</span><span class="d-tag">' + tag + '</span></div>';
        }).join('') + '</div>'
      : '';

    return '<div class="hero ' + tone(s) + '">' +
      '<div class="hero-top">' +
        '<div class="plate-row"><span class="plate-tag">' + esc(s.plate) + '</span><span class="type-pill">' + esc(s.entryTypeName) + '</span></div>' +
        '<span class="status-pill">' + esc(s.statusLabel) + '</span>' +
      '</div>' +
      '<div class="hero-main">' +
        '<div class="countdown">' + countHtml + '</div>' +
        '<div class="expiry-box">' +
          '<div class="expiry-date">' + (s.hasRecord ? esc(s.endDate) + ' 止' : '尚未查到有效证') + '</div>' +
          '<div class="expiry-sub">' + (s.hasRecord ? '23:59 到期 · 交管真实数据' : (s.hasVehicle ? '可在下方提交申请' : '登录北京通即可同步')) + '</div>' +
        '</div>' +
      '</div>' +
      dayStripHtml +
      '<div class="hero-foot">' +
        '<span>' + (s.remainingTimes !== '' ? '全年剩余 ' + esc(s.remainingTimes) + ' / 12 次' : (s.hasRecord ? '周期 ' + esc(s.startDate.slice(5)) + ' ~ ' + esc(s.endDate.slice(5)) : '等待同步')) + '</span>' +
        '<span>同步: ' + esc(APP.lastSyncText) + '</span>' +
      '</div></div>';
  }

  function renderWidgetPreview() {
    document.getElementById('style-light').classList.toggle('on', APP.cardStyle === 'light');
    document.getElementById('style-solid').classList.toggle('on', APP.cardStyle === 'solid');

    const cars = cardList();
    const md = (d) => esc(d.slice(5).replace('-', '/'));
    const build = (s) => {
      const hd = '<div class="w-hd"><strong>进京证</strong><span class="w-badge">' + esc(s.statusLabel) + '</span></div>';
      const count = !s.hasRecord
        ? '<b class="txt">' + (s.hasVehicle ? '无有效证' : '请登录') + '</b>'
        : s.remainingDays > 0
          ? '剩 <b>' + s.remainingDays + '</b> 天'
          : '<b class="txt">过期 ' + s.expiredDays + ' 天</b>';
      const main = '<div class="w-count">' + count + '</div><div class="pbar"><i style="width:' + Math.round((s.progress || 0) * 100) + '%;"></i></div>';
      const times = s.remainingTimes !== '' ? esc(s.remainingTimes) : '--';
      const info = (k, v) => '<div><span class="w-sub">' + k + '</span><strong>' + v + '</strong></div>';

      const medium =
        '<div class="w-mock w-med ' + tone(s) + '">' + hd +
          '<div class="w-body"><div class="w-left">' + main + '</div><div class="w-info">' +
            info('车牌', esc(s.plate)) +
            info('到期', s.hasRecord ? md(s.endDate) + ' 23:59' : '未同步') +
            info('全年剩余', times + ' / 12 次') +
            (s.hasRecord ? info('周期', md(s.startDate) + ' ~ ' + md(s.endDate)) : '') +
          '</div></div>' +
          '<div class="w-sub">' + esc(s.entryTypeName) + ' · 同步 ' + esc(APP.lastSyncText) + '</div>' +
        '</div>';
      return medium;
    };
    document.getElementById('widgetPreview').innerHTML = '<div class="w-track">' + cars.map((v, i) =>
      '<div>' + build(v) + (cars.length > 1
        ? '<div class="hint" style="margin-top:8px;">' + (i + 1) + ' / ' + cars.length + ' · Parameter ' + (i === 0 ? '留空' : '填 ' + (i + 1)) + '</div>'
        : '') + '</div>'
    ).join('') + '</div>';
  }

  // 只重绘卡片和预览，不走 renderAll，避免清掉用户未保存的行程输入
  function setCardStyle(style) {
    if (APP.cardStyle === style) return;
    APP.cardStyle = style;
    renderHero();
    renderWidgetPreview();
    sendAction('setCardStyle', { style: style });
  }

  function renderAll() {
    const s = APP.summary;
    const allV = APP.allSummaries || [];

    const authBadge = document.getElementById('authBadge');
    authBadge.className = 'auth-dot ' + (APP.hasToken ? 'on' : '');
    document.getElementById('authText').textContent = APP.hasToken ? 'Token 有效' : '未登录/已过期';
    document.getElementById('logoutBtn').style.display = APP.hasToken ? 'inline-flex' : 'none';
    document.getElementById('verTxt').textContent = APP.appVersion;

    // 顶部多车切换胶囊
    const vb = document.getElementById('vehicleBar');
    if (allV.length > 0) {
      vb.style.display = 'flex';
      vb.innerHTML = allV.map((v) =>
        '<button class="v-pill ' + (v.plate === s.plate ? 'on' : '') + '" onclick="pickPlate(\\'' + esc(v.plate) + '\\')">' +
          '<span class="s-dot tone-light-' + esc(v.urgency) + '"></span>' +
          '<span>' + esc(v.plate) + '</span>' +
          '<span class="v-days">' + esc(shortDayBadge(v)) + '</span>' +
        '</button>'
      ).join('');
    } else {
      vb.style.display = 'none';
    }

    // 多车总览卡片
    const fleetCard = document.getElementById('fleetOverviewCard');
    if (allV.length >= 2) {
      fleetCard.style.display = 'block';
      document.getElementById('fleetList').innerHTML = allV.map((v, i) => {
        const bCls = v.urgency === 'safe' ? 'ok' : (v.urgency === 'warn' ? 'warn' : 'err');
        const sub = v.hasRecord
          ? v.entryTypeName + ' · 至 ' + v.endDate + (v.remainingTimes !== '' ? ' · 余' + v.remainingTimes + '/12次' : '')
          : '当前无有效进京证' + (v.remainingTimes !== '' ? ' · 余' + v.remainingTimes + '/12次' : '');
        return '<div class="fleet-row ' + (v.plate === s.plate ? 'selected' : '') + '" onclick="pickPlate(\\'' + esc(v.plate) + '\\')">' +
          '<div class="fleet-main"><div style="font-size:14px;font-weight:700;display:flex;align-items:center;gap:6px;">' +
            '<span class="s-dot tone-light-' + esc(v.urgency) + '"></span>' + esc(v.plate) +
            (i === 0 ? '<span style="font-size:11px;color:var(--primary);">桌面显示</span>' : '') +
          '</div><div class="hint">' + esc(sub) + '</div></div>' +
          '<span class="badge ' + bCls + '">' + esc(shortDayBadge(v)) + '</span>' +
          (i > 0 ? '<button class="move-btn" onclick="event.stopPropagation();moveUp(\\'' + esc(v.plate) + '\\')">上移</button>' : '') +
          '</div>';
      }).join('');
    } else {
      fleetCard.style.display = 'none';
    }

    renderHero();

    // Apply card
    document.getElementById('applyCardTitle').textContent = '② 真实在线提交（' + s.plate + '）';
    document.getElementById('historyTitle').textContent = '' + s.plate + ' 交管办证记录';
    document.getElementById('syncSub').textContent = APP.hasToken
      ? '上次同步：' + APP.lastSyncText + '（Token 有效时打开自动同步）'
      : '请先登录北京通获取 Token；Token 失效不影响已同步日期的到期倒计时';

    const dateInput = document.getElementById('applyDateInput');
    if (!dateInput.value) dateInput.value = s.nextSuggestStartDate || APP.today;
    onDateInputChange();
    setEntryType(s.entryTypeName === '六环外' ? '六环外' : '六环内');

    // 申请卡片内的行程目的地
    const tp = APP.tripProfile || {};
    const hasTrip = Boolean(tp.destinationAddress && tp.destinationLng && tp.destinationLat);
    document.getElementById('tripQuickBox').innerHTML = hasTrip
      ? '<div><strong>目的地：</strong>' + esc(tp.destinationAddress) + '<div class="hint">' + (tp.locationMode === 'outside' ? '京外进京 · ' + esc(tp.outsideRoadName || '待选路口') : '已在京内') + ' · ' + esc(tp.purposeName || '自驾旅游') + '</div></div>' +
        '<button class="btn btn-soft btn-sm" onclick="switchTab(\\'config\\')">修改</button>'
      : '<div><strong>尚未填写目的地坐标</strong><div class="hint">交管提交接口必填，点右侧一键用手机定位填入</div></div>' +
        '<button class="btn btn-primary btn-sm" onclick="sendAction(\\'locateMe\\',{},\\'获取当前位置并转高德坐标…\\')">一键定位</button>';

    // History records
    const hist = APP.historyRecords || [];
    document.getElementById('recordCount').textContent = hist.length + ' 条';
    document.getElementById('historyList').innerHTML = hist.length
      ? hist.map((r) => {
          const bCls = r.rejected ? 'err' : (r.pending ? 'warn' : 'ok');
          return '<div class="list-item">' +
            '<div><div style="font-size:14px;font-weight:600;">' + esc(r.startDate) + ' ~ ' + esc(r.endDate) + '</div>' +
            '<div class="hint">' + esc(r.plate) + ' · ' + esc(r.entryType) + '</div></div>' +
            '<span class="badge ' + bCls + '">' + esc(r.statusName) + '</span></div>';
        }).join('')
      : '<div class="hint" style="padding:8px 0;">暂无记录，请点击「北京通登录」同步交管后台数据。</div>';

    // Reminders
    const rEnabled = !APP.reminderConfig || APP.reminderConfig.enabled !== false;
    document.getElementById('remindToggleBtn').textContent = rEnabled ? '已开启' : '已关闭';
    document.getElementById('remindSub').textContent =
      '当前 ' + s.plate + '（名下共 ' + allV.length + ' 辆车，合计排期 ' + APP.allRemindersCount + ' 条提醒）';
    const rems = APP.reminders || [];
    document.getElementById('reminderList').innerHTML = rems.length
      ? rems.map((r) =>
          '<div class="list-item">' +
            '<div><div style="font-size:14px;font-weight:600;">' + esc(r.dateLabel) + '</div><div class="hint">' + esc(r.title) + '</div></div>' +
            '<span class="badge ' + (r.dayTag === '到期当天' ? 'err' : 'warn') + '">' + esc(r.dayTag) + '</span></div>'
        ).join('')
      : '<div class="hint" style="padding:8px 0;">暂无待发提醒（同步到有效进京证后自动排期）。</div>';

    renderWidgetPreview();

    // Config forms
    const dSel = document.getElementById('tpDistrict');
    dSel.innerHTML = (APP.districts || []).map((d) => '<option value="' + esc(d.code) + '">' + esc(d.code) + ' ' + esc(d.name) + '</option>').join('');
    const pSel = document.getElementById('tpPurpose');
    pSel.innerHTML = (APP.purposes || []).map((p) => '<option value="' + esc(p.code) + '">' + esc(p.code) + ' ' + esc(p.name) + '</option>').join('');
    if ((APP.roads || []).length > 0) {
      document.getElementById('roadSelectWrap').style.display = 'block';
      document.getElementById('tpRoadSelect').innerHTML =
        '<option value="">请选择进京路口</option>' +
        APP.roads.map((r) => '<option value="' + esc(r.code) + '">' + esc(r.name) + '</option>').join('');
    }

    setLocMode(tp.locationMode === 'outside' ? 'outside' : 'inside');
    if (tp.districtCode) dSel.value = tp.districtCode;
    if (tp.purposeCode) pSel.value = tp.purposeCode;
    document.getElementById('tpAddr').value = tp.destinationAddress || '';
    document.getElementById('tpLng').value = tp.destinationLng || '';
    document.getElementById('tpLat').value = tp.destinationLat || '';
    document.getElementById('tpRoadCode').value = tp.outsideRoadCode || '';
    document.getElementById('tpRoadName').value = tp.outsideRoadName || '';
    document.getElementById('cfgAlipay').value = APP.alipayUrl || '';
  }

  renderAll();
  document.getElementById('heroCard').addEventListener('scroll', () => {
    clearTimeout(heroTimer);
    heroTimer = setTimeout(onHeroSettled, 160);
  }, { passive: true });
  // 页面先加载后显示，宽度确定或变化时重新对准当前车
  if (window.ResizeObserver) new ResizeObserver(scrollToSelected).observe(document.getElementById('heroCard'));
  if (INIT_TOAST && INIT_TOAST.text) {
    showToast(INIT_TOAST.text, INIT_TOAST.type);
  }
</script>
</body>
</html>`;
}

// ============================================================================
// 3. Scriptable 专属运行层（存储 / Keychain / 通知 / 交管 API / 小组件）
// ============================================================================

function getDefaultState() {
  return {
    version: APP_VERSION,
    selectedPlate: '',
    cardStyle: DEFAULT_CARD_STYLE,
    plateOrder: [],
    lastSyncAt: '',
    idNumber: '',
    userInfo: null,
    vehicles: [],
    scheduledNotificationIds: [],
    scheduledNotificationSummary: [],
    reminderConfig: {
      enabled: true,
      hoursBefore1Day: [9, 18, 21],
      hoursExpiryDay: [9, 18],
    },
    alipayUrl: DEFAULT_ALIPAY_URL,
    dictionaries: {
      districts: [],
      purposes: [],
      roads: [],
    },
    tripProfile: {
      locationMode: 'inside',
      area: '北京市',
      districtCode: '005',
      destinationAddress: '',
      destinationLng: '',
      destinationLat: '',
      insideAddress: '',
      insideLng: '',
      insideLat: '',
      purposeCode: '01',
      purposeName: '自驾旅游',
      outsideRoadCode: '',
      outsideRoadName: '',
      outsideRoadLng: '',
      outsideRoadLat: '',
    },
  };
}

function getFileManager() {
  try {
    return FileManager.iCloud();
  } catch (_) {
    return FileManager.local();
  }
}

function loadState() {
  const fm = getFileManager();
  const path = fm.joinPath(fm.documentsDirectory(), STATE_FILENAME);
  if (!fm.fileExists(path)) return getDefaultState();
  try {
    if (fm.isFileStoredIniCloud(path) && !fm.isFileDownloaded(path)) {
      return getDefaultState();
    }
    const raw = fm.readString(path);
    return normalizeStateShape(JSON.parse(raw));
  } catch (err) {
    console.warn('读取缓存失败，回退默认配置: ' + err.message);
    return getDefaultState();
  }
}

async function loadStateAsync() {
  const fm = getFileManager();
  const path = fm.joinPath(fm.documentsDirectory(), STATE_FILENAME);
  try {
    if (fm.fileExists(path) && fm.isFileStoredIniCloud(path) && !fm.isFileDownloaded(path)) {
      await fm.downloadFileFromiCloud(path);
    }
  } catch (_) {}
  return loadState();
}

function saveState(state) {
  const fm = getFileManager();
  const path = fm.joinPath(fm.documentsDirectory(), STATE_FILENAME);
  fm.writeString(path, JSON.stringify(state, null, 2));
}

function getSavedToken() {
  try {
    return Keychain.contains(KEYCHAIN_TOKEN_KEY) ? Keychain.get(KEYCHAIN_TOKEN_KEY) : '';
  } catch (_) {
    return '';
  }
}

function setSavedToken(token) {
  if (!token) {
    if (Keychain.contains(KEYCHAIN_TOKEN_KEY)) Keychain.remove(KEYCHAIN_TOKEN_KEY);
    return;
  }
  Keychain.set(KEYCHAIN_TOKEN_KEY, token);
}

async function rescheduleNotifications(state) {
  const oldIds = state.scheduledNotificationIds || [];
  if (oldIds.length > 0) {
    try {
      await Notification.removePending(oldIds);
    } catch (e) {
      console.warn('清理旧通知失败: ' + e.message);
    }
  }

  const plans = buildAllVehiclesReminderPlan(state, new Date());
  const newIds = [];
  const newSummary = [];

  let scriptOpenUrl = '';
  try {
    scriptOpenUrl = URLScheme.forRunningScript();
  } catch (_) {}

  for (const item of plans) {
    const n = new Notification();
    n.identifier = item.id;
    n.threadIdentifier = 'jjz-assistant-reminders';
    n.title = item.title;
    n.body = item.body;
    n.sound = 'default';
    if (scriptOpenUrl) n.openURL = scriptOpenUrl;
    n.setTriggerDate(item.triggerDate);
    await n.schedule();
    newIds.push(item.id);
    newSummary.push(`${item.dateLabel} · ${item.title}`);
  }

  state.scheduledNotificationIds = newIds;
  state.scheduledNotificationSummary = newSummary;
  saveState(state);
  return plans;
}

// ── 交管局接口 ──────────────────────────────────────

async function callJtglApi(path, body, token) {
  if (!token) {
    const err = new Error('尚未登录北京通，请先点击登录');
    err.code = 401;
    throw err;
  }
  const req = new Request(`${API_BASE_URL}/${path}`);
  req.method = 'POST';
  req.timeoutInterval = 20;
  req.headers = {
    ...API_HEADERS,
    Authorization: token,
  };
  req.body = JSON.stringify(body || {});
  const json = await req.loadJSON();
  const statusCode = req.response?.statusCode || 0;
  if (statusCode === 401 || Number(json?.code) === 401) {
    const err = new Error(json?.msg || '登录态已过期，请重新登录北京通');
    err.code = 401;
    throw err;
  }
  if (Number(json?.code) !== 200) {
    const err = new Error(json?.msg || json?.message || `交管接口返回异常 (code=${json?.code})`);
    err.code = Number(json?.code) || statusCode;
    throw err;
  }
  return json.data;
}

async function exchangeSsoIntermediateToken(intermediateToken) {
  const req = new Request(
    `${API_BASE_URL}/auth/userController/loginUserByUserCenter?state=${BUSINESS_LOGIN_STATE}`,
  );
  req.method = 'POST';
  req.timeoutInterval = 20;
  req.headers = {
    'Content-Type': 'application/json',
    source: CLIENT_SOURCE,
  };
  req.body = JSON.stringify({
    token: intermediateToken,
    state: BUSINESS_LOGIN_STATE,
  });
  const json = await req.loadJSON();
  if (Number(json?.code) !== 200) {
    throw new Error(`换取业务 Token 失败: ${json?.msg || json?.code}`);
  }
  const token =
    (typeof json.data === 'string' ? json.data : json.data?.accessToken) || json.accessToken;
  if (!token || typeof token !== 'string') {
    throw new Error('未在登录响应中找到 accessToken');
  }
  return token.trim();
}

async function fetchOfficialDictionaries(state, token) {
  const fetchDic = async (dicType) => {
    try {
      const data = await callJtglApi('pro/ucDicController/queryDic', { type: dicType }, token);
      const list = Array.isArray(data) ? data : data?.list || data?.rows || [];
      return list
        .map((item) => ({
          code: String(item.zdbm || item.dicCode || item.code || item.value || ''),
          name: String(item.zdz || item.dicName || item.name || item.label || ''),
          lng: item.gdjd || item.jd || '',
          lat: item.gdwd || item.wd || '',
        }))
        .filter((x) => x.code && x.name);
    } catch (_) {
      return [];
    }
  };
  const [districts, purposes, roads] = await Promise.all([
    fetchDic('QJXZ'),
    fetchDic('jjmd'),
    fetchDic('jjlk'),
  ]);
  if (districts.length > 0) state.dictionaries.districts = districts;
  if (purposes.length > 0) state.dictionaries.purposes = purposes;
  if (roads.length > 0) state.dictionaries.roads = roads;
  saveState(state);
  return { districtsCount: districts.length, purposesCount: purposes.length, roadsCount: roads.length };
}

async function syncFromJtgl(state) {
  const token = getSavedToken();
  const data = await callJtglApi('pro/applyRecordController/stateList', {}, token);
  const parsed = parseStateListResponse(data);

  // 补全每辆车的 hpzl/cllx（来自 getUserIdInfo，确保 insertApplyRecord 提交字段准确）
  let vehicleDetailMap = new Map();
  try {
    const fullList = await callJtglApi('pro/vehicleController/getUserIdInfo', {}, token);
    if (Array.isArray(fullList)) {
      for (const item of fullList) {
        vehicleDetailMap.set(normalizePlate(item.hphm), item);
      }
    }
  } catch (_) {}

  state.idNumber = parsed.idNumber;
  state.vehicles = parsed.vehicles.map((v) => {
    const detail = vehicleDetailMap.get(v.licenseNumber);
    return detail
      ? {
          ...v,
          vId: detail.vId || v.vId,
          licensePlateType: detail.hpzl || v.licensePlateType,
          vehicleType: detail.cllx || v.vehicleType,
        }
      : v;
  });
  state.lastSyncAt = new Date().toISOString();

  const syncedPlates = listSyncedPlates(state);
  if (!syncedPlates.includes(state.selectedPlate)) {
    state.selectedPlate = syncedPlates[0] || '';
  }

  try {
    const jsr = await callJtglApi('pro/applyRecordController/getJsrxx', {}, token);
    if (jsr && (jsr.jsrxm || jsr.xm)) {
      state.userInfo = {
        jsrxm: jsr.jsrxm || jsr.xm || '',
        jszh: jsr.jszh || parsed.idNumber || '',
      };
    }
  } catch (_) {}

  saveState(state);
  const plans = await rescheduleNotifications(state);
  return { state, plans };
}

// ── 桌面 & 锁屏小组件渲染 ────────────────────────────────

function getThemeColors(style, urgency) {
  // safe 绿(≥3天) → warn 黄(倒数2天) → danger 红(倒数1天/已过期)
  const theme = {};
  for (const [key, hex] of Object.entries(getCardPalette(style, urgency))) theme[key] = new Color(hex);
  return theme;
}

function drawProgressBarImage(width, height, progress, fillColor, trackColor) {
  const ctx = new DrawContext();
  ctx.size = new Size(width, height);
  ctx.opaque = false;
  ctx.respectScreenScale = true;

  const radius = height / 2;
  const trackPath = new Path();
  trackPath.addRoundedRect(new Rect(0, 0, width, height), radius, radius);
  ctx.addPath(trackPath);
  ctx.setFillColor(trackColor);
  ctx.fillPath();

  const fillW = Math.max(progress > 0 ? height : 0, Math.round(width * progress));
  if (fillW > 0) {
    const fillPath = new Path();
    fillPath.addRoundedRect(new Rect(0, 0, fillW, height), radius, radius);
    ctx.addPath(fillPath);
    ctx.setFillColor(fillColor);
    ctx.fillPath();
  }
  return ctx.getImage();
}

function createNextRefreshDate() {
  // 最早 30 分钟后请求刷新（实际时间由 iOS 决定），同时不超过次日 00:05，保证跨天后天数及时更新
  const d = new Date();
  const next = new Date(d.getTime() + WIDGET_REFRESH_INTERVAL_MS);
  const midnight = new Date(d.getFullYear(), d.getMonth(), d.getDate() + 1, 0, 5, 0, 0);
  return next.getTime() < midnight.getTime() ? next : midnight;
}

function buildLockScreenWidget(summary, family, hasToken) {
  const w = new ListWidget();
  try {
    w.url = URLScheme.forRunningScript();
  } catch (_) {}
  w.refreshAfterDate = createNextRefreshDate();

  if (family === 'accessoryInline') {
    const text = summary.hasRecord
      ? summary.remainingDays > 0
        ? `${summary.plate} 剩${summary.remainingDays}天 (${formatDateMD(summary.endDate)}止)`
        : `${summary.plate} 已过期${summary.expiredDays}天!`
      : '进京证 请登录同步';
    w.addText(text);
    return w;
  }

  if (family === 'accessoryCircular') {
    const stack = w.addStack();
    stack.layoutVertically();
    stack.centerAlignContent();
    const num = stack.addText(summary.hasRecord ? `${summary.remainingDays}` : '--');
    num.font = Font.boldSystemFont(22);
    num.centerAlignText();
    const unit = stack.addText(summary.remainingDays > 0 ? '天' : '过期');
    unit.font = Font.mediumSystemFont(10);
    unit.centerAlignText();
    return w;
  }

  const title = w.addText(`${summary.plate} · ${summary.entryTypeName}`);
  title.font = Font.boldSystemFont(12);
  w.addSpacer(2);
  const main = w.addText(
    summary.hasRecord
      ? summary.remainingDays > 0
        ? `剩余 ${summary.remainingDays} 天 · ${summary.statusLabel}`
        : `已过期 ${summary.expiredDays} 天！请立即办理`
      : '点击登录同步进京证',
  );
  main.font = Font.semiboldSystemFont(13);
  w.addSpacer(2);
  const subText = summary.hasRecord
    ? `到期 ${formatDateMD(summary.endDate)}` +
      (summary.remainingTimes !== '' ? ` · 余${summary.remainingTimes}/12次` : ' 23:59')
    : '交管数据实时同步';
  const sub = w.addText(subText);
  sub.font = Font.systemFont(11);
  sub.textOpacity = 0.8;
  return w;
}

function buildHomeWidget(state, family, widgetParam, hasToken) {
  const summary = resolveWidgetSummary(state, widgetParam);

  if (
    family === 'accessoryRectangular' ||
    family === 'accessoryCircular' ||
    family === 'accessoryInline'
  ) {
    return buildLockScreenWidget(summary, family, hasToken);
  }

  const theme = getThemeColors(state.cardStyle, summary.urgency);
  const w = new ListWidget();
  w.backgroundColor = theme.bg;
  w.setPadding(14, 15, 14, 15);
  w.refreshAfterDate = createNextRefreshDate();
  try {
    w.url = URLScheme.forRunningScript();
  } catch (_) {}

  const isMedium = family === 'medium' || family === 'large';

  const header = w.addStack();
  header.layoutHorizontally();
  header.centerAlignContent();

  const titleText = header.addText('进京证');
  titleText.font = Font.boldSystemFont(13);
  titleText.textColor = theme.fg;

  header.addSpacer();

  const badge = header.addStack();
  badge.backgroundColor = theme.badgeBg;
  badge.cornerRadius = 6;
  badge.setPadding(2, 6, 2, 6);
  const badgeTxt = badge.addText(summary.statusLabel);
  badgeTxt.font = Font.semiboldSystemFont(10);
  badgeTxt.textColor = theme.badgeFg;

  if (!isMedium) {
    w.addSpacer();
    const mid = w.addStack();
    mid.layoutHorizontally();
    mid.bottomAlignContent();

    if (!summary.hasRecord) {
      const t = mid.addText(summary.hasVehicle ? '无有效证' : '点击登录');
      t.font = Font.boldSystemFont(22);
      t.textColor = theme.num;
    } else if (summary.remainingDays > 0) {
      const prefix = mid.addText('剩 ');
      prefix.font = Font.mediumSystemFont(14);
      prefix.textColor = theme.sub;
      const num = mid.addText(String(summary.remainingDays));
      num.font = Font.boldSystemFont(38);
      num.textColor = theme.num;
      const unit = mid.addText(' 天');
      unit.font = Font.mediumSystemFont(14);
      unit.textColor = theme.sub;
    } else {
      const t = mid.addText(`过期 ${summary.expiredDays} 天`);
      t.font = Font.boldSystemFont(22);
      t.textColor = theme.num;
    }

    w.addSpacer(6);
    const barImg = drawProgressBarImage(125, 6, summary.progress, theme.fill, theme.track);
    const imgEl = w.addImage(barImg);
    imgEl.imageSize = new Size(125, 6);

    w.addSpacer();
    const expLine = w.addText(
      summary.hasRecord ? `${formatDateMD(summary.endDate)} 23:59 到期` : '尚未同步进京证',
    );
    expLine.font = Font.semiboldSystemFont(11);
    expLine.textColor = theme.fg;

    w.addSpacer(2);
    const quotaStr = summary.remainingTimes !== '' ? `余${summary.remainingTimes}/12次` : '全年12次';
    const footLine = w.addText(`${summary.plate} · ${quotaStr}`);
    footLine.font = Font.mediumSystemFont(10);
    footLine.textColor = theme.sub;
    footLine.lineLimit = 1;
    return w;
  }

  w.addSpacer(8);
  const body = w.addStack();
  body.layoutHorizontally();
  body.centerAlignContent();

  const left = body.addStack();
  left.layoutVertically();
  left.size = new Size(134, 0);

  const bigRow = left.addStack();
  bigRow.layoutHorizontally();
  bigRow.bottomAlignContent();
  if (!summary.hasRecord) {
    const t = bigRow.addText(summary.hasVehicle ? '无有效证' : '请登录');
    t.font = Font.boldSystemFont(24);
    t.textColor = theme.num;
  } else if (summary.remainingDays > 0) {
    const prefix = bigRow.addText('剩 ');
    prefix.font = Font.mediumSystemFont(14);
    prefix.textColor = theme.sub;
    const num = bigRow.addText(String(summary.remainingDays));
    num.font = Font.boldSystemFont(42);
    num.textColor = theme.num;
    const unit = bigRow.addText(' 天');
    unit.font = Font.mediumSystemFont(14);
    unit.textColor = theme.sub;
  } else {
    const t = bigRow.addText(`过期${summary.expiredDays}天`);
    t.font = Font.boldSystemFont(24);
    t.textColor = theme.num;
  }

  left.addSpacer(8);
  const barImg = drawProgressBarImage(122, 7, summary.progress, theme.fill, theme.track);
  const imgEl = left.addImage(barImg);
  imgEl.imageSize = new Size(122, 7);

  body.addSpacer(14);

  const right = body.addStack();
  right.layoutVertically();

  const addInfoRow = (label, value) => {
    const row = right.addStack();
    row.layoutHorizontally();
    const l = row.addText(label);
    l.font = Font.systemFont(11);
    l.textColor = theme.sub;
    row.addSpacer();
    const v = row.addText(value);
    v.font = Font.semiboldSystemFont(11);
    v.textColor = theme.fg;
    v.lineLimit = 1;
    right.addSpacer(4);
  };

  addInfoRow('车牌', summary.plate);
  addInfoRow('到期', summary.hasRecord ? `${formatDateMD(summary.endDate)} 23:59` : '未同步');
  addInfoRow(
    '全年剩余',
    `${summary.remainingTimes !== '' ? summary.remainingTimes : '--'} / 12 次`,
  );
  if (summary.hasRecord) {
    addInfoRow('周期', `${formatDateMD(summary.startDate)} ~ ${formatDateMD(summary.endDate)}`);
  }

  w.addSpacer(4);
  const foot = w.addText(`${summary.entryTypeName} · 同步 ${formatSyncTime(state.lastSyncAt)}`);
  foot.font = Font.systemFont(10);
  foot.textColor = theme.sub;
  foot.lineLimit = 1;

  return w;
}

// ── 全屏可视化 WebView 控制器 ──────

async function presentVisualApp(state) {
  // 打开 App 时，如果 Token 有效，先静默同步一次
  let initToast = null;
  if (getSavedToken()) {
    try {
      await syncFromJtgl(state);
      initToast = { type: 'success', text: `已自动同步交管最新状态（${formatSyncTime(state.lastSyncAt)}）` };
    } catch (err) {
      if (err && err.code === 401) {
        setSavedToken('');
        initToast = { type: 'info', text: '登录态已过期（仍保留上次真实到期日），点「北京通登录」可重新同步' };
      } else {
        initToast = { type: 'info', text: '当前离线或同步超时，已展示上次同步数据' };
      }
    }
  }

  const ui = new WebView();
  let mode = 'app';
  let loginHandled = false;

  const pushToWeb = async (responseObj) => {
    const js = `window.__onNativeResponse && window.__onNativeResponse(${escapeJsonForInlineScript(responseObj)})`;
    try {
      await ui.evaluateJavaScript(js);
    } catch (e) {
      console.warn('UI 回传失败: ' + e.message);
    }
  };

  const reloadAppWithToast = async (toast) => {
    mode = 'app';
    const payload = buildUiStatePayload(state, Boolean(getSavedToken()));
    await ui.loadHTML(buildAppHtml(payload, toast));
  };

  const handleAction = async (action, p) => {
    try {
      if (action === 'loginBjt') {
        mode = 'bjt_login';
        loginHandled = false;
        await ui.loadURL(BJT_LOGIN_URL);
        return;
      }

      if (action === 'sync') {
        const { plans } = await syncFromJtgl(state);
        await pushToWeb({
          state: buildUiStatePayload(state, Boolean(getSavedToken())),
          toast: {
            type: 'success',
            text: `已同步 ${(state.vehicles || []).length} 辆车，全车共排期 ${plans.length} 条提醒`,
          },
        });
        return;
      }

      if (action === 'selectPlate') {
        const plate = normalizePlate(p.plate);
        if (plate) {
          state.selectedPlate = plate;
          saveState(state);
        }
        await pushToWeb({
          state: buildUiStatePayload(state, Boolean(getSavedToken())),
        });
        return;
      }

      if (action === 'setPlateOrder') {
        state.plateOrder = (Array.isArray(p.order) ? p.order : []).map(normalizePlate).filter(Boolean);
        saveState(state);
        await pushToWeb({
          state: buildUiStatePayload(state, Boolean(getSavedToken())),
          toast: { type: 'success', text: `${listSyncedPlates(state)[0] || '该车'} 已排第一。长按桌面组件 → 编辑小组件 → 退出，即可马上更新` },
        });
        return;
      }

      if (action === 'setCardStyle') {
        state.cardStyle = normalizeCardStyle(p.style);
        saveState(state);
        await pushToWeb({
          toast: { type: 'success', text: `已切换为「${state.cardStyle === 'solid' ? '整块变色' : '白底'}」。长按桌面组件 → 编辑小组件 → 退出，即可马上更新` },
        });
        return;
      }

      if (action === 'checkDates') {
        const token = getSavedToken();
        const targetPlate = normalizePlate(p.plate || state.selectedPlate);
        const vehicle = (state.vehicles || []).find((v) => normalizePlate(v.licenseNumber) === targetPlate);
        if (!vehicle) throw new Error('未找到车辆，请先同步交管状态');
        const check = await callJtglApi(
          'pro/applyRecordController/checkHandle',
          {
            vId: vehicle.vId,
            hphm: vehicle.licenseNumber,
            jjzzl: p.entryType === '六环内' ? '01' : '02',
          },
          token,
        );
        if (check && check.sfkb === false) {
          throw new Error(check.bnbzyy || '当前不满足在线办理条件');
        }
        const dates = Array.isArray(check?.jjrqs) ? check.jjrqs : [];
        if (dates.length === 0) {
          throw new Error('交管局当前未返回可办日期（可能已有有效/待审核进京证）');
        }
        await pushToWeb({
          allowedDates: dates,
          toast: { type: 'success', text: `可办日期：${dates.join(' / ')}` },
        });
        return;
      }

      if (action === 'precheckApply') {
        const token = getSavedToken();
        const targetPlate = normalizePlate(p.plate || state.selectedPlate);
        const vehicle = (state.vehicles || []).find((v) => normalizePlate(v.licenseNumber) === targetPlate);
        if (!vehicle) throw new Error('未找到车辆，请先同步交管状态');

        // 确保驾驶人信息存在
        if (!state.userInfo?.jsrxm || !state.userInfo?.jszh) {
          await syncFromJtgl(state);
        }

        const check = await callJtglApi(
          'pro/applyRecordController/checkHandle',
          {
            vId: vehicle.vId,
            hphm: vehicle.licenseNumber,
            jjzzl: p.entryType === '六环内' ? '01' : '02',
          },
          token,
        );
        if (check && check.sfkb === false) {
          throw new Error(check.bnbzyy || '交管局校验不通过：当前不可办理');
        }
        const dates = Array.isArray(check?.jjrqs) ? check.jjrqs : [];
        if (dates.length > 0 && !dates.includes(p.applyDate)) {
          await pushToWeb({
            allowedDates: dates,
            toast: {
              type: 'error',
              text: `日期 ${p.applyDate} 不可办！交管局仅允许：${dates.join(' / ')}（已帮你切出可选按钮）`,
            },
          });
          return;
        }

        // 先试构建 payload，若有缺失字段立刻提示
        buildApplyPayload(vehicle, state.userInfo, p.applyDate, p.entryType, state.tripProfile);

        await pushToWeb({
          allowedDates: dates,
          openConfirmApply: {
            plate: vehicle.licenseNumber,
            driverName: state.userInfo?.jsrxm || '',
            applyDate: p.applyDate,
            entryType: p.entryType,
          },
        });
        return;
      }

      if (action === 'applyOnline') {
        const token = getSavedToken();
        const targetPlate = normalizePlate(p.plate || state.selectedPlate);
        const vehicle = (state.vehicles || []).find((v) => normalizePlate(v.licenseNumber) === targetPlate);
        if (!vehicle) throw new Error('未找到车辆，请先同步');

        const applyPayload = buildApplyPayload(
          vehicle,
          state.userInfo,
          p.applyDate,
          p.entryType,
          state.tripProfile,
        );
        // 真正向北京市交管局提交进京证申请！
        await callJtglApi('pro/applyRecordController/insertApplyRecord', applyPayload, token);
        const { plans } = await syncFromJtgl(state);
        await pushToWeb({
          state: buildUiStatePayload(state, Boolean(getSavedToken())),
          toast: {
            type: 'success',
            text: `交管局已受理 ${vehicle.licenseNumber} 申请并回查更新！全车排期 ${plans.length} 条提醒`,
          },
        });
        return;
      }

      if (action === 'locateMe') {
        Location.setAccuracyToHundredMeters();
        const loc = await Location.current();
        const gcj = wgs84ToGcj02(loc.latitude, loc.longitude);
        let addrText = '';
        let matchedDistrictCode = state.tripProfile.districtCode || '005';
        try {
          const geo = await Location.reverseGeocode(loc.latitude, loc.longitude);
          const first = Array.isArray(geo) ? geo[0] : geo;
          if (first) {
            const parts = [
              first.administrativeArea || '',
              first.subLocality || '',
              first.thoroughfare || '',
              first.subThoroughfare || '',
              first.name || '',
            ].filter(Boolean);
            addrText = [...new Set(parts)].join('');
            const dicts = state.dictionaries?.districts?.length ? state.dictionaries.districts : DEFAULT_DISTRICTS;
            const subLoc = first.subLocality || addrText;
            const found = dicts.find((d) => subLoc.includes(d.name.replace(/区$/, '')));
            if (found) matchedDistrictCode = found.code;
          }
        } catch (_) {}

        state.tripProfile = {
          ...state.tripProfile,
          districtCode: matchedDistrictCode,
          destinationAddress: addrText || state.tripProfile.destinationAddress || '北京市当前位置',
          destinationLng: String(gcj.lng),
          destinationLat: String(gcj.lat),
          insideAddress: addrText || state.tripProfile.destinationAddress || '北京市当前位置',
          insideLng: String(gcj.lng),
          insideLat: String(gcj.lat),
        };
        saveState(state);
        await pushToWeb({
          state: buildUiStatePayload(state, Boolean(getSavedToken())),
          toast: { type: 'success', text: `已定位并保存高德坐标 (${gcj.lng}, ${gcj.lat})，现在可以直接点「提交真实申请」` },
        });
        return;
      }

      if (action === 'toggleReminder') {
        state.reminderConfig.enabled = Boolean(p.enabled);
        saveState(state);
        const plans = await rescheduleNotifications(state);
        await pushToWeb({
          state: buildUiStatePayload(state, Boolean(getSavedToken())),
          toast: {
            type: 'info',
            text: state.reminderConfig.enabled ? `已开启全车提醒（${plans.length} 条待发）` : '已暂停提醒',
          },
        });
        return;
      }

      if (action === 'reschedule') {
        const plans = await rescheduleNotifications(state);
        await pushToWeb({
          state: buildUiStatePayload(state, Boolean(getSavedToken())),
          toast: { type: 'success', text: `已为全部车辆重排 ${plans.length} 条提醒` },
        });
        return;
      }

      if (action === 'testNotify') {
        const n = new Notification();
        n.identifier = 'jjz-test-notification';
        n.title = `[${state.selectedPlate || '进京证助手'}] 测试提醒`;
        n.body = '看到这条通知说明本地提醒正常！若平时开专注模式，请把 Scriptable 加入允许列表。';
        n.sound = 'default';
        n.setTriggerDate(new Date(Date.now() + 5000));
        await n.schedule();
        await pushToWeb({
          toast: { type: 'success', text: '5 秒后将弹出测试提醒，可切到桌面查看' },
        });
        return;
      }

      if (action === 'saveTrip') {
        const matchedRoad = (state.dictionaries?.roads || []).find((r) => r.code === p.outsideRoadCode);
        state.tripProfile = {
          ...state.tripProfile,
          locationMode: p.locationMode === 'outside' ? 'outside' : 'inside',
          districtCode: p.districtCode || '005',
          purposeCode: p.purposeCode || '01',
          purposeName: p.purposeName || '自驾旅游',
          destinationAddress: p.destinationAddress || '',
          destinationLng: p.destinationLng || '',
          destinationLat: p.destinationLat || '',
          insideAddress: p.destinationAddress || '',
          insideLng: p.destinationLng || '',
          insideLat: p.destinationLat || '',
          outsideRoadCode: p.outsideRoadCode || '',
          outsideRoadName: p.outsideRoadName || '',
          outsideRoadLng: matchedRoad?.lng || p.destinationLng || '',
          outsideRoadLat: matchedRoad?.lat || p.destinationLat || '',
        };
        saveState(state);
        await pushToWeb({
          state: buildUiStatePayload(state, Boolean(getSavedToken())),
          toast: { type: 'success', text: '行程信息已保存' },
        });
        return;
      }

      if (action === 'loadDicts') {
        const token = getSavedToken();
        if (!token) throw new Error('请先登录北京通后再同步官方字典');
        const res = await fetchOfficialDictionaries(state, token);
        await pushToWeb({
          state: buildUiStatePayload(state, Boolean(getSavedToken())),
          toast: {
            type: 'success',
            text: `字典已更新（区 ${res.districtsCount} / 目的 ${res.purposesCount} / 路口 ${res.roadsCount}）`,
          },
        });
        return;
      }

      if (action === 'saveSettings') {
        const rawInput = String(p.alipayUrl || '').trim();
        let resolvedUrl = DEFAULT_ALIPAY_URL;
        let toastMsg = '已恢复默认支付宝「京通」小程序直达';

        if (rawInput) {
          const direct = extractAlipaySchemeFromText(rawInput);
          if (direct) {
            resolvedUrl = direct;
            toastMsg = '已保存支付宝直达 Scheme';
          } else {
            const urlMatch = rawInput.match(/https?:\/\/[^\s"'<>]+/i);
            if (!urlMatch) {
              throw new Error('未识别到有效链接，请直接粘贴支付宝分享链接或 alipays:// 链接');
            }
            const shareUrl = urlMatch[0];
            let finalUrl = shareUrl;
            let bodyStr = '';
            try {
              const req = new Request(shareUrl);
              req.timeoutInterval = 12;
              req.onRedirect = (nextReq) => {
                finalUrl = nextReq.url || finalUrl;
                if (extractAlipaySchemeFromText(finalUrl)) return null;
                return nextReq;
              };
              bodyStr = await req.loadString();
              if (req.response?.url) finalUrl = req.response.url;
            } catch (_) {}

            const parsed =
              extractAlipaySchemeFromText(finalUrl) || extractAlipaySchemeFromText(bodyStr);
            if (parsed) {
              resolvedUrl = parsed;
              toastMsg = '已自动解析为支付宝京通一步直达链接！';
            } else {
              resolvedUrl = shareUrl;
              toastMsg = '已保存分享链接（点「测试跳转」验证）';
            }
          }
        }

        state.alipayUrl = resolvedUrl;
        saveState(state);
        await pushToWeb({
          state: buildUiStatePayload(state, Boolean(getSavedToken())),
          toast: { type: 'success', text: toastMsg },
        });
        return;
      }

      if (action === 'openAlipay') {
        if (state.alipayUrl) Safari.open(state.alipayUrl);
        await pushToWeb({ toast: { type: 'info', text: '正在拉起支付宝…' } });
        return;
      }

      if (action === 'logout') {
        setSavedToken('');
        await pushToWeb({
          state: buildUiStatePayload(state, false),
          toast: { type: 'info', text: '已清除登录态，已同步的到期日与提醒仍保留' },
        });
        return;
      }
    } catch (err) {
      if (err && err.code === 401) {
        setSavedToken('');
        await pushToWeb({
          state: buildUiStatePayload(state, false),
          toast: { type: 'error', text: 'Token 已过期，请点「北京通登录」重新登录' },
        });
      } else {
        await pushToWeb({
          toast: { type: 'error', text: String(err && err.message ? err.message : err) },
        });
      }
    }
  };

  ui.shouldAllowRequest = (request) => {
    const url = request.url || '';

    if (url.startsWith('jjz-action://')) {
      const withoutScheme = url.slice('jjz-action://'.length);
      const qIdx = withoutScheme.indexOf('?');
      const action = qIdx === -1 ? withoutScheme : withoutScheme.slice(0, qIdx);
      let payload = {};
      if (qIdx !== -1) {
        const rawP = extractRawUrlParam(url, 'p');
        if (rawP) {
          try {
            payload = JSON.parse(decodeURIComponent(rawP));
          } catch (_) {}
        }
      }
      Promise.resolve().then(() => handleAction(action, payload));
      return false;
    }

    if (mode === 'bjt_login' && !loginHandled) {
      const token = extractRawUrlParam(url, 'token');
      if (token && !url.includes('bjt.beijing.gov.cn/renzheng')) {
        loginHandled = true;
        mode = 'app';
        Promise.resolve().then(async () => {
          try {
            await ui.loadHTML(buildLoadingHtml('登录成功！正在换取业务凭证并同步名下全部车辆…'));
            const accessToken = await exchangeSsoIntermediateToken(token);
            setSavedToken(accessToken);
            const { plans } = await syncFromJtgl(state);
            await reloadAppWithToast({
              type: 'success',
              text: `已同步 ${(state.vehicles || []).length} 辆车，全车排期 ${plans.length} 条提醒`,
            });
          } catch (err) {
            await reloadAppWithToast({
              type: 'error',
              text: '登录同步失败：' + String(err && err.message ? err.message : err),
            });
          }
        });
        return false;
      }
    }

    return true;
  };

  const initialPayload = buildUiStatePayload(state, Boolean(getSavedToken()));
  await ui.loadHTML(buildAppHtml(initialPayload, initToast));
  await ui.present(true);
}

async function main() {
  const state = await loadStateAsync();
  const hasToken = Boolean(getSavedToken());

  if (config.runsInWidget) {
    // 如果 Token 有效且距上次同步超过 30 分钟，小组件刷新时自动静默同步交管最新状态！
    let tokenStillValid = hasToken;
    if (shouldWidgetAutoSync(state, hasToken, Date.now())) {
      try {
        await syncFromJtgl(state);
      } catch (err) {
        if (err && err.code === 401) {
          setSavedToken('');
          tokenStillValid = false;
        }
      }
    }
    const family = config.widgetFamily || 'small';
    const param = typeof args !== 'undefined' && args ? args.widgetParameter : '';
    const widget = buildHomeWidget(state, family, param, tokenStillValid);
    Script.setWidget(widget);
    Script.complete();
    return;
  }

  await presentVisualApp(state);
  Script.complete();
}

// Scriptable 运行时会自动把脚本包在 async 函数里，必须使用顶层 await！
if (typeof Script !== 'undefined') {
  try {
    await main();
  } catch (err) {
    console.error(err);
    try {
      const a = new Alert();
      a.title = '运行出错';
      a.message = String(err && err.message ? err.message : err);
      a.addAction('好');
      await a.presentAlert();
    } catch (_) {}
    Script.complete();
  }
} else if (typeof module !== 'undefined' && module.exports) {
  module.exports = {
    addDays,
    diffDays,
    calcRemainingDaysInclusive,
    wgs84ToGcj02,
    extractRawUrlParam,
    extractAlipaySchemeFromText,
    parseStateListResponse,
    normalizeStateShape,
    listSyncedPlates,
    resolveWidgetSummary,
    resolvePermitSummaryForPlate,
    resolvePermitSummary,
    resolveAllVehicleSummaries,
    shouldWidgetAutoSync,
    buildReminderPlan,
    buildAllVehiclesReminderPlan,
    buildApplyPayload,
    buildUiStatePayload,
    buildAppHtml,
    getDefaultState,
    formatDateYMD,
  };
}
