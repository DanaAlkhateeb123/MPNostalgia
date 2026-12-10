(function () {
    var auth = window.NostalgiaAuth;
    if (!auth) { window.location.replace('../login/login.html'); return; }
    auth.ready.then(function (user) {
        if (!user) { window.location.replace('../login/login.html'); return; }
        if (!auth.isAdmin(user)) { window.location.replace('../profile/profile.html'); }
    });
})();
