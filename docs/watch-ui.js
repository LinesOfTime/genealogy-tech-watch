/* Shared presentation helpers; no persistence or inferred research claims. */
globalThis.WatchUI = (() => {
  const esc = value => String(value ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const url = value => { try { const u = new URL(value); return u.protocol === 'https:' && !u.username && !u.password ? u.href : ''; } catch { return ''; } };
  const link = (href, label) => url(href) ? `<a href="${esc(url(href))}" target="_blank" rel="noopener noreferrer">${esc(label)} ↗</a>` : '';
  const rating = card => card.russia_applicability?.rating || 'Не оценено';
  const text = value => typeof value === 'string' ? value : JSON.stringify(value ?? 'Не указано', null, 2);
  const para = value => value == null || (typeof value === 'string' && !meaningful(value)) ? '' : `<p>${esc(text(value))}</p>`;
  const panel = (title, body, id) => !body ? '' : `<section class="panel"${id ? ' id="'+esc(id)+'"' : ''}><h2>${esc(title)}</h2>${body}</section>`;
  const sourceLabel = source => {
    const href = typeof source === 'string' ? source : source.url;
    try {
      const path = decodeURIComponent(new URL(href).pathname);
      const file = path.split('/').pop();
      if (/^(license|copying)([.a-z0-9_-]*)?$/i.test(file)) return 'Лицензия';
      if (/\/releases\//i.test(path)) return 'Релиз ' + file;
      if (/\/commit\//i.test(path)) return 'Коммит ' + file.slice(0,8);
      if (/schema/i.test(file)) return 'Схема: ' + file;
      if (/test/i.test(path)) return 'Тест: ' + file;
      if (/\/blob\//i.test(path)) return (/spec|specification/i.test(path) ? 'Спецификация: ' : '') + file;
    } catch {}
    return typeof source === 'string' ? 'Источник' : ({release:'Релиз',commit:'Коммит',README:'Документация',ADR:'Архитектурное решение',paper:'Публикация',benchmark:'Оценочные материалы',PR:'Обсуждение изменения'}[source.type] || source.type || 'Источник');
  };
  const sources = items => (Array.isArray(items) ? items : []).map(s => link(typeof s === 'string' ? s : s.url, sourceLabel(s))).filter(Boolean).join(' · ');
  const legalNotes = card => {
    const notes = Array.isArray(card.legal_notes) ? card.legal_notes : [];
    if (!notes.length) return '';
    const items = notes.map(note => '<li><b>' + esc(note.label) + '</b>' + para(note.text) +
      '<small>' + (Array.isArray(note.sources) ? note.sources : [])
        .map(source => link(source.url, source.title)).filter(Boolean).join(' · ') +
      ' · проверено ' + esc(note.checked_at) + '</small></li>').join('');
    const familyScope = notes.some(note => note.id !== 'archive_access') ?
      '<p class="meta">Исключение по 152-ФЗ для исключительно личных и семейных нужд действует при соблюдении прав других людей (ст. 1 ч. 2 п. 1).</p>' : '';
    return '<details class="legal-notes"><summary>Правовые условия для РФ</summary><ul>' +
      items + '</ul>' + familyScope + '</details>';
  };
  const claims = value => {
    if (!value || typeof value !== 'object' || Array.isArray(value)) return para(value);
    const labels = {verified:'Проверено по источнику', author_claims:'Заявления авторов', independent_testing:'Независимое тестирование'};
    return Object.entries(value).filter(([key, entry]) => key !== 'independent_testing' || testResult(entry))
      .map(([key, entry]) => `<p><b>${esc(labels[key] || key)}:</b> ${esc(text(entry))}</p>`).join('');
  };
  const risks = value => Array.isArray(value) ? '<ul>' + value.map(entry => `<li>${esc(text(entry))}</li>`).join('') + '</ul>' : para(value);
  const meaningful = value => typeof value === 'string' && value.trim() && !/^(не установлен[аоы]?|сведения (пока )?не установлены|не указан[аоы]?|не оцен[её]н[аоы]?|не определ[её]н[аоы]?)[.!]?$/i.test(value.trim());
  const testResult = value => meaningful(value) && !/^(не тестировалось( независимо)?|не тестировался|не проводилось( независимое тестирование)?|испытания не подтверждены|не запускалось)([.!](\s|$)|$)/i.test(value.trim()) ? value : '';
  const guideField = (r, label) => {
    const lines=(r.guide_excerpt || '').split(/\r?\n/).filter(line=>line.startsWith(label+':'));
    return lines.length===1 ? lines[0].slice(label.length+1).trim() : '';
  };
  const cleanNote = value => String(value || '').split(/\s*\|\s*/)
    .filter(part=>!/^\s*(Часть\s*\d+|Ч\d+)\s*:\s*незакрытые поля/i.test(part))
    .map(part=>part.replace(/^\s*(Часть\s*\d+|Ч\d+)\s*:\s*/i,'')).join(' | ').trim();
  const normalize = value => String(value || '').replace(/\s+/g,' ').trim().toLocaleLowerCase('ru');
  const cardContent = (x,r) => {
    const choose = options => options.map(([text,source])=>({text:cleanNote(text),source})).find(item=>meaningful(item.text)) || {text:'',source:null};
    const practical=choose([[r.editorial_use_case,'editorial_use_case'],[x.use_case,'use_case'],[guideField(r,'Возможности / сценарий'),'guide_excerpt:Возможности / сценарий']]);
    const limitations=choose([[r.editorial_limitations,'editorial_limitations'],[guideField(r,'Ограничения'),'guide_excerpt:Ограничения'],[x.limitations,'limitations']]);
    const note=cleanNote(r.audit_notes);
    limitations.note=meaningful(note)&&normalize(note)!==normalize(limitations.text)?note:'';
    limitations.originals=[...new Set([x.limitations,r.editorial_limitations,r.audit_notes].filter(value=>typeof value==='string'&&value.trim()))];
    return {practical,limitations};
  };
  const practical = (x,r) => {
    const chosen=cardContent(x,r).practical;
    if(chosen.text)return para(chosen.text);
    return '';
  };
  const limitations = (x,r) => {
    const chosen=cardContent(x,r).limitations;
    let body=chosen.text?para(chosen.text):'';
    if(chosen.note)body+='<p><b>Редакционная заметка:</b> '+esc(chosen.note)+'</p>';
    const originals=chosen.originals;
    if(originals.some(value=>/Часть\s*\d+|Ч\d+\s*:/i.test(value))) body+='<details><summary>Исходные редакционные заметки</summary>'+originals.map(para).join('')+'</details>';
    return body;
  };
  // The editorial and practical scales are independent and must not be conflated.
  const priorityValue = card => card.repository_reference_issue && card.repository_reference_issue.result !== 'resolved_relocated' ? 'Проверить ссылку' : card.practical_priority?.priority || 'Не оценён';
  const editorialPriority = card => card.priority || 'Не оценён';
  const priorityAxes = card => {
    const p = card.practical_priority;
    const status = p?.review_status === 'approved' ? 'утверждён' : p ? 'предложение, не утверждено' : 'новая оценка отсутствует';
    const level = p?.evidence_level || card.evaluation?.evidence_level;
    const provenance = p?.evidence_level ? 'практической проверки' : 'исторической оценки';
    const independent = p?.independent_test === true || card.evaluation?.independent_test === true;
    return '<dl><dt>Практический приоритет — что пробовать сейчас</dt><dd>' + esc(p?.priority || 'Не оценён') + ' · ' + status +
      '</dd><dt>Редакционный приоритет — интерес для платформы</dt><dd>' + esc(editorialPriority(card)) +
      '</dd><dt>Доказательность</dt><dd>' + esc(level ? level + ' · из ' + provenance : 'уровень не установлен') +
      (independent ? ' · указано испытание; см. протокол' : '') +
      '</dd></dl>';
  };
  const priorityNote = card => {
    if(card.repository_reference_issue && card.repository_reference_issue.result !== 'resolved_relocated')return '<p class="meta">Проблема ссылки: '+esc(card.repository_reference_issue.result==='not_found'?'GitHub HTTP 404 — публичный репозиторий не найден':'профиль владельца, не репозиторий')+'. Сначала проверить адрес; это не оценка характеристик.</p>';
    const p=card.practical_priority;
    if(p?.review_status==='approved')return '<p class="meta">Практический приоритет по задаче · '+esc(p.evidence_level)+' · утверждён пользователем.</p>';
    if(card.preliminary_priority)return '<p class="meta">Предварительный приоритет · '+esc(card.preliminary_priority)+'</p>';
    const e=card.evaluation;
    if(!e)return '<p class="meta">Оценка приоритета отсутствует.</p>';
    const status={triaged:'каталожный триаж',proposed:'предложение не утверждено',approved:'утверждённая оценка'}[e.review_status]||'статус не установлен';
    return '<p class="meta">Основание сохранённой метки: '+esc(status)+' · '+esc(e.evidence_level||'без E-уровня')+'. Не рейтинг качества.</p>';
  };
  const usage = (context, detailed=false) => {
    if(!context)return '';
    let html='<p class="usage-geography"><b>География источников:</b> '+esc(context.label)+'</p>';
    if(detailed)html+='<p><b>Когда смотреть:</b> '+esc(context.scenario)+'</p><p><b>Границы применения:</b> '+esc(context.boundary)+'</p>'+
      '<details><summary>Откуда географическая подсказка</summary>'+para(context.evidence?.original_text)+
      '<small>'+esc(context.evidence?.file)+' → '+esc(context.evidence?.key)+' → '+esc(context.evidence?.field)+'. Редакционный материал.</small></details>';
    return html;
  };
  return {esc, url, link, rating, text, para, panel, sources, legalNotes, meaningful, testResult, claims, risks, practical, limitations, cardContent, usage, priorityNote, priorityValue, editorialPriority, priorityAxes};
})();

// Persist filter values, never catalogue data, in the current URL.
WatchUI.bindFilterState = (ids, render, resetId) => {
  if (typeof history === 'undefined' || !globalThis.addEventListener) return false;
  const fields = ids.map(id => document.getElementById(id));
  const restore = () => {
    const params = new URLSearchParams(location.search);
    fields.forEach(field => {
      const value = params.get(field.id) || '';
      if(field.multiple) {
        const values=params.getAll(field.id);
        for(const option of field.options)option.selected=values.includes(option.value);
      } else field.value = field.tagName === 'SELECT' && ![...field.options].some(o => o.value === value) ? '' : value;
    });
    render();
  };
  const update = () => {
    const next = new URL(location.href);
    fields.forEach(field => {
      next.searchParams.delete(field.id);
      if(field.multiple)for(const option of field.selectedOptions)next.searchParams.append(field.id,option.value);
      else if(field.value)next.searchParams.set(field.id,field.value);
    });
    history.replaceState(null, '', next);
    render();
  };
  fields.forEach(field => field.addEventListener(field.tagName === 'SELECT' ? 'change' : 'input', update));
  document.getElementById(resetId)?.addEventListener('click', () => {
    fields.forEach(field => {
      if(field.multiple)for(const option of field.options)option.selected=false;
      else field.value = '';
    });
    update();
    fields[0]?.focus();
  });
  globalThis.addEventListener('pageshow', restore);
  globalThis.addEventListener('popstate', restore);
  restore();
  return true;
};

// Editorial external resources are separate from the GitHub-only catalogue.
if (typeof document !== 'undefined') {
  const addExternalProjectsLink = () => {
    const nav = document.querySelector('.site-nav__links');
    if (!nav || nav.querySelector('a[href="external-projects.html"]')) return;
    const link = document.createElement('a');
    link.href = 'external-projects.html';
    link.textContent = 'Внешние проекты';
    nav.appendChild(link);
  };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', addExternalProjectsLink, {once:true});
  else addExternalProjectsLink();
}
