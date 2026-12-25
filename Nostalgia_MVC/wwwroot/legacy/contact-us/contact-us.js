(function () {
    'use strict';
    var form = document.getElementById('contact-form');
    if (!form) return;

    var nameField = form.elements.name;
    var emailField = form.elements.email;
    var topicField = form.elements.topic;
    var messageField = form.elements.message;
    var success = document.getElementById('contact-success');
    var toast = document.getElementById('contact-toast');
    var toastTimer;

    function readUser() {
        return window.NostalgiaAuth && window.NostalgiaAuth.getUser();
    }
    function showToast(message) {
        toast.textContent = message;
        toast.hidden = false;
        window.clearTimeout(toastTimer);
        toastTimer = window.setTimeout(function () { toast.hidden = true; }, 3200);
    }
    function setError(fieldName, message) {
        var field = form.elements[fieldName];
        var error = form.querySelector('[data-error-for="' + fieldName + '"]');
        if (field) field.setAttribute('aria-invalid', message ? 'true' : 'false');
        if (error) error.textContent = message || '';
    }
    function validate() {
        var valid = true;
        var name = nameField.value.trim();
        var email = emailField.value.trim();
        var message = messageField.value.trim();
        setError('name', ''); setError('email', ''); setError('topic', ''); setError('message', '');
        if (name.length < 2) { setError('name', 'Please enter your name.'); valid = false; }
        if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) { setError('email', 'Please enter a valid email address.'); valid = false; }
        if (!topicField.value) { setError('topic', 'Please choose a topic.'); valid = false; }
        if (message.length < 10) { setError('message', 'Please add a little more detail (at least 10 characters).'); valid = false; }
        return valid;
    }

    var session = window.NostalgiaAuth;
    if (session) session.ready.then(function (user) {
        if (!user) return;
        var fullName = user.name || [user.firstName, user.lastName].filter(Boolean).join(' ');
        if (!fullName && user.email) fullName = user.email.split('@')[0];
        if (fullName) nameField.value = fullName;
        if (user.email) emailField.value = user.email;
    });

    messageField.addEventListener('input', function () {
        document.getElementById('contact-char-count').textContent = String(messageField.value.length);
        if (messageField.getAttribute('aria-invalid') === 'true' && messageField.value.trim().length >= 10) setError('message', '');
    });
    [nameField, emailField, topicField].forEach(function (field) {
        field.addEventListener('change', function () { if (field.value.trim()) setError(field.name, ''); });
    });

    // The topics beside the form choose its subject, and always show which one is chosen.
    var topicButtons = Array.from(document.querySelectorAll('.contact-help-topics [data-topic]'));
    function markTopic() {
        topicButtons.forEach(function (button) { button.setAttribute('aria-pressed', String(button.dataset.topic === topicField.value)); });
    }
    topicButtons.forEach(function (button) {
        button.addEventListener('click', function () {
            if (form.hidden) document.getElementById('contact-another').click();
            topicField.value = button.dataset.topic;
            setError('topic', '');
            markTopic();
            var next = [nameField, emailField, messageField].find(function (field) { return !field.value.trim(); }) || messageField;
            next.focus({ preventScroll: true });
            next.scrollIntoView({ behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'center' });
        });
    });
    topicField.addEventListener('change', markTopic);

    form.addEventListener('submit', async function (event) {
        event.preventDefault();
        if (!validate()) {
            var invalid = form.querySelector('[aria-invalid="true"]');
            if (invalid) invalid.focus();
            return;
        }
        var record = {
            name: nameField.value.trim(),
            email: emailField.value.trim(),
            topic: topicField.value,
            message: messageField.value.trim()
        };
        var submit = form.querySelector('[type="submit"]');
        submit.disabled = true;
        try {
            await window.NostalgiaAPI.contact.submit(record);
        } catch (error) {
            showToast(error.message || 'Your message could not be sent. Please try again.');
            submit.disabled = false;
            return;
        }
        document.getElementById('contact-confirm-email').textContent = record.email;
        form.hidden = true;
        success.hidden = false;
        success.focus();
        success.scrollIntoView({ behavior: 'smooth', block: 'center' });
        submit.disabled = false;
    });

    document.getElementById('contact-another').addEventListener('click', function () {
        form.reset();
        markTopic();
        document.getElementById('contact-char-count').textContent = '0';
        form.hidden = false;
        success.hidden = true;
        nameField.focus();
    });
})();
