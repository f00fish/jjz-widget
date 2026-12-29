const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const scriptSource = fs.readFileSync(path.join(__dirname, '..', 'jjz-widget.js'), 'utf8');

async function loadExports() {
  const mod = { exports: {} };
  const context = vm.createContext({
    module: mod,
    exports: mod.exports,
    console,
    Date,
    Math,
    JSON,
    String,
    Number,
    Boolean,
    Array,
    Object,
    Error,
    RegExp,
    Promise,
    encodeURIComponent,
    decodeURIComponent,
  });
  const runner = vm.runInContext(`(async function _scriptable_run() {\n${scriptSource}\n})`, context);
  await runner();
  return mod.exports;
}

async function runMockedScriptable({
  runsInWidget,
  widgetFamily,
  widgetParameter = '',
  initialStateJson = null,
  savedToken = '',
  simulateApply = false,
  simulateStyle = '',
  simulateOrder = null,
}) {
  let completed = false;
  let presentedWebView = false;
  let loadedHtml = '';
  let setWidgetObj = null;
  let apiCalls = [];
  const texts = [];

  const makeTextEl = () => ({
    font: null,
    textColor: null,
    textOpacity: 1,
    lineLimit: 0,
    centerAlignText() {},
  });
  const makeStack = () => ({
    backgroundColor: null,
    cornerRadius: 0,
    size: null,
    layoutHorizontally() {},
    layoutVertically() {},
    centerAlignContent() {},
    bottomAlignContent() {},
    setPadding() {},
    addSpacer() {},
    addText: (x) => {
      texts.push(x);
      return makeTextEl();
    },
    addImage: () => ({ imageSize: null }),
    addStack: () => makeStack(),
  });

  let storedJson = initialStateJson;
  let tokenStore = savedToken;

  const fmMock = {
    documentsDirectory: () => '/mock',
    joinPath: (a, b) => `${a}/${b}`,
    fileExists: () => Boolean(storedJson),
    isFileStoredIniCloud: () => false,
    isFileDownloaded: () => true,
    readString: () => storedJson || '{}',
    writeString(_p, s) {
      storedJson = s;
    },
  };

  class MockRequest {
    constructor(url) {
      this.url = url;
      this.method = 'GET';
      this.headers = {};
      this.body = '';
      this.response = { statusCode: 200, url };
    }
    async loadJSON() {
      const parsedBody = this.body ? JSON.parse(this.body) : {};
      apiCalls.push({ url: this.url, body: parsedBody });
      if (this.url.includes('stateList')) {
        return {
          code: 200,
          data: {
            sfzmhm: '110101199001011234',
            bzclxx: [
              {
                vId: 'v-1',
                hpzl: '02',
                hphm: '冀A11111',
                sycs: '10',
                cllx: 'K33',
                bzxx: [{ vId: 'v-1', yxqs: '2026-12-28', yxqz: '2027-01-03', blztmc: '审核通过(生效中)', jjzzl: '01', jjzzlmc: '六环内', hphm: '冀A11111' }],
                ecbzxx: [],
              },
              {
                vId: 'v-2',
                hpzl: '02',
                hphm: '津B22222',
                sycs: '12',
                cllx: 'K33',
                bzxx: [{ vId: 'v-2', yxqs: '2026-12-26', yxqz: '2027-01-01', blztmc: '审核通过(生效中)', jjzzl: '02', jjzzlmc: '六环外', hphm: '津B22222' }],
                ecbzxx: [],
              },
            ],
          },
        };
      }
      if (this.url.includes('getUserIdInfo')) {
        return {
          code: 200,
          data: [
            { vId: 'v-1', hphm: '冀A11111', hpzl: '02', cllx: 'K33' },
            { vId: 'v-2', hphm: '津B22222', hpzl: '02', cllx: 'K33' },
          ],
        };
      }
      if (this.url.includes('getJsrxx')) {
        return { code: 200, data: { jsrxm: '张三', jszh: '110101199001011234' } };
      }
      if (this.url.includes('checkHandle')) {
        return { code: 200, data: { sfkb: true, jjrqs: ['2027-01-04'] } };
      }
      if (this.url.includes('insertApplyRecord')) {
        return { code: 200, data: { applyId: 'real-apply-001' } };
      }
      return { code: 200, data: {} };
    }
  }

  const mod = { exports: {} };
  const context = vm.createContext({
    module: mod,
    exports: mod.exports,
    console,
    Date,
    Math,
    JSON,
    String,
    Number,
    Boolean,
    Array,
    Object,
    Error,
    RegExp,
    Promise,
    Map,
    Set,
    encodeURIComponent,
    decodeURIComponent,
    args: { widgetParameter },
    config: { runsInWidget, widgetFamily },
    Request: MockRequest,
    Script: {
      setWidget(w) {
        setWidgetObj = w;
      },
      complete() {
        completed = true;
      },
    },
    FileManager: {
      iCloud: () => fmMock,
      local: () => fmMock,
    },
    Keychain: {
      contains: () => Boolean(tokenStore),
      get: () => tokenStore,
      set(_k, v) {
        tokenStore = v;
      },
      remove() {
        tokenStore = '';
      },
    },
    Notification: class Notification {
      static async removePending() {}
      setTriggerDate() {}
      async schedule() {}
    },
    URLScheme: { forRunningScript: () => 'scriptable:///run/jjz-widget' },
    Safari: { open() {} },
    Font: {
      boldSystemFont: (s) => ({ weight: 'bold', s }),
      semiboldSystemFont: (s) => ({ weight: 'semibold', s }),
      mediumSystemFont: (s) => ({ weight: 'medium', s }),
      systemFont: (s) => ({ weight: 'regular', s }),
    },
    Color: class Color {
      constructor(hex, alpha = 1) {
        this.hex = hex;
        this.alpha = alpha;
      }
      static white() {
        return new Color('#FFFFFF');
      }
    },
    LinearGradient: class LinearGradient {},
    Size: class Size {
      constructor(w, h) {
        this.w = w;
        this.h = h;
      }
    },
    Rect: class Rect {
      constructor(x, y, w, h) {
        this.x = x;
        this.y = y;
        this.w = w;
        this.h = h;
      }
    },
    Path: class Path {
      addRoundedRect() {}
    },
    DrawContext: class DrawContext {
      addPath() {}
      setFillColor() {}
      fillPath() {}
      getImage() {
        return { mockImage: true };
      }
    },
    ListWidget: class ListWidget {
      constructor() {
        Object.assign(this, makeStack());
      }
    },
    WebView: class WebView {
      constructor() {
        this.shouldAllowRequest = null;
      }
      async loadHTML(html) {
        loadedHtml = html;
      }
      async loadURL() {}
      async evaluateJavaScript() {}
      async present() {
        presentedWebView = true;
        if (simulateOrder) {
          this.shouldAllowRequest({
            url: 'jjz-action://setPlateOrder?p=' + encodeURIComponent(JSON.stringify({ order: simulateOrder })),
          });
          await new Promise((r) => setTimeout(r, 30));
        }
        if (simulateStyle) {
          this.shouldAllowRequest({
            url: 'jjz-action://setCardStyle?p=' + encodeURIComponent(JSON.stringify({ style: simulateStyle })),
          });
          await new Promise((r) => setTimeout(r, 30));
        }
        if (simulateApply && this.shouldAllowRequest) {
          this.shouldAllowRequest({
            url:
              'jjz-action://applyOnline?p=' +
              encodeURIComponent(
                JSON.stringify({ plate: '冀A11111', applyDate: '2027-01-04', entryType: '六环内' }),
              ),
          });
          await new Promise((r) => setTimeout(r, 30));
        }
      }
    },
    Alert: class Alert {
      addAction() {}
      async presentAlert() {
        throw new Error('Unexpected Alert during smoke test');
      }
    },
  });

  const runner = vm.runInContext(`(async function _scriptable_run() {\n${scriptSource}\n})`, context);
  await runner();
  return { completed, presentedWebView, loadedHtml, setWidgetObj, apiCalls, storedJson, texts };
}

(async () => {
  const {
    addDays,
    calcRemainingDaysInclusive,
    wgs84ToGcj02,
    extractRawUrlParam,
    extractAlipaySchemeFromText,
    parseStateListResponse,
    normalizeStateShape,
    resolvePermitSummaryForPlate,
    resolveWidgetSummary,
    resolveAllVehicleSummaries,
    shouldWidgetAutoSync,
    buildAllVehiclesReminderPlan,
    buildApplyPayload,
    buildUiStatePayload,
    buildAppHtml,
    getDefaultState,
  } = await loadExports();

  let passed = 0;
  async function test(name, fn) {
    await fn();
    passed += 1;
    console.log(`PASS: ${name}`);
  }

  await test('7-day inclusive natural day math & expiry detection', () => {
    const end = addDays('2026-12-28', 6);
    assert.equal(end, '2027-01-03');
    assert.equal(calcRemainingDaysInclusive('2026-12-28', end), 7);
    assert.equal(calcRemainingDaysInclusive('2027-01-03', end), 1);
    assert.equal(calcRemainingDaysInclusive('2027-01-04', end), 0);
  });

  await test('WGS-84 to GCJ-02 coordinate conversion stays in Beijing bounds', () => {
    const gcj = wgs84ToGcj02(39.9042, 116.4074);
    assert.ok(gcj.lat > 39.9 && gcj.lat < 39.92);
    assert.ok(gcj.lng > 116.41 && gcj.lng < 116.42);
  });

  await test('normalizeStateShape strips legacy fake manual records & migrates old Alipay URLs to Jingtong miniapp', () => {
    const cleaned = normalizeStateShape({
      manualRecord: { startDate: '2026-12-28', endDate: '2027-01-03' },
      manualRecords: { '冀A1': {} },
      alipayUrl: 'alipays://platformapi/startapp?appId=20000067',
    });
    assert.equal(cleaned.manualRecord, undefined);
    assert.equal(cleaned.manualRecords, undefined);
    assert.equal(cleaned.alipayUrl, 'alipays://platformapi/startapp?appId=2021001135679870');
  });

  await test('extractAlipaySchemeFromText decodes Alipay redirect & desktop shortcut URLs', () => {
    const redirect =
      'https://render.alipay.com/p/s/i/?scheme=alipays%3A%2F%2Fplatformapi%2Fstartapp%3FappId%3D2021001234567890';
    assert.equal(
      extractAlipaySchemeFromText(redirect),
      'alipays://platformapi/startapp?appId=2021001234567890',
    );
    const shortcut =
      'https://render.alipay.com/p/s/shortcut/index?appId=2021001135679870&appName=%E4%BA%AC%E9%80%9A';
    assert.equal(
      extractAlipaySchemeFromText(shortcut),
      'alipays://platformapi/startapp?appId=2021001135679870',
    );
    assert.equal(extractRawUrlParam('https://x.cn/cb?token=ab+cd==', 'token'), 'ab+cd==');
  });

  await test('multi-vehicle real API sync summaries, suffix lookup & non-overlapping reminders', () => {
    const parsed = parseStateListResponse({
      sfzmhm: '110101199001011234',
      bzclxx: [
        {
          vId: 'v1',
          hpzl: '02',
          cllx: 'K33',
          hphm: '冀A11111',
          sycs: '10',
          bzxx: [{ yxqs: '2026-12-28', yxqz: '2027-01-03', blztmc: '审核通过(生效中)', jjzzl: '01', jjzzlmc: '六环内' }],
        },
        {
          vId: 'v2',
          hpzl: '02',
          cllx: 'K33',
          hphm: '津B22222',
          sycs: '12',
          bzxx: [{ yxqs: '2026-12-26', yxqz: '2027-01-01', blztmc: '审核通过(生效中)', jjzzl: '02', jjzzlmc: '六环外' }],
        },
      ],
    });
    const state = { ...getDefaultState(), selectedPlate: '冀A11111', vehicles: parsed.vehicles, lastSyncAt: '2026-12-31T01:00:00Z' };

    const all = resolveAllVehicleSummaries(state, '2026-12-31');
    assert.equal(all.length, 2);
    assert.equal(all[0].remainingDays, 4);
    assert.equal(all[0].urgency, 'safe'); // >= 3天 绿
    assert.equal(all[1].remainingDays, 2);
    assert.equal(all[1].urgency, 'warn'); // 倒数2天 明黄
    assert.equal(resolvePermitSummaryForPlate(state, '11111', '2027-01-01').urgency, 'safe'); // 剩3天 仍为绿
    assert.equal(resolvePermitSummaryForPlate(state, '11111', '2027-01-03').urgency, 'danger'); // 剩1天 今日到期 红
    assert.equal(resolvePermitSummaryForPlate(state, '22222', '2026-12-31').plate, '津B22222');

    // 进度条随时间变满：第 1 天 1/7 → 到期当天满 → 过期保持满；未生效为 0
    const progressOn = (day) => resolvePermitSummaryForPlate(state, '11111', day).progress;
    assert.equal(progressOn('2026-12-28'), 1 / 7);
    assert.equal(progressOn('2027-01-01'), 5 / 7);
    assert.equal(progressOn('2027-01-03'), 1);
    assert.equal(progressOn('2027-01-04'), 1);
    assert.equal(progressOn('2026-12-27'), 0);

    // 接口长名称统一成短名
    const longName = JSON.parse(JSON.stringify(state));
    longName.vehicles[1].records[0].entryTypeName = '进京证（六环外）';
    assert.equal(resolvePermitSummaryForPlate(longName, '22222', '2026-12-31').entryTypeName, '六环外');

    // 超过到期日自动显示已过期
    const expired = resolvePermitSummaryForPlate(state, '津B22222', '2027-01-04');
    assert.equal(expired.remainingDays, 0);
    assert.equal(expired.expiredDays, 3);
    assert.equal(expired.urgency, 'danger');

    // 全车独立提醒互不冲突
    const plans = buildAllVehiclesReminderPlan(state, new Date(2026, 11, 28, 10, 0, 0), '2026-12-28');
    assert.equal(plans.length, 10);
    assert.equal(new Set(plans.map((p) => p.id)).size, 10);
  });

  await test('shouldWidgetAutoSync triggers only when token valid and stale >= 30min', () => {
    const now = Date.parse('2026-12-28T12:00:00Z');
    assert.equal(shouldWidgetAutoSync({ lastSyncAt: '2026-12-28T11:50:00Z' }, true, now), false);
    assert.equal(shouldWidgetAutoSync({ lastSyncAt: '2026-12-28T11:00:00Z' }, true, now), true);
    assert.equal(shouldWidgetAutoSync({ lastSyncAt: '2026-12-28T11:00:00Z' }, false, now), false);
  });

  await test('buildAppHtml compiles cleanly with syntactically valid inline JS', () => {
    const state = {
      ...getDefaultState(),
      selectedPlate: '冀A11111',
      vehicles: [
        {
          vId: 'v1',
          licenseNumber: '冀A11111',
          remainingTimes: '10',
          records: [{ validFrom: '2026-12-28', validTo: '2027-01-03', statusName: '审核通过', entryTypeName: '六环内' }],
          secondaryRecords: [],
        },
      ],
    };
    const html = buildAppHtml(buildUiStatePayload(state, true, '2026-12-28', new Date(2026, 11, 28, 10, 0, 0)), null);
    const match = html.match(/<script>([\s\S]*?)<\/script>/);
    assert.ok(match && match[1]);
    new vm.Script(match[1]);
  });

  await test('Scriptable smoke test: auto-sync on launch + REAL insertApplyRecord submission', async () => {
    const initState = JSON.stringify({
      ...getDefaultState(),
      tripProfile: {
        locationMode: 'inside',
        area: '北京市',
        districtCode: '005',
        destinationAddress: '北京市朝阳区测试地址',
        destinationLng: '116.4551',
        destinationLat: '39.9219',
        purposeCode: '01',
        purposeName: '自驾旅游',
      },
    });
    const res = await runMockedScriptable({
      runsInWidget: false,
      widgetFamily: null,
      savedToken: 'valid-token',
      initialStateJson: initState,
      simulateApply: true,
    });
    assert.equal(res.presentedWebView, true);
    assert.equal(res.completed, true);
    const paths = res.apiCalls.map((c) => new URL(c.url).pathname);
    assert.ok(paths.includes('/pro/applyRecordController/stateList'), 'auto-sync did not call stateList');
    assert.ok(paths.includes('/pro/applyRecordController/insertApplyRecord'), 'real submit did not call insertApplyRecord');
    const submitCall = res.apiCalls.find((c) => c.url.includes('insertApplyRecord'));
    assert.equal(submitCall.body.hphm, '冀A11111');
    assert.equal(submitCall.body.jjrq, '2027-01-04');
    assert.equal(submitCall.body.cllx, 'K33');
  });

  await test('Scriptable smoke test: Widget auto-sync + all sizes ', async () => {
    const staleState = JSON.stringify({ ...getDefaultState(), lastSyncAt: '2026-12-01T00:00:00Z' });
    const res = await runMockedScriptable({
      runsInWidget: true,
      widgetFamily: 'medium',
      widgetParameter: 'all',
      savedToken: 'valid-token',
      initialStateJson: staleState,
    });
    assert.ok(res.setWidgetObj);
    assert.equal(res.completed, true);
    assert.ok(res.apiCalls.some((c) => c.url.includes('stateList')), 'widget did not auto-sync with valid token');

    for (const c of [
      { family: 'small', param: '' },
      { family: 'small', param: '22222' },
      { family: 'medium', param: '' },
      { family: 'accessoryRectangular', param: '' },
      { family: 'accessoryCircular', param: '' },
      { family: 'accessoryInline', param: '' },
    ]) {
      const r = await runMockedScriptable({
        runsInWidget: true,
        widgetFamily: c.family,
        widgetParameter: c.param,
        initialStateJson: res.storedJson,
      });
      assert.ok(r.setWidgetObj);
      assert.equal(r.completed, true);
    }
  });

  await test('card style: defaults to light, persists the switch, and drives widget colours', async () => {
    assert.equal(normalizeStateShape({}).cardStyle, 'light');
    assert.equal(normalizeStateShape({ cardStyle: 'bogus' }).cardStyle, 'light');

    const synced = await runMockedScriptable({ runsInWidget: false, savedToken: 'valid-token', simulateStyle: 'solid' });
    const solidState = JSON.parse(synced.storedJson);
    assert.equal(solidState.cardStyle, 'solid');
    assert.equal(solidState.vehicles.length, 2);

    const ymd = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    const today = ymd(new Date());
    const bgFor = async (cardStyle, daysLeft) => {
      const vehicle = {
        vId: 'v1',
        licenseNumber: '冀A11111',
        remainingTimes: '7',
        records: [{ validFrom: addDays(today, daysLeft - 7), validTo: addDays(today, daysLeft - 1), statusName: '审核通过', entryTypeName: '六环内' }],
        secondaryRecords: [],
      };
      const out = [];
      for (const widgetFamily of ['small', 'medium']) {
        const r = await runMockedScriptable({
          runsInWidget: true,
          widgetFamily,
          initialStateJson: JSON.stringify({ ...getDefaultState(), cardStyle, vehicles: [vehicle] }),
        });
        out.push(r.setWidgetObj.backgroundColor.hex);
      }
      return out.join();
    };
    assert.equal(await bgFor('solid', 3), '#1A6B4A,#1A6B4A');
    assert.equal(await bgFor('solid', 2), '#EBB23A,#EBB23A');
    assert.equal(await bgFor('solid', 1), '#B5382D,#B5382D');
    for (const days of [3, 2, 1, 0]) assert.equal(await bgFor('light', days), '#FFFFFF,#FFFFFF');
  });

  await test('widget car follows the saved order, not the car being viewed in the app', async () => {
    const res = await runMockedScriptable({ runsInWidget: false, savedToken: 'valid-token', simulateOrder: ['津B22222', '冀A11111'] });
    const state = normalizeStateShape(JSON.parse(res.storedJson));
    assert.equal(state.plateOrder.join(), '津B22222,冀A11111');
    for (const viewing of ['冀A11111', '津B22222']) {
      assert.equal(resolveWidgetSummary({ ...state, selectedPlate: viewing }).plate, '津B22222');
    }
    assert.equal(resolveAllVehicleSummaries(state)[0].plate, '津B22222');
    assert.equal(resolveWidgetSummary({ ...state, plateOrder: [], selectedPlate: '津B22222' }).plate, '冀A11111');
  });

  await test('widgets ask iOS for a refresh within 30 minutes', async () => {
    const w = await runMockedScriptable({ runsInWidget: true, widgetFamily: 'small' });
    const wait = w.setWidgetObj.refreshAfterDate.getTime() - Date.now();
    assert.ok(wait > 0 && wait <= 30 * 60 * 1000);
  });

  await test('each widget shows exactly one car: first by default, Nth via Parameter', async () => {
    const synced = await runMockedScriptable({ runsInWidget: false, savedToken: 'valid-token' });
    for (const widgetFamily of ['small', 'medium', 'large']) {
      for (const [widgetParameter, want] of [['', '冀A11111'], ['1', '冀A11111'], ['2', '津B22222'], ['9', '冀A11111'], ['all', '冀A11111']]) {
        const r = await runMockedScriptable({ runsInWidget: true, widgetFamily, widgetParameter, initialStateJson: synced.storedJson });
        const all = r.texts.join('|');
        assert.equal(['冀A11111', '津B22222'].filter((p) => all.includes(p)).join(), want);
      }
    }
  });

  console.log(`\nAll ${passed} tests passed.`);
})().catch((err) => {
  console.error(err);
  process.exit(1);
});
