const express = require('express');
const multer = require('multer');
const cookieParser = require('cookie-parser');
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const http = require('http');
const { Server } = require('socket.io');

const app = express();
const server = http.createServer(app);
const io = new Server(server);

const PORT = 3000;

const DB_FILE = path.join(__dirname, 'users.json');
const SESSION_FILE = path.join(__dirname, 'sessions.json');
const MEMES_FILE = path.join(__dirname, 'memes.json');
const UPLOADS_DIR = path.join(__dirname, 'uploads');

// Initialize DBs if they don't exist
if (!fs.existsSync(DB_FILE)) fs.writeFileSync(DB_FILE, JSON.stringify([]));
if (!fs.existsSync(SESSION_FILE)) fs.writeFileSync(SESSION_FILE, JSON.stringify({}));
if (!fs.existsSync(MEMES_FILE)) fs.writeFileSync(MEMES_FILE, JSON.stringify([]));
if (!fs.existsSync(UPLOADS_DIR)) fs.mkdirSync(UPLOADS_DIR);

const readDB = (file) => {
    try {
        const content = fs.readFileSync(file, 'utf8');
        if (!content || content.trim() === '') return [];
        return JSON.parse(content);
    } catch (e) {
        console.error(`Error reading database file ${file}:`, e);
        return [];
    }
};
const writeDB = (file, data) => fs.writeFileSync(file, JSON.stringify(data, null, 2));

const hashPassword = (password) => {
    const salt = crypto.randomBytes(16).toString('hex');
    const hash = crypto.pbkdf2Sync(password, salt, 1000, 64, 'sha512').toString('hex');
    return `${salt}:${hash}`;
};

const verifyPassword = (password, storedHash) => {
    const [salt, key] = storedHash.split(':');
    const hash = crypto.pbkdf2Sync(password, salt, 1000, 64, 'sha512').toString('hex');
    return hash === key;
};

// Middleware
app.use(express.json({ limit: '100mb' }));
app.use(express.urlencoded({ limit: '100mb', extended: true }));
app.use(cookieParser());
app.use(express.static(__dirname));

// Socket Tracking
const userSockets = {};

io.on('connection', (socket) => {
    socket.on('register_user', (username) => {
        userSockets[username] = socket.id;
    });

    socket.on('disconnect', () => {
        // Remove socket from tracking on disconnect
        for (const [user, id] of Object.entries(userSockets)) {
            if (id === socket.id) {
                delete userSockets[user];
                break;
            }
        }
    });
});

// Auth Helper
const getAuthenticatedUser = (req) => {
    const sessionId = req.cookies.session;
    if (!sessionId) return null;
    const sessions = readDB(SESSION_FILE);
    return sessions[sessionId] || null;
};

// Multer setup
const storage = multer.diskStorage({
    destination: (req, file, cb) => cb(null, UPLOADS_DIR),
    filename: (req, file, cb) => {
        const ext = path.extname(file.originalname);
        const name = `meme_${Date.now()}_${Math.random().toString(36).substring(7)}${ext}`;
        cb(null, name);
    }
});
const upload = multer({ dest: UPLOADS_DIR, storage });

// ====== API ROUTES ======

// 1. Auth & Users
app.post('/api/register', (req, res) => {
    const { username, password } = req.body;
    if (!username || !password) return res.status(400).json({ error: 'შეიყვანეთ სახელი და პაროლი' });

    const users = readDB(DB_FILE);
    if (users.find(u => u.username === username)) return res.status(400).json({ error: 'ასეთი მომხმარებელი უკვე არსებობს!' });

    const newUser = { id: Date.now(), username, password: hashPassword(password), friends: [], friendRequests: [] };
    users.push(newUser);
    writeDB(DB_FILE, users);

    // Auto-login
    const sessionId = crypto.randomBytes(32).toString('hex');
    const sessions = readDB(SESSION_FILE);
    sessions[sessionId] = newUser.username;
    writeDB(SESSION_FILE, sessions);

    res.cookie('session', sessionId, { httpOnly: true, path: '/', sameSite: 'Strict' });
    res.status(201).json({ message: 'რეგისტრაცია წარმატებით დასრულდა!', username: newUser.username });
});

app.post('/api/reset-password', (req, res) => {
    const { username, newPassword } = req.body;
    if (!username || !newPassword) return res.status(400).json({ error: 'შეიყვანეთ სახელი და ახალი პაროლი' });

    let users = readDB(DB_FILE);
    const userIdx = users.findIndex(u => u.username === username);

    if (userIdx === -1) {
        return res.status(404).json({ error: 'მომხმარებელი ვერ მოიძებნა' });
    }

    users[userIdx].password = hashPassword(newPassword);
    writeDB(DB_FILE, users);

    res.json({ message: 'პაროლი წარმატებით შეიცვალა!' });
});

app.post('/api/login', (req, res) => {
    const { username, password } = req.body;
    const users = readDB(DB_FILE);
    const user = users.find(u => u.username === username);

    if (!user || !verifyPassword(password, user.password)) {
        return res.status(400).json({ error: 'არასწორი სახელი ან პაროლი' });
    }

    const sessionId = crypto.randomBytes(32).toString('hex');
    const sessions = readDB(SESSION_FILE);
    sessions[sessionId] = user.username;
    writeDB(SESSION_FILE, sessions);

    res.cookie('session', sessionId, { httpOnly: true, path: '/', sameSite: 'Strict' });
    res.json({ message: 'თქვენ წარმატებით შეხვედით სისტემაში', username: user.username });
});

app.post('/api/logout', (req, res) => {
    const sessionId = req.cookies.session;
    if (sessionId) {
        const sessions = readDB(SESSION_FILE);
        delete sessions[sessionId];
        writeDB(SESSION_FILE, sessions);
    }
    res.clearCookie('session');
    res.json({ message: 'თქვენ გამოხვედით სისტემიდან' });
});

app.get('/api/check-auth', (req, res) => {
    const username = getAuthenticatedUser(req);
    res.status(username ? 200 : 401).json({ authenticated: !!username, username });
});

app.get('/api/users', (req, res) => {
    const currentUser = getAuthenticatedUser(req);
    const users = readDB(DB_FILE);
    // Sanitize user list to not include passwords, map legacy fields, exclude current user
    const safeUsers = users
        .filter(u => u.username !== currentUser)
        .map(u => ({
            username: u.username,
            friends: u.friends || [],
            friendRequests: u.friendRequests || []
        }));
    res.json(safeUsers);
});

// 2. Friends System
app.post('/api/friends/request', (req, res) => {
    const fromUser = getAuthenticatedUser(req);
    const { toUser } = req.body;
    
    if (!fromUser) return res.status(401).json({ error: 'გთხოვთ გაიაროთ ავტორიზაცია' });
    if (!toUser) return res.status(400).json({ error: 'მიუთითეთ მომხმარებელი' });

    let users = readDB(DB_FILE);
    const targetIdx = users.findIndex(u => u.username === toUser);
    
    if (targetIdx === -1) return res.status(404).json({ error: 'მომხმარებელი არ მოიძებნა' });
    if (!users[targetIdx].friendRequests) users[targetIdx].friendRequests = [];

    if (!users[targetIdx].friendRequests.includes(fromUser)) {
        users[targetIdx].friendRequests.push(fromUser);
        writeDB(DB_FILE, users);

        // Real-time Notification
        const targetSocket = userSockets[toUser];
        if (targetSocket) {
            io.to(targetSocket).emit('friend_request', { from: fromUser });
        }
    }
    res.json({ message: 'მოთხოვნა გაიგზავნა' });
});

app.post('/api/friends/accept', (req, res) => {
    const currentUser = getAuthenticatedUser(req);
    const { fromUser } = req.body;
    
    if (!currentUser) return res.status(401).json({ error: 'გთხოვთ გაიაროთ ავტორიზაცია' });

    let users = readDB(DB_FILE);
    const currentIdx = users.findIndex(u => u.username === currentUser);
    const fromIdx = users.findIndex(u => u.username === fromUser);

    if (currentIdx === -1 || fromIdx === -1) return res.status(404).json({ error: 'მომხმარებელი არ მოიძებნა' });

    // Initialize arrays if legacy
    if (!users[currentIdx].friends) users[currentIdx].friends = [];
    if (!users[currentIdx].friendRequests) users[currentIdx].friendRequests = [];
    if (!users[fromIdx].friends) users[fromIdx].friends = [];

    // Accept process
    users[currentIdx].friendRequests = users[currentIdx].friendRequests.filter(u => u !== fromUser);
    if (!users[currentIdx].friends.includes(fromUser)) users[currentIdx].friends.push(fromUser);
    if (!users[fromIdx].friends.includes(currentUser)) users[fromIdx].friends.push(currentUser);

    writeDB(DB_FILE, users);
    res.json({ message: 'მეგობრობა მიღებულია' });
});

app.get('/api/friends', (req, res) => {
    const currentUser = getAuthenticatedUser(req);
    if (!currentUser) return res.status(401).json({ error: 'არაავტორიზებული' });

    const users = readDB(DB_FILE);
    const user = users.find(u => u.username === currentUser);
    if (!user) return res.status(404).json({ error: 'ვერ მოიძებნა' });

    res.json({
        friends: user.friends || [],
        requests: user.friendRequests || []
    });
});

// 3. Memes, Likes & Comments
app.post('/api/upload', upload.single('image'), (req, res) => {
    console.log('UPLOAD ATTEMPT:', { 
        headers: req.headers['content-type'],
        file: req.file ? { name: req.file.originalname, size: req.file.size } : 'NONE'
    });

    const username = getAuthenticatedUser(req);
    if (!username) {
        console.warn('UPLOAD FAILED: Unauthorized');
        return res.status(401).json({ error: 'გთხოვთ გაიაროთ ავტორიზაცია სურათის ასატვირთად' });
    }
    
    if (!req.file) {
        console.warn('UPLOAD FAILED: No file');
        return res.status(400).json({ error: 'სურათი სავალდებულოა' });
    }

    try {
        const memes = readDB(MEMES_FILE);
        
        const meme = {
            id: Date.now().toString(),
            url: `/uploads/${req.file.filename}`,
            title: req.body.title || 'Untitled',
            author: username,
            timestamp: new Date().toISOString(),
            likes: [],
            comments: []
        };
        
        memes.unshift(meme);
        writeDB(MEMES_FILE, memes);

        // Notify others of a new post!
        io.emit('new_post', meme);

        console.log('UPLOAD SUCCESS:', meme.id);
        res.status(201).json({ message: 'სურათი წარმატებით აიტვირთა!', meme });
    } catch (err) {
        console.error('UPLOAD CRITICAL ERROR:', err);
        res.status(500).json({ error: 'სურათის შენახვა ვერ მოხერხდა' });
    }
});

app.get('/api/memes', (req, res) => {
    const memes = readDB(MEMES_FILE);
    // Backward compatibility: inject empty likes/comments for older files
    const mapped = memes.map(m => ({
        ...m,
        likes: m.likes || [],
        comments: m.comments || []
    }));
    res.json(mapped);
});

app.post('/api/memes/:id/like', (req, res) => {
    const username = getAuthenticatedUser(req);
    if (!username) return res.status(401).json({ error: 'არაავტორიზებული' });

    let memes = readDB(MEMES_FILE);
    const memeIdx = memes.findIndex(m => String(m.id) === String(req.params.id));
    if (memeIdx === -1) return res.status(404).json({ error: 'მიმი ვერ მოიძებნა' });

    const meme = memes[memeIdx];
    if (!meme.likes) meme.likes = [];

    if (meme.likes.includes(username)) {
        // Unlike
        meme.likes = meme.likes.filter(u => u !== username);
    } else {
        // Like
        meme.likes.push(username);
    }

    writeDB(MEMES_FILE, memes);
    
    // Broadcast like update
    io.emit('update_likes', { memeId: meme.id, likes: meme.likes });

    res.json({ likes: meme.likes });
});

app.post('/api/memes/:id/comment', (req, res) => {
    const username = getAuthenticatedUser(req);
    if (!username) return res.status(401).json({ error: 'არაავტორიზებული' });

    const { text } = req.body;
    if (!text) return res.status(400).json({ error: 'კომენტარი ცარიელია' });

    let memes = readDB(MEMES_FILE);
    const memeIdx = memes.findIndex(m => String(m.id) === String(req.params.id));
    if (memeIdx === -1) return res.status(404).json({ error: 'მიმი ვერ მოიძებნა' });

    const meme = memes[memeIdx];
    if (!meme.comments) meme.comments = [];

    const newComment = {
        id: Date.now().toString(),
        author: username,
        text,
        timestamp: new Date().toISOString()
    };

    meme.comments.push(newComment);
    writeDB(MEMES_FILE, memes);

    // Broadcast comment
    io.emit('new_comment', { memeId: meme.id, comment: newComment });

    res.json(newComment);
});

app.delete('/api/memes/:id', (req, res) => {
    const username = getAuthenticatedUser(req);
    if (!username) return res.status(401).json({ error: 'არაავტორიზებული' });

    let memes = readDB(MEMES_FILE);
    const memeIdx = memes.findIndex(m => String(m.id) === String(req.params.id));
    
    if (memeIdx === -1) return res.status(404).json({ error: 'მიმი ვერ მოიძებნა' });
    
    const meme = memes[memeIdx];
    if (meme.author !== username) {
        return res.status(403).json({ error: 'თქვენ არ ხართ ამ პოსტის ავტორი' });
    }

    // Remove file if it exists
    const url = meme.url.startsWith('/') ? meme.url.slice(1) : meme.url;
    const filePath = path.join(__dirname, url);
    if (fs.existsSync(filePath)) {
        try {
            fs.unlinkSync(filePath);
        } catch (e) {
            console.error('Error deleting file:', e);
        }
    }

    // Remove from DB
    memes.splice(memeIdx, 1);
    writeDB(MEMES_FILE, memes);

    // Broadcast deletion
    io.emit('meme_deleted', req.params.id);

    res.json({ message: 'პოსტი წაიშალა' });
});

// Fallback to index.html for unknown HTML/frontend routes, useful for SPA
app.use((req, res, next) => {
    if (req.method === 'GET' && req.accepts('html')) {
        res.sendFile(path.join(__dirname, 'index.html'), err => {
            if (err) next(err);
        });
    } else {
        next();
    }
});

// Global Error Handler
app.use((err, req, res, next) => {
    console.error('SERVER ERROR:', err);
    res.status(500).json({ error: 'სერვერის შიდა შეცდომა' });
});

process.on('uncaughtException', (err) => {
    console.error('UNCAUGHT EXCEPTION:', err);
});

process.on('unhandledRejection', (reason, promise) => {
    console.error('UNHANDLED REJECTION:', reason);
});

// Use server.listen instead of app.listen to include Socket.io!
server.listen(PORT, () => {
    console.log(`\n\x1b[32m=== MEME NEWS SERVER IS RUNNING (Now with Real-Time) ===\x1b[0m`);
    console.log(`Open http://localhost:${PORT} in your browser.`);
}).on('error', (err) => {
    if (err.code === 'EADDRINUSE') {
        console.error(`\n\x1b[31m[ERROR] Port ${PORT} is already in use!\x1b[0m`);
        console.error(`Maybe another instance of the server is already running?`);
        console.error(`Close other consoles or restart your computer. Or check Task Manager.`);
        process.exit(1);
    } else {
        console.error(err);
    }
});
