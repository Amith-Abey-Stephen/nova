(function () {
    'use strict';

    // Ghost has no language field. A Malayalam post carries the Malayalam tag (is-ml on cards, tag-malayalam
    // on the post page); an untagged post still counts when its title is in Malayalam script.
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
        var tagged = scope.classList.contains('is-ml') || scope.classList.contains('tag-malayalam');
        if (!tagged && !(title && MALAYALAM.test(title.textContent))) return;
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

    // A part already under "More in this series" is dropped from the topic's list, which then fills from its spares.
    function dedupeRelated() {
        var shown = {};
        document.querySelectorAll('[data-related-series] .card-title a').forEach(function (a) { shown[a.href] = true; });
        document.querySelectorAll('[data-related-topic] [data-card]').forEach(function (card) {
            var a = card.querySelector('.card-title a');
            if (a && shown[a.href]) card.remove();
        });
    }

    // Each writer card shows the two topics most of their posts are in; a tie goes to the more recent topic.
    function writerTopics() {
        document.querySelectorAll('[data-writer-topics]').forEach(function (slot) {
            var source = slot.parentNode.querySelector('template[data-writer-topics-source]');
            if (!source) return;
            var seen = {};
            var order = [];
            Array.prototype.forEach.call(source.content.children, function (pill) {
                var slug = pill.getAttribute('data-slug');
                if (!seen[slug]) {
                    seen[slug] = { pill: pill, count: 0 };
                    order.push(slug);
                }
                seen[slug].count += 1;
            });
            order.sort(function (a, b) { return seen[b].count - seen[a].count; });
            order.slice(0, 2).forEach(function (slug) {
                slot.appendChild(document.importNode(seen[slug].pill, true));
            });
        });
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
            '<button class="lightbox-zoom" type="button"></button>' +
            '<button class="lightbox-close" type="button" aria-label="Close (Esc)">' + icon('<path d="M6 6l12 12"/><path d="M18 6L6 18"/>') + '</button>' +
            '<button class="lightbox-prev" type="button" aria-label="Previous image">' + icon('<path d="M19 12H5"/><path d="M11 6l-6 6 6 6"/>') + '</button>' +
            '<button class="lightbox-next" type="button" aria-label="Next image">' + icon('<path d="M5 12h14"/><path d="M13 6l6 6-6 6"/>') + '</button>' +
            '<figure class="lightbox-figure"><img alt=""><figcaption></figcaption></figure>';
        document.body.appendChild(box);

        var view = box.querySelector('.lightbox-figure img');
        var caption = box.querySelector('figcaption');
        var count = box.querySelector('.lightbox-count');
        var zoomButton = box.querySelector('.lightbox-zoom');
        var set = [];
        var index = 0;
        var opener = null;
        var scale = 1;
        var tx = 0;
        var ty = 0;
        view.draggable = false;

        // Zoom is a transform on the image, so layout (offset*) still gives its unzoomed box.
        function levels() {
            var fit = view.offsetWidth ? view.naturalWidth / view.offsetWidth : 0;
            return { toggle: Math.min(Math.max(fit, 2), 3), max: Math.max(fit, 4) };
        }

        function baseCentre() {
            return { x: view.offsetLeft + view.offsetWidth / 2, y: view.offsetTop + view.offsetHeight / 2 };
        }

        // Keeps the image as close to where it was as it can while the screen stays covered (or the image stays in view).
        function clampAxis(value, size, centre, viewport) {
            var a = size / 2 - centre;
            var b = viewport - size / 2 - centre;
            return Math.min(Math.max(value, Math.min(a, b)), Math.max(a, b));
        }

        function setZoom(s, x, y) {
            var c = baseCentre();
            scale = s > 1.01 ? s : 1;
            tx = scale > 1 ? clampAxis(x, view.offsetWidth * scale, c.x, box.clientWidth) : 0;
            ty = scale > 1 ? clampAxis(y, view.offsetHeight * scale, c.y, box.clientHeight) : 0;
            view.style.transform = scale > 1 ? 'translate(' + tx + 'px, ' + ty + 'px) scale(' + scale + ')' : '';
            box.classList.toggle('is-zoomed', scale > 1);
            zoomButton.setAttribute('aria-label', scale > 1 ? 'Zoom out' : 'Zoom in');
            zoomButton.innerHTML = icon('<circle cx="11" cy="11" r="7"/><path d="M20 20l-3.5-3.5"/><path d="M8 11h6"/>' + (scale > 1 ? '' : '<path d="M11 8v6"/>'));
        }

        // Zooms to s, keeping the point (px, py) of the screen still.
        function zoomAt(s, px, py) {
            var c = baseCentre();
            var k = s / scale;
            setZoom(s, px - (px - c.x - tx) * k - c.x, py - (py - c.y - ty) * k - c.y);
        }

        function toggleZoom(px, py) {
            if (scale > 1) setZoom(1, 0, 0);
            else zoomAt(levels().toggle, px, py);
        }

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
            setZoom(1, 0, 0);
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
            // An empty alt marks an image as decorative, which clashes with the button role; the label names it instead.
            if (img.getAttribute('alt') === '') img.removeAttribute('alt');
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
        zoomButton.addEventListener('click', function () {
            var c = baseCentre();
            toggleZoom(c.x, c.y);
        });
        var dragged = false;
        box.addEventListener('click', function (e) {
            if (dragged) return;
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

        // Click (mouse) or double-tap (touch) the image to zoom; drag to pan when zoomed, swipe to page when not; pinch to zoom.
        var pointers = new Map();
        var drag = null;
        var pinch = null;
        var lastTap = null;

        function points() {
            var p = Array.from(pointers.values());
            return { mid: { x: (p[0].x + p[1].x) / 2, y: (p[0].y + p[1].y) / 2 }, dist: Math.hypot(p[0].x - p[1].x, p[0].y - p[1].y) || 1 };
        }

        box.addEventListener('pointerdown', function (e) {
            if (e.target.closest('button') || e.button > 0) return;
            dragged = false;
            pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
            if (pointers.size === 1) {
                drag = { x: e.clientX, y: e.clientY, tx: tx, ty: ty, moved: false, onImage: e.target === view };
            } else if (pointers.size === 2) {
                var p = points();
                pinch = { dist: p.dist, scale: scale, mid: p.mid };
                drag.moved = true;
            }
        });

        box.addEventListener('pointermove', function (e) {
            if (!pointers.has(e.pointerId)) return;
            pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
            if (pinch && pointers.size === 2) {
                var p = points();
                box.classList.add('is-dragging');
                setZoom(scale, tx + p.mid.x - pinch.mid.x, ty + p.mid.y - pinch.mid.y);
                zoomAt(Math.min(Math.max(pinch.scale * p.dist / pinch.dist, 1), levels().max), p.mid.x, p.mid.y);
                pinch.mid = p.mid;
                return;
            }
            var dx = e.clientX - drag.x;
            var dy = e.clientY - drag.y;
            if (!drag.moved && Math.hypot(dx, dy) < 6) return;
            drag.moved = true;
            box.classList.add('is-dragging');
            if (scale > 1) setZoom(scale, drag.tx + dx, drag.ty + dy);
        });

        function release(e) {
            if (!pointers.delete(e.pointerId)) return;
            if (pointers.size === 1 && pinch) {
                // One finger lifted mid-pinch: carry on panning with the other.
                var rest = pointers.values().next().value;
                pinch = null;
                drag = { x: rest.x, y: rest.y, tx: tx, ty: ty, moved: true, onImage: false };
                return;
            }
            if (pointers.size) return;
            pinch = null;
            box.classList.remove('is-dragging');
            if (drag.moved) {
                dragged = true;
                var dx = e.clientX - drag.x;
                if (scale === 1 && e.type === 'pointerup' && set.length > 1 && Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(e.clientY - drag.y)) {
                    show(index + (dx < 0 ? 1 : -1));
                }
                return;
            }
            if (!drag.onImage || e.type !== 'pointerup') return;
            if (e.pointerType === 'mouse') {
                toggleZoom(e.clientX, e.clientY);
            } else if (lastTap && e.timeStamp - lastTap.time < 300 && Math.hypot(e.clientX - lastTap.x, e.clientY - lastTap.y) < 30) {
                lastTap = null;
                toggleZoom(e.clientX, e.clientY);
            } else {
                lastTap = { time: e.timeStamp, x: e.clientX, y: e.clientY };
            }
        }

        box.addEventListener('pointerup', release);
        box.addEventListener('pointercancel', release);

        // Trackpad pinches arrive as ctrl + wheel; a plain scroll pans a zoomed image.
        var wheelTimer;
        box.addEventListener('wheel', function (e) {
            e.preventDefault();
            box.classList.add('is-dragging');
            clearTimeout(wheelTimer);
            wheelTimer = setTimeout(function () { box.classList.remove('is-dragging'); }, 150);
            if (e.ctrlKey) {
                var step = Math.exp(-Math.min(Math.max(e.deltaY, -50), 50) * 0.01);
                zoomAt(Math.min(Math.max(scale * step, 1), levels().max), e.clientX, e.clientY);
            } else if (scale > 1) {
                setZoom(scale, tx - e.deltaX, ty - e.deltaY);
            }
        }, { passive: false });

        window.addEventListener('resize', function () {
            if (!box.hidden) setZoom(1, 0, 0);
        });
    }

    // Ghost stores video embeds at the provider's preview size (YouTube's is 200×113). Scale them to the column
    // at their own shape; CSS can't read the shape from the width and height attributes.
    function videoEmbeds() {
        var hosts = /(^|\.)(youtube\.com|youtube-nocookie\.com|vimeo\.com|dailymotion\.com|loom\.com|wistia\.(com|net)|streamable\.com)$/;
        document.querySelectorAll('.gh-content iframe[width][height]').forEach(function (frame) {
            var width = frame.getAttribute('width');
            var height = frame.getAttribute('height');
            var host = '';
            try { host = new URL(frame.src).hostname; } catch (e) {}
            if (!/^\d+$/.test(width) || !/^\d+$/.test(height)) return;
            if (!hosts.test(host)) {
                // A fixed-size embed card (a GIF, say) narrows with its shape; an iframe in an HTML card keeps its height.
                if (!frame.closest('.kg-embed-card')) return;
                frame.style.aspectRatio = width + ' / ' + height;
                frame.classList.add('sized-embed');
                return;
            }
            frame.style.aspectRatio = width + ' / ' + height;
            frame.classList.add('video-embed');
            if (+height > +width) frame.classList.add('is-portrait');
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

    // Search opens Nova's popup in place of Ghost's. Ghost's search script stays on the page, so the key and
    // site address come from its tag; without that tag, or without <dialog>, the button stays Ghost's.
    function search() {
        var dialog = document.querySelector('[data-search-dialog]');
        var ghost = document.querySelector('script[data-sodo-search][data-key]');
        if (!dialog || !ghost || typeof dialog.showModal !== 'function') return;

        var api = ghost.getAttribute('data-sodo-search').replace(/\/?$/, '/') + 'ghost/api/content/';
        var key = encodeURIComponent(ghost.getAttribute('data-key'));
        var input = dialog.querySelector('[data-search-input]');
        var results = dialog.querySelector('[data-search-results]');
        var status = dialog.querySelector('[data-search-status]');
        var buttons = document.querySelectorAll('[data-ghost-search]');
        var isMac = /Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent);
        var MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
        var data = null;
        var loading = null;
        var failed = false;
        var options = [];
        var active = -1;
        var opener = null;

        function get(path) {
            return fetch(api + path + '&key=' + key).then(function (res) {
                if (!res.ok) throw new Error('Content API ' + res.status);
                return res.json();
            });
        }

        // The API hands out at most 100 posts at a time.
        function posts(page, list) {
            return get('posts/?limit=100&page=' + page + '&fields=title,url,excerpt,published_at&include=authors').then(function (res) {
                list = list.concat(res.posts);
                return res.meta.pagination.next ? posts(res.meta.pagination.next, list) : list;
            });
        }

        function load() {
            if (!loading) {
                failed = false;
                loading = Promise.all([
                    posts(1, []),
                    get('tags/?limit=100&filter=visibility:public&include=count.posts'),
                    get('authors/?limit=100&include=count.posts')
                ]).then(function (res) {
                    function hasPosts(item) { return item.count && item.count.posts > 0; }
                    function byCount(a, b) { return b.count - a.count; }
                    data = {
                        posts: res[0].map(function (p) {
                            var excerpt = (p.excerpt || '').replace(/\s+/g, ' ').trim();
                            var writer = p.authors && p.authors[0] ? p.authors[0].name : '';
                            // The API gives dates in the blog's time zone; reading the digits keeps the day the cards show.
                            var ymd = p.published_at.slice(0, 10).split('-');
                            return {
                                title: p.title, url: p.url, excerpt: excerpt, writer: writer,
                                date: +ymd[2] + ' ' + MONTHS[ymd[1] - 1] + ' ' + ymd[0],
                                time: Date.parse(p.published_at),
                                t: p.title.toLowerCase(), e: excerpt.toLowerCase(), w: writer.toLowerCase()
                            };
                        }),
                        tags: res[1].tags.filter(hasPosts).map(function (t) {
                            return { name: t.name, url: t.url, color: t.accent_color, count: t.count.posts, n: t.name.toLowerCase() };
                        }).sort(byCount),
                        writers: res[2].authors.filter(hasPosts).map(function (a) {
                            return { name: a.name, url: a.url, image: a.profile_image, count: a.count.posts, n: a.name.toLowerCase() };
                        }).sort(byCount)
                    };
                }).catch(function () {
                    loading = null;
                    failed = true;
                });
            }
            return loading;
        }

        function find(query) {
            var words = query.toLowerCase().split(/\s+/).filter(Boolean);
            function hasAll(text) {
                return words.every(function (w) { return text.indexOf(w) > -1; });
            }
            var found = [];
            data.posts.forEach(function (p) {
                if (!hasAll(p.t + ' ' + p.e + ' ' + p.w)) return;
                // Title hits rank first, a hit at the start of a word above one inside it; excerpt and writer hits follow.
                var score = 0;
                words.forEach(function (w) {
                    var i = p.t.indexOf(w);
                    if (i > -1) score += i === 0 || /[\s\-:'"‘“(]/.test(p.t.charAt(i - 1)) ? 6 : 4;
                    else if (p.e.indexOf(w) > -1) score += 1;
                });
                if (words.length > 1 && p.t.indexOf(words.join(' ')) > -1) score += 10;
                found.push({ post: p, score: score });
            });
            found.sort(function (a, b) { return b.score - a.score || b.post.time - a.post.time; });
            return {
                words: words,
                posts: found.map(function (f) { return f.post; }),
                tags: data.tags.filter(function (t) { return hasAll(t.n); }).slice(0, 6),
                writers: data.writers.filter(function (a) { return hasAll(a.n); }).slice(0, 6)
            };
        }

        function el(tag, className, text) {
            var node = document.createElement(tag);
            if (className) node.className = className;
            if (text) node.textContent = text;
            return node;
        }

        // Builds the text with each matched word wrapped in <mark>, without ever parsing it as HTML.
        function highlight(node, text, words) {
            if (MALAYALAM.test(text)) node.setAttribute('lang', 'ml');
            if (!words.length) { node.textContent = text; return node; }
            var pattern = new RegExp('(' + words.map(function (w) {
                return w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
            }).join('|') + ')', 'gi');
            text.split(pattern).forEach(function (part, i) {
                node.appendChild(i % 2 ? el('mark', '', part) : document.createTextNode(part));
            });
            return node;
        }

        // Starts the excerpt near its first match, so the match shows within two lines.
        function snippet(post, words) {
            var at = -1;
            words.forEach(function (w) {
                var i = post.e.indexOf(w);
                if (i > -1 && (at < 0 || i < at)) at = i;
            });
            if (at < 70) return post.excerpt;
            var start = post.excerpt.lastIndexOf(' ', at - 40);
            return '…' + post.excerpt.slice(start + 1);
        }

        function option(node, href) {
            node.href = href;
            node.id = 'search-option-' + options.length;
            node.setAttribute('role', 'option');
            node.setAttribute('aria-selected', 'false');
            options.push(node);
            return node;
        }

        function group(label, className) {
            var section = el('div', 'search-group');
            var heading = el('p', 'label', label);
            heading.id = 'search-group-' + label.toLowerCase();
            section.setAttribute('role', 'group');
            section.setAttribute('aria-labelledby', heading.id);
            section.appendChild(heading);
            var list = el('div', className);
            section.appendChild(list);
            results.appendChild(section);
            return list;
        }

        function topicChips(tags, words) {
            if (!tags.length) return;
            var list = group('Topics', 'search-chips');
            tags.forEach(function (t) {
                var chip = option(el('a', 'chip'), t.url);
                if (t.color) chip.style.setProperty('--tag', t.color);
                chip.appendChild(el('span', 'dot'));
                chip.appendChild(highlight(el('span'), t.name, words));
                list.appendChild(chip);
            });
        }

        function render() {
            var query = input.value.trim();
            results.textContent = '';
            options = [];
            active = -1;
            input.removeAttribute('aria-activedescendant');
            status.classList.remove('sr-only');

            if (!data) {
                status.textContent = failed ? 'Search couldn’t load. Check your connection, then type again to retry.' : 'Loading posts…';
            } else if (!query) {
                status.textContent = 'Search ' + data.posts.length + ' posts by title, topic or writer.';
                topicChips(data.tags.slice(0, 8), []);
            } else {
                var found = find(query);
                topicChips(found.tags, found.words);
                if (found.writers.length) {
                    var writers = group('Writers', 'search-chips');
                    found.writers.forEach(function (a) {
                        var chip = option(el('a', 'chip search-writer'), a.url);
                        if (a.image) {
                            var img = el('img', 'search-avatar');
                            img.src = a.image;
                            img.alt = '';
                            img.loading = 'lazy';
                            chip.appendChild(img);
                        }
                        chip.appendChild(highlight(el('span'), a.name, found.words));
                        writers.appendChild(chip);
                    });
                }
                if (found.posts.length) {
                    var list = group('Posts', 'search-posts');
                    found.posts.slice(0, 20).forEach(function (p) {
                        var row = option(el('a', 'search-post'), p.url);
                        row.appendChild(highlight(el('span', 'search-post-title'), p.title, found.words));
                        if (p.excerpt) row.appendChild(highlight(el('span', 'search-post-excerpt'), snippet(p, found.words), found.words));
                        row.appendChild(el('span', 'search-post-meta', (p.writer ? p.writer + ' · ' : '') + p.date));
                        list.appendChild(row);
                    });
                }
                var total = found.posts.length;
                if (!options.length) {
                    status.textContent = 'Nothing matches “' + query + '”. Try another word.';
                } else {
                    status.textContent = total > 20 ? 'Showing 20 of ' + total + ' posts. Add a word to narrow it down.' : total + (total === 1 ? ' post' : ' posts') + ' found.';
                    if (total <= 20) status.classList.add('sr-only');
                }
            }
            input.setAttribute('aria-expanded', options.length ? 'true' : 'false');
            if (query && options.length) setActive(0);
        }

        function setActive(i) {
            if (!options.length) return;
            i = (i + options.length) % options.length;
            if (options[active]) {
                options[active].classList.remove('is-active');
                options[active].setAttribute('aria-selected', 'false');
            }
            active = i;
            options[i].classList.add('is-active');
            options[i].setAttribute('aria-selected', 'true');
            input.setAttribute('aria-activedescendant', options[i].id);
            options[i].scrollIntoView({ block: 'nearest' });
        }

        function open(trigger) {
            if (dialog.open) return;
            opener = trigger || document.activeElement;
            dialog.showModal();
            input.focus();
            input.select();
            render();
            if (!data) load().then(render);
        }

        function clearHash() {
            history.replaceState(history.state, '', location.pathname + location.search);
        }

        function isSearchHash() {
            return /^#\/search\/?(\?.*)?$/.test(location.hash);
        }

        // Ghost's search script finds its buttons by this attribute when clicked, so removing it hands them to Nova.
        buttons.forEach(function (button) {
            button.removeAttribute('data-ghost-search');
            button.setAttribute('aria-haspopup', 'dialog');
            button.addEventListener('click', function () { open(button); });
            button.addEventListener('pointerenter', load, { once: true });
        });

        // Capture runs ahead of Ghost's own Cmd/Ctrl+K and #/search listeners, which this file loads before.
        document.addEventListener('keydown', function (e) {
            if (!e.key || e.key.toLowerCase() !== 'k' || !(e.metaKey || (!isMac && e.ctrlKey))) return;
            e.preventDefault();
            e.stopImmediatePropagation();
            if (dialog.open) dialog.close();
            else if (!document.querySelector('dialog[open]')) open();
        }, true);

        window.addEventListener('hashchange', function (e) {
            if (!isSearchHash()) return;
            e.stopImmediatePropagation();
            clearHash();
            open();
        }, true);

        if (isSearchHash()) {
            clearHash();
            open();
        }

        input.addEventListener('input', function () {
            if (failed) load().then(render);
            render();
        });

        input.addEventListener('keydown', function (e) {
            if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
                e.preventDefault();
                setActive(active + (e.key === 'ArrowDown' ? 1 : -1));
            } else if (e.key === 'Enter' && options[active]) {
                e.preventDefault();
                location.href = options[active].href;
            }
        });

        results.addEventListener('pointermove', function (e) {
            var hit = e.target.closest('[role="option"]');
            if (hit && options.indexOf(hit) !== active) setActive(options.indexOf(hit));
        });

        dialog.querySelector('[data-search-close]').addEventListener('click', function () { dialog.close(); });
        // A click on the dimmed backdrop lands on the dialog itself.
        dialog.addEventListener('click', function (e) {
            if (e.target === dialog) dialog.close();
        });
        dialog.addEventListener('close', function () {
            if (opener && opener.focus) opener.focus({ preventScroll: true });
        });
    }

    // The header button switches light and dark. A choice that matches the device's setting is forgotten, so
    // the blog goes back to following the device; any other choice is remembered on this device.
    function theme() {
        var root = document.documentElement;
        var system = window.matchMedia('(prefers-color-scheme: dark)');
        var buttons = document.querySelectorAll('[data-theme-toggle]');
        var comments = document.querySelector('script[data-ghost-comments]');

        function systemTheme() { return system.matches ? 'dark' : 'light'; }
        function saved() {
            try { return localStorage.getItem('nova-theme'); } catch (e) { return null; }
        }

        function apply(mode) {
            // Without this, every card's colour transition would animate at once.
            root.classList.add('theme-switching');
            root.setAttribute('data-theme', mode);
            buttons.forEach(function (button) {
                button.setAttribute('aria-pressed', mode === 'dark' ? 'true' : 'false');
                button.title = mode === 'dark' ? 'Switch to light theme' : 'Switch to dark theme';
            });
            // Ghost's comments re-render when this attribute changes; "auto" only reads the colours once.
            if (comments) comments.setAttribute('data-color-scheme', mode);
            requestAnimationFrame(function () {
                requestAnimationFrame(function () { root.classList.remove('theme-switching'); });
            });
        }

        apply(root.getAttribute('data-theme') === 'dark' ? 'dark' : 'light');

        buttons.forEach(function (button) {
            button.addEventListener('click', function () {
                var next = root.getAttribute('data-theme') === 'dark' ? 'light' : 'dark';
                try {
                    if (next === systemTheme()) localStorage.removeItem('nova-theme');
                    else localStorage.setItem('nova-theme', next);
                } catch (e) {}
                apply(next);
            });
        });

        system.addEventListener('change', function () {
            if (!saved()) apply(systemTheme());
        });
    }

    // Ghost's comments draw in a frame with their own stylesheet. Add comments.css there, with the page's colour
    // and font tokens, so they match Nova and follow light and dark.
    function commentsStyle() {
        var section = document.querySelector('.post-comments[data-comments-css]');
        if (!section) return;
        var tokens = ['--bg', '--card', '--card-line', '--line', '--line-soft', '--ink', '--text', '--body', '--muted',
            '--link', '--shadow', '--btn-dark-hover', '--font-display', '--font-text'];
        var fonts = document.getElementById('nova-fonts');
        var frame = null;

        function syncTokens() {
            var doc = frame && frame.contentDocument;
            if (!doc) return;
            var page = getComputedStyle(document.documentElement);
            tokens.forEach(function (name) {
                doc.documentElement.style.setProperty(name, page.getPropertyValue(name).trim());
            });
        }

        // Runs again on the frame's load: its first, empty document is replaced by the one Ghost renders into.
        function dress() {
            var doc = frame.contentDocument;
            if (!doc || !doc.head || doc.getElementById('nova-comments-css')) return;
            if (fonts) doc.head.appendChild(fonts.cloneNode(true));
            var sheet = doc.createElement('link');
            sheet.id = 'nova-comments-css';
            sheet.rel = 'stylesheet';
            sheet.href = section.getAttribute('data-comments-css');
            doc.head.appendChild(sheet);
            // comments.css scopes its rules under this id, so they win over Ghost's own whatever order they load in.
            doc.documentElement.id = 'nova';
            syncTokens();
        }

        new MutationObserver(function (changes, observer) {
            frame = section.querySelector('iframe[title="comments-frame"]');
            if (!frame) return;
            observer.disconnect();
            frame.addEventListener('load', dress);
            dress();
        }).observe(section, { childList: true, subtree: true });

        new MutationObserver(syncTokens).observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
    }

    // Back to top glides up instead of jumping, and keeps #top out of the address bar.
    function backToTop() {
        var link = document.querySelector('.footer-top');
        if (!link) return;
        var reduce = window.matchMedia('(prefers-reduced-motion: reduce)');
        link.addEventListener('click', function (e) {
            e.preventDefault();
            window.scrollTo({ top: 0, behavior: reduce.matches ? 'auto' : 'smooth' });
        });
    }

    fillInitials(document);
    markCards(document);
    markPost();
    dedupeRelated();
    writerTopics();
    menu();
    loadMore();
    copyLinks();
    lightbox();
    videoEmbeds();
    codeBlocks();
    membersModal();
    search();
    theme();
    commentsStyle();
    backToTop();
})();
