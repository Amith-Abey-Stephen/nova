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

    // A post image opens full screen. Gallery images page through their own gallery; linked images keep their link.
    function lightbox() {
        var content = document.querySelector('.gh-content');
        if (!content) return;
        var images = content.querySelectorAll('.kg-image-card > img.kg-image, .kg-gallery-image > img');
        if (!images.length) return;

        var icon = function (paths) {
            return '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + paths + '</svg>';
        };
        var box = document.createElement('div');
        box.className = 'lightbox';
        box.hidden = true;
        box.setAttribute('role', 'dialog');
        box.setAttribute('aria-modal', 'true');
        box.setAttribute('aria-label', 'Image viewer');
        box.innerHTML =
            '<span class="lightbox-count" aria-live="polite"></span>' +
            '<button class="lightbox-close" type="button" aria-label="Close (Esc)">' + icon('<path d="M6 6l12 12"/><path d="M18 6L6 18"/>') + '</button>' +
            '<button class="lightbox-prev" type="button" aria-label="Previous image">' + icon('<path d="M19 12H5"/><path d="M11 6l-6 6 6 6"/>') + '</button>' +
            '<button class="lightbox-next" type="button" aria-label="Next image">' + icon('<path d="M5 12h14"/><path d="M13 6l6 6-6 6"/>') + '</button>' +
            '<figure class="lightbox-figure"><img alt=""><figcaption></figcaption></figure>';
        document.body.appendChild(box);

        var view = box.querySelector('.lightbox-figure img');
        var caption = box.querySelector('figcaption');
        var count = box.querySelector('.lightbox-count');
        var set = [];
        var index = 0;
        var opener = null;

        // The widest srcset candidate, so the full screen view isn't a blurry thumbnail.
        function largest(img) {
            var best = img.currentSrc || img.src;
            var bestWidth = 0;
            (img.getAttribute('srcset') || '').split(',').forEach(function (part) {
                var bits = part.trim().split(/\s+/);
                var width = parseInt(bits[1], 10) || 0;
                if (bits[0] && width > bestWidth) {
                    best = bits[0];
                    bestWidth = width;
                }
            });
            return best;
        }

        function show(i) {
            index = (i + set.length) % set.length;
            var img = set[index];
            var figure = img.closest('figure');
            var text = figure && figure.querySelector('figcaption');
            view.src = largest(img);
            view.alt = img.alt || '';
            caption.textContent = text ? text.textContent.trim() : '';
            caption.hidden = !caption.textContent;
            count.textContent = set.length > 1 ? (index + 1) + ' / ' + set.length : '';
        }

        function open(img) {
            var gallery = img.closest('.kg-gallery-card');
            set = gallery ? Array.prototype.slice.call(gallery.querySelectorAll('.kg-gallery-image > img')) : [img];
            box.classList.toggle('is-single', set.length < 2);
            opener = img;
            show(set.indexOf(img));
            box.hidden = false;
            document.documentElement.classList.add('lightbox-open');
            box.querySelector('.lightbox-close').focus();
        }

        function close() {
            box.hidden = true;
            view.removeAttribute('src');
            document.documentElement.classList.remove('lightbox-open');
            if (opener) opener.focus({ preventScroll: true });
        }

        images.forEach(function (img) {
            img.setAttribute('tabindex', '0');
            img.setAttribute('role', 'button');
            img.setAttribute('aria-label', 'Open image' + (img.alt ? ': ' + img.alt : ''));
            img.addEventListener('click', function () { open(img); });
            img.addEventListener('keydown', function (e) {
                if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    open(img);
                }
            });
        });

        box.querySelector('.lightbox-close').addEventListener('click', close);
        box.querySelector('.lightbox-prev').addEventListener('click', function () { show(index - 1); });
        box.querySelector('.lightbox-next').addEventListener('click', function () { show(index + 1); });
        box.addEventListener('click', function (e) {
            if (e.target === box || e.target.classList.contains('lightbox-figure')) close();
        });

        document.addEventListener('keydown', function (e) {
            if (box.hidden) return;
            if (e.key === 'Escape') close();
            else if (e.key === 'ArrowLeft' && set.length > 1) show(index - 1);
            else if (e.key === 'ArrowRight' && set.length > 1) show(index + 1);
            else if (e.key === 'Tab') {
                // Keep focus inside the viewer while it is open.
                var buttons = Array.prototype.filter.call(box.querySelectorAll('button'), function (b) { return b.offsetParent; });
                var first = buttons[0];
                var last = buttons[buttons.length - 1];
                if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
                else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
            }
        });

        var startX = null;
        box.addEventListener('touchstart', function (e) { startX = e.touches[0].clientX; }, { passive: true });
        box.addEventListener('touchend', function (e) {
            if (startX === null || set.length < 2) return;
            var dx = e.changedTouches[0].clientX - startX;
            startX = null;
            if (Math.abs(dx) > 50) show(index + (dx < 0 ? 1 : -1));
        });
    }

    // Each code block gets a bar on top with its language and a Copy button, so the button never covers code.
    function codeBlocks() {
        if (!navigator.clipboard) return;
        document.querySelectorAll('.gh-content pre > code').forEach(function (code) {
            var pre = code.parentElement;
            var block = document.createElement('div');
            block.className = 'code-block';
            var bar = document.createElement('div');
            bar.className = 'code-bar';
            var lang = (code.className.match(/language-([\w+#-]+)/) || [])[1];
            if (lang) {
                var label = document.createElement('span');
                label.className = 'code-lang';
                label.textContent = lang.toLowerCase();
                bar.appendChild(label);
            }
            var button = document.createElement('button');
            button.className = 'code-copy';
            button.type = 'button';
            button.textContent = 'Copy';
            button.setAttribute('aria-label', 'Copy code');
            bar.appendChild(button);
            pre.parentNode.insertBefore(block, pre);
            block.appendChild(bar);
            block.appendChild(pre);

            var timer;
            button.addEventListener('click', function () {
                navigator.clipboard.writeText(code.textContent).then(function () {
                    button.textContent = 'Copied';
                    button.classList.add('is-done');
                    clearTimeout(timer);
                    timer = setTimeout(function () {
                        button.textContent = 'Copy';
                        button.classList.remove('is-done');
                    }, 2000);
                });
            });
        });
    }

    // Sign in and subscribe open Nova's popup. Without it (signed in, or an old browser) the links fall back to Portal.
    function membersModal() {
        var dialog = document.querySelector('[data-members-modal-dialog]');
        if (!dialog || typeof dialog.showModal !== 'function') return;
        var opener = null;

        function show(view) {
            if (!dialog.querySelector('[data-view="' + view + '"]')) view = 'signin';
            dialog.querySelectorAll('[data-view]').forEach(function (section) {
                section.hidden = section.getAttribute('data-view') !== view;
            });
            dialog.setAttribute('aria-labelledby', 'members-title-' + view);
            if (!dialog.open) dialog.showModal();
            var input = dialog.querySelector('[data-view="' + view + '"] input');
            if (input) input.focus();
        }

        // Portal's links: #/portal opens sign-up; account pages need a sign-in first. Others stay Portal's.
        function portalView(hash) {
            var m = /^#\/portal\/?(?:(signup|signin|account)(?:[/?].*)?)?$/.exec(hash || '');
            if (!m) return null;
            return m[1] === 'signin' || m[1] === 'account' ? 'signin' : 'signup';
        }

        function clearHash() {
            history.replaceState(history.state, '', location.pathname + location.search);
        }

        // Capture phase, so Ghost's own handlers for these links never open Portal as well.
        document.addEventListener('click', function (e) {
            var trigger = e.target.closest('[data-members-modal], [data-portal], a[href^="#/portal"]');
            if (!trigger) return;
            var view = trigger.getAttribute('data-members-modal') ||
                portalView(trigger.hasAttribute('data-portal') ? '#/portal/' + trigger.getAttribute('data-portal') : trigger.getAttribute('href'));
            if (!view) return;
            e.preventDefault();
            e.stopPropagation();
            opener = trigger;
            show(view);
        }, true);

        // This file runs before Portal's deferred script, so it sees a #/portal link first, on load
        // or later (links to it from elsewhere, the comments' sign-up button). Capture runs ahead of Portal's listener.
        window.addEventListener('hashchange', function (e) {
            var view = portalView(location.hash);
            if (!view) return;
            e.stopImmediatePropagation();
            clearHash();
            opener = document.activeElement;
            show(view);
        }, true);

        var initial = portalView(location.hash);
        if (initial) {
            clearHash();
            show(initial);
        }

        dialog.querySelectorAll('[data-members-modal-view]').forEach(function (button) {
            button.addEventListener('click', function () { show(button.getAttribute('data-members-modal-view')); });
        });
        dialog.querySelector('[data-members-modal-close]').addEventListener('click', function () { dialog.close(); });
        // A click on the dimmed backdrop lands on the dialog itself; clicks inside land on the panel.
        dialog.addEventListener('click', function (e) {
            if (e.target === dialog) dialog.close();
        });
        dialog.addEventListener('close', function () {
            dialog.querySelectorAll('[data-members-form]').forEach(function (form) {
                if (form.classList.contains('success')) form.reset();
                form.classList.remove('success', 'error');
            });
            if (opener) opener.focus({ preventScroll: true });
        });
    }

    fillInitials(document);
    markCards(document);
    markPost();
    menu();
    loadMore();
    copyLinks();
    lightbox();
    codeBlocks();
    membersModal();
})();
