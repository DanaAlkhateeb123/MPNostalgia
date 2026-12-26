/* The test card form. It is checked here in the browser only: nothing typed in it is sent, saved or logged.
 * It accepts only well-known test numbers, so nobody can pay with a real card by mistake. */
(function () {
    'use strict';
    var form = document.getElementById('card-form');
    if (!form) return;
    var APPROVED = ['4242424242424242', '4111111111111111', '5555555555554444'], DECLINED = '4000000000000002';
    var fields = { name: document.getElementById('card-name'), number: document.getElementById('card-number'), expiry: document.getElementById('card-expiry'), cvv: document.getElementById('card-cvv') };
    var touched = {};

    // Arabic keyboards can type ٠-٩.
    function digits(text) {
        return String(text).replace(/[٠-٩۰-۹]/g, function (d) { return String(d.charCodeAt(0) & 15); }).replace(/\D/g, '');
    }
    function passesCheckDigit(number) {
        var sum = 0;
        for (var i = 0; i < number.length; i++) {
            var digit = Number(number[number.length - 1 - i]);
            if (i % 2) { digit *= 2; if (digit > 9) digit -= 9; }
            sum += digit;
        }
        return sum % 10 === 0;
    }
    var checks = {
        name: function () {
            var name = fields.name.value.trim();
            if (!name) return 'Enter the name on the card.';
            return /^[\p{L}\p{M}][\p{L}\p{M}.'’ -]+$/u.test(name) ? '' : 'Use letters only for the name.';
        },
        number: function () {
            var number = digits(fields.number.value);
            if (!number) return 'Enter the card number.';
            if (number.length !== 16) return 'The card number must have 16 digits.';
            if (!passesCheckDigit(number)) return 'This card number is not correct. Check the digits.';
            if (number === DECLINED) return 'This test card is declined. Try another one.';
            return APPROVED.indexOf(number) >= 0 ? '' : 'Real cards are not accepted here. Use one of the test cards below.';
        },
        expiry: function () {
            var value = digits(fields.expiry.value);
            if (!value) return 'Enter the expiry date.';
            var month = Number(value.slice(0, 2)), year = 2000 + Number(value.slice(2));
            if (value.length !== 4 || month < 1 || month > 12) return 'Write the date as MM/YY, such as 08/29.';
            var now = new Date();
            if (new Date(year, month, 1) <= now) return 'This card has expired.';
            return year > now.getFullYear() + 20 ? 'Check the expiry year.' : '';
        },
        cvv: function () {
            var value = digits(fields.cvv.value);
            if (!value) return 'Enter the CVV.';
            return value.length === 3 ? '' : 'The CVV has 3 digits.';
        }
    };
    function check(key) {
        var message = checks[key]();
        fields[key].setAttribute('aria-invalid', message ? 'true' : 'false');
        document.getElementById('card-' + key + '-error').textContent = message;
        return !message;
    }
    // Rewrites the value with its spaces or slash and leaves the cursor after the same digit.
    function format(input, limit, shape) {
        var atEnd = input.selectionStart === input.value.length, before = digits(input.value.slice(0, input.selectionStart)).length;
        var text = shape(digits(input.value).slice(0, limit));
        if (input.value === text) return;
        input.value = text;
        var at = 0;
        for (var seen = 0; at < text.length && seen < before; at++) if (/\d/.test(text[at])) seen++;
        if (atEnd) at = text.length;
        input.setSelectionRange(at, at);
    }
    var shapes = {
        number: function () { format(fields.number, 16, function (d) { return d.replace(/(\d{4})(?=\d)/g, '$1 '); }); },
        expiry: function () {
            // 8/29 means 08/29.
            if (/^\s*[1-9٢-٩]\s*\/$/.test(fields.expiry.value)) fields.expiry.value = '0' + fields.expiry.value.trim();
            format(fields.expiry, 4, function (d) { if (/^[2-9]$/.test(d)) d = '0' + d; return d.length > 2 ? d.slice(0, 2) + '/' + d.slice(2) : d; });
        },
        cvv: function () { format(fields.cvv, 3, function (d) { return d; }); }
    };
    Object.keys(fields).forEach(function (key) {
        fields[key].addEventListener('input', function () { if (shapes[key]) shapes[key](); if (touched[key]) check(key); });
        fields[key].addEventListener('blur', function () { if (fields[key].value) { touched[key] = true; check(key); } });
    });
    form.addEventListener('submit', function (event) { event.preventDefault(); document.getElementById('checkout-continue').click(); });

    window.NostalgiaTestCard = {
        /** Shows every problem at once and goes to the first one. */
        validate: function () {
            var wrong = Object.keys(fields).filter(function (key) { touched[key] = true; return !check(key); });
            if (wrong.length) fields[wrong[0]].focus();
            return !wrong.length;
        },
        clear: function () {
            Object.keys(fields).forEach(function (key) { fields[key].value = ''; fields[key].removeAttribute('aria-invalid'); touched[key] = false; document.getElementById('card-' + key + '-error').textContent = ''; });
        }
    };
    // A browser may bring the old values back with the page.
    window.addEventListener('pagehide', window.NostalgiaTestCard.clear);
})();
