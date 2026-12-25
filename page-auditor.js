(() => {
  if (window.__evidenceUxAuditorLoaded) return;
  window.__evidenceUxAuditorLoaded = true;

  const IMPACT_MAP = { critical: 'critical', serious: 'high', moderate: 'medium', minor: 'low', null: 'medium' };
  const RULE_CATEGORY = {
    'color-contrast': 'visual', 'image-alt': 'content', 'input-image-alt': 'content', 'area-alt': 'content',
    'object-alt': 'content', label: 'forms', 'select-name': 'forms', 'form-field-multiple-labels': 'forms',
    'button-name': 'interaction', 'link-name': 'interaction', 'html-has-lang': 'semantics',
    'html-lang-valid': 'semantics', 'heading-order': 'semantics', 'document-title': 'semantics'
  };
  const WCAG_BY_RULE = {
    'color-contrast': 'WCAG 1.4.3', 'image-alt': 'WCAG 1.1.1', 'input-image-alt': 'WCAG 1.1.1',
    'area-alt': 'WCAG 2.4.4', 'object-alt': 'WCAG 1.1.1', label: 'WCAG 1.3.1 / 3.3.2',
    'select-name': 'WCAG 4.1.2', 'form-field-multiple-labels': 'WCAG 3.3.2', 'button-name': 'WCAG 4.1.2',
    'link-name': 'WCAG 2.4.4', 'html-has-lang': 'WCAG 3.1.1', 'html-lang-valid': 'WCAG 3.1.1',
    'heading-order': 'WCAG 1.3.1', 'document-title': 'WCAG 2.4.2'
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

  function uniqueSelector(element) {
    if (!(element instanceof Element)) return null;
    if (element.id) {
      const candidate = `#${cssEscape(element.id)}`;
      try { if (document.querySelectorAll(candidate).length === 1) return candidate; } catch (_) {}
    }
    const parts = [];
    let current = element;
    while (current && current !== document.documentElement && parts.length < 6) {
      let part = current.tagName.toLowerCase();
      const classes = [...current.classList].filter((name) => /^[a-zA-Z][\w-]{1,40}$/.test(name)).slice(0, 2);
      if (classes.length) part += classes.map((name) => `.${cssEscape(name)}`).join('');
      const siblings = current.parentElement ? [...current.parentElement.children].filter((node) => node.tagName === current.tagName) : [];
      if (siblings.length > 1) part += `:nth-of-type(${siblings.indexOf(current) + 1})`;
      parts.unshift(part);
      const candidate = parts.join(' > ');
      try { if (document.querySelectorAll(candidate).length === 1) return candidate; } catch (_) {}
      current = current.parentElement;
    }
    return parts.join(' > ') || element.tagName.toLowerCase();
  }

  function selectorElement(selector) {
    if (!selector || typeof selector !== 'string') return null;
    try { return document.querySelector(selector); } catch (_) { return null; }
  }

  function cleanHtml(element) {
    if (!(element instanceof Element)) return '';
    const clone = element.cloneNode(false);
    for (const attribute of [...clone.attributes]) {
      const name = attribute.name.toLowerCase();
      if (name === 'value' || name === 'srcdoc' || name.startsWith('on') || /token|secret|password/i.test(name)) clone.removeAttribute(attribute.name);
    }
    return safeText(clone.outerHTML, 260);
  }

  function accessibleName(element) {
    const labelledBy = element.getAttribute('aria-labelledby');
    if (labelledBy) {
      const text = labelledBy.split(/\s+/).map((id) => document.getElementById(id)?.textContent || '').join(' ');
      if (text.trim()) return safeText(text, 100);
    }
    if (element.getAttribute('aria-label')) return safeText(element.getAttribute('aria-label'), 100);
    if (element.labels?.length) return safeText([...element.labels].map((item) => item.textContent).join(' '), 100);
    if (element.getAttribute('alt')) return safeText(element.getAttribute('alt'), 100);
    return safeText(element.innerText || element.textContent || element.title, 100);
  }

  function pageRisk() {
    const url = location.href.toLowerCase();
    const passwordField = Boolean(document.querySelector('input[type="password"], [autocomplete="current-password"], [autocomplete="new-password"]'));
    const logoutSignal = [...document.querySelectorAll('a,button')].some((element) => /çıkış|oturumu kapat|sign out|log out/i.test(element.textContent || ''));
    const riskyRoute = /\/(login|signin|giris|hesabim|account|profile|profil|checkout|odeme|payment|hasta|patient|randevu|appointment|sonuc|results)(\/|\?|#|$)/i.test(url);
    const healthAccount = /(mhrs|enabiz|e-nabiz)/i.test(url);
    const reasons = [];
    if (passwordField) reasons.push('Şifre veya kimlik doğrulama alanı bulundu.');
    if (logoutSignal) reasons.push('Oturum açılmış hesap göstergesi bulundu.');
    if (riskyRoute) reasons.push('URL kişisel hesap, ödeme, randevu veya hasta alanı göstergesi içeriyor.');
    if (healthAccount) reasons.push('Kişisel sağlık hizmeti alanı olasılığı bulundu.');
    return { llmBlocked: reasons.length > 0, reasons, page: { origin: location.origin, path: location.pathname, title: safeText(document.title, 120) } };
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
      'document-title': 'Sayfanın amacını açıklayan benzersiz ve anlamlı bir <title> ekleyin.'
    };
    return fixes[ruleId] || 'İlgili WCAG başarı ölçütünü karşılayacak semantik ve görsel düzeltmeyi uygulayın.';
  }

  async function runDeterministic() {
    if (!window.axe) throw new Error('axe-core yüklenemedi. axe.min.js dosyasını kontrol edin.');
    const axeResult = await axe.run(document, {
      runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'] },
      resultTypes: ['violations', 'incomplete', 'passes']
    });
    const acceptedRules = new Set(Object.keys(RULE_CATEGORY));
    const findings = [];
    let rejectedAxeNodes = 0;
    for (const violation of axeResult.violations.filter((item) => acceptedRules.has(item.id))) {
      violation.nodes.forEach((node, index) => {
        const selector = axeSelector(node);
        if (!selector) {
          rejectedAxeNodes += 1;
          return;
        }
        findings.push({
          id: `det-${violation.id}-${index + 1}`, source: 'deterministic', category: RULE_CATEGORY[violation.id] || 'accessibility',
          ruleId: violation.id, rule: WCAG_BY_RULE[violation.id] || 'WCAG', severity: IMPACT_MAP[node.impact || violation.impact || 'moderate'],
          title: violation.help, explanation: safeText(node.failureSummary || violation.description, 360), selector,
          evidence: { html: safeText(node.html, 280), measured: safeText(node.any?.[0]?.message || node.all?.[0]?.message || node.none?.[0]?.message || '', 180), expected: violation.help, highlightable: Boolean(selector) },
          fix: fixForRule(violation.id), helpUrl: violation.helpUrl
        });
      });
    }

    const interactive = [...document.querySelectorAll('button,a[href],input:not([type="hidden"]),select,textarea,[role="button"],[tabindex]:not([tabindex="-1"])')].filter(visible);
    let targetIndex = 0;
    for (const element of interactive) {
      const style = getComputedStyle(element);
      const rect = element.getBoundingClientRect();
      const inlineTextLink = element.matches('a') && style.display === 'inline' && Boolean(element.closest('p,li'));
      if (inlineTextLink || (rect.width >= 24 && rect.height >= 24)) continue;
      targetIndex += 1;
      const selector = uniqueSelector(element);
      findings.push({
        id: `det-target-size-${targetIndex}`, source: 'deterministic', category: 'interaction', ruleId: 'target-size-minimum', rule: 'WCAG 2.5.8',
        severity: rect.width < 16 || rect.height < 16 ? 'high' : 'medium', title: 'Etkileşim hedefi 24×24 CSS pikselin altında',
        explanation: `Ölçülen görünür alan ${Math.round(rect.width)}×${Math.round(rect.height)} CSS pikseldir. Satır içi metin bağlantıları kapsam dışı bırakıldı.`, selector,
        evidence: { html: cleanHtml(element), measured: `${Math.round(rect.width)}×${Math.round(rect.height)} px`, expected: 'En az 24×24 CSS px veya WCAG istisnalarından biri', highlightable: Boolean(selector) },
        fix: 'Hedefin kendisini veya etrafındaki tıklanabilir boşluğu en az 24×24 CSS piksele çıkarın.'
      });
    }

    return {
      engine: { name: 'axe-core', version: axe.version }, testedAt: new Date().toISOString(),
      page: { url: location.href.split('#')[0], title: safeText(document.title, 160), lang: document.documentElement.getAttribute('lang') || null },
      stats: { findings: findings.length, axePassRules: axeResult.passes.length, axeIncompleteRules: axeResult.incomplete.length, rejectedAxeNodesWithoutLiveSelector: rejectedAxeNodes, interactiveElementsTested: interactive.length },
      findings
    };
  }

  function buildEvidencePack() {
    const candidates = [...document.querySelectorAll('header,nav,main,aside,footer,h1,h2,h3,button,a[href],label,input,select,textarea,[role],[aria-label]')].filter(visible).slice(0, 120);
    const evidence = [];
    for (const element of candidates) {
      const selector = uniqueSelector(element);
      if (!selector) continue;
      const rect = element.getBoundingClientRect();
      const style = getComputedStyle(element);
      evidence.push({
        evidence_id: `E${String(evidence.length + 1).padStart(3, '0')}`, selector, tag: element.tagName.toLowerCase(), role: element.getAttribute('role') || null,
        accessible_name: accessibleName(element), visible_text: element.matches('input,textarea,select') ? '[FORM DEĞERİ TOPLANMADI]' : safeText(element.innerText || element.textContent, 140),
        geometry: { width: Math.round(rect.width), height: Math.round(rect.height), viewport_x: Math.round(rect.x), viewport_y: Math.round(rect.y) },
        presentation: { cursor: style.cursor, display: style.display, opacity: style.opacity }, html_outline: cleanHtml(element)
      });
      if (evidence.length >= 80) break;
    }
    return {
      page: { origin: location.origin, path: location.pathname, title: safeText(document.title, 140), viewport: { width: innerWidth, height: innerHeight } },
      evidence, privacy: { form_values_collected: false, keystrokes_collected: false, screenshot_included: false, query_string_included: false }
    };
  }

  function highlight(selector) {
    document.getElementById('__evidenceUxHighlight')?.remove();
    const element = selectorElement(selector);
    if (!element) return { ok: false, error: 'Öğe artık DOM içinde bulunamıyor.' };
    element.scrollIntoView({ behavior: 'smooth', block: 'center', inline: 'center' });
    const rect = element.getBoundingClientRect();
    const overlay = document.createElement('div');
    overlay.id = '__evidenceUxHighlight'; overlay.setAttribute('aria-hidden', 'true');
    Object.assign(overlay.style, { position: 'fixed', left: `${Math.max(0, rect.left - 4)}px`, top: `${Math.max(0, rect.top - 4)}px`, width: `${rect.width + 8}px`, height: `${rect.height + 8}px`, border: '3px solid #ff3b5c', borderRadius: '6px', background: 'rgba(255,59,92,.10)', boxShadow: '0 0 0 9999px rgba(10,12,18,.20), 0 0 0 3px white', zIndex: '2147483647', pointerEvents: 'none', transition: 'opacity .2s ease' });
    const badge = document.createElement('span'); badge.textContent = 'UX BULGUSU';
    Object.assign(badge.style, { position: 'absolute', left: '0', top: '-28px', padding: '5px 8px', borderRadius: '4px', background: '#ff3b5c', color: 'white', font: '700 11px/1 system-ui' });
    overlay.appendChild(badge); document.documentElement.appendChild(overlay);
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
