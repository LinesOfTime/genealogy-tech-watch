/* Execute shipped renderers against real data with a minimal document fixture. */
const fs = require('node:fs'), path = require('node:path'), vm = require('node:vm'), assert = require('node:assert/strict');
const root = process.argv[2] ? path.resolve(process.argv[2]) : path.resolve(__dirname, '..');
const read = name => fs.readFileSync(path.join(root, name), 'utf8');
const catalog = JSON.parse(read('catalog.json')), research = JSON.parse(read('docs/research.json')), digest = JSON.parse(read('digest.json'));
assert.ok(!JSON.stringify([catalog,research,digest]).includes('linesoftime/yarchive-downloader'));
for(const card of catalog)for(const field of ['description','use_case','limitations'])assert.ok(!/Часть\s*51\s*:\s*незакрытые поля/i.test(card[field]||''));
function fixture(seed) {
  const elements = new Map();
  const get = id => { if (!elements.has(id)) elements.set(id, {value:'', innerHTML:'', textContent:'', addEventListener(){}}); return elements.get(id); };
  get('seed').textContent = JSON.stringify(seed);
  get('usage-seed').textContent = read('docs/usage-context.json');
  const links=[];
  const nav={querySelector(){return links.find(a=>a.href==='external-projects.html')||null;},appendChild(a){links.push(a);}};
  const context = vm.createContext({document:{getElementById:get, title:'',querySelector(selector){return selector==='.site-nav__links'?nav:null;},createElement(){return {};}}, URL, URLSearchParams, structuredClone,
    location:{search:''}, localStorage:{getItem(){throw Error('Storage must never override published data');},setItem(){throw Error('No persistence');}}, console});
  vm.runInContext(read('docs/section-data.js'), context);
  vm.runInContext(read('docs/watch-ui.js'), context);
  vm.runInContext(read('docs/catalog-io.js'), context);
  assert.equal(links.length,1);
  assert.equal(links[0].href,'external-projects.html');
  return {get,context};
}
function count(html, className) { return (html.match(new RegExp('<article class="' + className, 'g')) || []).length; }
(async () => {
  const editorial=fixture(null), helper=editorial.context.WatchUI;
  assert.match(helper.sources([{type:'README',url:'https://github.com/a/b/blob/main/LICENSE.txt'}]),/>Лицензия ↗/);
  assert.match(helper.sources([{type:'README',url:'https://github.com/a/b/blob/main/tests/calendar.test.ts'}]),/>Тест: calendar.test.ts ↗/);
  assert.match(helper.sources([{type:'commit',url:'https://github.com/a/b/commit/1234567890'}]),/>Коммит 12345678 ↗/);
  for(const value of ['Не тестировалось','Не тестировалось независимо','Не проводилось независимое тестирование','Не тестировался','Испытания не подтверждены','Не запускалось'])assert.equal(helper.testResult(value),'');
  assert.equal(helper.testResult('Проверено на 12 документах, обнаружены 2 ошибки'),'Проверено на 12 документах, обнаружены 2 ошибки');
  assert.equal(helper.testResult('Не тестировалось на кириллице; нужен русский образец'),'Не тестировалось на кириллице; нужен русский образец');
  assert.equal(helper.para('Не указано'),'');
  assert.equal(helper.panel('Пусто',''),'');
  assert.equal(helper.limitations({limitations:'Не установлено'},{}),'');
  const legalCard=catalog.find(card=>card.legal_notes?.length);
  const legalHtml=helper.legalNotes(legalCard);
  assert.ok(legalHtml.includes('Правовые условия для РФ'));
  assert.ok(legalHtml.includes(legalCard.legal_notes[0].text));
  assert.ok(legalHtml.includes(legalCard.legal_notes[0].sources[0].url));
  assert.equal(helper.legalNotes({}), '');
  const duplicated='Очистка таблиц | Часть 51: незакрытые поля: первоисточник';
  const limited=helper.limitations({limitations:duplicated},{audit_notes:duplicated});
  const mainLimited=limited.split('<details>')[0];
  assert.equal(mainLimited.split('Очистка таблиц').length-1,1);
  assert.ok(!mainLimited.includes('Часть 51'));
  assert.ok(limited.includes('Исходные редакционные заметки'));
  assert.ok(limited.includes(duplicated));
  assert.ok(helper.practical({use_case:''},{guide_excerpt:'Возможности / сценарий: Возможно, инструмент для проверки'}).includes('Возможно, инструмент для проверки'));
  assert.ok(!helper.practical({use_case:''},{}).includes('Сведения не установлены'));
  assert.match(helper.practical({use_case:'Не установлен | Часть 51: незакрытые поля: сценарий'},
    {guide_excerpt:'Возможности / сценарий: Сценарий из путеводителя'}),/Сценарий из путеводителя/);
  assert.match(helper.limitations({limitations:'Часть 51: незакрытые поля: ограничения'},
    {guide_excerpt:'Ограничения: Требуется тестирование'}),/Требуется тестирование/);
  assert.match(helper.limitations({limitations:'Нужна проверка'},
    {audit_notes:'Ч48: Предрелиз; не готово к эксплуатации'}),/Предрелиз; не готово к эксплуатации/);
  const whitespaceDuplicate=helper.limitations({limitations:'Нужна   проверка'},
    {audit_notes:'нужна проверка'}).split('<details>')[0];
  assert.ok(!whitespaceDuplicate.includes('Редакционная заметка'));
  const openrefine=catalog.find(x=>x.name.toLowerCase()==='openrefine/openrefine');
  const openResearch=research['openrefine/openrefine'];
  assert.match(helper.practical(openrefine,openResearch),/Редакционный генеалогический сценарий/);
  assert.match(helper.limitations(openrefine,openResearch),/не доказательство тождества людей/);
  if (fs.existsSync(path.join(root,'docs/task-matches.json'))) {
    const taskData=JSON.parse(read('docs/task-matches.json')), taskPage=fixture(null);
    taskPage.get('task-matches.json').textContent=JSON.stringify(taskData);
    taskPage.context.fetch=async()=>({ok:true,json:async()=>taskData});
    await vm.runInContext(read('docs/tasks-ui.js'),taskPage.context);
    assert.match(taskPage.get('stats').textContent,/Выберите задачу/);
    for (const task of taskData.tasks) {
      taskPage.get('task').value=task.id; taskPage.get('task').onchange();
      assert.equal(count(taskPage.get('results').innerHTML,'card'),taskData.matches.filter(x=>x.task===task.id).length);
      assert.ok(!taskPage.get('results').innerHTML.match(/<b>Ограничения:<\/b>[^<]*Часть\s*51/));
      taskPage.get('status').value='candidate'; taskPage.get('status').onchange();
      assert.equal(count(taskPage.get('results').innerHTML,'card'),taskData.matches.filter(x=>x.task===task.id&&x.status==='candidate').length);
      taskPage.get('status').value='';
    }
    taskPage.get('query').value='NO_SUCH_TASK_PROJECT_123';taskPage.get('query').oninput();
    assert.equal(count(taskPage.get('results').innerHTML,'card'),0);
  }
  const page = fixture(catalog), html = read('docs/index.html');
  const scripts = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)];
  assert.equal(scripts.length, 0);
  vm.runInContext(read('docs/catalog-ui.js'), page.context);
  assert.ok(!page.get('cards').innerHTML.includes(' · оценка '));
  assert.ok(!page.get('cards').innerHTML.includes(' · источник '));
  assert.ok(page.get('cards').innerHTML.includes('Источники проверены 4 ноября 2026'));
  assert.ok(page.get('cards').innerHTML.includes('Актуальность оценки требует проверки'));
  assert.equal(count(page.get('cards').innerHTML, 'card'), catalog.length);
  for (const rating of ['Высокий','Специализированный / зависит от задачи','Не оценено']) {
    const expected = catalog.filter(x => (x.russia_applicability?.rating || 'Не оценено') === rating).length;
    page.get('russia').value = rating;
    vm.runInContext('render()', page.context);
    assert.equal(count(page.get('cards').innerHTML,'card'), expected);
  }
  page.get('russia').value=''; page.get('search').value='NO_SUCH_PROJECT_12345';
  vm.runInContext('render()', page.context);
  assert.equal(count(page.get('cards').innerHTML,'card'),0);
  page.get('search').value=''; page.get('priority').value='P1'; page.get('russia').value='Высокий';
  vm.runInContext('render()', page.context);
  assert.equal(count(page.get('cards').innerHTML,'card'), catalog.filter(x => (!x.repository_reference_issue || x.repository_reference_issue.result==='resolved_relocated') && x.practical_priority?.priority==='P1' && x.russia_applicability?.rating==='Высокий').length);
  page.get('russia').value='';
  vm.runInContext('render()', page.context);
  assert.equal(count(page.get('cards').innerHTML,'card'), catalog.filter(c=>c.practical_priority?.priority==='P1'&&(!c.repository_reference_issue||c.repository_reference_issue.result==='resolved_relocated')).length);
  page.get('priority').value='Проверить ссылку';
  vm.runInContext('render()', page.context);
  assert.equal(count(page.get('cards').innerHTML,'card'), catalog.filter(c=>c.repository_reference_issue&&c.repository_reference_issue.result!=='resolved_relocated').length);
  const dg = fixture(digest);
  vm.runInContext(read('docs/digest-ui.js'), dg.context);
  const eventCount = digest.reduce((n,d) => n+d.items.length, 0);
  assert.equal(count(dg.get('content').innerHTML,'item'),eventCount);
  const linkedItems = digest.flatMap(day => day.items).filter(item => !item.catalog_pending);
  assert.equal((dg.get('content').innerHTML.match(/project.html\?repo=/g)||[]).length,linkedItems.length);
  for (const item of linkedItems) assert.ok(catalog.some(x =>
    x.name.toLowerCase() === item.repo.toLowerCase() || x.url.toLowerCase().replace(/\/$/,'').replace('https://github.com/','') === item.repo.toLowerCase()), 'Digest project lookup: ' + item.repo);
  dg.get('q').value='NO_SUCH_EVENT'; dg.get('q').oninput();
  assert.equal(count(dg.get('content').innerHTML,'item'),0);
  for (const name of [catalog[0].name, catalog.find(x => !research[x.name.toLowerCase()]).name]) {
    const pr = fixture(null);
    pr.context.location.search = '?repo=' + encodeURIComponent(name);
    pr.context.fetch = async url => ({ok:true, json:async()=>({'catalog.json':catalog,'research.json':research,'digest.json':digest,'usage-context.json':JSON.parse(read('docs/usage-context.json'))}[url])});
    await vm.runInContext(read('docs/project-ui.js'), pr.context);
    assert.equal(pr.get('title').textContent,name);
    assert.ok(!pr.get('content').innerHTML.includes('Доступность сервиса из РФ: не проверена'));
    assert.ok(!pr.get('content').innerHTML.includes('Ссылка на воспроизводимый протокол в оценке не указана.'));
    const r=research[name.toLowerCase()];
    if (r?.guide_excerpt) assert.ok(pr.get('content').innerHTML.includes(pr.context.WatchUI.esc(r.guide_excerpt)));
  }
  const missing=fixture(null); missing.context.location.search='?repo=missing';
  missing.context.fetch=async url=>({ok:true,json:async()=>({'catalog.json':catalog,'research.json':research,'digest.json':digest,'usage-context.json':JSON.parse(read('docs/usage-context.json'))}[url])});
  await vm.runInContext(read('docs/project-ui.js'),missing.context);
  assert.match(missing.get('content').textContent,/Проект не найден/);
  for (const [key,r] of Object.entries(research)) if (r.watch_events?.length) {
    const pr=fixture(null); pr.context.location.search='?repo='+encodeURIComponent(key);
    pr.context.fetch=async url=>({ok:true,json:async()=>({'catalog.json':catalog,'research.json':research,'digest.json':digest,'usage-context.json':JSON.parse(read('docs/usage-context.json'))}[url])});
    await vm.runInContext(read('docs/project-ui.js'),pr.context);
    for (const event of r.watch_events) {
      assert.equal(pr.get('content').innerHTML.split('<small>'+pr.context.WatchUI.esc(event.date)+'</small><p>'+pr.context.WatchUI.esc(event.change)+'</p>').length-1,1,'Event must render once across research/history/digest');
      if (event.claims_vs_verified) assert.match(pr.get('content').innerHTML,/Заявления и проверка/);
      if (event.claims_vs_verified?.verified) assert.match(pr.get('content').innerHTML,/Проверено по источнику/);
      if (event.claims_vs_verified?.author_claims) assert.match(pr.get('content').innerHTML,/Заявления авторов/);
    }
  }
  assert.equal(page.context.WatchUI.url('javascript:alert(1)'), '');
  const movedKey=Object.keys(research).find(key=>research[key].editorial_service_notes?.length);
  if(movedKey){
    const pr=fixture(null);pr.context.location.search='?repo='+encodeURIComponent(movedKey);
    pr.context.fetch=async url=>({ok:true,json:async()=>({'catalog.json':catalog,'research.json':research,'digest.json':digest,'usage-context.json':JSON.parse(read('docs/usage-context.json'))}[url])});
    await vm.runInContext(read('docs/project-ui.js'),pr.context);
    assert.match(pr.get('content').innerHTML,/Служебные редакционные пометки/);
    assert.match(pr.get('content').innerHTML,/это не описание ограничений/);
  }
  for (const [key,r] of Object.entries(research).filter(([,r])=>r.editorial_corrections?.length)) {
    const pr=fixture(null);pr.context.location.search='?repo='+encodeURIComponent(key);
    pr.context.fetch=async url=>({ok:true,json:async()=>({'catalog.json':catalog,'research.json':research,'digest.json':digest,'usage-context.json':JSON.parse(read('docs/usage-context.json'))}[url])});
    await vm.runInContext(read('docs/project-ui.js'),pr.context);
    const body=pr.get('content').innerHTML;
    assert.match(body,/Прежние значения до уточнения/);
    for(const c of r.editorial_corrections){
      for(const s of c.sources||[])assert.ok(body.includes(pr.context.WatchUI.url(typeof s==='string'?s:s.url)));
      for(const values of [c.previous_catalog,c.previous_research])for(const value of Object.values(values||{}))
        if(value)assert.ok(body.includes(pr.context.WatchUI.esc(value)));
    }
  }
  for (const card of catalog.filter(x => x.description_provenance)) {
    assert.ok(page.context.WatchUI.esc(card.description).includes('без независимой проверки'));
    const pr=fixture(null); pr.context.location.search='?repo='+encodeURIComponent(card.name);
    pr.context.fetch=async url=>({ok:true,json:async()=>({'catalog.json':catalog,'research.json':research,'digest.json':digest,'usage-context.json':JSON.parse(read('docs/usage-context.json'))}[url])});
    await vm.runInContext(read('docs/project-ui.js'),pr.context);
    assert.ok(pr.get('content').innerHTML.includes(pr.context.WatchUI.esc(card.description)));
    assert.match(pr.get('content').innerHTML,/<h2>Тип и функциональные направления<\/h2>/);
    assert.match(pr.get('content').innerHTML,/<h2>Назначение<\/h2>/);
    assert.ok(pr.get('content').innerHTML.includes(pr.context.WatchUI.esc(card.description_provenance.source.original_text)));
  }
  console.log(`UI smoke passed: ${catalog.length} cards; source-backed Russia filters; combined/empty filters; ${eventCount} events and research links; full/missing research; no storage; unsafe URL rejected.`);
})().catch(error => {console.error(error);process.exitCode=1;});
