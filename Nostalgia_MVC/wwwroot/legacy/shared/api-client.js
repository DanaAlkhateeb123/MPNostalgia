(function () {
  async function request(path, options) {
    options = options || {};
    options.credentials = 'include';
    options.headers = Object.assign({ Accept: 'application/json' }, options.headers || {});
    if (options.body && typeof options.body !== 'string') {
      options.headers['Content-Type'] = 'application/json';
      options.body = JSON.stringify(options.body);
    }
    var response = await fetch(path, options), text = await response.text(), data = null;
    if (text) { try { data = JSON.parse(text); } catch (_) { data = text; } }
    if (!response.ok) {
      var error = new Error(data && (data.message || data.title) || ('Request failed (' + response.status + ')'));
      error.status = response.status; error.data = data; throw error;
    }
    return data;
  }
  window.NostalgiaApi = {
    get: function (path) { return request(path); },
    post: function (path, body) { return request(path, { method: 'POST', body: body }); },
    put: function (path, body) { return request(path, { method: 'PUT', body: body }); },
    patch: function (path, body) { return request(path, { method: 'PATCH', body: body }); },
    delete: function (path) { return request(path, { method: 'DELETE' }); }
  };
})();
