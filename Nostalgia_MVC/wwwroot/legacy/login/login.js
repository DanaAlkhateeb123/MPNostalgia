document.addEventListener('DOMContentLoaded', function () {
    'use strict';
    var switches = Array.from(document.querySelectorAll('[data-auth-switch]'));
    var submit = document.getElementById('submit-button');
    var form = document.getElementById('auth-form');
    var heading = document.getElementById('auth-heading');
    var subtitle = document.getElementById('auth-subtitle');
    var firstNameField = document.getElementById('first-name-field');
    var firstName = document.getElementById('first-name');
    var lastNameField = document.getElementById('last-name-field');
    var lastName = document.getElementById('last-name');
    var confirmPasswordField = document.getElementById('confirm-password-field');
    var confirmPassword = document.getElementById('confirm-password');
    var confirmError = document.getElementById('confirm-password-error');
    var forgotLinks = document.getElementById('forgot-links');
    var password = document.getElementById('password');
    var feedback = document.getElementById('auth-feedback');
    var otpForm = document.getElementById('otp-form');
    var otpCode = document.getElementById('otp-code');
    var otpEmail = '';
    var mode = 'login';

    function showFeedback(message, good) {
        feedback.textContent = message || '';
        feedback.classList.toggle('is-info', good === true);
        feedback.hidden = !message;
    }

    function showOtp(email, message) {
        otpEmail = email;
        form.hidden = true;
        otpForm.hidden = false;
        document.getElementById('resend-confirmation').hidden = true;
        heading.textContent = 'Check your email';
        subtitle.textContent = 'Enter the 6-digit code sent to ' + email + '.';
        otpCode.value = '';
        showFeedback(message || 'The code is valid for 10 minutes.', true);
        otpCode.focus();
    }

    function closeOtp() {
        otpForm.hidden = true;
        form.hidden = false;
        otpEmail = '';
        setMode('login');
    }

    document.getElementById('otp-back').addEventListener('click', closeOtp);
    otpForm.addEventListener('submit', async function (event) {
        event.preventDefault();
        if (!otpForm.reportValidity()) return;
        var button = otpForm.querySelector('[type="submit"]');
        button.disabled = true;
        try {
            var result = await window.NostalgiaAPI.auth.verifyEmail(otpEmail, otpCode.value);
            closeOtp();
            showFeedback(result.message, true);
        } catch (error) { showFeedback(errorMessage(error)); }
        finally { button.disabled = false; }
    });
    document.getElementById('otp-resend').addEventListener('click', async function () {
        this.disabled = true;
        try {
            var result = await window.NostalgiaAPI.auth.resendConfirmation(otpEmail);
            showFeedback(result.message + ' Please allow 2 minutes between requests.', true);
        } catch (error) { showFeedback(errorMessage(error)); }
        finally { this.disabled = false; }
    });

    var resetForm = document.getElementById('reset-form');
    var resetEmail = document.getElementById('reset-email');
    var resetFields = document.getElementById('reset-code-fields');
    var resetCode = document.getElementById('reset-code');
    var resetPassword = document.getElementById('reset-password');
    var resetConfirm = document.getElementById('reset-confirm');
    var resetSubmit = document.getElementById('reset-submit');
    var resetResend = document.getElementById('reset-resend');
    var resetCodeSent = false;

    function setResetStep(codeSent) {
        resetCodeSent = codeSent;
        resetFields.hidden = !codeSent;
        resetResend.hidden = !codeSent;
        resetEmail.readOnly = codeSent;
        [resetCode, resetPassword, resetConfirm].forEach(function (input) { input.disabled = !codeSent; input.value = ''; });
        resetSubmit.textContent = codeSent ? 'Change password' : 'Send reset code';
        subtitle.textContent = codeSent ? 'Enter the code from your email and choose a new password.' : 'Enter your email and we will send you a 6-digit code.';
    }

    function closeReset() {
        resetForm.hidden = true;
        form.hidden = false;
        document.body.classList.remove('is-resetting');
        setMode('login');
    }

    document.getElementById('forgot-password').addEventListener('click', function () {
        showFeedback('');
        form.hidden = true;
        resetForm.hidden = false;
        document.body.classList.add('is-resetting');
        document.getElementById('resend-confirmation').hidden = true;
        heading.textContent = 'Reset your password';
        resetEmail.value = document.getElementById('email').value.trim();
        setResetStep(false);
        resetEmail.focus();
    });
    document.getElementById('reset-back').addEventListener('click', closeReset);
    resetForm.addEventListener('submit', async function (event) {
        event.preventDefault();
        if (!resetForm.reportValidity()) return;
        if (resetCodeSent && resetPassword.value !== resetConfirm.value) { showFeedback('Passwords do not match.'); resetConfirm.focus(); return; }
        resetSubmit.disabled = true;
        try {
            var result;
            if (!resetCodeSent) {
                result = await window.NostalgiaAPI.auth.forgotPassword(resetEmail.value.trim());
                setResetStep(true);
                resetCode.focus();
            } else {
                result = await window.NostalgiaAPI.auth.resetPassword({ email: resetEmail.value.trim(), code: resetCode.value, newPassword: resetPassword.value });
                document.getElementById('email').value = resetEmail.value.trim();
                password.value = '';
                closeReset();
            }
            showFeedback(result.message, true);
        } catch (error) { showFeedback(errorMessage(error)); }
        finally { resetSubmit.disabled = false; }
    });
    resetResend.addEventListener('click', async function () {
        resetResend.disabled = true;
        try {
            await window.NostalgiaAPI.auth.forgotPassword(resetEmail.value.trim());
            showFeedback('If this address has an account, a reset code will be sent shortly. Please allow 2 minutes between requests.', true);
        } catch (error) { showFeedback(errorMessage(error)); }
        finally { resetResend.disabled = false; }
    });

    function validateConfirmation() {
        var mismatch = mode === 'register' && confirmPassword.value !== '' && confirmPassword.value !== password.value;
        confirmPassword.setCustomValidity(mismatch ? 'Passwords do not match.' : '');
        confirmPassword.setAttribute('aria-invalid', String(mismatch));
        confirmError.hidden = !mismatch;
    }

    function setMode(nextMode) {
        mode = nextMode === 'register' ? 'register' : 'login';
        showFeedback('');
        var registering = mode === 'register';
        document.getElementById('resend-confirmation').hidden = true;
        switches.forEach(function (button) {
            button.dataset.mode = registering ? 'login' : 'register';
            button.textContent = registering ? 'Sign in' : (button.classList.contains('auth-text-switch') ? 'Create now' : 'Register');
        });
        var prompt = registering ? 'Already have an account?' : 'Don\u2019t have an account?';
        document.getElementById('auth-account-prompt').textContent = prompt;
        document.getElementById('auth-footer-prompt').textContent = prompt;
        document.body.dataset.authMode = mode;
        heading.textContent = registering ? 'Create Your Account' : 'Welcome Back';
        subtitle.textContent = registering
            ? 'Give good things another chapter with Nostalgia.'
            : 'Sign in to continue your journey with Nostalgia.';
        firstNameField.hidden = !registering;
        firstName.disabled = !registering;
        firstName.required = registering;
        lastNameField.hidden = !registering;
        lastName.disabled = !registering;
        lastName.required = registering;
        confirmPasswordField.hidden = !registering;
        confirmPassword.disabled = !registering;
        confirmPassword.required = registering;
        if (!registering) {
            confirmPassword.value = '';
            confirmPassword.type = 'password';
            document.getElementById('toggle-confirm-password').setAttribute('aria-label', 'Show confirmation password');
            document.getElementById('confirm-eye-use').setAttribute('href', '../assets/icons/icons.svg#eye');
        }
        validateConfirmation();
        document.getElementById('password-hint').hidden = !registering;
        password.minLength = registering ? 10 : 0;
        password.autocomplete = registering ? 'new-password' : 'current-password';
        password.placeholder = registering ? 'Create a password' : 'Enter your password';
        forgotLinks.hidden = registering;
        submit.textContent = registering ? 'Register' : 'Sign in';
        document.getElementById('auth-terms').innerHTML = (registering ? 'By creating an account' : 'By signing in') + ', you agree to Nostalgia\'s <a href="../terms/terms.html">Terms of Use</a> and <a href="../privacy/privacy.html">Privacy Policy</a>.';
    }

    function errorMessage(error) {
        var payload = error && error.payload;
        if (payload && payload.message) return payload.message;
        if (payload && payload.errors) {
            var errors = payload.errors;
            if (Array.isArray(errors)) return errors.join(' ');
            return Object.keys(errors).reduce(function (all, key) { return all.concat(errors[key] || []); }, []).join(' ');
        }
        if (error && error.status === 401) return 'Email or password is incorrect.';
        if (error && error.status === 409) return 'This email is already in use or reserved.';
        return error && error.message || 'Authentication could not be completed. Please try again.';
    }

    switches.forEach(function (button) {
        button.addEventListener('click', function () {
            otpForm.hidden = true;
            resetForm.hidden = true;
            form.hidden = false;
            document.body.classList.remove('is-resetting');
            setMode(button.dataset.mode);
            (mode === 'register' ? firstName : document.getElementById('email')).focus({ preventScroll: true });
        });
    });
    // Google appears only when the server has its keys.
    fetch('/api/auth/providers', { cache: 'no-store' }).then(function (response) { return response.json(); }).then(function (providers) {
        var next = new URLSearchParams(window.location.search).get('returnUrl');
        document.getElementById('google-button').href = '/api/auth/google' + (next ? '?returnUrl=' + encodeURIComponent(next) : '');
        document.getElementById('auth-google').hidden = !providers.google;
    }).catch(function () {});
    document.getElementById('toggle-password').addEventListener('click', function () {
        var show = password.type === 'password';
        password.type = show ? 'text' : 'password';
        this.setAttribute('aria-label', show ? 'Hide password' : 'Show password');
        document.getElementById('eye-use').setAttribute('href', '../assets/icons/icons.svg#' + (show ? 'eye-off' : 'eye'));
    });
    document.getElementById('toggle-confirm-password').addEventListener('click', function () {
        var show = confirmPassword.type === 'password';
        confirmPassword.type = show ? 'text' : 'password';
        this.setAttribute('aria-label', show ? 'Hide confirmation password' : 'Show confirmation password');
        document.getElementById('confirm-eye-use').setAttribute('href', '../assets/icons/icons.svg#' + (show ? 'eye-off' : 'eye'));
    });
    confirmPassword.addEventListener('input', validateConfirmation);
    password.addEventListener('input', validateConfirmation);
    setMode(new URLSearchParams(window.location.search).get('mode'));
    var googleResult = new URLSearchParams(window.location.search).get('google');
    if (googleResult) showFeedback(googleResult === 'inactive' ? 'This account is suspended or inactive. Contact Nostalgia support.'
        : googleResult === 'unavailable' ? 'Google sign-in is not available right now. Please use your email and password.' : 'Google sign-in was not completed. Please try again or use your email and password.');
    var resend = document.getElementById('resend-confirmation');
    var confirmation = new URLSearchParams(window.location.search).get('confirmation');
    if (confirmation) {
        showFeedback(confirmation === 'success' ? 'Email confirmed. You can now sign in.' : 'This confirmation link is invalid or expired. Enter your email to request another.');
        resend.hidden = confirmation === 'success';
    }
    resend.addEventListener('click', async function () {
        var emailField = document.getElementById('email');
        if (!emailField.reportValidity() || !emailField.value.trim()) { emailField.focus(); return; }
        resend.disabled = true;
        try {
            var result = await window.NostalgiaAPI.auth.resendConfirmation(emailField.value.trim());
            showOtp(emailField.value.trim(), result.message + ' Please allow 2 minutes between requests.');
        } catch (error) { showFeedback(errorMessage(error)); }
        finally { resend.disabled = false; }
    });

    form.addEventListener('submit', async function (event) {
        event.preventDefault();
        showFeedback('');
        var email = document.getElementById('email').value.trim();
        var passwordValue = password.value;

        if (mode === 'register') {
            if (!firstName.value.trim() || !lastName.value.trim()) {
                showFeedback('Enter your first and last name.');
                (!firstName.value.trim() ? firstName : lastName).focus();
                return;
            }
            validateConfirmation();
            if (passwordValue !== confirmPassword.value) {
                showFeedback('Passwords do not match. Please confirm your password.');
                confirmPassword.focus();
                return;
            }
        }
        if (!form.reportValidity()) return;

        submit.disabled = true;
        submit.textContent = mode === 'register' ? 'Creating account…' : 'Signing in…';
        try {
            if (mode === 'register') {
                var registration = await window.NostalgiaAPI.auth.register({
                    email: email,
                    password: passwordValue,
                    firstName: firstName.value.trim(),
                    lastName: lastName.value.trim(),
                    phoneNumber: null
                });
                password.value = '';
                confirmPassword.value = '';
                showOtp(email, 'Enter the verification code from your email.');
                return;
            } else {
                await window.NostalgiaAPI.auth.login({ email: email, password: passwordValue, rememberMe: false });
            }

            var user = await window.NostalgiaAuth.refresh();
            if (!user) throw new Error('The server did not establish a signed-in session.');
            var destination = window.NostalgiaAuth.isCourier(user) ? '../courier/dashboard'
                : window.NostalgiaAuth.isAdmin(user) ? '../admin-dashboard/admin-dashboard.html' : '../home/home.html';
            var returnUrl = new URLSearchParams(window.location.search).get('returnUrl');
            if (mode !== 'register' && !window.NostalgiaAuth.isAdmin(user) && !window.NostalgiaAuth.isCourier(user) && returnUrl && returnUrl.startsWith('/legacy/') && !returnUrl.startsWith('/legacy/login/')) {
                destination = new URL(returnUrl, window.location.origin).href;
            }
            window.location.assign(destination);
        } catch (error) {
            showFeedback(errorMessage(error));
            if (error.status === 403) resend.hidden = false;
        } finally {
            submit.disabled = false;
            submit.textContent = mode === 'register' ? 'Register' : 'Sign in';
        }
    });
});

/* Terms and privacy open in a window instead of leaving the page */
(function () { var script = document.createElement('script'); script.src = '/legacy/shared/legal-dialog.js'; document.head.append(script); }());
