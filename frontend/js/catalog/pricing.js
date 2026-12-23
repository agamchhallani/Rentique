(function (root) {
    'use strict';

    function activateGoldMembership() {
        alert('Rentique Gold Pass request noted! Sign in to apply Gold Pass zero-deposit perks at checkout.');
    }

    root.activateGoldMembership = activateGoldMembership;
}(typeof self !== 'undefined' ? self : this));
