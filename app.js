(function () {
  'use strict';

  // ===== DOM Elements =====
  const $ = (sel) => document.querySelector(sel);
  const textLeft = $('#textLeft');
  const textRight = $('#textRight');
  const statsEl = $('#stats');
  const statAdded = $('#statAdded span');
  const statRemoved = $('#statRemoved span');
  const statModified = $('#statModified span');
  const outputSection = $('#outputSection');
  const emptyState = $('#emptyState');
  const diffContentLeft = $('#diffContentLeft');
  const diffContentRight = $('#diffContentRight');
  const themeToggle = $('#themeToggle');
  const langLeft = $('#langLeft');
  const langRight = $('#langRight');
  const fileLeft = $('#fileLeft');
  const fileRight = $('#fileRight');
  const clearLeft = $('#clearLeft');
  const clearRight = $('#clearRight');
  const dropLeft = $('#dropLeft');
  const dropRight = $('#dropRight');

  // ===== Language Options =====
  const LANGUAGES = [
    'auto', 'plaintext', 'javascript', 'typescript', 'python', 'java', 'c', 'cpp',
    'csharp', 'go', 'rust', 'ruby', 'php', 'swift', 'kotlin', 'scala',
    'html', 'css', 'scss', 'less', 'xml', 'json', 'yaml', 'toml',
    'markdown', 'sql', 'bash', 'powershell', 'dockerfile', 'makefile',
    'ini', 'diff', 'lua', 'perl', 'r'
  ];

  const LANG_LABELS = {
    auto: '自动检测', plaintext: 'Plain Text', javascript: 'JavaScript',
    typescript: 'TypeScript', python: 'Python', java: 'Java', c: 'C',
    cpp: 'C++', csharp: 'C#', go: 'Go', rust: 'Rust', ruby: 'Ruby',
    php: 'PHP', swift: 'Swift', kotlin: 'Kotlin', scala: 'Scala',
    html: 'HTML', css: 'CSS', scss: 'SCSS', less: 'Less', xml: 'XML',
    json: 'JSON', yaml: 'YAML', toml: 'TOML', markdown: 'Markdown',
    sql: 'SQL', bash: 'Bash', powershell: 'PowerShell', dockerfile: 'Dockerfile',
    makefile: 'Makefile', ini: 'INI', diff: 'Diff', lua: 'Lua', perl: 'Perl', r: 'R'
  };

  const EXT_TO_LANG = {
    js: 'javascript', mjs: 'javascript', cjs: 'javascript',
    ts: 'typescript', tsx: 'typescript',
    py: 'python', java: 'java', c: 'c', cpp: 'cpp', cc: 'cpp', cxx: 'cpp',
    h: 'c', hpp: 'cpp', cs: 'csharp', go: 'go', rs: 'rust', rb: 'ruby',
    php: 'php', swift: 'swift', kt: 'kotlin', scala: 'scala',
    html: 'html', htm: 'html', css: 'css', scss: 'scss', less: 'less',
    xml: 'xml', json: 'json', yaml: 'yaml', yml: 'yaml', toml: 'toml',
    md: 'markdown', sql: 'sql', sh: 'bash', bash: 'bash',
    ps1: 'powershell', dockerfile: 'dockerfile', makefile: 'makefile',
    ini: 'ini', cfg: 'ini', lua: 'lua', pl: 'perl', r: 'r',
    txt: 'plaintext', log: 'plaintext', csv: 'plaintext'
  };

  function populateLanguageSelects() {
    const fragment = document.createDocumentFragment();
    LANGUAGES.forEach((lang) => {
      if (lang === 'auto') return;
      const opt = document.createElement('option');
      opt.value = lang;
      opt.textContent = LANG_LABELS[lang] || lang;
      fragment.appendChild(opt);
    });
    const clone = fragment.cloneNode(true);
    langLeft.appendChild(fragment);
    langRight.appendChild(clone);
  }

  // ===== Theme =====
  function initTheme() {
    const saved = localStorage.getItem('text-diff-theme');
    if (saved) {
      document.documentElement.setAttribute('data-theme', saved);
    } else if (window.matchMedia('(prefers-color-scheme: dark)').matches) {
      document.documentElement.setAttribute('data-theme', 'dark');
    }
    syncHljsTheme();
  }

  function toggleTheme() {
    const current = document.documentElement.getAttribute('data-theme');
    const next = current === 'dark' ? 'light' : 'dark';
    document.documentElement.setAttribute('data-theme', next);
    localStorage.setItem('text-diff-theme', next);
    syncHljsTheme();
  }

  function syncHljsTheme() {
    const isDark = document.documentElement.getAttribute('data-theme') === 'dark';
    $('#hljs-light').disabled = isDark;
    $('#hljs-dark').disabled = !isDark;
  }

  // ===== File Upload & Drag/Drop =====
  function handleFileUpload(file, textarea, langSelect) {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (e) => {
      textarea.value = e.target.result;
      const ext = file.name.split('.').pop().toLowerCase();
      const lang = EXT_TO_LANG[ext];
      if (lang) {
        langSelect.value = lang;
      }
      runCompare();
    };
    reader.onerror = () => {
      alert('文件读取失败，请重试。');
    };
    reader.readAsText(file);
  }

  function setupDragDrop(wrapper, textarea, langSelect) {
    let dragCounter = 0;

    wrapper.addEventListener('dragenter', (e) => {
      e.preventDefault();
      dragCounter++;
      wrapper.classList.add('dragging');
    });

    wrapper.addEventListener('dragleave', (e) => {
      e.preventDefault();
      dragCounter--;
      if (dragCounter <= 0) {
        dragCounter = 0;
        wrapper.classList.remove('dragging');
      }
    });

    wrapper.addEventListener('dragover', (e) => {
      e.preventDefault();
    });

    wrapper.addEventListener('drop', (e) => {
      e.preventDefault();
      dragCounter = 0;
      wrapper.classList.remove('dragging');
      const file = e.dataTransfer.files[0];
      handleFileUpload(file, textarea, langSelect);
    });
  }

  // ===== Diff Engine =====
  function escapeHtml(str) {
    return str
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function computeDiff(oldText, newText) {
    const changes = Diff.diffLines(oldText, newText);

    const leftLines = [];
    const rightLines = [];
    let leftLineNum = 0;
    let rightLineNum = 0;
    let stats = { added: 0, removed: 0, modified: 0 };

    let i = 0;
    while (i < changes.length) {
      const change = changes[i];

      if (!change.added && !change.removed) {
        const lines = splitLines(change.value);
        lines.forEach((line) => {
          leftLineNum++;
          rightLineNum++;
          leftLines.push({ type: 'equal', lineNum: leftLineNum, content: line });
          rightLines.push({ type: 'equal', lineNum: rightLineNum, content: line });
        });
        i++;
        continue;
      }

      if (change.removed && i + 1 < changes.length && changes[i + 1].added) {
        const removedLines = splitLines(change.value);
        const addedLines = splitLines(changes[i + 1].value);
        const maxLen = Math.max(removedLines.length, addedLines.length);

        for (let j = 0; j < maxLen; j++) {
          if (j < removedLines.length && j < addedLines.length) {
            const charDiff = Diff.diffChars(removedLines[j], addedLines[j]);
            leftLineNum++;
            rightLineNum++;
            stats.modified++;
            leftLines.push({
              type: 'modified',
              lineNum: leftLineNum,
              content: removedLines[j],
              charDiff: charDiff,
              side: 'left'
            });
            rightLines.push({
              type: 'modified',
              lineNum: rightLineNum,
              content: addedLines[j],
              charDiff: charDiff,
              side: 'right'
            });
          } else if (j < removedLines.length) {
            leftLineNum++;
            stats.removed++;
            leftLines.push({ type: 'removed', lineNum: leftLineNum, content: removedLines[j] });
            rightLines.push({ type: 'empty', lineNum: null, content: '' });
          } else {
            rightLineNum++;
            stats.added++;
            leftLines.push({ type: 'empty', lineNum: null, content: '' });
            rightLines.push({ type: 'added', lineNum: rightLineNum, content: addedLines[j] });
          }
        }
        i += 2;
        continue;
      }

      if (change.removed) {
        const lines = splitLines(change.value);
        lines.forEach((line) => {
          leftLineNum++;
          stats.removed++;
          leftLines.push({ type: 'removed', lineNum: leftLineNum, content: line });
          rightLines.push({ type: 'empty', lineNum: null, content: '' });
        });
        i++;
        continue;
      }

      if (change.added) {
        const lines = splitLines(change.value);
        lines.forEach((line) => {
          rightLineNum++;
          stats.added++;
          leftLines.push({ type: 'empty', lineNum: null, content: '' });
          rightLines.push({ type: 'added', lineNum: rightLineNum, content: line });
        });
        i++;
        continue;
      }

      i++;
    }

    return { leftLines, rightLines, stats };
  }

  function splitLines(text) {
    if (!text) return [];
    const lines = text.split('\n');
    if (lines.length > 0 && lines[lines.length - 1] === '') {
      lines.pop();
    }
    return lines;
  }

  // ===== Rendering =====
  function renderCharDiff(charDiff, side) {
    let html = '';
    charDiff.forEach((part) => {
      const escaped = escapeHtml(part.value);
      if (part.added && side === 'right') {
        html += '<span class="char-added">' + escaped + '</span>';
      } else if (part.removed && side === 'left') {
        html += '<span class="char-removed">' + escaped + '</span>';
      } else if (!part.added && !part.removed) {
        html += escaped;
      }
    });
    return html;
  }

  function renderDiffLine(lineData) {
    const typeClass = lineData.type === 'empty' ? 'empty-placeholder' : lineData.type;
    const lineNumDisplay = lineData.lineNum != null ? lineData.lineNum : '';

    let contentHtml;
    if (lineData.type === 'modified' && lineData.charDiff) {
      contentHtml = renderCharDiff(lineData.charDiff, lineData.side);
    } else {
      contentHtml = escapeHtml(lineData.content);
    }

    return '<div class="diff-line ' + typeClass + '">' +
      '<div class="diff-line-number">' + lineNumDisplay + '</div>' +
      '<div class="diff-line-content">' + contentHtml + '</div>' +
      '</div>';
  }

  function renderResults(leftLines, rightLines) {
    let leftHtml = '';
    let rightHtml = '';

    leftLines.forEach((line) => { leftHtml += renderDiffLine(line); });
    rightLines.forEach((line) => { rightHtml += renderDiffLine(line); });

    diffContentLeft.innerHTML = leftHtml;
    diffContentRight.innerHTML = rightHtml;

    applySyntaxHighlight(leftLines, rightLines);
  }

  function updateStats(stats) {
    statAdded.textContent = stats.added;
    statRemoved.textContent = stats.removed;
    statModified.textContent = stats.modified;

    statsEl.classList.remove('hidden');
    statsEl.classList.add('fade-in');
  }

  function showOutput() {
    emptyState.classList.add('hidden');
    outputSection.classList.remove('hidden');
    outputSection.classList.add('fade-in');
  }

  // ===== Syntax Highlighting =====
  function applySyntaxHighlight(leftLines, rightLines) {
    const leftLang = langLeft.value;
    const rightLang = langRight.value;

    highlightPanel(diffContentLeft, leftLines, leftLang);
    highlightPanel(diffContentRight, rightLines, rightLang);
  }

  function highlightPanel(container, lines, lang) {
    if (typeof hljs === 'undefined') return;

    const lineEls = container.querySelectorAll('.diff-line');
    lineEls.forEach((el, idx) => {
      const lineData = lines[idx];
      if (!lineData || lineData.type !== 'equal') return;

      const contentEl = el.querySelector('.diff-line-content');
      if (!contentEl) return;

      const code = document.createElement('code');
      code.textContent = lineData.content;

      if (lang && lang !== 'auto' && lang !== 'plaintext') {
        code.className = 'language-' + lang;
      }

      try {
        if (lang === 'auto' || !lang) {
          const result = hljs.highlightAuto(lineData.content);
          contentEl.innerHTML = result.value;
        } else if (lang !== 'plaintext') {
          const result = hljs.highlight(lineData.content, { language: lang });
          contentEl.innerHTML = result.value;
        }
      } catch (e) {
        // fall back to plain text
      }
    });
  }

  // ===== Synchronized Scrolling =====
  function setupSyncScroll() {
    let isSyncing = false;

    diffContentLeft.addEventListener('scroll', () => {
      if (isSyncing) return;
      isSyncing = true;
      diffContentRight.scrollTop = diffContentLeft.scrollTop;
      diffContentRight.scrollLeft = diffContentLeft.scrollLeft;
      requestAnimationFrame(() => { isSyncing = false; });
    });

    diffContentRight.addEventListener('scroll', () => {
      if (isSyncing) return;
      isSyncing = true;
      diffContentLeft.scrollTop = diffContentRight.scrollTop;
      diffContentLeft.scrollLeft = diffContentRight.scrollLeft;
      requestAnimationFrame(() => { isSyncing = false; });
    });
  }

  // ===== Debounce =====
  function debounce(fn, delay) {
    let timer;
    return function (...args) {
      clearTimeout(timer);
      timer = setTimeout(() => fn.apply(this, args), delay);
    };
  }

  // ===== Compare Action =====
  function runCompare() {
    const oldText = textLeft.value;
    const newText = textRight.value;

    if (!oldText && !newText) {
      outputSection.classList.add('hidden');
      statsEl.classList.add('hidden');
      emptyState.classList.remove('hidden');
      return;
    }

    const { leftLines, rightLines, stats } = computeDiff(oldText, newText);
    renderResults(leftLines, rightLines);
    updateStats(stats);
    showOutput();
  }

  const debouncedCompare = debounce(runCompare, 300);

  // ===== Event Bindings =====
  function init() {
    populateLanguageSelects();
    initTheme();
    setupSyncScroll();

    themeToggle.addEventListener('click', toggleTheme);

    textLeft.addEventListener('input', debouncedCompare);
    textRight.addEventListener('input', debouncedCompare);

    clearLeft.addEventListener('click', () => { textLeft.value = ''; runCompare(); });
    clearRight.addEventListener('click', () => { textRight.value = ''; runCompare(); });

    fileLeft.addEventListener('change', (e) => {
      handleFileUpload(e.target.files[0], textLeft, langLeft);
      e.target.value = '';
    });
    fileRight.addEventListener('change', (e) => {
      handleFileUpload(e.target.files[0], textRight, langRight);
      e.target.value = '';
    });

    setupDragDrop(dropLeft, textLeft, langLeft);
    setupDragDrop(dropRight, textRight, langRight);
  }

  init();
})();
