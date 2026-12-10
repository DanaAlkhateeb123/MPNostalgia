(function () {
    if (window.NostalgiaDialogs) return;
    function open(kind, message, options) {
        options = options || {};
        return new Promise(function (resolve) {
            var dialog = document.createElement('dialog');
            dialog.className = 'nostalgia-message-dialog nostalgia-message-dialog--' + (options.tone || 'info');
            var frame = document.createElement('div'); frame.className = 'nmd-frame';
            var top = document.createElement('div'); top.className = 'nmd-top';
            var eyebrow = document.createElement('p'); eyebrow.className = 'nmd-eyebrow'; eyebrow.textContent = options.eyebrow || 'NOSTALGIA';
            var close = document.createElement('button'); close.className = 'nmd-close'; close.type = 'button'; close.setAttribute('aria-label', 'Close'); close.textContent = '×'; top.append(eyebrow, close);
            var heading = document.createElement('h2'); heading.className = 'nmd-title'; heading.textContent = options.title || 'A little update';
            var copy = document.createElement('p'); copy.className = 'nmd-copy'; copy.textContent = message || '';
            frame.append(top, heading, copy);
            var input = null;
            if (kind === 'prompt') { input = document.createElement('textarea'); input.className = 'nmd-input'; input.placeholder = options.placeholder || ''; input.setAttribute('aria-label', options.inputLabel || 'Your response'); input.required = Boolean(options.requiredMessage); frame.append(input); }
            var error = document.createElement('p'); error.className = 'nmd-field-error'; error.hidden = true; error.textContent = options.requiredMessage || 'Please add a response.'; if (input) frame.append(error);
            var actions = document.createElement('div'); actions.className = 'nmd-actions';
            function button(label, primary) { var el = document.createElement('button'); el.type = 'button'; el.className = 'nmd-button ' + (primary ? 'nmd-button--primary' : 'nmd-button--quiet'); el.textContent = label; actions.append(el); return el; }
            var cancel = kind === 'alert' ? null : button(options.cancelText || 'Cancel', false);
            var confirm = button(options.confirmText || (kind === 'alert' ? 'Continue' : 'Confirm'), true);
            frame.append(actions); dialog.append(frame); document.body.append(dialog);
            var settled = false;
            function finish(value) { if (settled) return; settled = true; resolve(value); if (dialog.open) dialog.close(); dialog.remove(); }
            close.addEventListener('click', function () { finish(kind === 'alert' ? true : null); });
            if (cancel) cancel.addEventListener('click', function () { finish(kind === 'confirm' ? false : null); });
            confirm.addEventListener('click', function () { if (input && options.requiredMessage && !input.value.trim()) { error.hidden = false; input.classList.add('nmd-input--invalid'); input.focus(); return; } finish(input ? input.value : true); });
            dialog.addEventListener('cancel', function (event) { event.preventDefault(); finish(kind === 'alert' ? true : null); });
            dialog.addEventListener('click', function (event) { if (event.target === dialog) finish(kind === 'alert' ? true : null); });
            dialog.showModal(); if (input) input.focus();
        });
    }
    window.NostalgiaDialogs = { alert: function (message, options) { return open('alert', message, options); }, confirm: function (message, options) { return open('confirm', message, options); }, prompt: function (message, options) { return open('prompt', message, options); } };
})();
