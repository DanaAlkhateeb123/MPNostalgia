/* Reports page: the administrator picks the subject, the dates, the status, the category and the columns, sees the first rows, then downloads the file. */
(function () {
    'use strict';
    var options, host, timer, asked = 0;
    // The choices survive when the charts above are drawn again.
    var chosen = { type: 'sales', range: '30d', from: '', to: '', status: 'all', category: 'all', columns: {} };

    function arabic() { return document.documentElement.lang === 'ar'; }
    function t(english, translated) { return arabic() ? translated : english; }
    function name(item) { return arabic() ? item.arabic : item.name; }
    function esc(text) { var box = document.createElement('i'); box.textContent = text == null ? '' : text; return box.innerHTML.replace(/"/g, '&quot;'); }
    function subject() { return options.types.find(function (type) { return type.key === chosen.type; }); }
    function columns() {
        if (!chosen.columns[chosen.type]) chosen.columns[chosen.type] = subject().columns.filter(function (c) { return c.chosen; }).map(function (c) { return c.key; });
        return chosen.columns[chosen.type];
    }
    function query() {
        var q = new URLSearchParams({ type: chosen.type, range: chosen.range, status: chosen.status, category: chosen.category, columns: columns().join(','), language: arabic() ? 'ar' : 'en' });
        if (chosen.range === 'custom') { if (chosen.from) q.set('from', chosen.from); if (chosen.to) q.set('to', chosen.to); }
        return q;
    }
    function select(key, label, items) {
        return '<label class="maker-field"><span>' + label + '</span><select class="select" data-maker="' + key + '">' + items.map(function (item) { return '<option value="' + esc(item.key) + '"' + (chosen[key] === item.key ? ' selected' : '') + '>' + esc(name(item)) + '</option>'; }).join('') + '</select></label>';
    }
    function day(key, label) { return '<label class="maker-field"><span>' + label + '</span><input type="date" class="select" data-maker="' + key + '" value="' + esc(chosen[key]) + '"></label>'; }

    function draw() {
        var type = subject(), all = [{ key: 'all', name: 'All', arabic: 'الكل' }];
        host.innerHTML = '<div class="panel-head"><div><h3>' + t('Download a report', 'تنزيل تقرير') + '</h3><p>' + t('Choose what you want in it, check the first rows, then download it.', 'اختر ما تريد فيه، وراجع أول الصفوف، ثم نزّله.') + '</p></div></div>' +
            '<div class="maker-types" role="group" aria-label="' + t('Report', 'التقرير') + '">' + options.types.map(function (item) { return '<button type="button" data-maker-type="' + item.key + '" aria-pressed="' + (item.key === chosen.type) + '">' + esc(name(item)) + '</button>'; }).join('') + '</div>' +
            '<div class="maker-fields">' + select('range', t('Period', 'الفترة'), [{ key: '7d', name: 'Last 7 days', arabic: 'آخر 7 أيام' }, { key: '30d', name: 'Last 30 days', arabic: 'آخر 30 يومًا' }, { key: '90d', name: 'Last 90 days', arabic: 'آخر 90 يومًا' }, { key: '12m', name: 'Last 12 months', arabic: 'آخر 12 شهرًا' }, { key: 'all', name: 'All dates', arabic: 'كل التواريخ' }, { key: 'custom', name: 'Choose the days', arabic: 'اختيار الأيام' }]) +
            (chosen.range === 'custom' ? day('from', t('From', 'من')) + day('to', t('To', 'إلى')) : '') +
            (type.statuses.length ? select('status', t('Status', 'الحالة'), all.concat(type.statuses)) : '') + (type.hasCategory ? select('category', t('Category', 'الفئة'), all.concat(options.categories)) : '') + '</div>' +
            '<fieldset class="maker-columns"><legend>' + t('Columns', 'الأعمدة') + '</legend>' + type.columns.map(function (c) { return '<label><input type="checkbox" data-maker-column="' + c.key + '"' + (columns().indexOf(c.key) >= 0 ? ' checked' : '') + '><span>' + esc(name(c)) + '</span></label>'; }).join('') + '</fieldset>' +
            '<div class="maker-preview" data-maker-preview aria-live="polite"></div>' +
            '<div class="maker-actions"><button class="admin-action admin-action--primary" type="button" data-maker-file="xlsx" disabled>' + t('Download Excel', 'تنزيل Excel') + '</button><button class="admin-action" type="button" data-maker-file="pdf" disabled>' + t('Download PDF', 'تنزيل PDF') + '</button></div>';
        preview();
    }
    function ready(yes) { host.querySelectorAll('[data-maker-file]').forEach(function (button) { button.disabled = !yes; }); }
    function preview() {
        clearTimeout(timer); ready(false);
        timer = setTimeout(async function () {
            var box = host.querySelector('[data-maker-preview]'), turn = ++asked;
            if (!columns().length) { box.innerHTML = '<p class="maker-note">' + t('Choose at least one column.', 'اختر عمودًا واحدًا على الأقل.') + '</p>'; return; }
            if (chosen.range === 'custom' && !(chosen.from && chosen.to)) { box.innerHTML = '<p class="maker-note">' + t('Choose the first and the last day.', 'اختر أول يوم وآخر يوم.') + '</p>'; return; }
            if (chosen.range === 'custom' && chosen.from > chosen.to) { box.innerHTML = '<p class="maker-note">' + t('The first day must be before the last day.', 'يجب أن يكون أول يوم قبل آخر يوم.') + '</p>'; return; }
            try {
                var found = await window.NostalgiaAPI.request('/admin/reports/preview?' + query());
                if (turn !== asked) return;
                box.innerHTML = '<ul class="maker-totals">' + found.totals.map(function (total) { return '<li><span>' + esc(total.label) + '</span><strong>' + esc(total.value) + '</strong></li>'; }).join('') + '</ul>' +
                    (found.rows.length ? '<div class="maker-table"><table><thead><tr>' + found.columns.map(function (c) { return '<th scope="col">' + esc(c) + '</th>'; }).join('') + '</tr></thead><tbody>' + found.rows.map(function (row) { return '<tr>' + row.map(function (cell) { return '<td><bdi>' + esc(cell) + '</bdi></td>'; }).join('') + '</tr>'; }).join('') + '</tbody></table></div>' : '') +
                    '<p class="maker-note">' + (!found.found ? t('Nothing was found for these choices.', 'لا توجد نتائج لهذه الاختيارات.')
                        : found.found > found.limit ? t('The file holds the first ' + found.limit + ' of ' + found.found + ' rows. Choose a shorter period to see the rest.', 'يحتوي الملف أول ' + found.limit + ' من ' + found.found + ' صف. اختر فترة أقصر لرؤية الباقي.')
                        : found.found > found.rows.length ? t('The first ' + found.rows.length + ' of ' + found.found + ' rows. The file holds all of them.', 'أول ' + found.rows.length + ' من ' + found.found + ' صف. الملف يحتويها كلها.') : '') + '</p>';
                ready(found.found > 0);
            } catch (error) { if (turn === asked) box.innerHTML = '<p class="maker-note">' + t('The report could not be prepared. Try again.', 'تعذّر تجهيز التقرير. حاول مرة أخرى.') + '</p>'; }
        }, 200);
    }
    async function download(button) {
        var label = button.textContent, format = button.dataset.makerFile, q = query(); q.set('format', format);
        ready(false); button.textContent = t('Preparing…', 'جارٍ التجهيز…');
        try {
            var answer = await fetch('/api/admin/reports/download?' + q, { credentials: 'same-origin' });
            if (!answer.ok) throw new Error();
            var link = document.createElement('a'), url = URL.createObjectURL(await answer.blob());
            link.href = url; link.download = (/filename="?([^";]+)/.exec(answer.headers.get('Content-Disposition') || '') || [])[1] || 'nostalgia-report.' + format;
            document.body.appendChild(link); link.click(); link.remove(); setTimeout(function () { URL.revokeObjectURL(url); }, 2000);
        } catch (_) { window.NostalgiaDialogs.alert(t('The file could not be downloaded. Try again.', 'تعذّر تنزيل الملف. حاول مرة أخرى.'), { title: t('Report', 'التقرير'), tone: 'error' }); }
        button.textContent = label; ready(true);
    }

    /** Draws the choices inside the given panel. */
    window.NostalgiaReportMaker = async function (panel) {
        host = panel; host.setAttribute('data-no-translate', '');
        host.onclick = function (event) {
            var type = event.target.closest('[data-maker-type]'), file = event.target.closest('[data-maker-file]');
            if (type) { chosen.type = type.dataset.makerType; chosen.status = 'all'; draw(); host.querySelector('[data-maker-type="' + chosen.type + '"]').focus(); }
            else if (file) download(file);
        };
        host.onchange = function (event) {
            var field = event.target.dataset.maker, column = event.target.dataset.makerColumn;
            if (field) { chosen[field] = event.target.value; if (field === 'range') { draw(); host.querySelector('[data-maker="range"]').focus(); } else preview(); }
            else if (column) { var picked = columns().filter(function (key) { return key !== column; }); if (event.target.checked) picked.push(column); chosen.columns[chosen.type] = picked; preview(); }
        };
        try { options = options || await window.NostalgiaAPI.request('/admin/reports/options'); draw(); }
        catch (_) { host.innerHTML = '<div class="panel-head"><div><h3>' + t('Download a report', 'تنزيل تقرير') + '</h3><p>' + t('The report choices could not be loaded. Refresh the page.', 'تعذّر تحميل خيارات التقرير. حدّث الصفحة.') + '</p></div></div>'; }
    };
    window.addEventListener('nostalgia-language-changed', function () { if (options && host && host.isConnected) draw(); });
})();
