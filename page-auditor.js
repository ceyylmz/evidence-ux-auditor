(() => {
  if (window.__evidenceUxAuditorLoaded) return;
  window.__evidenceUxAuditorLoaded = true;

  const IMPACT_MAP = { critical: 'critical', serious: 'high', moderate: 'medium', minor: 'low', null: 'medium' };
  const RULE_CATEGORY = {
    'color-contrast': 'visual', 'image-alt': 'content', 'input-image-alt': 'content', 'area-alt': 'content',
    'object-alt': 'content', label: 'forms', 'select-name': 'forms', 'form-field-multiple-labels': 'forms',
    'button-name': 'interaction', 'link-name': 'interaction', 'target-size': 'interaction', 'html-has-lang': 'semantics',
    'html-lang-valid': 'semantics', 'heading-order': 'semantics', 'document-title': 'semantics'
  };
  const WCAG_BY_RULE = {
    'color-contrast': 'WCAG 1.4.3', 'image-alt': 'WCAG 1.1.1', 'input-image-alt': 'WCAG 1.1.1',
    'area-alt': 'WCAG 2.4.4', 'object-alt': 'WCAG 1.1.1', label: 'WCAG 1.3.1 / 3.3.2',
    'select-name': 'WCAG 4.1.2', 'form-field-multiple-labels': 'WCAG 3.3.2', 'button-name': 'WCAG 4.1.2',
    'link-name': 'WCAG 2.4.4', 'html-has-lang': 'WCAG 3.1.1', 'html-lang-valid': 'WCAG 3.1.1',
    'target-size': 'WCAG 2.5.8', 'heading-order': 'En iyi uygulama (WCAG 1.3.1 ile ilişkili)', 'document-title': 'WCAG 2.4.2'
  };

  function visible(element) {
    const style = getComputedStyle(element);
    const rect = element.getBoundingClientRect();
    return style.display !== 'none' && style.visibility !== 'hidden' && Number(style.opacity) > 0 && rect.width > 0 && rect.height > 0;
  }

  function safeText(value, limit = 140) {
    return String(value || '')
      .replace(/[\w.+-]+@[\w.-]+\.[A-Za-z]{2,}/g, '[E-POSTA MASKELENDİ]')
      .replace(/\b(?:\+?90\s?)?(?:0?5\d{2})[\s.-]?\d{3}[\s.-]?\d{2}[\s.-]?\d{2}\b/g, '[TELEFON MASKELENDİ]')
      .replace(/\b\d{11}\b/g, '[KİMLİK MASKELENDİ]')
      .replace(/\b(?:\d[ -]*?){13,19}\b/g, '[KART MASKELENDİ]')
      .replace(/\s+/g, ' ').trim().slice(0, limit);
  }

  function cssEscape(value) {
    return window.CSS?.escape ? CSS.escape(value) : value.replace(/[^a-zA-Z0-9_-]/g, '\\$&');
  }

  // Seçici yalnızca etiket, id, sınıf ve sıra içerir; href/value gibi öznitelik değerleri
  // seçici üzerinden rapora veya LLM'e taşınmaz. Sonuç her zaman öğenin kendisini gösterir.
  function uniqueSelector(element) {
    if (!(element instanceof Element)) return null;
    if (element === document.documentElement) return 'html';
    const pointsToElement = (candidate) => {
      try { const found = document.querySelectorAll(candidate); return found.length === 1 && found[0] === element; } catch (_) { return false; }
    };
    if (element.id && pointsToElement(`#${cssEscape(element.id)}`)) return `#${cssEscape(element.id)}`;
    const parts = [];
    let current = element;
    while (current && current !== document.documentElement) {
      let part = current.tagName.toLowerCase();
      const classes = [...current.classList].filter((name) => /^[a-zA-Z][\w-]{1,40}$/.test(name)).slice(0, 2);
      if (classes.length) part += classes.map((name) => `.${cssEscape(name)}`).join('');
      const siblings = current.parentElement ? [...current.parentElement.children].filter((node) => node.tagName === current.tagName) : [];
      if (siblings.length > 1) part += `:nth-of-type(${siblings.indexOf(current) + 1})`;
      parts.unshift(part);
      const candidate = parts.join(' > ');
      if (pointsToElement(candidate)) return candidate;
      current = current.parentElement;
    }
    return null;
  }

  function selectorElement(selector) {
    if (!selector || typeof selector !== 'string') return null;
    try { return document.querySelector(selector); } catch (_) { return null; }
  }

  const EDITABLE = 'input,textarea,select,[contenteditable]:not([contenteditable="false"]),[role="textbox"],[role="searchbox"],[role="combobox"],[role="spinbutton"]';
  const isEditable = (element) => Boolean(element?.isContentEditable || element?.closest?.(EDITABLE));

  // Öğenin metnini okur; kullanıcının değer girebildiği alt öğeleri hiç ziyaret etmez.
  // includeLabels: içteki görsel alt metni, aria-label ve svg başlığı da eklenir (erişilebilir ad için).
  function readableText(element, limit = 140, includeLabels = false) {
    if (!element || isEditable(element)) return '';
    const walker = document.createTreeWalker(element, NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_TEXT, {
      acceptNode(node) {
        if (node.nodeType === Node.TEXT_NODE) return NodeFilter.FILTER_ACCEPT;
        if (isEditable(node) || node.matches('script,style,noscript,template,output')) return NodeFilter.FILTER_REJECT;
        const style = getComputedStyle(node);
        if (style.display === 'none' || style.visibility === 'hidden') return NodeFilter.FILTER_REJECT;
        if (includeLabels && node.getAttribute('aria-hidden') === 'true') return NodeFilter.FILTER_REJECT;
        return includeLabels && labelOf(node) ? NodeFilter.FILTER_ACCEPT : NodeFilter.FILTER_SKIP;
      }
    });
    let text = '';
    // Maskeleme kısaltmadan önce yapılır; pay bırakmak yarım kalan numaraların maskesiz geçmesini önler.
    while (walker.nextNode() && text.length < limit + 200) text += ` ${walker.currentNode.nodeType === Node.TEXT_NODE ? walker.currentNode.nodeValue : labelOf(walker.currentNode)}`;
    return safeText(text, limit);
  }

  function labelOf(node) {
    return node.getAttribute('aria-label') || (node.matches('img,area') ? node.getAttribute('alt') || node.getAttribute('title') : '') || '';
  }

  // İzin listesi: burada olmayan hiçbir öznitelik (value, data-*, aria-valuetext, on* ...) dışarı çıkmaz.
  const SAFE_ATTRIBUTES = new Set(['id', 'class', 'role', 'type', 'name', 'for', 'alt', 'title', 'placeholder', 'lang', 'tabindex', 'href', 'src', 'target',
    'disabled', 'required', 'readonly', 'autocomplete', 'min', 'max', 'minlength', 'maxlength', 'pattern', 'aria-label', 'aria-labelledby', 'aria-describedby',
    'aria-hidden', 'aria-expanded', 'aria-haspopup', 'aria-controls', 'aria-current', 'aria-live', 'aria-invalid', 'aria-required', 'aria-disabled']);

  function cleanUrl(value) {
    const raw = String(value || '');
    if (/^(data|blob|javascript|mailto|tel|sms):/i.test(raw.trim())) return `${raw.trim().split(':')[0].toLowerCase()}:[KALDIRILDI]`;
    return raw.split(/[?#]/)[0];
  }

  function cleanHtml(element) {
    if (!(element instanceof Element)) return '';
    const tag = element.tagName.toLowerCase();
    const attributes = [...element.attributes].filter((item) => SAFE_ATTRIBUTES.has(item.name.toLowerCase())).map((item) => {
      const name = item.name.toLowerCase();
      const value = name === 'href' || name === 'src' ? cleanUrl(item.value) : item.value;
      return `${name}="${safeText(value, 100).replace(/"/g, '&quot;')}"`;
    });
    return `<${[tag, ...attributes].join(' ')}>`.slice(0, 260);
  }

  function accessibleName(element) {
    const labelledBy = element.getAttribute('aria-labelledby');
    if (labelledBy) {
      const text = labelledBy.split(/\s+/).map((id) => readableText(document.getElementById(id), 100)).join(' ');
      if (text.trim()) return safeText(text, 100);
    }
    if (element.getAttribute('aria-label')) return safeText(element.getAttribute('aria-label'), 100);
    if (element.labels?.length) {
      const text = [...element.labels].map((item) => readableText(item, 100)).join(' ');
      if (text.trim()) return safeText(text, 100);
    }
    if (element.getAttribute('alt')) return safeText(element.getAttribute('alt'), 100);
    // Düğme türündeki input'larda value kullanıcı verisi değil, düğmenin görünen etiketidir.
    if (element.matches('input[type="submit"],input[type="button"],input[type="reset"]')) return safeText(element.getAttribute('value'), 100);
    return readableText(element, 100, true) || safeText(element.getAttribute('title'), 100);
  }

  // Türkçe büyük/küçük harf ve aksan farklarını giderir: "ÇIKIŞ", "Çıkış" ve "cikis" aynı olur.
  function normalize(value) {
    return String(value || '').toLocaleLowerCase('tr').replace(/ı/g, 'i').normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  }

  // Adres kelimelere bölünerek karşılaştırılır; "hasta" yakalanır, "hastane" ve "hastalik" yakalanmaz.
  const RISKY_WORD = /^(login|logon|signin|signup|register|giris|uye|uyelik|uyegirisi|kayitol|oturum|sifre\w*|parola|password|hesap|hesabim|hesaplarim|accounts?|profile?|profilim|checkout|sepet|sepetim|odeme\w*|payments?|siparis\w*|orders?|hasta|hastagirisi|patients?|randevu\w*|appointments?|sonuc\w*|results?|tahlil\w*|recete\w*|mhrs|enabiz)$/;

  function pageRisk() {
    let address = `${location.hostname}${location.pathname}${location.search}${location.hash}`;
    try { address = decodeURIComponent(address); } catch (_) {}
    const words = normalize(address).split(/[^a-z0-9]+/).filter(Boolean);
    const riskyWords = [...new Set(words.filter((word) => RISKY_WORD.test(word)))];
    const passwordField = Boolean(document.querySelector('input[type="password"], [autocomplete="current-password"], [autocomplete="new-password"], [autocomplete="one-time-code"]'));
    const identityField = [...document.querySelectorAll('input:not([type="hidden"])')].some((element) => /tckn|tckimlik|tcno|kimlikno|identitynumber/.test(normalize([element.id, element.name, element.placeholder, element.getAttribute('aria-label')].join(' ')).replace(/[^a-z]/g, '')));
    const logoutSignal = [...document.querySelectorAll('a,button,[role="button"],[role="menuitem"],input[type="submit"],input[type="button"]')].some((element) => {
      const label = normalize([element.textContent, element.getAttribute('aria-label'), element.title, element.matches('input') ? element.getAttribute('value') : ''].join(' ')).replace(/\s+/g, ' ').trim();
      const target = normalize(cleanUrl(element.getAttribute('href')));
      return /cikis (yap|et)|^(guvenli )?cikis$|oturumu? kapat|\b(sign|log) ?out\b/.test(label) || /(logout|signout|log-out|sign-out|cikis-?yap|\/cikis\b)/.test(target);
    });
    const healthAccount = words.includes('nabiz') || words.includes('mhrs') || words.includes('enabiz');
    const reasons = [];
    if (passwordField) reasons.push('Şifre veya kimlik doğrulama alanı bulundu.');
    if (identityField) reasons.push('T.C. kimlik numarası isteyen bir alan bulundu.');
    if (logoutSignal) reasons.push('Oturum açılmış hesap göstergesi bulundu.');
    if (riskyWords.length) reasons.push(`Adres kişisel hesap, ödeme, randevu veya hasta alanı göstergesi içeriyor (${riskyWords.join(', ')}).`);
    if (healthAccount) reasons.push('Kişisel sağlık hizmeti alanı olasılığı bulundu.');
    return { llmBlocked: reasons.length > 0, reasons, page: { origin: location.origin, path: safeText(location.pathname, 300), title: safeText(document.title, 120) } };
  }

  function axeSelector(node) {
    const first = node?.target?.[0];
    return typeof first === 'string' && selectorElement(first) ? first : null;
  }

  function fixForRule(ruleId) {
    const fixes = {
      'color-contrast': 'Metin ve arka plan renklerini WCAG AA kontrast eşiğini karşılayacak şekilde değiştirin.',
      'image-alt': 'Bilgi taşıyan görsele kısa ve bağlama uygun alt metin ekleyin; dekoratifse alt="" kullanın.',
      label: 'Form alanını görünür bir <label> ile ilişkilendirin veya doğru bir erişilebilir ad sağlayın.',
      'select-name': 'Seçim alanına ilişkili label, aria-label veya aria-labelledby ekleyin.',
      'button-name': 'Düğmeye görünür metin veya açıklayıcı bir erişilebilir ad ekleyin.',
      'link-name': 'Bağlantının hedefini açıklayan ayırt edici bir erişilebilir ad sağlayın.',
      'html-has-lang': '<html> öğesine sayfanın ana dilini belirten geçerli bir lang değeri ekleyin.',
      'html-lang-valid': '<html lang> değerini geçerli bir BCP 47 dil etiketiyle değiştirin.',
      'heading-order': 'Başlık seviyelerini içerik hiyerarşisine göre sıralayın ve seviye atlamalarını giderin.',
      'target-size': 'Hedefi en az 24×24 CSS piksele büyütün veya komşu hedeflerle arasındaki boşluğu artırın.',
      'document-title': 'Sayfanın amacını açıklayan benzersiz ve anlamlı bir <title> ekleyin.'
    };
    return fixes[ruleId] || 'İlgili WCAG başarı ölçütünü karşılayacak semantik ve görsel düzeltmeyi uygulayın.';
  }

  async function runDeterministic() {
    if (!window.axe) throw new Error('axe-core yüklenemedi. axe.min.js dosyasını kontrol edin.');
    const axeResult = await axe.run(document, {
      runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'] },
      // heading-order bir WCAG etiketi taşımaz, target-size ise varsayılan olarak kapalıdır; ikisi de açıkça etkinleştirilir.
      rules: { 'heading-order': { enabled: true }, 'target-size': { enabled: true } },
      resultTypes: ['violations', 'incomplete', 'passes']
    });
    const acceptedRules = new Set(Object.keys(RULE_CATEGORY));
    const findings = [];
    let rejectedAxeNodes = 0;
    for (const violation of axeResult.violations.filter((item) => acceptedRules.has(item.id))) {
      violation.nodes.forEach((node, index) => {
        const element = selectorElement(axeSelector(node));
        const selector = uniqueSelector(element);
        if (!selector) {
          rejectedAxeNodes += 1;
          return;
        }
        const rect = element.getBoundingClientRect();
        const message = safeText(node.any?.[0]?.message || node.all?.[0]?.message || node.none?.[0]?.message || '', 180);
        findings.push({
          id: `det-${violation.id}-${index + 1}`, source: 'deterministic', category: RULE_CATEGORY[violation.id] || 'accessibility',
          ruleId: violation.id, rule: WCAG_BY_RULE[violation.id] || 'WCAG', severity: IMPACT_MAP[node.impact || violation.impact || 'moderate'],
          title: violation.help, explanation: safeText(node.failureSummary || violation.description, 360), selector,
          evidence: { html: cleanHtml(element), measured: violation.id === 'target-size' ? `${Math.round(rect.width)}×${Math.round(rect.height)} px; ${message}` : message, expected: violation.id === 'target-size' ? 'En az 24×24 CSS px veya yeterli boşluk (WCAG 2.5.8 istisnaları)' : violation.help, highlightable: true },
          fix: fixForRule(violation.id), helpUrl: violation.helpUrl
        });
      });
    }

    const interactive = [...document.querySelectorAll('button,a[href],input:not([type="hidden"]),select,textarea,[role="button"],[tabindex]:not([tabindex="-1"])')].filter(visible);
    return {
      engine: { name: 'axe-core', version: axe.version }, testedAt: new Date().toISOString(),
      page: { url: safeText(location.origin + location.pathname, 300), title: safeText(document.title, 160), lang: document.documentElement.getAttribute('lang') || null },
      stats: { findings: findings.length, axePassRules: axeResult.passes.length, axeIncompleteRules: axeResult.incomplete.length, rejectedAxeNodesWithoutLiveSelector: rejectedAxeNodes, interactiveElementsTested: interactive.length, axeViolationsOutsideScope: axeResult.violations.filter((item) => !acceptedRules.has(item.id)).map((item) => item.id) },
      findings
    };
  }

  // Kanıtlar DOM sırasına göre ilk 80 öğe değil, türlere ayrılmış kotalarla seçilir;
  // aksi halde büyük sitelerde paketin tamamını üst menü doldurur.
  const EVIDENCE_LIMIT = 80;
  const EVIDENCE_GROUPS = [
    { name: 'form', selector: 'input:not([type="hidden"]),select,textarea,label,[role="textbox"],[role="combobox"],[role="searchbox"]', quota: 20 },
    { name: 'button', selector: 'button,[role="button"],[role="tab"],[role="switch"]', quota: 18 },
    { name: 'status', selector: '[aria-live],[role="status"],[role="alert"],[role="progressbar"],progress', quota: 6 },
    { name: 'heading', selector: 'h1,h2,h3', quota: 12 },
    { name: 'landmark', selector: 'header,nav,main,aside,footer,[role="search"],[role="dialog"]', quota: 8 },
    { name: 'link', selector: 'a[href]', quota: 16 }
  ];

  function regionOf(element) {
    if (element.closest('nav,[role="navigation"]')) return 'nav';
    if (element.closest('footer,[role="contentinfo"]')) return 'footer';
    if (element.closest('main,[role="main"],article')) return 'main';
    if (element.closest('header,[role="banner"]')) return 'header';
    return 'other';
  }

  function selectEvidence() {
    const chosen = new Map();
    const leftovers = [];
    const priority = { main: 0, other: 1, header: 2, nav: 3, footer: 4 };
    for (const group of EVIDENCE_GROUPS) {
      const items = [...document.querySelectorAll(group.selector)].filter((element) => !chosen.has(element) && (group.name === 'status' || visible(element)))
        .map((element) => ({ element, kind: group.name, region: regionOf(element) })).sort((a, b) => priority[a.region] - priority[b.region]);
      items.slice(0, group.quota).forEach((item) => chosen.set(item.element, item));
      leftovers.push(...items.slice(group.quota));
    }
    for (const item of leftovers) { if (chosen.size >= EVIDENCE_LIMIT) break; if (!chosen.has(item.element)) chosen.set(item.element, item); }
    return [...chosen.values()].sort((a, b) => (a.element.compareDocumentPosition(b.element) & Node.DOCUMENT_POSITION_FOLLOWING ? -1 : 1));
  }

  function buildEvidencePack() {
    // Ön kontrolden sonra sayfa değişmiş olabilir; paket oluşturulmadan hemen önce yeniden denetlenir.
    const risk = pageRisk();
    if (risk.llmBlocked) throw new Error(`LLM gönderimi güvenlik nedeniyle engellendi: ${risk.reasons.join(' ')}`);
    const evidence = [];
    for (const { element, kind, region } of selectEvidence()) {
      const selector = uniqueSelector(element);
      if (!selector) continue;
      const rect = element.getBoundingClientRect();
      const style = getComputedStyle(element);
      evidence.push({
        evidence_id: `E${String(evidence.length + 1).padStart(3, '0')}`, kind, region, selector, tag: element.tagName.toLowerCase(), role: element.getAttribute('role') || null,
        accessible_name: accessibleName(element), visible_text: isEditable(element) ? '[FORM DEĞERİ TOPLANMADI]' : readableText(element, 140),
        geometry: { width: Math.round(rect.width), height: Math.round(rect.height), viewport_x: Math.round(rect.x), viewport_y: Math.round(rect.y) },
        presentation: { cursor: style.cursor, display: style.display, opacity: style.opacity }, html_outline: cleanHtml(element)
      });
    }
    const count = (selector) => document.querySelectorAll(selector).length;
    return {
      page: { origin: location.origin, path: safeText(location.pathname, 300), title: safeText(document.title, 140), viewport: { width: innerWidth, height: innerHeight } },
      page_signals: {
        forms: count('form'), required_fields: count('[required],[aria-required="true"]'), constrained_fields: count('[pattern],[min],[max],[maxlength],input[type="date"],input[type="number"],input[type="email"],input[type="tel"]'),
        live_regions: count('[aria-live],[role="status"],[role="alert"]'), progress_indicators: count('progress,[role="progressbar"]'), invalid_fields: count('[aria-invalid="true"]'),
        current_page_markers: count('[aria-current]'), expandable_controls: count('[aria-expanded]'), breadcrumbs: count('[aria-label*="breadcrumb" i],[class*="breadcrumb" i]')
      },
      observation_limits: 'Statik tek anlık görüntü. Hover, odak, tıklama, yükleme ve form hata durumları gözlemlenmedi.',
      evidence, privacy: { form_values_collected: false, keystrokes_collected: false, screenshot_included: false, query_string_included: false }
    };
  }

  function highlight(selector) {
    document.getElementById('__evidenceUxHighlight')?.remove();
    const element = selectorElement(selector);
    if (!element) return { ok: false, error: 'Öğe artık DOM içinde bulunamıyor.' };
    if (!element.getClientRects().length) return { ok: false, error: 'Öğe DOM içinde var ancak şu anda görünür değil.' };
    // "instant", konum ölçülmeden önce kaydırmanın bitmesini sağlar.
    element.scrollIntoView({ behavior: 'instant', block: 'center', inline: 'center' });
    const overlay = document.createElement('div');
    overlay.id = '__evidenceUxHighlight'; overlay.setAttribute('aria-hidden', 'true');
    Object.assign(overlay.style, { position: 'fixed', boxSizing: 'border-box', border: '3px solid #ff3b5c', borderRadius: '6px', background: 'rgba(255,59,92,.10)', boxShadow: '0 0 0 9999px rgba(10,12,18,.20), 0 0 0 3px white', zIndex: '2147483647', pointerEvents: 'none', transition: 'opacity .2s ease' });
    const badge = document.createElement('span'); badge.textContent = 'UX BULGUSU';
    Object.assign(badge.style, { position: 'absolute', left: '0', top: '-28px', padding: '5px 8px', borderRadius: '4px', background: '#ff3b5c', color: 'white', font: '700 11px/1 system-ui', whiteSpace: 'nowrap' });
    overlay.appendChild(badge); document.documentElement.appendChild(overlay);
    // Çerçeve gösterim süresince öğeyi izler; kullanıcı kaydırsa veya sayfa kaysa da yerinde kalır.
    const place = () => {
      if (!overlay.isConnected) return;
      const rect = element.getBoundingClientRect();
      Object.assign(overlay.style, { left: `${rect.left - 4}px`, top: `${rect.top - 4}px`, width: `${rect.width + 8}px`, height: `${rect.height + 8}px` });
      requestAnimationFrame(place);
    };
    place();
    setTimeout(() => { overlay.style.opacity = '0'; setTimeout(() => overlay.remove(), 250); }, 4500);
    return { ok: true };
  }

  chrome.runtime.onMessage.addListener((message, _sender, respond) => {
    (async () => {
      if (message.type === 'EUX_PRECHECK') return pageRisk();
      if (message.type === 'EUX_RUN_DETERMINISTIC') return runDeterministic();
      if (message.type === 'EUX_GET_EVIDENCE') return buildEvidencePack();
      if (message.type === 'EUX_HIGHLIGHT') return highlight(message.selector);
      if (message.type === 'EUX_VERIFY') return { results: message.items.map((item) => ({ evidence_id: item.evidence_id, selector: item.selector, exists: Boolean(selectorElement(item.selector)) })) };
      throw new Error('Bilinmeyen denetim isteği.');
    })().then((result) => respond({ ok: true, result })).catch((error) => respond({ ok: false, error: error.message }));
    return true;
  });
})();
