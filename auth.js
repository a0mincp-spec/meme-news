// API Authentication Logic for Top Bar
// Global socket
window.socket = io();

document.addEventListener('DOMContentLoaded', async () => {
    const topBarLinks = document.getElementById('topbar-auth');
    let currentUser = null;

    try {
        const res = await fetch('/api/check-auth');
        const data = await res.json();
        if (res.ok && data.authenticated) {
            currentUser = data.username;
        }
    } catch (e) {
        console.error("Auth check failed:", e);
    }
    
    if (currentUser) {
        window.currentUser = currentUser;
        window.socket.emit('register_user', currentUser);

        // User is logged in
        const uploadAction = document.getElementById('upload-action-container');
        const navUploadItem = document.getElementById('nav-upload-item');
        if (uploadAction) uploadAction.style.display = 'block';
        if (navUploadItem) navUploadItem.style.display = 'list-item';

        if (topBarLinks) {
            topBarLinks.innerHTML = `
                <span id="btn-open-friends" style="color: var(--text-secondary); cursor: pointer; margin-right: 1rem;"><i class="ph ph-users"></i> მეგობრები</span>
                <span style="color: var(--brand-primary); font-weight: 600;"><i class="ph ph-user"></i> ${currentUser}</span>
                <span><a href="#" id="logout-btn" style="color: var(--text-secondary);">გამოსვლა</a></span>
            `;
            
            document.getElementById('logout-btn').addEventListener('click', async (e) => {
                e.preventDefault();
                await fetch('/api/logout', { method: 'POST' });
                window.location.reload(); // Refresh to update ui
            });
        }
    } else {
        // Not logged in
        if (topBarLinks) {
            topBarLinks.innerHTML = `
                <span><a href="login.html">შესვლა</a></span>
                <span><a href="register.html">რეგისტრაცია</a></span>
            `;
        }
    }

    // Dispatch custom event so other scripts know auth is ready
    document.dispatchEvent(new CustomEvent('authReady', { 
        detail: { authenticated: !!currentUser, username: currentUser } 
    }));
});
