// Utility to safely get current user from window object
const getCurrentUser = () => window.currentUser || null;

document.addEventListener('DOMContentLoaded', () => {
    // === MEMES LOGIC ===
    const memeGallery = document.getElementById('meme-gallery');
    
    // Load existing memes from API
    const loadMemes = async () => {
        try {
            const res = await fetch('/api/memes');
            const data = await res.json();
            memeGallery.innerHTML = '';
            data.forEach(meme => {
                memeGallery.appendChild(createMemeCard(meme));
            });
        } catch (e) {
            console.error("Failed to load memes:", e);
        }
    };

    // Create a single meme card element
    const createMemeCard = (meme) => {
        const currentUser = getCurrentUser();
        const card = document.createElement('div');
        card.className = 'meme-card';
        card.dataset.id = meme.id;
        card.style.background = 'var(--bg-surface-elevated)';
        card.style.borderRadius = 'var(--radius-md)';
        card.style.overflow = 'hidden';
        card.style.border = '1px solid var(--border-subtle)';
        
        const likesCount = meme.likes ? meme.likes.length : 0;
        const isLikedByMe = meme.likes && currentUser && meme.likes.includes(currentUser);
        const heartClass = isLikedByMe ? 'ph-fill ph-heart' : 'ph ph-heart';
        const heartColor = isLikedByMe ? 'var(--brand-primary)' : 'var(--text-secondary)';

        let commentsHTML = '';
        if (meme.comments && meme.comments.length > 0) {
            commentsHTML = meme.comments.map(c => `
                <div style="margin-bottom: 0.5rem; font-size: 0.9rem;">
                    <strong style="color: var(--brand-primary);">${c.author}:</strong> 
                    <span style="color: var(--text-primary);">${c.text}</span>
                </div>
            `).join('');
        }

        const commentInputHTML = currentUser ? `
            <div style="display: flex; gap: 0.5rem; margin-top: 1rem; border-top: 1px solid var(--border-subtle); padding-top: 1rem;">
                <input type="text" class="comment-input" placeholder="დააკომენტარე..." style="flex:1; padding: 0.5rem; background: var(--bg-surface); border: 1px solid var(--border-strong); color: white; border-radius: var(--radius-sm);">
                <button class="btn-comment btn-subscribe" style="padding: 0 1rem; border: none; border-radius: var(--radius-sm); cursor: pointer;">გაგზავნა</button>
            </div>
        ` : `<div style="margin-top: 1rem; font-size: 0.8rem; color: var(--text-secondary);">კომენტარის დასატოვებლად გაიარეთ ავტორიზაცია.</div>`;

        const dateStr = meme.timestamp ? new Date(meme.timestamp).toLocaleString('ka-GE') : 'ახლახანს';

        card.innerHTML = `
            <img src="${meme.url}" alt="${meme.title}" style="width: 100%; height: 300px; object-fit: cover;">
            <div style="padding: 1.5rem;">
                <div style="display: flex; justify-content: space-between; align-items: flex-start; margin-bottom: 0.5rem;">
                    <h3 style="color: white; margin: 0;">${meme.title || 'უსათაურო'}</h3>
                    <div style="display: flex; gap: 0.5rem;">
                        <button class="share-btn" data-id="${meme.id}" style="background: none; border: none; color: var(--text-secondary); cursor: pointer; font-size: 1.2rem;">
                            <i class="ph ph-share-network"></i>
                        </button>
                        ${currentUser === meme.author ? `
                            <button class="delete-btn" data-id="${meme.id}" style="background: none; border: none; color: #ef4444; cursor: pointer; font-size: 1.2rem;">
                                <i class="ph ph-trash"></i>
                            </button>
                        ` : ''}
                    </div>
                </div>
                <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 1rem;">
                    <div>
                        <p style="color: var(--text-secondary); font-size: 0.8rem; margin: 0;">ავტორი: <span style="color: var(--text-primary);">${meme.author}</span></p>
                        <p style="color: var(--text-secondary); font-size: 0.7rem; margin: 0;">${dateStr}</p>
                    </div>
                    <div style="display: flex; align-items: center; gap: 0.5rem; cursor: ${currentUser ? 'pointer' : 'default'};" class="like-btn">
                        <i class="${heartClass}" style="color: ${heartColor}; font-size: 1.5rem;"></i>
                        <span class="likes-count" style="color: var(--text-secondary); font-weight: 600;">${likesCount}</span>
                    </div>
                </div>
                
                <div class="comments-container" style="background: var(--bg-surface); border-radius: var(--radius-sm); padding: 1rem;">
                    <h4 style="color: var(--text-secondary); margin-bottom: 0.8rem; font-size: 0.9rem;">კომენტარები (${meme.comments ? meme.comments.length : 0})</h4>
                    <div class="comments-list" style="max-height: 150px; overflow-y: auto;">
                        ${commentsHTML || '<p style="color: var(--text-secondary); font-size: 0.85rem;">კომენტარები ჯერ არ არის.</p>'}
                    </div>
                </div>
                ${commentInputHTML}
            </div>
        `;

        // Like Event
        if (currentUser) {
            const likeBtn = card.querySelector('.like-btn');
            likeBtn.addEventListener('click', async () => {
                const res = await fetch(`/api/memes/${meme.id}/like`, { method: 'POST' });
                if(!res.ok && res.status === 401) {
                    alert('გთხოვთ შეხვიდეთ სისტემაში');
                }
            });

            const commentBtn = card.querySelector('.btn-comment');
            const commentInput = card.querySelector('.comment-input');
            if (commentBtn && commentInput) {
                const postComment = async () => {
                    const text = commentInput.value.trim();
                    if(!text) return;
                    commentInput.value = '';
                    await fetch(`/api/memes/${meme.id}/comment`, {
                        method: 'POST',
                        headers: { 'Content-Type': 'application/json' },
                        body: JSON.stringify({ text })
                    });
                };
                commentBtn.addEventListener('click', postComment);
                commentInput.addEventListener('keypress', (e) => {
                    if (e.key === 'Enter') postComment();
                });
            }

            const deleteBtn = card.querySelector('.delete-btn');
            if (deleteBtn) {
                deleteBtn.addEventListener('click', async () => {
                    if (confirm('ნამდვილად გსურთ პოსტის წაშლა?')) {
                        const res = await fetch(`/api/memes/${meme.id}`, { method: 'DELETE' });
                        if (!res.ok) {
                            const err = await res.json();
                            alert(err.error || 'წაშლის შეცდომა');
                        }
                    }
                });
            }
        }

        return card;
    };

    if (memeGallery) {
        // Wait for auth to be ready before loading memes, 
        // ensuring like/comment features show correctly for logged in users
        document.addEventListener('authReady', () => {
            loadMemes().then(() => {
                // Handle shared meme links (?meme=ID)
                const urlParams = new URL(window.location.href).searchParams;
                const sharedMemeId = urlParams.get('meme');
                if (sharedMemeId) {
                    setTimeout(() => {
                        const target = document.querySelector(`.meme-card[data-id="${sharedMemeId}"]`);
                        if (target) {
                            target.scrollIntoView({ behavior: 'smooth', block: 'center' });
                            target.style.outline = '2px solid var(--brand-primary)';
                            target.style.boxShadow = '0 0 30px var(--brand-glow)';
                            setTimeout(() => {
                                target.style.outline = '';
                                target.style.boxShadow = '';
                            }, 5000);
                        }
                    }, 500); // Wait for potential rendering lag
                }
            });
        });

        // Search Filter Logic
        const searchInput = document.getElementById('search-input');
        if (searchInput) {
            searchInput.addEventListener('input', (e) => {
                const term = e.target.value.toLowerCase();
                const cards = document.querySelectorAll('.meme-card');
                cards.forEach(card => {
                    const title = card.querySelector('h3').textContent.toLowerCase();
                    const author = card.querySelector('p span').textContent.toLowerCase();
                    if (title.includes(term) || author.includes(term)) {
                        card.style.display = 'block';
                    } else {
                        card.style.display = 'none';
                    }
                });
            });
        }
    }

    // === MODAL LOGIC (Upload Image) ===
    const uploadBtn = document.getElementById('btn-open-upload');
    const uploadModal = document.getElementById('upload-modal');
    const closeBtn = document.getElementById('close-upload-modal');
    const uploadForm = document.getElementById('meme-upload-form');
    const imageInput = document.getElementById('meme-file');
    const titleInput = document.getElementById('meme-title');
    const uploadError = document.getElementById('upload-error');

    if (uploadBtn) {
        uploadBtn.addEventListener('click', () => {
            uploadModal.style.display = 'flex';
        });
    }

    const navUploadBtn = document.getElementById('nav-btn-upload');
    if (navUploadBtn) {
        navUploadBtn.addEventListener('click', (e) => {
            e.preventDefault();
            uploadModal.style.display = 'flex';
        });
    }

    if (closeBtn) {
        closeBtn.addEventListener('click', () => {
            uploadModal.style.display = 'none';
        });
    }

    if (uploadForm) {
        uploadForm.addEventListener('submit', async (e) => {
            e.preventDefault();
            const file = imageInput.files[0];
            if (!file) {
                uploadError.style.display = 'block';
                uploadError.textContent = 'გთხოვთ აირჩიოთ სურათი';
                return;
            }

            const formData = new FormData();
            formData.append('image', file);
            if (titleInput.value) {
                formData.append('title', titleInput.value);
            }

            try {
                const btn = uploadForm.querySelector('button[type="submit"]');
                const originalText = btn.textContent;
                btn.disabled = true;
                btn.textContent = "იტვირთება...";

                const res = await fetch('/api/upload', {
                    method: 'POST',
                    body: formData
                });
                const data = await res.json();
                
                if (res.ok) {
                    uploadModal.style.display = 'none';
                    uploadForm.reset();
                    uploadError.style.display = 'none';
                } else {
                    uploadError.style.display = 'block';
                    uploadError.textContent = data.error || 'ატვირთვის შეცდომა';
                }
            } catch (err) {
                uploadError.style.display = 'block';
                uploadError.textContent = 'კავშირის შეცდომა სერვერთან';
            } finally {
                const btn = uploadForm.querySelector('button[type="submit"]');
                btn.disabled = false;
                btn.textContent = "ატვირთვა";
            }
        });
    }

    // Share Logic Helper
    const copyToClipboard = (text) => {
        const el = document.createElement('textarea');
        el.value = text;
        document.body.appendChild(el);
        el.select();
        document.execCommand('copy');
        document.body.removeChild(el);
        alert('ლინკი დაკოპირებულია!');
    };

    // Global listener for Share buttons
    document.body.addEventListener('click', (e) => {
        const shareBtn = e.target.closest('.share-btn');
        if (shareBtn) {
            const memeId = shareBtn.dataset.id;
            const shareUrl = `${window.location.origin}${window.location.pathname}?meme=${memeId}`; 
            copyToClipboard(shareUrl);
        }
    });

    // === FRIENDS MODAL LOGIC ===
    const friendsModal = document.getElementById('friends-modal');
    const closeFriendsBtn = document.getElementById('close-friends-modal');
    const tabMyFriends = document.getElementById('tab-my-friends');
    const tabAddFriends = document.getElementById('tab-add-friends');
    const friendsListContainer = document.getElementById('friends-list-container');

    const setActiveTab = (isActiveMyFriends) => {
        if(isActiveMyFriends) {
            tabMyFriends.style.background = 'var(--brand-primary)';
            tabMyFriends.style.color = 'white';
            tabAddFriends.style.background = 'var(--bg-surface-elevated)';
            tabAddFriends.style.color = 'var(--text-primary)';
            loadMyFriends();
        } else {
            tabAddFriends.style.background = 'var(--brand-primary)';
            tabAddFriends.style.color = 'white';
            tabMyFriends.style.background = 'var(--bg-surface-elevated)';
            tabMyFriends.style.color = 'var(--text-primary)';
            loadAddFriends();
        }
    }

    const loadMyFriends = async () => {
        friendsListContainer.innerHTML = '<p style="color: var(--text-secondary); text-align: center;">იტვირთება...</p>';
        try {
            const res = await fetch('/api/friends');
            const data = await res.json();
            
            let html = '';
            
            // Friend Requests
            if(data.requests && data.requests.length > 0) {
                html += `<h5 style="color: var(--text-primary); margin-bottom: 0.5rem;">გამოგზავნილი მოთხოვნები</h5>`;
                data.requests.forEach(req => {
                    html += `
                        <div style="display: flex; justify-content: space-between; align-items: center; background: var(--bg-surface-elevated); padding: 0.8rem; border-radius: var(--radius-sm); margin-bottom: 0.5rem; border: 1px solid var(--border-subtle);">
                            <span style="color: white; font-weight: 600;">${req}</span>
                            <button class="btn-subscribe accept-friend-btn" data-user="${req}" style="padding: 0.3rem 0.8rem; border: none; font-size: 0.8rem; cursor: pointer; border-radius: var(--radius-sm);">მიღება</button>
                        </div>
                    `;
                });
                html += `<hr style="border: 0; border-top: 1px solid var(--border-subtle); margin: 1rem 0;">`;
            }

            // My Friends
            html += `<h5 style="color: var(--text-primary); margin-bottom: 0.5rem;">შენი მეგობრები</h5>`;
            if(data.friends && data.friends.length > 0) {
                data.friends.forEach(f => {
                    html += `
                        <div style="background: var(--bg-surface-elevated); padding: 0.8rem; border-radius: var(--radius-sm); margin-bottom: 0.5rem; border: 1px solid var(--border-subtle); color: white; font-weight: 600;">
                            <i class="ph-fill ph-check-circle" style="color: #4ade80; margin-right: 0.5rem;"></i> ${f}
                        </div>
                    `;
                });
            } else {
                html += `<p style="color: var(--text-secondary); font-size: 0.9rem;">ჯერ მეგობრები არ გყავთ.</p>`;
            }

            friendsListContainer.innerHTML = html;

            // Bind accept buttons
            document.querySelectorAll('.accept-friend-btn').forEach(btn => {
                btn.addEventListener('click', async (e) => {
                    const fromUser = e.target.getAttribute('data-user');
                    await fetch('/api/friends/accept', {
                        method: 'POST',
                        headers: { 'Content-Type': 'application/json' },
                        body: JSON.stringify({ fromUser })
                    });
                    loadMyFriends(); // Reload
                });
            });

        } catch (e) {
            friendsListContainer.innerHTML = '<p style="color: red; text-align: center;">შეცდომა მეგობრების ჩატვირთვისას</p>';
        }
    };

    const loadAddFriends = async () => {
        friendsListContainer.innerHTML = '<p style="color: var(--text-secondary); text-align: center;">იტვირთება...</p>';
        try {
            const res = await fetch('/api/users');
            const data = await res.json();
            
            let html = '';
            if(data.length > 0) {
                data.forEach(user => {
                    // Check statuses
                    const me = getCurrentUser();
                    const isFriend = user.friends && user.friends.includes(me);
                    const isRequested = user.friendRequests && user.friendRequests.includes(me);

                    let actionHtml = '';
                    if(isFriend) {
                        actionHtml = `<span style="color: #4ade80; font-size: 0.85rem;"><i class="ph-fill ph-users"></i> მეგობარია</span>`;
                    } else if (isRequested) {
                        actionHtml = `<span style="color: var(--text-secondary); font-size: 0.85rem;"><i class="ph-fill ph-clock"></i> მოთხოვნა გაგზავნილია</span>`;
                    } else {
                        actionHtml = `<button class="btn-subscribe send-request-btn" data-user="${user.username}" style="padding: 0.3rem 0.8rem; border: none; font-size: 0.8rem; cursor: pointer; border-radius: var(--radius-sm);">+ დამატება</button>`;
                    }

                    html += `
                        <div style="display: flex; justify-content: space-between; align-items: center; background: var(--bg-surface-elevated); padding: 0.8rem; border-radius: var(--radius-sm); margin-bottom: 0.5rem; border: 1px solid var(--border-subtle);">
                            <span style="color: white; font-weight: 600;">${user.username}</span>
                            ${actionHtml}
                        </div>
                    `;
                });
            } else {
                html += `<p style="color: var(--text-secondary); text-align: center;">სხვა მომხმარებლები არ მოიძებნა.</p>`;
            }

            friendsListContainer.innerHTML = html;

            // Bind Request Buttons
            document.querySelectorAll('.send-request-btn').forEach(btn => {
                btn.addEventListener('click', async (e) => {
                    const toUser = e.target.getAttribute('data-user');
                    e.target.disabled = true;
                    e.target.textContent = 'მოთხოვნა გაიგზავნა';
                    e.target.style.background = 'var(--bg-surface)';
                    
                    await fetch('/api/friends/request', {
                        method: 'POST',
                        headers: { 'Content-Type': 'application/json' },
                        body: JSON.stringify({ toUser })
                    });
                });
            });

        } catch (e) {
            friendsListContainer.innerHTML = '<p style="color: red; text-align: center;">შეცდომა ჩატვირთვისას</p>';
        }
    };

    // Make modal global so auth.js can trigger it
    window.openFriendsModal = () => {
        if(friendsModal) {
            friendsModal.style.display = 'flex';
            setActiveTab(true);
        }
    };

    if(closeFriendsBtn) {
        closeFriendsBtn.addEventListener('click', () => {
            friendsModal.style.display = 'none';
        });
    }

    if(tabMyFriends) tabMyFriends.addEventListener('click', () => setActiveTab(true));
    if(tabAddFriends) tabAddFriends.addEventListener('click', () => setActiveTab(false));

    // Dynamic Binding for btn-open-friends (created in auth.js)
    document.body.addEventListener('click', (e) => {
        const btn = e.target.closest('#btn-open-friends');
        if(btn) window.openFriendsModal();
    });

    // === SOCKET.IO LOGIC ===
    if (window.socket) {
        window.socket.on('new_post', (meme) => {
            if (memeGallery) {
                // Prepend to top
                memeGallery.insertBefore(createMemeCard(meme), memeGallery.firstChild);
            }
        });

        window.socket.on('update_likes', ({ memeId, likes }) => {
            if(memeGallery) {
                const card = memeGallery.querySelector(`.meme-card[data-id="${memeId}"]`);
                if(card) {
                    const likesCountSpan = card.querySelector('.likes-count');
                    const icon = card.querySelector('.like-btn i');
                    const currentUser = getCurrentUser();
                    
                    if(likesCountSpan) likesCountSpan.textContent = likes.length;
                    
                    if(icon && currentUser) {
                        const isLiked = likes.includes(currentUser);
                        icon.className = isLiked ? 'ph-fill ph-heart' : 'ph ph-heart';
                        icon.style.color = isLiked ? 'var(--brand-primary)' : 'var(--text-secondary)';
                    }
                }
            }
        });

        window.socket.on('new_comment', ({ memeId, comment }) => {
            if(memeGallery) {
                const card = memeGallery.querySelector(`.meme-card[data-id="${memeId}"]`);
                if(card) {
                    const list = card.querySelector('.comments-list');
                    const header = card.querySelector('.comments-container h4');
                    
                    // Add new comment
                    const commentHTML = `
                        <div style="margin-bottom: 0.5rem; font-size: 0.9rem;">
                            <strong style="color: var(--brand-primary);">${comment.author}:</strong> 
                            <span style="color: var(--text-primary);">${comment.text}</span>
                        </div>
                    `;
                    
                    // If "No comments yet" is there, clear it
                    if(list.innerHTML.includes('ჯერ არ არის')) {
                        list.innerHTML = '';
                    }
                    
                    list.innerHTML += commentHTML;
                    list.scrollTop = list.scrollHeight; // auto scroll to bottom
                    
                    // Update count
                    const currentCount = (list.children.length) || 0;
                    if(header) header.textContent = `კომენტარები (${currentCount})`;
                }
            }
        });
        
        window.socket.on('meme_deleted', (memeId) => {
            if(memeGallery) {
                const card = memeGallery.querySelector(`.meme-card[data-id="${memeId}"]`);
                if(card) {
                    card.style.opacity = '0';
                    card.style.transform = 'scale(0.8)';
                    setTimeout(() => card.remove(), 300);
                }
            }
        });

        window.socket.on('friend_request', ({ from }) => {
            // Give a visual notification maybe via alert, or update friends modal if open
            alert(`შეტყობინება!\n${from}-მა გამოგიგზავნათ მეგობრობის მოთხოვნა.`);
            if(friendsModal && friendsModal.style.display === 'flex') {
                // Refresh if active
                if(tabMyFriends.style.background.includes('primary')) {
                    loadMyFriends();
                }
            }
        });
    }
});
