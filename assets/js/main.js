(function () {
    'use strict';

    // Ghost has no language field, so Malayalam posts are recognised by the script of their title.
    var MALAYALAM = /[\u0D00-\u0D7F]/;

    function fillInitials(root) {
        root.querySelectorAll('[data-initials]').forEach(function (el) {
            if (el.textContent.trim()) return;
            var words = el.getAttribute('data-initials').trim().split(/\s+/).filter(function (w) {
                return /^\p{L}/u.test(w);
            });
            if (!words.length) return;
            var first = words[0].charAt(0);
            var last = words.length > 1 ? words[words.length - 1].charAt(0) : '';
            el.textContent = (first + last).toUpperCase();
        });
    }

    function markMalayalam(scope, titleSelector, textSelectors) {
        var title = scope.querySelector(titleSelector);
        if (!title || !MALAYALAM.test(title.textContent)) return;
        scope.classList.add('is-ml');
        textSelectors.forEach(function (sel) {
            scope.querySelectorAll(sel).forEach(function (el) {
                if (MALAYALAM.test(el.textContent)) el.setAttribute('lang', 'ml');
            });
        });
        var pill = scope.querySelector('.pill-ml');
        if (pill) pill.hidden = false;
    }

    function markCards(root) {
        var cards = root.matches && root.matches('[data-card]') ? [root] : root.querySelectorAll('[data-card]');
        cards.forEach(function (card) {
            markMalayalam(card, '.card-title', ['.card-title', '.card-excerpt']);
        });
    }

    function markPost() {
        var post = document.querySelector('[data-post]');
        if (post) markMalayalam(post, '.post-title', ['.post-title', '.post-dek', '.gh-content']);
    }

    function menu() {
        var header = document.querySelector('[data-header]');
        var button = document.querySelector('[data-menu-toggle]');
        if (!header || !button) return;

        function set(open) {
            header.classList.toggle('is-open', open);
            button.setAttribute('aria-expanded', open ? 'true' : 'false');
            button.setAttribute('aria-label', open ? 'Close menu' : 'Menu');
        }

        button.addEventListener('click', function () {
            set(!header.classList.contains('is-open'));
        });

        document.addEventListener('keydown', function (e) {
            if (e.key === 'Escape' && header.classList.contains('is-open')) {
                set(false);
                button.focus();
            }
        });
    }

    function loadMore() {
        var button = document.querySelector('[data-load-more]');
        var feed = document.querySelector('[data-feed]');
        var count = document.querySelector('[data-load-count]');
        if (!button || !feed) return;

        var wrap = button.closest('[data-load-more-wrap]');
        var total = count ? parseInt(count.getAttribute('data-total'), 10) : 0;

        function showCount() {
            if (!count || !total) return;
            var shown = document.querySelectorAll('.top [data-card], [data-feed] [data-card]').length;
            count.textContent = 'Showing ' + Math.min(shown, total) + ' of ' + total;
        }

        showCount();

        button.addEventListener('click', function (e) {
            e.preventDefault();
            if (wrap.classList.contains('is-loading')) return;
            wrap.classList.add('is-loading');

            fetch(button.href, { headers: { Accept: 'text/html' } })
                .then(function (res) {
                    if (!res.ok) throw new Error('HTTP ' + res.status);
                    return res.text();
                })
                .then(function (html) {
                    var doc = new DOMParser().parseFromString(html, 'text/html');
                    var cards = Array.prototype.slice.call(doc.querySelectorAll('[data-feed] [data-card]'));
                    var firstNew = null;

                    cards.forEach(function (card) {
                        var node = document.adoptNode(card);
                        feed.appendChild(node);
                        fillInitials(node);
                        markCards(node);
                        if (!firstNew) firstNew = node;
                    });

                    var next = doc.querySelector('[data-load-more]');
                    if (next) {
                        button.href = new URL(next.getAttribute('href'), button.href).href;
                    } else {
                        button.remove();
                    }
                    showCount();

                    // Keyboard and screen reader users continue from the first new post.
                    var link = firstNew && firstNew.querySelector('a');
                    if (link) link.focus({ preventScroll: true });
                })
                .catch(function () {
                    window.location.href = button.href;
                })
                .finally(function () {
                    wrap.classList.remove('is-loading');
                });
        });
    }

    function copyLinks() {
        document.querySelectorAll('[data-copy-link]').forEach(function (button) {
            button.addEventListener('click', function () {
                var label = button.textContent;
                var url = button.getAttribute('data-copy-link');
                if (!navigator.clipboard) return;
                navigator.clipboard.writeText(url).then(function () {
                    button.textContent = 'Link copied';
                    setTimeout(function () { button.textContent = label; }, 2000);
                });
            });
        });
    }

    fillInitials(document);
    markCards(document);
    markPost();
    menu();
    loadMore();
    copyLinks();
})();
