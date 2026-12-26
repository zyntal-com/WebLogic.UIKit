// Plays the dashboard pages: the numbers move, the period switch changes the chart, lists can be ticked off. A real site gets the
// same values from its server (wui.live, data-src). Nothing runs for a page nobody sees.
(() => {
  const $ = (selector, from = document) => from.querySelector(selector);
  const $$ = (selector, from = document) => [...from.querySelectorAll(selector)];
  const seen = (name) => !document.hidden && Boolean($(`[data-dash="${name}"]`)?.checkVisibility());
  const pick = (list) => list[Math.floor(Math.random() * list.length)];
  const near = (value, step, min, max) => Math.min(max, Math.max(min, value + (Math.random() - 0.5) * 2 * step));

  // ── The periods of a sales chart ──
  const rows = (names, sales, before) => names.map((at, i) => ({ at, Sales: sales[i], Before: before[i] }));
  const PERIODS = {
    today: null, // what the page was written with
    week: rows(['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'], [41200, 52800, 48900, 61300, 66100, 82400, 76400], [38700, 47100, 50200, 55400, 60800, 71900, 68000]),
    month: rows(Array.from({ length: 30 }, (_, i) => `${i + 1}`), Array.from({ length: 30 }, (_, i) => Math.round(48000 + i * 900 + Math.sin(i / 1.7) * 11000)), Array.from({ length: 30 }, (_, i) => Math.round(45000 + i * 600 + Math.cos(i / 2.1) * 9000))),
    year: rows(['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'], [286000, 301000, 342000, 388000, 451000, 512000, 468000, 433000, 397000, 418000, 461000, 482900], [251000, 268000, 310000, 341000, 399000, 455000, 430000, 401000, 355000, 372000, 409000, 446000])
  };
  const BEFORE = { today: '12.4%', week: '9.8%', month: '14.1%', year: '8.3%' };
  const first = new WeakMap();
  document.addEventListener('change', async ({ target }) => {
    const switcher = target.closest?.('[data-dash-period]');
    if (!switcher) return;
    const figure = document.getElementById(switcher.dataset.dashPeriod);
    const chart = await wui.chart(figure);
    if (!first.has(figure)) first.set(figure, JSON.parse(figure.querySelector('script[type="application/json"]').textContent));
    const data = PERIODS[target.value] || first.get(figure);
    chart.update(data);
    const total = target.value === 'today' ? 76400 : data.reduce((sum, row) => sum + row.Sales, 0);
    const label = $(`[data-dash-total="${figure.id}"]`);
    label.textContent = `${total.toLocaleString(document.documentElement.lang || 'en')} kr.`;
    label.nextElementSibling.textContent = BEFORE[target.value];
  });

  // ── Lists to tick off, lanes to pull across ──
  function count(list) {
    const boxes = $$('input[type="checkbox"]', list);
    const done = boxes.filter((box) => box.checked).length;
    const text = $(`[data-dash-done="${list.id}"]`);
    if (!text) return;
    text.textContent = String(done);
    text.parentElement.lastChild.textContent = ` of ${boxes.length} done`;
    const bar = $(`[data-dash-progress="${list.id}"]`);
    bar.max = boxes.length;
    bar.value = done;
  }
  document.addEventListener('change', ({ target }) => {
    const list = target.closest?.('.dash-tasks');
    if (list) count(list);
  });
  function add(id) {
    const field = $(`[data-dash-new="${id}"]`);
    const text = field.value.trim();
    if (!text) return field.focus();
    const item = document.createElement('li');
    const label = Object.assign(document.createElement('label'), { className: 'wui-check' });
    label.append(Object.assign(document.createElement('input'), { className: 'wui-box', type: 'checkbox' }), Object.assign(document.createElement('span'), { textContent: text }));
    item.append(label);
    document.getElementById(id).append(item);
    field.value = '';
    count(document.getElementById(id));
  }
  document.addEventListener('keydown', (event) => event.key === 'Enter' && event.target.matches?.('[data-dash-new]') && add(event.target.dataset.dashNew));
  document.addEventListener('wui:drop', () => setTimeout(() => {
    for (const badge of $$('[data-dash-count]')) badge.textContent = String($$(`[data-list="${badge.dataset.dashCount}"] > [data-id]`).filter((one) => !('ghost' in one.dataset)).length);
  }));

  // ── Buttons a server would answer ──
  const NOTES = [['New order 1053', 'Lund Møbler, 2 oak tables', 'bag', 'success'], ['Payment is late', 'Invoice 87 is 4 days over', 'warning', 'warning'], ['Anna wrote to you', 'Can we move the delivery?', 'chat', 'info']];
  let notes = 0;
  document.addEventListener('click', ({ target }) => {
    const say = target.closest?.('[data-dash-say]');
    if (say) wui.notify(say.dataset.dashSay, { tone: 'success' });
    if (target.closest?.('[data-dash-note]')) {
      const [title, text, icon, tone] = NOTES[notes % NOTES.length];
      wui.live.set('demo.notes', JSON.stringify({ id: `dash-${++notes}`, title, text, icon, tone, at: new Date().toISOString() }));
      wui.live.set('demo.count', 2 + notes);
      wui.notify('Look at the bell.', { tone: 'info' });
    }
    const adds = target.closest?.('[data-dash-add]');
    if (adds) add(adds.dataset.dashAdd);
    const full = target.closest?.('[data-dash-full]');
    if (full) (document.fullscreenElement ? document.exitFullscreen() : full.closest('[data-dash]').requestFullscreen())?.catch(() => wui.notify('The browser would not fill the screen.', { tone: 'warning' }));
  });

  // ── Playing ──
  const clock = () => new Date().toLocaleTimeString('en-GB');
  setInterval(() => {
    for (const place of $$('[data-dash-clock]')) if (place.checkVisibility()) place.textContent = clock();
  }, 1000);

  // ── The house ──
  const house = { solar: 2.4, use: 1.1, charge: 72, today: 7.4, outside: 4.2, wind: 225, speed: 7, co2: 640, water: 812.4, temps: { 'home.living': 21.4, 'home.kitchen': 20.8, 'home.bed': 18.2, 'home.office': 20.1 } };
  const one = (value, digits = 1) => Number(value.toFixed(digits));
  function homeStep(n) {
    const values = {
      'home.solar': (house.solar = one(near(house.solar, 0.25, 0.3, 4.6))), 'home.use': (house.use = one(near(house.use, 0.2, 0.3, 3))),
      'home.charge': (house.charge = one(Math.min(100, Math.max(5, house.charge + (house.solar - house.use) * 0.2)), 0)), 'home.today': (house.today = one(house.today + house.use / 600)),
      'home.outside': (house.outside = one(near(house.outside, 0.1, -3, 9))), 'home.wind': (house.wind = Math.round(near(house.wind, 14, 0, 359))), 'home.speed': (house.speed = one(near(house.speed, 0.8, 0, 18))),
      'home.co2': (house.co2 = Math.round(near(house.co2, 25, 450, 1300))), 'home.water': (house.water = one(house.water + 0.1))
    };
    if (n % 3 === 0) for (const [room, temp] of Object.entries(house.temps)) values[`${room}.temp`] = house.temps[room] = one(near(temp, 0.15, 16, 24));
    if (n % 6 === 0) values[pick(['home.cam1', 'home.cam2', 'home.cam3', 'home.cam4', 'home.motion'])] = n % 12 === 0;
    return values;
  }
  const SCENES = {
    morning: { 'home.living.lamp': true, 'home.living.dim': 80, 'home.kitchen.lamp': true, 'home.kitchen.dim': 100, 'home.coffee': true, 'home.blinds': 100, 'home.heatto': 21 },
    day: { 'home.living.lamp': true, 'home.living.dim': 60, 'home.kitchen.lamp': true, 'home.kitchen.dim': 85, 'home.blinds': 80, 'home.heatto': 21 },
    evening: { 'home.living.lamp': true, 'home.living.dim': 45, 'home.kitchen.lamp': true, 'home.kitchen.dim': 40, 'home.coffee': false, 'home.blinds': 20, 'home.heatto': 21.5 },
    night: { 'home.living.lamp': false, 'home.living.dim': 0, 'home.kitchen.lamp': false, 'home.kitchen.dim': 0, 'home.bed.lamp': true, 'home.bed.dim': 15, 'home.blinds': 0, 'home.heatto': 17, 'home.locked': true },
    away: { 'home.living.lamp': false, 'home.living.dim': 0, 'home.kitchen.lamp': false, 'home.kitchen.dim': 0, 'home.bed.lamp': false, 'home.bed.dim': 0, 'home.coffee': false, 'home.blinds': 0, 'home.heatto': 15, 'home.locked': true, 'home.back': false }
  };
  const SAYS = { morning: 'Good morning', day: 'Somebody is home', evening: 'A quiet evening', night: 'Good night', away: 'Nobody is home' };
  document.addEventListener('change', ({ target }) => {
    if (!target.closest?.('[data-dash-scene]')) return;
    wui.live.set(SCENES[target.value]);
    target.closest('.dash-scenes').querySelector('h2').textContent = SAYS[target.value];
  });

  // ── The network ──
  const load = { router: 46, switch: 58, nas: 72, web: 38, shop: 35, till: 6 };
  function netStep(n) {
    const values = { 'mon.wan.down': Math.round(near(90, 45, 20, 180)) * 1e6, 'mon.wan.up': Math.round(near(18, 10, 4, 45)) * 1e6, 'mon.nas.down': Math.round(near(8, 5, 1, 30)) * 1e6, 'mon.nas.up': Math.round(near(32, 9, 10, 50)) * 1e6, 'mon.ping.dns': Math.round(near(12, 5, 6, 30)), 'mon.ping.router': one(near(1.8, 0.8, 0.8, 5)), 'mon.ping.web': Math.round(near(64, 30, 30, 170)) };
    for (const name of Object.keys(load)) values[`mon.node.${name}.load`] = load[name] = Math.round(near(load[name], 4, 2, 95));
    values['mon.dns'] = values['mon.ping.dns'];
    values['mon.load'] = load.web;
    if (n % 3 === 0) values['mon.log'] = JSON.stringify({ time: Date.now(), ...pick([{ level: 'info', from: 'till', text: 'Till 1 saved a sale' }, { level: 'debug', from: 'dhcp', text: 'Lease renewed for 192.168.1.51' }, { level: 'info', from: 'web', text: '200 GET /orders in 38 ms' }, { level: 'warning', from: 'wifi', text: 'Weak signal in the store room' }]) });
    return values;
  }

  const wh = { pick: 63, sent: 47, temp: 12.5 };
  let leads = 248;
  const play = () => {
    const shop = { revenue: 76400, orders: 84, visitors: 37 };
    const wall = { revenue: 76400, queue: 14, wait: 3.4, calls: 2 };
    let n = 0;
    setInterval(() => {
      n++;
      if (seen('shop')) {
        const values = { 'shop.visitors': (shop.visitors = Math.round(near(shop.visitors, 3, 12, 64))) };
        if (n % 3 === 0) {
          const amount = 300 + Math.round(Math.random() * 12) * 50;
          Object.assign(values, { 'shop.revenue': (shop.revenue += amount), 'shop.orders': (shop.orders += 1) });
          values['shop.basket'] = Math.round(shop.revenue / shop.orders);
          if (n % 6 === 0) values['shop.events'] = `success: Order ${1053 + (n / 6)} is paid, ${amount.toLocaleString('en')} kr.`;
        }
        wui.live.set(values);
      }
      if (seen('wall')) {
        wall.queue = Math.round(near(wall.queue, 2, 4, 24));
        wall.wait = Number(near(wall.wait, 0.5, 0.5, 9).toFixed(1));
        if (n % 4 === 0) wall.calls = Math.round(near(wall.calls, 1.4, 0, 6));
        wall.revenue += Math.round(Math.random() * 8) * 50;
        wui.live.set({ 'wall.revenue': wall.revenue, 'wall.queue': wall.queue, 'wall.wait': wall.wait, 'wall.calls': wall.calls, 'wall.target': Math.min(100, Math.round(wall.revenue / 1100)), 'wall.web': Math.round(near(11, 5, 1, 22)), 'wall.shop': Math.round(near(7, 4, 0, 16)) });
        if (n % 5 === 0) wui.live.set('wall.events', pick(['success: A web order is paid', 'info: Van 2 is on its way back', 'warning: One call is waiting', 'success: Five stars from a customer', 'info: A parcel is packed']));
      }
      if (seen('home')) wui.live.set(homeStep(n));
      if (seen('net')) wui.live.set(netStep(n));
      if (seen('wh') && n % 3 === 0) wui.live.set({ 'wh.pick': (wh.pick = Math.round(near(wh.pick, 4, 30, 90))), 'wh.sent': (wh.sent += n % 6 === 0 ? 1 : 0), 'wh.temp': (wh.temp = Number(near(wh.temp, 0.2, 10, 15).toFixed(1))) });
      if (seen('sales') && n % 4 === 0) wui.live.set('sales.leads', (leads += 1));
      if (seen('desk') && n % 4 === 0) wui.live.set({ 'desk.open': Math.round(near(23, 2, 19, 28)), 'desk.first': Math.round(near(18, 4, 9, 32)) });
    }, 1500);
  };
  if (globalThis.wui) play();
  else document.addEventListener('wui:ready', play, { once: true });
})();
