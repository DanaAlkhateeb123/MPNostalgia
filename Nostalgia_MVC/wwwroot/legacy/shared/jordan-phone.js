(function (global) {
    'use strict';
    var acceptedFormat = /^(?:07[789]\d{7}|(?:\+962|00962|962)7[789]\d{7})$/;
    global.NostalgiaJordanPhone = {
        isValid: function (value) {
            if (typeof value !== 'string') return false;
            return acceptedFormat.test(value.trim().replace(/[\s().-]/g, ''));
        }
    };
})(window);
