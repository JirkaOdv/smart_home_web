const express = require('express');
const bodyParser = require('body-parser');
const cors = require('cors');
const fs = require('fs');
const path = require('path');
const multer = require('multer');

// Configure Multer for file uploads
const storage = multer.diskStorage({
    destination: function (req, file, cb) {
        const uploadDir = path.join(__dirname, 'public', 'uploads');
        if (!fs.existsSync(uploadDir)) {
            fs.mkdirSync(uploadDir, { recursive: true });
        }
        cb(null, uploadDir);
    },
    filename: function (req, file, cb) {
        const uniqueSuffix = Date.now() + '-' + Math.round(Math.random() * 1E9);
        cb(null, uniqueSuffix + path.extname(file.originalname));
    }
});

const upload = multer({ storage: storage });

const app = express();
const PORT = 3000;
const DATA_FILE = path.join(__dirname, 'data', 'posts.json');
const CATEGORIES_FILE = path.join(__dirname, 'data', 'categories.json');
const COMMENTS_FILE = path.join(__dirname, 'data', 'comments.json');

app.use(cors());
app.use(bodyParser.json());
app.use(express.static('public')); // Serve static frontend files

// Initialize files if not exist
function initFile(file, defaultData) {
    if (!fs.existsSync(file)) {
        if (!fs.existsSync(path.dirname(file))) {
            fs.mkdirSync(path.dirname(file));
        }
        fs.writeFileSync(file, defaultData);
    }
}
initFile(DATA_FILE, '[]');
initFile(DATA_FILE, '[]');
initFile(CATEGORIES_FILE, '[{"id":1,"name":"Obecné"}]');
initFile(COMMENTS_FILE, '[]');

// --- POSTS API ---

// Get all posts
app.get('/api/posts', (req, res) => {
    fs.readFile(DATA_FILE, 'utf8', (err, data) => {
        if (err) return res.status(500).json({ error: 'Failed to read data' });
        res.json(JSON.parse(data || '[]'));
    });
});

// Get single post
app.get('/api/posts/:id', (req, res) => {
    const postId = parseInt(req.params.id);
    fs.readFile(DATA_FILE, 'utf8', (err, data) => {
        if (err) return res.status(500).json({ error: 'Failed to read data' });
        const posts = JSON.parse(data || '[]');
        const post = posts.find(p => p.id === postId);

        if (post) {
            res.json(post);
        } else {
            res.status(404).json({ error: 'Post not found' });
        }
    });
});

// Add new post (Admin protected)
app.post('/api/posts', (req, res) => {
    const newPost = req.body;
    // Validation
    if (!newPost.title || !newPost.content) {
        return res.status(400).json({ error: 'Missing title or content' });
    }

    fs.readFile(DATA_FILE, 'utf8', (err, data) => {
        if (err) return res.status(500).json({ error: 'Failed to read data' });

        const posts = JSON.parse(data || '[]');
        newPost.id = Date.now();
        newPost.date = new Date().toISOString().split('T')[0];

        // Ensure array for tags
        if (typeof newPost.tags === 'string') {
            newPost.tags = newPost.tags.split(',').map(t => t.trim()).filter(t => t);
        } else if (!Array.isArray(newPost.tags)) {
            newPost.tags = [];
        }

        posts.unshift(newPost); // Add to beginning

        fs.writeFile(DATA_FILE, JSON.stringify(posts, null, 2), (err) => {
            if (err) return res.status(500).json({ error: 'Failed to save data' });
            res.json(newPost);
        });
    });
});

// Update post (Admin protected)
app.put('/api/posts/:id', (req, res) => {
    const id = parseInt(req.params.id);
    const updatedPost = req.body;

    fs.readFile(DATA_FILE, 'utf8', (err, data) => {
        if (err) return res.status(500).json({ error: 'Failed to read data' });

        let posts = JSON.parse(data || '[]');
        const index = posts.findIndex(p => p.id === id);

        if (index !== -1) {
            // Preserve ID and date if not provided (though usually we keep original date)
            updatedPost.id = id;
            updatedPost.date = posts[index].date; // Keep original date

            // Ensure tags formatting
            if (typeof updatedPost.tags === 'string') {
                updatedPost.tags = updatedPost.tags.split(',').map(t => t.trim()).filter(t => t);
            }

            posts[index] = { ...posts[index], ...updatedPost };

            fs.writeFile(DATA_FILE, JSON.stringify(posts, null, 2), (err) => {
                if (err) return res.status(500).json({ error: 'Failed to save data' });
                res.json(posts[index]);
            });
        } else {
            res.status(404).json({ error: 'Post not found' });
        }
    });
});

// Delete post (Admin protected)
app.delete('/api/posts/:id', (req, res) => {
    const id = parseInt(req.params.id);
    fs.readFile(DATA_FILE, 'utf8', (err, data) => {
        if (err) return res.status(500).json({ error: 'Failed' });
        let posts = JSON.parse(data || '[]');
        const initialLength = posts.length;
        posts = posts.filter(p => p.id !== id);

        if (posts.length !== initialLength) {
            fs.writeFile(DATA_FILE, JSON.stringify(posts, null, 2), (err) => {
                if (err) return res.status(500).json({ error: 'Failed' });
                res.json({ success: true });
            });
        } else {
            res.status(404).json({ error: 'Post not found' });
        }
    });
});

// Upload Image API
app.post('/api/upload', upload.single('image'), (req, res) => {
    if (!req.file) {
        return res.status(400).json({ error: 'No file uploaded' });
    }
    // Return path relative to public folder
    const relativePath = '/uploads/' + req.file.filename;
    res.json({ url: relativePath });
});

// --- COMMENTS API ---

// Get comments for post
app.get('/api/comments/:postId', (req, res) => {
    const postId = parseInt(req.params.postId);
    fs.readFile(COMMENTS_FILE, 'utf8', (err, data) => {
        if (err) return res.status(500).json({ error: 'Failed to read comments' });
        const allComments = JSON.parse(data || '[]');
        const postComments = allComments.filter(c => c.postId === postId);
        // Sort by newer first
        res.json(postComments.reverse());
    });
});

// Add comment
app.post('/api/comments', (req, res) => {
    const { postId, author, text } = req.body;
    if (!postId || !author || !text) return res.status(400).json({ error: 'Missing fields' });

    fs.readFile(COMMENTS_FILE, 'utf8', (err, data) => {
        if (err) return res.status(500).json({ error: 'Failed' });
        const comments = JSON.parse(data || '[]');

        const newComment = {
            id: Date.now(),
            postId: parseInt(postId),
            author,
            text,
            date: new Date().toISOString().split('T')[0]
        };

        comments.push(newComment);

        fs.writeFile(COMMENTS_FILE, JSON.stringify(comments, null, 2), (err) => {
            if (err) return res.status(500).json({ error: 'Failed to save' });
            res.json(newComment);
        });
    });
});

// --- CATEGORIES API ---

// Get all categories
app.get('/api/categories', (req, res) => {
    fs.readFile(CATEGORIES_FILE, 'utf8', (err, data) => {
        if (err) return res.status(500).json({ error: 'Failed to read categories' });
        res.json(JSON.parse(data || '[]'));
    });
});

// Add category
app.post('/api/categories', (req, res) => {
    const { name } = req.body;
    if (!name) return res.status(400).json({ error: 'Missing name' });

    fs.readFile(CATEGORIES_FILE, 'utf8', (err, data) => {
        if (err) return res.status(500).json({ error: 'Failed to read categories' });
        const categories = JSON.parse(data || '[]');

        const newCategory = {
            id: Date.now(),
            name: name
        };
        categories.push(newCategory);

        fs.writeFile(CATEGORIES_FILE, JSON.stringify(categories, null, 2), (err) => {
            if (err) return res.status(500).json({ error: 'Failed to save category' });
            res.json(newCategory);
        });
    });
});

// Delete category
app.delete('/api/categories/:id', (req, res) => {
    const id = parseInt(req.params.id);
    fs.readFile(CATEGORIES_FILE, 'utf8', (err, data) => {
        if (err) return res.status(500).json({ error: 'Failed to read categories' });
        let categories = JSON.parse(data || '[]');
        categories = categories.filter(c => c.id !== id);

        fs.writeFile(CATEGORIES_FILE, JSON.stringify(categories, null, 2), (err) => {
            if (err) return res.status(500).json({ error: 'Failed to save categories' });
            res.json({ success: true });
        });
    });
});

// Update category
app.put('/api/categories/:id', (req, res) => {
    const id = parseInt(req.params.id);
    const { name } = req.body;

    fs.readFile(CATEGORIES_FILE, 'utf8', (err, data) => {
        if (err) return res.status(500).json({ error: 'Failed' });
        let categories = JSON.parse(data || '[]');

        const index = categories.findIndex(c => c.id === id);
        if (index !== -1) {
            categories[index].name = name;
            fs.writeFile(CATEGORIES_FILE, JSON.stringify(categories, null, 2), (err) => {
                if (err) return res.status(500).json({ error: 'Failed' });
                res.json(categories[index]);
            });
        } else {
            res.status(404).json({ error: 'Category not found' });
        }
    });
});

// Login (Mock)
app.post('/api/login', (req, res) => {
    const { username, password } = req.body;
    // Mock credentials - in real app, verify against database/secure storage
    if (username === 'admin' && password === 'smart123') {
        res.json({ success: true, token: 'mock-token-123' });
    } else {
        res.status(401).json({ success: false, message: 'Invalid credentials' });
    }
});

app.listen(PORT, () => {
    console.log(`Server running at http://localhost:${PORT}`);
});
