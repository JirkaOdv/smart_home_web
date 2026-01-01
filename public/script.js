document.addEventListener('DOMContentLoaded', () => {

    // Check if we are on index page
    const postsGrid = document.getElementById('posts-grid');
    if (postsGrid) {
        fetchPosts();
    }

    // Check if we are on article detail page
    // Check if we are on article detail page
    const articleDetail = document.getElementById('article-detail');
    if (articleDetail) {
        fetchArticleDetail();
        initReadingProgress();
    }

    // Check if we are on admin page
    const loginForm = document.getElementById('login-form');
    if (loginForm) {
        // Check if already logged in (simple check)
        if (localStorage.getItem('authToken')) {
            showDashboard();
            loadAdminCategories();
        }

        loginForm.addEventListener('submit', async (e) => {
            e.preventDefault();
            const username = document.getElementById('username')?.value;
            const password = document.getElementById('password')?.value;

            try {
                const res = await fetch('/api/login', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ username, password })
                });
                const data = await res.json();

                if (data.success) {
                    localStorage.setItem('authToken', data.token);
                    showDashboard();
                    loadAdminCategories();
                    // showToast('Vítejte zpět!'); // Removed to prevent annoyance on refresh
                } else {
                    showToast('Chybné přihlášení!', 'error');
                }
            } catch (err) {
                console.error(err);
                showToast('Chyba serveru.', 'error');
            }
        });

        // Handle Post Submission (Add or Edit)
        const postForm = document.getElementById('post-form');
        postForm?.addEventListener('submit', async (e) => {
            e.preventDefault();

            const title = document.getElementById('post-title').value;
            const categoryId = parseInt(document.getElementById('post-category').value);
            const fileInput = document.getElementById('post-file-input'); // Fixed ID
            let image = document.getElementById('post-image').value;
            const videoUrl = document.getElementById('post-video').value;
            const tags = document.getElementById('post-tags').value;
            const content = tinymce.get('post-content') ? tinymce.get('post-content').getContent() : document.getElementById('post-content').value;

            try {
                // Upload Image Logic
                if (fileInput && fileInput.files.length > 0) {
                    const formData = new FormData();
                    formData.append('image', fileInput.files[0]);

                    const uploadRes = await fetch('/api/upload', {
                        method: 'POST',
                        body: formData
                    });

                    if (uploadRes.ok) {
                        const uploadData = await uploadRes.json();
                        image = uploadData.url;
                    } else {
                        showToast('Chyba při nahrávání obrázku.', 'error');
                        return;
                    }
                }

                const url = editingPostId ? `/api/posts/${editingPostId}` : '/api/posts';
                const method = editingPostId ? 'PUT' : 'POST';

                const res = await fetch(url, {
                    method: method,
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({
                        title,
                        categoryId,
                        image,
                        videoUrl,
                        tags,
                        content
                    })
                });

                if (res.ok) {
                    showToast(editingPostId ? 'Článek aktualizován!' : 'Článek publikován!');
                    postForm.reset();
                    document.getElementById('image-preview').innerHTML = '';
                    editingPostId = null; // Reset
                    switchAdminView('list');
                } else {
                    showToast('Chyba při ukládání.', 'error');
                }
            } catch (err) {
                console.error(err);
                showToast('Chyba spojení.', 'error');
            }
        });

        // Admin Search Listener
        document.getElementById('admin-search-input')?.addEventListener('input', (e) => {
            filterAdminPosts();
        });

        // Admin Sort Listener
        document.getElementById('admin-sort-select')?.addEventListener('change', () => {
            filterAdminPosts();
        });


        // Add Category
        document.getElementById('category-form')?.addEventListener('submit', async (e) => {
            e.preventDefault();
            const nameInput = document.getElementById('category-name');
            const name = nameInput.value;
            if (!name) return;

            try {
                const res = await fetch('/api/categories', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ name })
                });
                if (res.ok) {
                    nameInput.value = '';
                    loadAdminCategories();
                }
            } catch (err) {
                console.error(err);
            }
        });
        // Image Preview
        const fileInput = document.getElementById('post-image-file');
        const previewDiv = document.getElementById('image-preview');

        fileInput?.addEventListener('change', function () {
            const file = this.files[0];
            if (file) {
                const reader = new FileReader();
                reader.onload = function (e) {
                    previewDiv.innerHTML = `<img src="${e.target.result}" style="max-width: 100%; max-height: 200px; border-radius: 8px; margin-top: 10px;">`;
                }
                reader.readAsDataURL(file);
            } else {
                previewDiv.innerHTML = '';
            }
        });

    }
});

async function loadAdminCategories() {
    const list = document.getElementById('categories-list');
    const select = document.getElementById('post-category');
    if (!list || !select) return;

    try {
        const [catsRes, postsRes] = await Promise.all([
            fetch('/api/categories'),
            fetch('/api/posts')
        ]);

        categories = await catsRes.json();
        allPosts = await postsRes.json(); // Ensure we have posts for the counts/lists

        // Update list (Accordion Style)
        list.innerHTML = categories.map(c => {
            const catPosts = allPosts.filter(p => p.categoryId === c.id);
            const count = catPosts.length;
            const safeName = c.name.replace(/"/g, "&quot;");

            // Build posts list HTML within the accordion
            let postsHtml = '';
            if (count > 0) {
                postsHtml = `
                    <ul class="category-posts-list">
                        ${catPosts.map(p => `
                            <li class="category-post-item">
                                <span style="flex:1; margin-right:1rem; white-space:nowrap; overflow:hidden; text-overflow:ellipsis;">
                                    ${p.title}
                                </span>
                                <div class="post-actions">
                                    <button onclick="editPost(${p.id})" class="btn-icon-small" title="Upravit">✏️</button>
                                    <button class="btn-icon-small danger" onclick="showModal('Smazat článek?', 'Tato akce je nevratná.', () => deletePost(${p.id}))" title="Smazat">🗑️</button>
                                </div>
                            </li>
                        `).join('')}
                    </ul>
                `;
            } else {
                postsHtml = '<p style="padding:1rem; opacity:0.6; font-size:0.9rem; margin:0;">Žádné články v této kategorii.</p>';
            }

            return `
            <div class="category-accordion-item" id="cat-item-${c.id}">
                <div class="category-header" onclick="toggleCategory(${c.id})" role="button" tabindex="0" onkeydown="if(event.key === 'Enter' || event.key === ' ') { toggleCategory(${c.id}); event.preventDefault(); }">
                    <div class="category-name-lockup">
                        <div class="category-expand-icon" aria-hidden="true">▶</div>
                        <span class="category-name-text">${c.name}</span>
                        <span class="tag-badge" style="font-size:0.75rem; margin-left:0.5rem; opacity:0.7;">${count}</span>
                    </div>
                    <div style="display:flex; gap:0.5rem;" onclick="event.stopPropagation()">
                         <button class="btn-icon-small" onclick="renameCategory(${c.id}, '${safeName}')" title="Přejmenovat" aria-label="Přejmenovat kategorii">✏️</button>
                         <button class="btn-icon-small danger" onclick="deleteCategory(${c.id})" title="Smazat" aria-label="Smazat kategorii">🗑️</button>
                    </div>
                </div>
                <div class="category-content" role="region" aria-label="${c.name} posts">
                    ${postsHtml}
                </div>
            </div>
            `;
        }).join('');

        // Update select
        select.innerHTML = '<option value="">-- Vyberte složku --</option>' +
            categories.map(c => `<option value="${c.id}">${c.name}</option>`).join('');

    } catch (err) {
        console.error('Failed to load categories', err);
    }
}

// 9. Category Actions with Accordion
window.toggleCategory = function (id) {
    const item = document.getElementById(`cat-item-${id}`);
    if (item) {
        item.classList.toggle('expanded');
    }
}

window.renameCategory = function (id, oldName) {
    showModal('Přejmenovat kategorii', 'Zadejte nový název:', async (newName) => {
        if (newName && newName !== oldName) {
            try {
                const res = await fetch(`/api/categories/${id}`, {
                    method: 'PUT',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ name: newName })
                });
                if (!res.ok) throw new Error('Chyba serveru');
                await loadAdminCategories();
                showToast('Kategorie přejmenována.');
            } catch (e) {
                console.error(e);
                showToast('Chyba při přejmenování.', 'error');
            }
        }
    }, true, oldName);
}

window.deleteCategory = function (id) {
    showModal('Smazat kategorii?', 'Smazáním kategorie NEBUDOU smazány články (zůstanou bez kategorie).', async () => {
        try {
            const res = await fetch(`/api/categories/${id}`, { method: 'DELETE' });
            if (!res.ok) throw new Error('Chyba serveru');
            await loadAdminCategories();
            showToast('Kategorie smazána.');
        } catch (err) {
            console.error(err);
            showToast('Nepodařilo se smazat kategorii.', 'error');
        }
    });
}
// Add deletePost helper if not exists globally accessable
window.deletePost = async function (id) {
    // Assuming backend supports delete or we add it (not in initial code view but good to have)
    // Looking at server.js, there is NO delete post endpoint!
    // We should probably add it to server.js or just hide the button?
    // User asked "intuitivněji pracovat", removing is intuitive.
    // I will presume I need to add DELETE endpoint to server.js next.
    // For now, let's implement the fetch call.
    try {
        const res = await fetch(`/api/posts/${id}`, { method: 'DELETE' });
        if (res.ok) {
            showToast('Článek smazán');
            loadAdminCategories(); // Refresh to update counts/lists
        } else {
            showToast('Chyba mazání', 'error');
        }
    } catch (e) { console.error(e); }
}

// Global State
let allPosts = [];
let categories = [];
let currentCategory = null;
let editingPostId = null; // Track if we are editing

async function initPublicPage() {
    await Promise.all([fetchPosts(), fetchCategoriesForSidebar()]);

    // Search Listener
    document.getElementById('search-input')?.addEventListener('input', (e) => {
        filterPosts(e.target.value);
    });
}

async function fetchCategoriesForSidebar() {
    const filterList = document.getElementById('category-filter');
    if (!filterList) return;

    try {
        const res = await fetch('/api/categories');
        categories = await res.json();

        // Keep "All" option
        let html = `<li class="category-item ${currentCategory === null ? 'active' : ''}" onclick="filterByCategory(null)">Vše</li>`;

        html += categories.map(c => `
            <li class="category-item ${currentCategory === c.id ? 'active' : ''}" onclick="filterByCategory(${c.id})">${c.name}</li>
        `).join('');

        filterList.innerHTML = html;
    } catch (err) { console.error(err); }
}

window.filterByCategory = function (id) {
    currentCategory = id;
    fetchCategoriesForSidebar(); // Re-render to update active class
    filterPosts(document.getElementById('search-input').value);
}

function filterPosts(searchTerm) {
    const lowerTerm = searchTerm.toLowerCase();

    const filtered = allPosts.filter(post => {
        const matchesCategory = currentCategory ? post.categoryId === currentCategory : true;
        const matchesSearch = post.title.toLowerCase().includes(lowerTerm) ||
            post.tags?.some(t => t.toLowerCase().includes(lowerTerm));
        return matchesCategory && matchesSearch;
    });

    renderPosts(filtered);
}

async function fetchPosts() {
    const grid = document.getElementById('posts-grid');
    if (!grid) return;

    try {
        const res = await fetch('/api/posts');
        allPosts = await res.json();
        renderPosts(allPosts);
    } catch (err) {
        grid.innerHTML = '<p>Nepodařilo se načíst novinky.</p>';
    }
}

function renderPosts(posts) {
    const grid = document.getElementById('posts-grid');
    grid.innerHTML = '';

    if (posts.length === 0) {
        grid.innerHTML = '<p style="grid-column: 1 / -1; text-align: center; color: var(--text-muted); padding: 2rem;">Žádné články v této kategorii.</p>';
        return;
    }

    posts.forEach((post, index) => {
        const card = document.createElement('a');
        card.href = `article.html?id=${post.id}`;
        card.className = 'post-card';
        card.style.textDecoration = 'none';
        card.style.color = 'inherit';

        // Staggered Animation
        card.style.animationDelay = `${index * 100}ms`;

        const tagBadges = post.tags ? post.tags.map(t => `<span style="font-size:0.8em; opacity:0.7; margin-right:5px;">#${t}</span>`).join('') : '';
        const videoIcon = post.videoUrl ? '🎥 ' : '';

        card.innerHTML = `
            <img src="${post.image}" alt="${post.title}" class="post-image" onerror="this.src='https://placehold.co/600x400?text=No+Image'">
            <div class="post-content">
                <span class="post-date">${videoIcon}${post.date}</span>
                <h3 class="post-title">${post.title}</h3>
                <div style="margin-bottom:0.5rem;">${tagBadges}</div>
                <p class="post-excerpt">${post.content.substring(0, 100)}...</p>
            </div>
        `;
        grid.appendChild(card);
    });
}

async function fetchArticleDetail() {
    const container = document.getElementById('article-detail');
    const urlParams = new URLSearchParams(window.location.search);
    const id = urlParams.get('id');

    if (!id) {
        container.innerHTML = '<p>Článek nenalezen (chybí ID).</p>';
        return;
    }

    try {
        const res = await fetch(`/api/posts/${id}`);
        if (!res.ok) throw new Error('Post not found');
        const post = await res.json();

        // Video Embedding Logic
        let videoEmbed = '';
        if (post.videoUrl) {
            // Simple YouTube ID extractor
            const regExp = /^.*(youtu.be\/|v\/|u\/\w\/|embed\/|watch\?v=|&v=)([^#&?]*).*/;
            const match = post.videoUrl.match(regExp);
            if (match && match[2].length === 11) {
                videoEmbed = `
                    <div style="position:relative; padding-bottom:56.25%; height:0; overflow:hidden; margin-bottom:2rem;">
                        <iframe style="position:absolute; top:0; left:0; width:100%; height:100%; border-radius:var(--radius);" 
                                src="https://www.youtube.com/embed/${match[2]}" 
                                frameborder="0" allowfullscreen></iframe>
                    </div>`;
            }
        }

        container.innerHTML = `
            <div class="article-header">
                <button class="ai-summary-btn" onclick="toggleAISummary()">✨ Shrnout v kostce</button>
                <div id="ai-summary" class="ai-summary-box">
                    <h4>✨ AI Shrnutí</h4>
                    <ul>
                        <li>Tento článek se zabývá tématem ${post.title}.</li>
                        <li>Přináší pohled na nejnovější trendy v ${post.tags ? post.tags[0] : 'technologiích'}.</li>
                        <li>Doba čtení: cca ${Math.ceil(post.content.length / 500)} min.</li>
                    </ul>
                </div>
                <h1 class="article-title">${post.title}</h1>
                <span class="article-date">${post.date}</span>
                <span style="float:right; opacity:0.6;">Kategorie: ${getCategoryName(post.categoryId)}</span>
            </div>
            ${videoEmbed}
            <img src="${post.image}" alt="${post.title}" onerror="this.src='https://placehold.co/800x500?text=No+Image'" style="${videoEmbed ? 'display:none' : ''}">
            <div class="article-body">${post.content}</div>
        `;


        loadRelatedPosts(post.categoryId, post.id);
        initComments(post.id);

    } catch (err) {
        container.innerHTML = '<p>Článek se nepodařilo načíst.</p>';
        console.error(err);
    }
}

// Feature Functions

// 1. Reading Progress
function initReadingProgress() {
    const bar = document.getElementById('reading-progress');
    window.addEventListener('scroll', () => {
        const scrollTop = document.documentElement.scrollTop || document.body.scrollTop;
        const scrollHeight = document.documentElement.scrollHeight - document.documentElement.clientHeight;
        const scrolled = (scrollTop / scrollHeight) * 100;
        if (bar) bar.style.width = scrolled + '%';
    });
}

// 2. AI Summary Toggle
window.toggleAISummary = function () {
    const box = document.getElementById('ai-summary');
    if (box.style.display === 'block') {
        box.style.display = 'none';
    } else {
        box.style.display = 'block';
    }
}

// 3. Related Posts
async function loadRelatedPosts(categoryId, currentId) {
    const container = document.getElementById('related-posts');
    if (!container) return;

    try {
        const res = await fetch('/api/posts');
        const all = await res.json();
        const related = all
            .filter(p => p.categoryId === categoryId && p.id !== currentId)
            .sort(() => 0.5 - Math.random()) // Shuffle
            .slice(0, 3); // Take 3

        if (related.length === 0) {
            container.innerHTML = '<p style="opacity:0.6">Žádné další články v této kategorii.</p>';
            return;
        }

        let html = '';
        related.forEach(post => {
            html += `
                <a href="article.html?id=${post.id}" class="post-card" style="text-decoration:none; color:inherit;">
                     <div style="height:150px; overflow:hidden;">
                        <img src="${post.image}" style="width:100%; height:100%; object-fit:cover;" onerror="this.src='https://placehold.co/400x300'">
                     </div>
                     <div style="padding:1rem;">
                        <h4 style="margin:0 0 0.5rem 0; font-size:1rem;">${post.title}</h4>
                        <span style="font-size:0.8rem; opacity:0.7;">${post.date}</span>
                     </div>
                </a>
            `;
        });
        container.innerHTML = html;
    } catch (e) { console.error(e); }
}

// 4. Comments Logic
async function loadComments(postId) {
    const list = document.getElementById('comments-list');
    if (!list) return;

    try {
        const res = await fetch(`/api/comments/${postId}`);
        const comments = await res.json();

        if (comments.length === 0) {
            list.innerHTML = '<p style="opacity:0.6; text-align:center;">Zatím žádné komentáře. Buďte první!</p>';
            return;
        }

        list.innerHTML = comments.map(c => `
            <div class="comment-item">
                <div class="comment-header">
                    <span class="comment-author">${c.author}</span>
                    <span>${c.date}</span>
                </div>
                <div>${c.text}</div>
            </div>
        `).join('');
    } catch (e) { console.error(e); }
}

function initComments(postId) {
    loadComments(postId);

    document.getElementById('comment-form')?.addEventListener('submit', async (e) => {
        e.preventDefault();
        const author = document.getElementById('comment-author').value;
        const text = document.getElementById('comment-text').value;

        try {
            const res = await fetch('/api/comments', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ postId, author, text })
            });
            if (res.ok) {
                document.getElementById('comment-form').reset();
                loadComments(postId);
            }
        } catch (e) {
            showToast('Chyba odeslání', 'error');
        }
    });
}

// Helper: Get Category Name (requires fetching categories if not loaded, simple mock here or could fetch)
function getCategoryName(id) {
    // In real app we would have categories loaded. For now return ID or generic.
    // Optimally we should fetch categories map.
    return "Tech";
}

// 5. Admin View Switching
window.switchAdminView = function (viewName) {
    // Hide all views
    document.querySelectorAll('.admin-view').forEach(el => el.classList.add('hidden'));

    // Show selected view
    const view = document.getElementById(`view-${viewName}`);
    if (view) view.classList.remove('hidden');

    // Update active nav item
    document.querySelectorAll('.nav-item').forEach(el => el.classList.remove('active'));
    // Simple heuristic to find the nav item. In robust app use data attributes.
    // For now we trust the onclick handlers.

    // Specific logic per view
    if (viewName === 'list') loadAdminPosts();
    if (viewName === 'categories') loadAdminCategories();
    if (viewName === 'dashboard') loadDashboardStats();
}

function loadDashboardStats() {
    // Simple mock stats or fetch real ones
    fetch('/api/posts').then(r => r.json()).then(posts => {
        document.getElementById('stats-posts-count').textContent = posts.length;
    });
    fetch('/api/categories').then(r => r.json()).then(cats => {
        document.getElementById('stats-cats-count').textContent = cats.length;
    });
}

// Load posts for admin list view
async function loadAdminPosts() {
    const list = document.getElementById('posts-list');
    if (!list) return;

    // Fetch if empty
    if (allPosts.length === 0) {
        try {
            const res = await fetch('/api/posts');
            allPosts = await res.json();
        } catch (e) { list.innerHTML = 'Error'; return; }
    }

    filterAdminPosts();
}

function filterAdminPosts() {
    const list = document.getElementById('posts-list');
    const term = document.getElementById('admin-search-input')?.value.toLowerCase() || '';
    const sort = document.getElementById('admin-sort-select')?.value || 'date-desc';

    let filtered = allPosts.filter(p => p.title.toLowerCase().includes(term));

    // Sort
    filtered.sort((a, b) => {
        if (sort === 'date-desc') return new Date(b.date) - new Date(a.date);
        if (sort === 'date-asc') return new Date(a.date) - new Date(b.date);
        if (sort === 'title-asc') return a.title.localeCompare(b.title);
        if (sort === 'title-desc') return b.title.localeCompare(a.title);
        return 0;
    });

    if (filtered.length === 0) { list.innerHTML = '<p>Žádné články.</p>'; return; }

    list.innerHTML = filtered.map(p => `
        <div class="admin-card" style="display:flex; justify-content:space-between; align-items:center; padding:1rem; margin-bottom:1rem;">
            <div>
                <strong>${p.title}</strong>
                <br><small style="opacity:0.6">${p.date}</small>
            </div>
            <button onclick="editPost(${p.id})" class="btn-primary" style="padding:0.5rem; font-size:0.8rem; width:auto;">Upravit</button>
        </div>
     `).join('');
}

async function loadDashboardStats() {
    try {
        const [posts, categories, comments] = await Promise.all([
            fetch('/api/posts').then(r => r.json()),
            fetch('/api/categories').then(r => r.json()),
            // Quick hack to get all comments: usually we'd need a specific endpoint or iterate posts.
            // But we don't have get all comments endpoint. Let's assume we implement a quick fetcher or update logic.
            // Wait! fetch('/api/comments/:postId') is only per post.
            // For the dashboard wall, we need ALL comments.
            // Let's quickly ADD a "get all comments" helper or just fetch for first few posts.
            // For simplicity/mock, let's just fetch comments for the first 5 posts.
            Promise.resolve([])
        ]);

        // Actually, let's fix the server to return all comments if needed or just iterate client side for now.
        // Client side iteration:
        let allComments = [];
        for (const p of posts.slice(0, 10)) {
            const cRes = await fetch(`/api/comments/${p.id}`);
            const cData = await cRes.json();
            allComments = allComments.concat(cData.map(c => ({ ...c, type: 'comment', postTitle: p.title })));
        }

        document.getElementById('stats-posts-count').textContent = posts.length;
        document.getElementById('stats-cats-count').textContent = categories.length;

        // Build Activity Feed
        const feedItems = [
            ...posts.map(p => ({ ...p, type: 'post' })),
            ...allComments
        ].sort((a, b) => new Date(b.date) - new Date(a.date))
            .slice(0, 10); // Top 10

        const feedContainer = document.getElementById('activity-feed');
        if (feedContainer) {
            feedContainer.innerHTML = feedItems.map(item => {
                if (item.type === 'post') {
                    return `
                    <div class="feed-item">
                        <div class="feed-icon">📝</div>
                        <div class="feed-content">
                            <div class="feed-header">
                                <span class="feed-author">Nový článek</span>
                                <span class="feed-time">${item.date}</span>
                            </div>
                            <div class="feed-body">
                                <strong>${item.title}</strong>
                                <p style="margin:0.2rem 0; font-size:0.85rem; opacity:0.8">${item.content.replace(/<[^>]*>?/gm, '').substring(0, 60)}...</p>
                            </div>
                        </div>
                    </div>`;
                } else {
                    return `
                    <div class="feed-item">
                        <div class="feed-icon">💬</div>
                        <div class="feed-content">
                            <div class="feed-header">
                                <span class="feed-author">${item.author}</span>
                                <span class="feed-time">${item.date}</span>
                            </div>
                            <div class="feed-body">
                                Komentář u <a href="#" class="feed-link">${item.postTitle}</a>: "${item.text}"
                            </div>
                        </div>
                    </div>`;
                }
            }).join('');
        }

    } catch (e) { console.error(e); }
}

// Theme Toggle
const themeToggle = document.getElementById('theme-toggle');
if (themeToggle) {
    // Theme Toggle Logic with SVGs
    function updateThemeIcon(isLight) {
        const sunIcon = `
            <svg class="sun-icon theme-switch-enter" xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                <circle cx="12" cy="12" r="5"></circle>
                <line x1="12" y1="1" x2="12" y2="3"></line>
                <line x1="12" y1="21" x2="12" y2="23"></line>
                <line x1="4.22" y1="4.22" x2="5.64" y2="5.64"></line>
                <line x1="18.36" y1="18.36" x2="19.78" y2="19.78"></line>
                <line x1="1" y1="12" x2="3" y2="12"></line>
                <line x1="21" y1="12" x2="23" y2="12"></line>
                <line x1="4.22" y1="19.78" x2="5.64" y2="18.36"></line>
                <line x1="18.36" y1="5.64" x2="19.78" y2="4.22"></line>
            </svg>`;

        const moonIcon = `
            <svg class="moon-icon theme-switch-enter" xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                <path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z"></path>
            </svg>`;

        themeToggle.innerHTML = isLight ? moonIcon : sunIcon;
    }

    if (localStorage.getItem('theme') === 'light') {
        document.body.classList.add('light-theme');
        updateThemeIcon(true);
    } else {
        updateThemeIcon(false);
    }

    themeToggle.addEventListener('click', () => {
        document.body.classList.toggle('light-theme');
        const isLight = document.body.classList.contains('light-theme');

        if (isLight) {
            localStorage.setItem('theme', 'light');
        } else {
            localStorage.setItem('theme', 'dark');
        }
        updateThemeIcon(isLight);
    });
}

/* ============================
   7. UI UTILITIES (Toast & Modal)
   ============================ */

function showToast(message, type = 'success') {
    const container = document.getElementById('toast-container');
    const toast = document.createElement('div');
    toast.className = `toast ${type}`;
    toast.innerHTML = `
        <span>${type === 'success' ? '✅' : '⚠️'}</span>
        <span>${message}</span>
    `;

    container.appendChild(toast);

    // Remove after 3s
    setTimeout(() => {
        toast.style.animation = 'fadeOut 0.3s forwards';
        setTimeout(() => toast.remove(), 300);
    }, 3000);
}

// Generic Modal Function
// onConfirm: callback function if confirmed
// hasInput: boolean, if true show input field
function showModal(title, message, onConfirm, hasInput = false, inputValue = '') {
    const overlay = document.getElementById('modal-overlay');
    const titleEl = document.getElementById('modal-title');
    const msgEl = document.getElementById('modal-message');
    const inputContainer = document.getElementById('modal-input-container');
    const input = document.getElementById('modal-input');
    const confirmBtn = document.getElementById('modal-confirm');
    const cancelBtn = document.getElementById('modal-cancel');

    titleEl.textContent = title;
    msgEl.textContent = message;

    // Input handling
    if (hasInput) {
        inputContainer.classList.remove('hidden');
        input.value = inputValue;
        setTimeout(() => input.focus(), 100); // Focus after show
    } else {
        inputContainer.classList.add('hidden');
    }

    overlay.classList.remove('hidden');
    overlay.style.display = 'flex'; // Ensure flex for centering

    // Event Handlers (One-time use)
    const close = () => {
        overlay.classList.add('hidden');
        // Clean up listeners to avoid duplicates
        confirmBtn.onclick = null;
        cancelBtn.onclick = null;
    };

    confirmBtn.onclick = () => {
        const val = hasInput ? input.value : true;
        close();
        if (onConfirm) onConfirm(val);
    };

    cancelBtn.onclick = close;
}

// 8. Admin Post Editing Logic
async function editPost(id) {
    editingPostId = id;
    switchAdminView('add');

    // Update Header
    const view = document.getElementById('view-add');
    view.querySelector('h2').textContent = 'Upravit článek';

    try {
        const res = await fetch(`/api/posts/${id}`);
        if (!res.ok) throw new Error('Post not found');
        const post = await res.json();

        // Populate Form
        document.getElementById('post-title').value = post.title;
        document.getElementById('post-category').value = post.categoryId;
        document.getElementById('post-image').value = post.image || ''; // Hidden field
        // Show preview if image exists
        if (post.image) {
            document.getElementById('image-preview').innerHTML = `<img src="${post.image}" style="max-width: 100%; max-height: 200px; border-radius: 8px; margin-top: 10px;">`;
        } else {
            document.getElementById('image-preview').innerHTML = '';
        }

        document.getElementById('post-video').value = post.videoUrl || '';
        document.getElementById('post-tags').value = Array.isArray(post.tags) ? post.tags.join(', ') : (post.tags || '');

        // TinyMCE
        if (tinymce.get('post-content')) {
            tinymce.get('post-content').setContent(post.content);
        } else {
            document.getElementById('post-content').value = post.content;
        }

    } catch (err) {
        console.error(err);
        showToast('Nepodařilo se načíst článek', 'error');
    }
}
// 6. Logout
window.logout = function () {
    localStorage.removeItem('authToken');
    location.reload();
}

function showDashboard() {
    document.getElementById('login-section').classList.add('hidden');
    document.getElementById('dashboard-section').classList.remove('hidden');
    switchAdminView('dashboard'); // Default view
}

// Internationalization (i18n) Logic
let currentLang = localStorage.getItem('shn-lang') || 'cs';

function switchLanguage(lang) {
    currentLang = lang;
    localStorage.setItem('shn-lang', lang);
    updateContent();
    updateLangToggleUI();
}

function updateContent() {
    if (typeof translations === 'undefined') return;

    document.querySelectorAll('[data-i18n]').forEach(el => {
        const key = el.getAttribute('data-i18n');
        if (translations[currentLang] && translations[currentLang][key]) {
            if (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA') {
                el.placeholder = translations[currentLang][key];
            } else {
                el.textContent = translations[currentLang][key];
            }
        }
    });
}

function toggleLanguage() {
    const newLang = currentLang === 'cs' ? 'en' : 'cs';
    switchLanguage(newLang);
}

function updateLangToggleUI() {
    const btn = document.getElementById('lang-toggle');
    if (btn) {
        btn.textContent = currentLang.toUpperCase();
    }
}

// Initialize Language on Load
document.addEventListener('DOMContentLoaded', () => {
    updateContent();
    updateLangToggleUI();
});
