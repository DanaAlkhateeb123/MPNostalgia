(function () {
    'use strict';
    var cache = [];
    function normalize(row) {
        return Object.assign({}, row, {
            id: String(row.id || row.notificationId),
            read: Boolean(row.isRead != null ? row.isRead : row.read),
            createdAt: row.createdAt || row.created || new Date().toISOString()
        });
    }
    // Callers get copies, so save() can tell what they changed.
    function read() { return cache.map(function (item) { return Object.assign({}, item); }); }
    function load() {
        return window.NostalgiaAPI.notifications.list().then(function (rows) {
            cache = (Array.isArray(rows) ? rows : rows && rows.items || []).map(normalize).filter(function (n) { return n.id; });
            window.dispatchEvent(new Event('nostalgia-notifications-changed'));
            return read();
        });
    }
    async function save(next) {
        var before = new Map(cache.map(function (item) { return [item.id, item]; }));
        var after = new Map((next || []).map(function (item) { return [String(item.id), item]; }));
        for (var entry of before.entries()) if (!after.has(entry[0])) await window.NostalgiaAPI.notifications.remove(entry[0]);
        for (var item of after.values()) {
            var old = before.get(String(item.id));
            if (!old || old.read !== item.read || JSON.stringify(old.pickup) !== JSON.stringify(item.pickup) || old.pickupStatus !== item.pickupStatus) {
                await window.NostalgiaAPI.notifications.update(item.id, { isRead: Boolean(item.read), pickup: item.pickup || null, pickupStatus: item.pickupStatus || null });
            }
        }
        cache = (next || []).map(function (item) { return normalize(Object.assign({}, item, { isRead: Boolean(item.read) })); });
        window.dispatchEvent(new Event('nostalgia-notifications-changed'));
        return true;
    }
    window.NostalgiaNotifications = { read: read, load: load, save: save };
})();
