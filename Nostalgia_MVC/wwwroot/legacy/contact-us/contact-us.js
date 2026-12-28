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
    var desk = document.querySelector('.contact-desk'), paper = document.querySelector('.contact-paper');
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
        await post();
        form.hidden = true;
        success.hidden = false;
        paper.classList.remove('is-posting');
        success.focus({ preventScroll: true });
        success.scrollIntoView({ behavior: 'smooth', block: 'center' });
        submit.disabled = false;
    });

    // The message has been sent: its paper is folded in three, goes into an envelope, is sealed and leaves.
    // A click or Escape skips it.
    function post() {
        if (window.matchMedia('(prefers-reduced-motion: reduce)').matches || !paper.animate) return Promise.resolve();
        var box = paper.getBoundingClientRect(), width = box.width, third = box.height / 3;
        var wide = Math.min(480, width * .96), high = wide * .62;
        // The envelope waits in the middle of what is on the screen, or as near to it as the paper reaches.
        var middle = Math.max(high * .9, Math.min(box.height - high * .5, window.innerHeight / 2 + high * .2 - box.top));
        var stage = make('div', 'post'), sheet = make('div', 'post-sheet');
        stage.setAttribute('aria-hidden', 'true');
        stage.style.cssText = 'width:' + wide + 'px;height:' + high + 'px;left:' + (width - wide) / 2 + 'px;top:' + (middle - high / 2) + 'px';
        sheet.style.cssText = 'width:' + width + 'px;height:' + third + 'px;left:' + (wide - width) / 2 + 'px;top:' + (third - middle + high / 2) + 'px';

        var parts = [0, 1, 2].map(function (index) {
            var part = make('div', 'post-third' + (index === 1 ? ' is-middle' : '')), front = make('div'), copy = paper.cloneNode(true);
            copy.querySelectorAll('[id]').forEach(function (node) { node.removeAttribute('id'); });
            copy.querySelectorAll('.contact-success').forEach(function (node) { node.remove(); });
            Array.from(paper.querySelectorAll('.contact-input')).forEach(function (field, place) { copy.querySelectorAll('.contact-input')[place].value = field.value; });
            copy.inert = true;
            copy.style.cssText = 'animation:none;height:' + box.height + 'px;top:' + -third * index + 'px';
            front.append(copy);
            part.append(front);
            if (index !== 1) part.append(make('div', 'post-plain'));
            part.style.height = third + 'px';
            part.style.top = third * (index - 1) + 'px';
            part.style.transformOrigin = index ? '50% 0' : '50% 100%';
            return part;
        });
        sheet.append(parts[1], parts[2], parts[0]);
        var back = make('div', 'post-back'), front = make('div', 'post-front'), flap = make('div', 'post-flap');
        front.append(make('i'), make('i'), make('i'));
        flap.append(make('i'));
        var wax = picture('post-wax', 'wax'), seal = picture('post-seal', 'seal'), brass = picture('post-brass', 'brass');
        stage.append(back, sheet, front, flap, wax, seal, brass);
        desk.append(stage);
        paper.classList.add('is-posting');

        var running = [];
        function play(node, frames, delay, duration, easing) {
            var animation = node.animate(frames, { delay: delay, duration: duration, easing: easing || 'cubic-bezier(.4, 0, .2, 1)', fill: 'both' });
            running.push(animation);
            return animation;
        }
        var size = Math.min(wide * .92 / width, high * .74 / third);
        // From where the middle of the paper lies to the middle of the envelope
        var down = middle - third * 1.5;
        play(parts[2], [{ transform: 'rotateX(0deg)' }, { transform: 'rotateX(179.4deg)' }], 80, 620);
        play(parts[0], [{ transform: 'rotateX(0deg)' }, { transform: 'rotateX(-178.8deg)' }], 480, 620);
        play(sheet, [
            { transform: 'none', offset: 0 },
            { transform: 'translateY(' + (down - high * .62) + 'px) scale(' + size + ')', offset: .52, easing: 'cubic-bezier(.5, 0, .4, 1)' },
            { transform: 'translateY(' + (down + high * .07) + 'px) scale(' + size + ')', offset: 1 }
        ], 960, 1080);
        [back, front].forEach(function (node) { play(node, [{ opacity: 0, transform: 'translateY(90px)' }, { opacity: 1, offset: .5 }, { opacity: 1, transform: 'none' }], 900, 520); });
        play(flap, [{ opacity: 0, transform: 'translateY(90px) perspective(1100px) rotateX(180deg)' }, { opacity: 1, offset: .5 }, { opacity: 1, transform: 'translateY(0) perspective(1100px) rotateX(180deg)' }], 900, 520);
        var close = flap.animate([{ transform: 'translateY(0) perspective(1100px) rotateX(180deg)', zIndex: 1 }, { zIndex: 1, offset: .3 }, { zIndex: 4, offset: .31 }, { transform: 'translateY(0) perspective(1100px) rotateX(0deg)', zIndex: 4 }], { delay: 2040, duration: 460, easing: 'cubic-bezier(.45, 0, .3, 1)', fill: 'forwards' });
        running.push(close);
        play(sheet, [{ opacity: 1 }, { opacity: 0 }], 2500, 1);
        play(wax, [{ opacity: 0, transform: 'scale(.35)' }, { opacity: 1, offset: .3 }, { opacity: 1, transform: 'scale(1)' }], 2480, 280);
        play(brass, [
            { opacity: 0, transform: 'translate(24px, -120%) rotate(9deg)' },
            { opacity: 1, offset: .2 },
            { opacity: 1, transform: 'none', offset: .42, easing: 'ease-out' },
            { opacity: 1, transform: 'none', offset: .62, easing: 'ease-in' },
            { opacity: 0, transform: 'translate(24px, -120%) rotate(9deg)' }
        ], 2620, 860);
        play(seal, [{ opacity: 0 }, { opacity: 1 }], 3040, 60);
        play(stage, [
            { transform: 'none', opacity: 1 },
            { transform: 'translate(-14px, 10px) rotate(-2deg)', opacity: 1, offset: .22, easing: 'cubic-bezier(.5, 0, .8, .5)' },
            { opacity: 1, offset: .8 },
            { transform: 'translate(' + (document.documentElement.dir === 'rtl' ? -1 : 1) * window.innerWidth * .42 + 'px, ' + -window.innerHeight * .62 + 'px) rotate(16deg) scale(.42)', opacity: 0 }
        ], 3620, 760, 'linear');
        running.forEach(function (animation) { animation.playbackRate = 1.15; });

        return new Promise(function (resolve) {
            function finish() {
                document.removeEventListener('keydown', escape);
                stage.remove();
                resolve();
            }
            function escape(event) { if (event.key === 'Escape') finish(); }
            stage.addEventListener('click', finish);
            document.addEventListener('keydown', escape);
            running[running.length - 1].finished.then(finish, finish);
        });
    }
    function make(tag, name) { var node = document.createElement(tag); if (name) node.className = name; return node; }
    function picture(name, file) { var image = make('img', name); image.alt = ''; image.src = '/legacy/invoice/' + file + '.webp'; return image; }
    // Ready before they are needed
    ['wax', 'seal', 'brass'].forEach(function (file) { picture('', file); });

    document.getElementById('contact-another').addEventListener('click', function () {
        form.reset();
        markTopic();
        document.getElementById('contact-char-count').textContent = '0';
        form.hidden = false;
        success.hidden = true;
        nameField.focus();
    });
})();
