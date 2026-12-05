import re

def patch_index_js():
    with open('amana__Backend/index.js', 'r', encoding='utf-8') as f:
        content = f.read()
        
    replacements = [
        # Families
        (r"^(?!//\s*)app\.post\('/api/families',\s*async\s*\(req,\s*res\)\s*=>", r"app.post('/api/families', protect, authorizePermission('families:create'), async (req, res) =>"),
        (r"^(?!//\s*)app\.get\('/api/families',\s*async\s*\(req,\s*res\)\s*=>", r"app.get('/api/families', protect, authorizePermission('families:read'), async (req, res) =>"),
        (r"^(?!//\s*)app\.get\('/api/families/:id',\s*async\s*\(req,\s*res\)\s*=>", r"app.get('/api/families/:id', protect, authorizePermission('families:read'), async (req, res) =>"),
        (r"^(?!//\s*)app\.put\('/api/families/:id',\s*async\s*\(req,\s*res\)\s*=>", r"app.put('/api/families/:id', protect, authorizePermission('families:update'), authorizeSelfOrAdmin(Family), async (req, res) =>"),
        (r"^(?!//\s*)app\.delete\('/api/families/:id',\s*async\s*\(req,\s*res\)\s*=>", r"app.delete('/api/families/:id', protect, authorizePermission('families:delete'), async (req, res) =>"),

        # Donors
        (r"^(?!//\s*)app\.post\('/api/donors',\s*async\s*\(req,\s*res\)\s*=>", r"app.post('/api/donors', protect, authorizePermission('donors:create'), async (req, res) =>"),
        (r"^(?!//\s*)app\.get\('/api/donors',\s*async\s*\(req,\s*res\)\s*=>", r"app.get('/api/donors', protect, authorizePermission('donors:read'), async (req, res) =>"),
        (r"^(?!//\s*)app\.get\('/api/donors/:id',\s*async\s*\(req,\s*res\)\s*=>", r"app.get('/api/donors/:id', protect, authorizePermission('donors:read'), async (req, res) =>"),
        (r"^(?!//\s*)app\.put\('/api/donors/:id',\s*async\s*\(req,\s*res\)\s*=>", r"app.put('/api/donors/:id', protect, authorizePermission('donors:update'), async (req, res) =>"),
        (r"^(?!//\s*)app\.delete\('/api/donors/:id',\s*async\s*\(req,\s*res\)\s*=>", r"app.delete('/api/donors/:id', protect, authorizePermission('donors:delete'), async (req, res) =>"),

        # Donations
        (r"^(?!//\s*)app\.post\('/api/donations/',\s*async\s*\(req,\s*res\)\s*=>", r"app.post('/api/donations/', protect, authorizePermission('donations:create'), async (req, res) =>"),
        (r"^(?!//\s*)app\.get\('/api/donations',\s*async\s*\(req,\s*res\)\s*=>", r"app.get('/api/donations', protect, authorizePermission('donations:read'), async (req, res) =>"),
        (r"^(?!//\s*)app\.get\('/api/donations/:id',\s*async\s*\(req,\s*res\)\s*=>", r"app.get('/api/donations/:id', protect, authorizePermission('donations:read'), async (req, res) =>"),
        (r"^(?!//\s*)app\.put\('/api/donations/:id',\s*async\s*\(req,\s*res\)\s*=>", r"app.put('/api/donations/:id', protect, authorizePermission('donations:update'), authorizeSelfOrAdmin(Donation), async (req, res) =>"),
        (r"^(?!//\s*)app\.delete\('/api/donations/:id',\s*async\s*\(req,\s*res\)\s*=>", r"app.delete('/api/donations/:id', protect, authorizePermission('donations:delete'), async (req, res) =>"),
        (r"^(?!//\s*)app\.get\('/api/donations/months',\s*async\s*\(req,\s*res\)\s*=>", r"app.get('/api/donations/months', protect, authorizePermission('reports:view'), async (req, res) =>"),

        # Events
        (r"^(?!//\s*)app\.post\('/api/events',\s*async\s*\(req,\s*res\)\s*=>", r"app.post('/api/events', protect, authorizePermission('events:create'), async (req, res) =>"),
        (r"^(?!//\s*)app\.get\('/api/events',\s*async\s*\(req,\s*res\)\s*=>", r"app.get('/api/events', protect, authorizePermission('events:read'), async (req, res) =>"),
        (r"^(?!//\s*)app\.get\('/api/events/:id',\s*async\s*\(req,\s*res\)\s*=>", r"app.get('/api/events/:id', protect, authorizePermission('events:read'), async (req, res) =>"),
        (r"^(?!//\s*)app\.put\('/api/events/:id',\s*async\s*\(req,\s*res\)\s*=>", r"app.put('/api/events/:id', protect, authorizePermission('events:update'), authorizeSelfOrAdmin(Event), async (req, res) =>"),
        (r"^(?!//\s*)app\.delete\('/api/events/:id',\s*async\s*\(req,\s*res\)\s*=>", r"app.delete('/api/events/:id', protect, authorizePermission('events:delete'), async (req, res) =>"),
        (r"^(?!//\s*)app\.get\('/api/events/:id/stats',\s*async\s*\(req,\s*res\)\s*=>", r"app.get('/api/events/:id/stats', protect, authorizePermission('reports:view'), async (req, res) =>"),

        # Support History
        (r"^(?!//\s*)app\.post\('/api/support-history',\s*async\s*\(req,\s*res\)\s*=>", r"app.post('/api/support-history', protect, authorizePermission('support:create'), async (req, res) =>"),
        (r"^(?!//\s*)app\.post\('/api/support-history/bulk',\s*async\s*\(req,\s*res\)\s*=>", r"app.post('/api/support-history/bulk', protect, authorizePermission('support:create'), async (req, res) =>"),
        (r"^(?!//\s*)app\.get\('/api/support-history',\s*async\s*\(req,\s*res\)\s*=>", r"app.get('/api/support-history', protect, authorizePermission('support:read'), async (req, res) =>"),

        # Dashboard / Reports
        (r"^(?!//\s*)app\.get\('/api/dashboard/overview',\s*async\s*\(req,\s*res\)\s*=>", r"app.get('/api/dashboard/overview', protect, authorizePermission('dashboard:view_limited'), async (req, res) =>"),
        (r"^(?!//\s*)app\.get\('/api/dashboard/top-donors',\s*async\s*\(req,\s*res\)\s*=>", r"app.get('/api/dashboard/top-donors', protect, authorizePermission('reports:view'), async (req, res) =>"),
        (r"^(?!//\s*)app\.get\('/api/dashboard/recent-activities',\s*async\s*\(req,\s*res\)\s*=>", r"app.get('/api/dashboard/recent-activities', protect, authorizePermission('dashboard:view_limited'), async (req, res) =>"),
        (r"^(?!//\s*)app\.get\('/api/dashboard/trends',\s*async\s*\(req,\s*res\)\s*=>", r"app.get('/api/dashboard/trends', protect, authorizePermission('reports:view'), async (req, res) =>"),
        (r"^(?!//\s*)app\.get\('/api/dashboard/urgent-families',\s*async\s*\(req,\s*res\)\s*=>", r"app.get('/api/dashboard/urgent-families', protect, authorizePermission('dashboard:view_limited'), async (req, res) =>"),
        (r"^(?!//\s*)app\.get\('/api/dashboard/analytics',\s*async\s*\(req,\s*res\)\s*=>", r"app.get('/api/dashboard/analytics', protect, authorizePermission('reports:view'), async (req, res) =>"),
    ]

    for (pattern, replacement) in replacements:
        content = re.sub(pattern, replacement, content, count=1, flags=re.MULTILINE)
        
    with open('amana__Backend/index.js', 'w', encoding='utf-8') as f:
        f.write(content)

patch_index_js()
