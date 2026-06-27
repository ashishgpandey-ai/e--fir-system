const express = require('express');
const Razorpay = require('razorpay');
const crypto = require('crypto');
const bodyParser = require('body-parser');
const cors = require('cors');
const dotenv = require('dotenv');
const { GoogleGenerativeAI } = require('@google/generative-ai');

dotenv.config();

const app = express();

// ==================== CORS CONFIGURATION ====================
const allowedOrigins = ['http://localhost:3000', 'http://localhost:3001', 'https://your-production-domain.com'];

app.use(cors({
    origin: function(origin, callback) {
        if (!origin) return callback(null, true);
        if (allowedOrigins.indexOf(origin) === -1) {
            const msg = 'The CORS policy for this site does not allow access from the specified Origin.';
            return callback(new Error(msg), false);
        }
        return callback(null, true);
    },
    credentials: true
}));

app.use(bodyParser.json());
app.use(bodyParser.urlencoded({ extended: true }));

// ==================== INITIALIZE RAZORPAY ====================
const razorpay = new Razorpay({
    key_id: process.env.RAZORPAY_KEY_ID,
    key_secret: process.env.RAZORPAY_KEY_SECRET
});

// ==================== INITIALIZE GEMINI AI ====================
let model = null;
try {
    const genAI = new GoogleGenerativeAI(process.env.GEMINI_API_KEY);
    model = genAI.getGenerativeModel({ model: "gemini-1.5-pro" });
    console.log('✅ Gemini AI initialized successfully');
} catch (error) {
    console.log('⚠️ Gemini AI initialization failed. Mock mode enabled.');
}

// ==================== DATABASE SIMULATION ====================
const users = new Map();
const subscriptions = new Map();
const apiKeys = new Map();
const qrPayments = new Map();

// ==================== TIER CONFIGURATION ====================
const TIERS = {
    INDIVIDUAL: {
        name: 'Individual Pro',
        price: 4900,
        period: 'monthly',
        limits: { firPerMonth: 30 },
        features: ['30 FIRs/month', 'English & Hindi', 'BNS sections', 'PDF export', 'Audit trail']
    },
    ADVOCATE: {
        name: 'Advocate Pro',
        price: 4900,
        period: 'monthly',
        limits: { firPerMonth: 100 },
        features: ['100 FIRs/month', 'English & Hindi', 'BNS sections', 'PDF export', 'Audit trail', 'Priority support', 'Bulk processing']
    }
};

// ==================== HELPER FUNCTIONS ====================
function extractBNSSections(firDraft) {
    const bnsRegex = /BNS\s*(\d+|\d+\([^)]+\)|\d+\s*,\s*\d+)/gi;
    const matches = firDraft.match(bnsRegex) || [];
    return [...new Set(matches)];
}

function detectCognizableOffence(firDraft) {
    const cognizableKeywords = ['murder', 'rape', 'theft', 'robbery', 'kidnapping', 'dacoity', 'cognizable'];
    return cognizableKeywords.some(keyword => firDraft.toLowerCase().includes(keyword));
}

function generateApiKey() {
    return 'efir_' + crypto.randomBytes(24).toString('hex');
}

function checkUsageLimit(userId, tier) {
    const sub = subscriptions.get(userId);
    if (!sub || sub.status !== 'active') return false;
    const now = new Date();
    const currentPeriod = now.getFullYear() + '-' + now.getMonth();
    if (!sub.usage[currentPeriod]) sub.usage[currentPeriod] = 0;
    const limit = TIERS[tier]?.limits?.firPerMonth || 30;
    if (limit !== 999999 && sub.usage[currentPeriod] >= limit) {
        return false;
    }
    return true;
}

function incrementUsage(userId, tier) {
    const sub = subscriptions.get(userId);
    if (sub && sub.status === 'active') {
        const now = new Date();
        const currentPeriod = now.getFullYear() + '-' + now.getMonth();
        sub.usage[currentPeriod] = (sub.usage[currentPeriod] || 0) + 1;
        subscriptions.set(userId, sub);
    }
}

// ==================== AI FIR PROMPT GENERATION ====================
const generateFIRPrompt = (complaint, language = 'english') => {
    const firStructure = language === 'hindi' ? `
    **प्राथमिक सूचना रिपोर्ट (FIR)**
    थाना: [स्वतः भरा जाएगा]
    एफआईआर संख्या: [स्वतः उत्पन्न]
    दिनांक: ${new Date().toLocaleDateString('hi-IN')}

    **अपराध का विवरण:**
    ${complaint}

    **अपराध की श्रेणी:**
    - BNS धाराएँ: [प्रासंगिक BNS धाराएँ]
    - अपराध का प्रकार: संज्ञेय/असंज्ञेय

    **शिकायतकर्ता विवरण:**
    नाम: [उपयोगकर्ता से लिया जाएगा]
    पता: [उपयोगकर्ता से लिया जाएगा]
    संपर्क: [उपयोगकर्ता से लिया जाएगा]

    **घटना का विवरण:**
    दिनांक और समय: 
    स्थान: 
    घटनाओं का क्रम:
    ` : `
    **First Information Report (FIR)**
    Police Station: [To be filled by SHO]
    FIR Number: [Auto-generated]
    Date: ${new Date().toLocaleDateString('en-IN')}

    **Nature of Offence:**
    - BNS Sections: [Relevant BNS sections]
    - Offence Type: Cognizable/Non-Cognizable

    **Complainant Details:**
    Name: [To be taken from user]
    Address: [To be taken from user]
    Contact: [To be taken from user]

    **Incident Details:**
    Date and Time:
    Location:
    Description of Events:
    `;

    return `
    You are an AI Legal Assistant for Indian Police. Generate a professional First Information Report (FIR) based on the following complaint.

    **CRITICAL REQUIREMENTS:**
    1. Use Bharatiya Nyaya Sanhita (BNS) 2023 sections, NOT IPC.
    2. Identify all relevant BNS sections (e.g., BNS 316 for cheating, BNS 318 for criminal breach of trust).
    3. Check if the offence is cognizable (police can arrest without warrant) or non-cognizable.
    4. Use formal, legal language.
    5. Include all mandatory FIR elements as per CrPC/BNSS Section 173.

    **COMPLAINT:**
    ${complaint}

    **OUTPUT FORMAT:**
    ${firStructure}

    **Additional Legal Analysis:**
    1. Jurisdiction: [Which police station likely has jurisdiction?]
    2. Urgency Level: [High/Medium/Low]
    3. Recommended Action: [File Zero FIR / Visit Jurisdictional PS / File e-FIR Online]
    `;
};

// ==================== GENERATE MOCK FIR ====================
function generateMockFIR(complaint, language, userDetails, incidentDetails) {
    const { name, fatherName, address, city, state, pincode, contact, email, aadhar, age, gender } = userDetails || {};
    const { date, time, location, policeStation, district } = incidentDetails || {};

    if (language === 'hindi') {
        return '\n**प्राथमिक सूचना रिपोर्ट (FIR)** - MOCK (AI UNAVAILABLE)\n' +
        'थाना: ' + (policeStation || '[संबंधित थाना]') + '\n' +
        'एफआईआर संख्या: [स्वतः उत्पन्न]\n' +
        'दिनांक: ' + new Date().toLocaleDateString('hi-IN') + '\n\n' +
        '**अपराध का विवरण:**\n' + complaint + '\n\n' +
        '**अपराध की श्रेणी:**\n- BNS धाराएँ: BNS 318 (चोरी), BNS 316 (विश्वासघात)\n- अपराध का प्रकार: संज्ञेय\n\n' +
        '**शिकायतकर्ता विवरण:**\nनाम: ' + (name || 'उपयोगकर्ता') + '\n' +
        'पिता का नाम: ' + (fatherName || 'उपलब्ध नहीं') + '\n' +
        'पता: ' + (address || 'उपलब्ध नहीं') + (city ? ', ' + city : '') + (state ? ', ' + state : '') + (pincode ? ' - ' + pincode : '') + '\n' +
        'संपर्क: ' + (contact || 'उपलब्ध नहीं') + '\n' +
        'ईमेल: ' + (email || 'उपलब्ध नहीं') + '\n' +
        'आधार: ' + (aadhar || 'उपलब्ध नहीं') + '\n\n' +
        '**घटना का विवरण:**\nदिनांक और समय: ' + (date || '[तिथि]') + (time ? ' समय ' + time : '') + '\n' +
        'स्थान: ' + (location || '[स्थान]') + '\n' +
        'जिला: ' + (district || '[जिला]') + '\n\n' +
        '**नोट:** यह एक AI-जनरेटेड ड्राफ्ट है। अंतिम FIR पुलिस स्टेशन में 3 दिनों के भीतर साइन करनी होगी (BNSS Sec 173)';
    } else {
        return '\n**First Information Report (FIR)** - MOCK (AI UNAVAILABLE)\n' +
        'Police Station: ' + (policeStation || '[Concerned Police Station]') + '\n' +
        'FIR Number: [Auto-generated]\n' +
        'Date: ' + new Date().toLocaleDateString('en-IN') + '\n\n' +
        '**Nature of Offence:**\n- BNS Sections: BNS 318 (Theft), BNS 316 (Criminal Breach of Trust)\n- Offence Type: Cognizable\n\n' +
        '**Complainant Details:**\nName: ' + (name || 'User') + '\n' +
        'Father\'s Name: ' + (fatherName || 'Not provided') + '\n' +
        'Address: ' + (address || 'Not provided') + (city ? ', ' + city : '') + (state ? ', ' + state : '') + (pincode ? ' - ' + pincode : '') + '\n' +
        'Contact: ' + (contact || 'Not provided') + '\n' +
        'Email: ' + (email || 'Not provided') + '\n' +
        'Aadhar: ' + (aadhar || 'Not provided') + '\n\n' +
        '**Incident Details:**\n' + complaint + '\n\n' +
        '**Chronology of Events:**\nDate: ' + (date || '[Date]') + (time ? ' Time: ' + time : '') + '\n' +
        'Location: ' + (location || '[Location]') + '\n' +
        'District: ' + (district || '[District]') + '\n\n' +
        '**Note:** This is a MOCK AI-generated draft. Final FIR must be signed at police station within 3 days (BNSS Sec 173)';
    }
}

// ==================== GENERATE FIR APPLICATION ====================
function generateFIRApplication(complaint, language, userDetails, incidentDetails) {
    const { name, fatherName, address, city, state, pincode, contact, email, aadhar, age, gender } = userDetails || {};
    const { date, time, location, policeStation, district } = incidentDetails || {};

    if (language === 'hindi') {
        return '\n\n========================================\n' +
        'प्राथमिक सूचना रिपोर्ट (FIR)\n' +
        '(धारा 173, भारतीय नागरिक सुरक्षा संहिता (BNSS) 2023 के तहत)\n' +
        '========================================\n\n' +
        'सेवा में,\nपुलिस अधीक्षक/थाना प्रभारी\n' +
        (policeStation || '[संबंधित थाना]') + '\n' +
        (district || '[जिला]') + '\n' +
        'दिनांक: ' + new Date().toLocaleDateString('hi-IN') + '\n\n' +
        'विषय: ' + complaint.split('.')[0] + ' के संबंध में प्राथमिक सूचना रिपोर्ट दर्ज करने हेतु आवेदन\n\n' +
        'महोदय,\n\n' +
        'मैं, ' + (name || '[नाम]') + ', पुत्र/पुत्री ' + (fatherName || '[पिता का नाम]') + 
        ', उम्र ' + (age || '[उम्र]') + ' वर्ष, निवासी ' + (address || '[पता]') + 
        (city ? ', ' + city : '') + (state ? ', ' + state : '') + (pincode ? ' - ' + pincode : '') + 
        ', मोबाइल ' + (contact || '[मोबाइल]') + ', ' + (email ? 'ईमेल ' + email : '') + 
        (aadhar ? ', आधार ' + aadhar : '') + 
        ', निवेदन करता/करती हूँ कि निम्नलिखित घटना के संबंध में प्राथमिक सूचना रिपोर्ट (FIR) दर्ज की जाए।\n\n' +
        'घटना का विवरण:\n' +
        'तिथि: ' + (date || '[तिथि]') + '\n' +
        'समय: ' + (time || '[समय]') + '\n' +
        'स्थान: ' + (location || '[स्थान]') + '\n\n' +
        complaint + '\n\n' +
        'अपराध की श्रेणी:\n- BNS धाराएँ: (पुलिस द्वारा निर्धारित की जाएंगी)\n- अपराध का प्रकार: संज्ञेय/असंज्ञेय (पुलिस द्वारा निर्धारित)\n\n' +
        'आरोपी विवरण (यदि ज्ञात हो):\n[आरोपी का नाम, पता, आदि]\n\n' +
        'गवाह विवरण (यदि कोई हो):\n[गवाह का नाम, पता, संपर्क]\n\n' +
        'साक्ष्य:\n[उपलब्ध साक्ष्य का विवरण]\n\n' +
        'अतः निवेदन है कि मेरी इस शिकायत पर उचित कार्यवाही करते हुए मेरा FIR दर्ज किया जाए। मैं FIR दर्ज करने के लिए पूर्णतः तैयार हूँ।\n\n' +
        'धन्यवाद।\n\n' +
        'भवदीय,\n\n' +
        (name || '[नाम]') + '\n' +
        (contact || '[मोबाइल]') + '\n' +
        (address || '[पता]') + '\n\n' +
        '(हस्ताक्षर)\n' +
        'तिथि: ' + new Date().toLocaleDateString('hi-IN') + '\n\n' +
        '----------------------------------------\n' +
        'पुलिस स्टेशन के लिए:\n' +
        'FIR संख्या: [स्वतः उत्पन्न]\n' +
        'दर्ज करने वाले अधिकारी का नाम: [______________]\n' +
        'दिनांक: [______________]\n' +
        'समय: [______________]\n\n' +
        'नोट: यह एक AI-जनरेटेड ड्राफ्ट है। अंतिम FIR पुलिस स्टेशन में 3 दिनों के भीतर साइन करनी होगी (BNSS Sec 173)';
    } else {
        return '\n\n========================================\n' +
        'FIR APPLICATION\n' +
        '(Under Section 173, Bharatiya Nagarik Suraksha Sanhita (BNSS) 2023)\n' +
        '========================================\n\n' +
        'To,\nThe Superintendent of Police / SHO\n' +
        (policeStation || '[Concerned Police Station]') + '\n' +
        (district || '[District]') + '\n' +
        'Date: ' + new Date().toLocaleDateString('en-IN') + '\n\n' +
        'Subject: Application for registration of FIR regarding ' + complaint.split('.')[0] + '\n\n' +
        'Respected Sir/Madam,\n\n' +
        'I, ' + (name || '[Name]') + ', son/daughter of ' + (fatherName || '[Father\'s Name]') + 
        ', aged ' + (age || '[age]') + ' years, resident of ' + (address || '[Address]') + 
        (city ? ', ' + city : '') + (state ? ', ' + state : '') + (pincode ? ' - ' + pincode : '') + 
        ', Mobile ' + (contact || '[Mobile]') + ', ' + (email ? 'Email ' + email : '') + 
        (aadhar ? ', Aadhar ' + aadhar : '') + 
        ', hereby request you to register a First Information Report (FIR) regarding the following incident.\n\n' +
        'Incident Details:\n' +
        'Date: ' + (date || '[Date]') + '\n' +
        'Time: ' + (time || '[Time]') + '\n' +
        'Location: ' + (location || '[Location]') + '\n\n' +
        complaint + '\n\n' +
        'Nature of Offence:\n- BNS Sections: (To be determined by police)\n- Offence Type: Cognizable/Non-Cognizable (To be determined by police)\n\n' +
        'Accused Details (if known):\n[Name, address, description of accused]\n\n' +
        'Witness Details (if any):\n[Name, address, contact of witnesses]\n\n' +
        'Evidence:\n[Description of available evidence]\n\n' +
        'I, therefore, request you to take appropriate action on my complaint and register my FIR. I am ready to cooperate with the investigation.\n\n' +
        'Thanking you.\n\n' +
        'Yours faithfully,\n\n' +
        (name || '[Name]') + '\n' +
        (contact || '[Mobile]') + '\n' +
        (address || '[Address]') + '\n\n' +
        '(Signature)\n' +
        'Date: ' + new Date().toLocaleDateString('en-IN') + '\n\n' +
        '----------------------------------------\n' +
        'For Police Station Use:\n' +
        'FIR Number: [Auto-generated]\n' +
        'Officer Name: [______________]\n' +
        'Date: [______________]\n' +
        'Time: [______________]\n\n' +
        'Note: This is an AI-generated draft. Final FIR must be signed at police station within 3 days as per BNSS Section 173(1)(ii)';
    }
}

// ==================== API ENDPOINTS ====================

// Health Check
app.get('/api/health', (req, res) => {
    res.json({ 
        status: 'OK', 
        message: 'e-FIR System is running',
        aiAvailable: !!model,
        timestamp: new Date().toISOString()
    });
});

// Mock Activation
app.post('/api/mock-activate', (req, res) => {
    const { userId } = req.body;
    console.log('Mock activation requested for userId:', userId);
    if (!userId) {
        return res.status(400).json({ error: 'userId required' });
    }
    subscriptions.set(userId, {
        subscriptionId: 'mock_' + Date.now(),
        tier: 'INDIVIDUAL',
        status: 'active',
        startDate: new Date().toISOString(),
        usage: {},
        createdAt: new Date().toISOString()
    });
    res.json({ success: true, message: 'Mock subscription activated' });
});

// ==================== GENERATE FIR ====================
app.post('/api/generate-fir', async (req, res) => {
    try {
        const { complaint, language = 'english', userId, userDetails, incidentDetails } = req.body;
        if (!complaint || complaint.trim().length < 10) {
            return res.status(400).json({ error: 'Please provide a detailed complaint (minimum 10 characters)' });
        }
        const userSubscription = subscriptions.get(userId);
        if (!userSubscription || userSubscription.status !== 'active') {
            return res.status(403).json({ error: 'Subscription required.', requiresSubscription: true });
        }
        if (!checkUsageLimit(userId, userSubscription.tier)) {
            return res.status(429).json({ error: 'Monthly FIR limit reached.' });
        }
        let firDraft, usingMock = false;
        if (model) {
            try {
                const prompt = generateFIRPrompt(complaint, language);
                const result = await model.generateContent(prompt);
                firDraft = result.response.text();
            } catch (aiError) {
                usingMock = true;
                firDraft = generateMockFIR(complaint, language, userDetails, incidentDetails);
            }
        } else {
            usingMock = true;
            firDraft = generateMockFIR(complaint, language, userDetails, incidentDetails);
        }
        const firApplication = generateFIRApplication(complaint, language, userDetails, incidentDetails);
        incrementUsage(userId, userSubscription.tier);
        const bnsSections = extractBNSSections(firDraft);
        const isCognizable = detectCognizableOffence(firDraft);
        const auditHash = crypto.createHash('sha256').update(firDraft + Date.now()).digest('hex');
        res.json({
            success: true,
            firDraft: firApplication,
            rawFir: firDraft,
            language: language,
            generatedAt: new Date().toISOString(),
            disclaimer: "AI-generated draft. Final FIR must be signed at police station within 3 days.",
            bnsSections: bnsSections.length > 0 ? bnsSections : ['BNS 318 (Auto-detected)'],
            isCognizable: isCognizable,
            auditHash: auditHash,
            usingMock: usingMock,
            tier: userSubscription.tier,
            usageRemaining: TIERS[userSubscription.tier].limits.firPerMonth - (subscriptions.get(userId)?.usage?.[(new Date().getFullYear()) + '-' + (new Date().getMonth())] || 0)
        });
    } catch (error) {
        console.error('Error generating FIR:', error);
        res.status(500).json({ error: 'Failed to generate FIR: ' + error.message });
    }
});

// ==================== CREATE SUBSCRIPTION ====================
app.post('/api/create-subscription', async (req, res) => {
    try {
        const { userId, userEmail, userContact, tier } = req.body;
        
        if (!TIERS[tier]) {
            return res.status(400).json({ error: 'Invalid tier. Must be INDIVIDUAL or ADVOCATE' });
        }

        let planId;
        switch (tier) {
            case 'INDIVIDUAL':
                planId = process.env.PLAN_INDIVIDUAL_MONTHLY;
                break;
            case 'ADVOCATE':
                planId = process.env.PLAN_ADVOCATE_MONTHLY;
                break;
            default:
                return res.status(400).json({ error: 'Invalid tier' });
        }

        let email = userEmail;
        if (!email || !email.includes('@') || !email.includes('.')) {
            email = userId + '@efir-system.com';
            console.log('⚠️ Invalid email provided, using fallback: ' + email);
        }

        let contact = userContact || '9999999999';
        contact = contact.replace(/\D/g, '');
        if (contact.length < 10) contact = '9999999999';

        let customer;
        try {
            customer = await razorpay.customers.create({
                name: 'User_' + userId,
                email: email,
                contact: contact
            });
            console.log('✅ Customer created:', customer.id);
        } catch (customerError) {
            console.log('Customer creation error:', customerError.error?.description || customerError.message);
            
            if (customerError.error && customerError.error.code === 'BAD_REQUEST_ERROR') {
                try {
                    const customers = await razorpay.customers.all({
                        filter: { email: email }
                    });
                    if (customers.items && customers.items.length > 0) {
                        customer = customers.items[0];
                        console.log('✅ Using existing customer:', customer.id);
                    } else {
                        const uniqueEmail = userId + '_' + Date.now() + '@efir-system.com';
                        customer = await razorpay.customers.create({
                            name: 'User_' + userId,
                            email: uniqueEmail,
                            contact: contact
                        });
                        console.log('✅ Customer created with unique email:', customer.id);
                    }
                } catch (retryError) {
                    console.error('Retry failed:', retryError);
                    throw retryError;
                }
            } else {
                throw customerError;
            }
        }

        const subscription = await razorpay.subscriptions.create({
            plan_id: planId,
            customer_id: customer.id,
            total_count: 12,
            quantity: 1,
            notes: { userId: userId, tier: tier, platform: 'e-FIR System' }
        });

        subscriptions.set(userId, {
            userId: userId,
            subscriptionId: subscription.id,
            tier: tier,
            status: 'created',
            createdAt: new Date().toISOString(),
            usage: {}
        });

        const prices = {
            'INDIVIDUAL': 4900,
            'ADVOCATE': 4900
        };

        res.json({
            success: true,
            subscriptionId: subscription.id,
            orderId: subscription.id,
            amount: prices[tier] || 4900,
            currency: 'INR',
            key: process.env.RAZORPAY_KEY_ID
        });
    } catch (error) {
        console.error('Error creating subscription:', error);
        res.status(500).json({ 
            error: 'Failed to create subscription',
            details: error.error || error.message 
        });
    }
});
// ==================== MOCK QR PAYMENT ====================
app.post('/api/mock-qr-payment', (req, res) => {
    const { userId, tier = 'INDIVIDUAL' } = req.body;
    
    // Generate a mock QR code (SVG)
    const mockQR = `
        <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 200" width="200" height="200">
            <rect width="200" height="200" fill="white"/>
            <rect x="20" y="20" width="40" height="40" fill="black"/>
            <rect x="80" y="20" width="20" height="20" fill="black"/>
            <rect x="140" y="20" width="40" height="40" fill="black"/>
            <rect x="20" y="80" width="20" height="20" fill="black"/>
            <rect x="80" y="80" width="20" height="20" fill="black"/>
            <rect x="140" y="80" width="20" height="20" fill="black"/>
            <rect x="20" y="140" width="40" height="40" fill="black"/>
            <rect x="80" y="140" width="20" height="20" fill="black"/>
            <rect x="140" y="140" width="40" height="40" fill="black"/>
            <text x="25" y="190" font-size="12" fill="#666">Mock QR</text>
            <text x="105" y="190" font-size="12" fill="#666">₹49</text>
        </svg>
    `;
    
    const qrId = 'mock_qr_' + Date.now();
    
    // Store mock QR payment
    qrPayments.set(qrId, {
        qrId: qrId,
        qrImageUrl: 'data:image/svg+xml;base64,' + Buffer.from(mockQR).toString('base64'),
        status: 'pending',
        createdAt: new Date().toISOString(),
        tier: tier,
        userId: userId
    });
    
    res.json({
        success: true,
        qrId: qrId,
        qrImageUrl: 'data:image/svg+xml;base64,' + Buffer.from(mockQR).toString('base64'),
        amount: 49,
        currency: 'INR',
        message: 'Mock QR code generated (testing mode)',
        tier: tier
    });
});

// ==================== MOCK QR STATUS ====================
app.get('/api/mock-qr-status/:qrId', (req, res) => {
    const { qrId } = req.params;
    const qrData = qrPayments.get(qrId);
    
    if (!qrData) {
        return res.status(404).json({ error: 'QR not found' });
    }
    
    // Simulate payment after 5 seconds
    const isPaid = qrData.status === 'paid';
    
    // If not paid yet, check if we should simulate payment
    if (qrData.status === 'pending') {
        // Simulate payment after 5 seconds
        const now = new Date();
        const elapsed = (now - new Date(qrData.createdAt)) / 1000;
        
        if (elapsed > 5) {
            qrData.status = 'paid';
            qrPayments.set(qrId, qrData);
            
            // Activate subscription
            const userId = qrData.userId;
            const tier = qrData.tier;
            
            subscriptions.set(userId, {
                subscriptionId: 'qr_mock_' + qrId,
                tier: tier,
                status: 'active',
                startDate: new Date().toISOString(),
                usage: {},
                createdAt: new Date().toISOString(),
                paymentMethod: 'mock_qr'
            });
            
            console.log('✅ MOCK: QR payment simulated for user:', userId);
        }
    }
    
    res.json({
        success: true,
        qrId: qrId,
        isPaid: qrData.status === 'paid',
        status: qrData.status,
        amount: 49
    });
});
// ==================== QR CODE PAYMENT ====================
app.post('/api/create-qr-payment', async (req, res) => {
    try {
        const { userId, tier } = req.body;
        if (!userId || !tier) {
            return res.status(400).json({ error: 'userId and tier are required' });
        }
        const paymentAmount = 4900;
        const qrCode = await razorpay.qrCode.create({
            type: 'upi_qr',
            name: 'FIR_Sub_' + userId,
            usage: 'single_use',
            fixed_amount: true,
            payment_amount: paymentAmount,
            description: 'e-FIR Pro ' + tier + ' Plan - ₹49',
            customer_id: userId,
            notes: { userId: userId, tier: tier, platform: 'e-FIR System' }
        });
        qrPayments.set(qrCode.id, {
            qrId: qrCode.id,
            qrImageUrl: qrCode.image_url,
            shortUrl: qrCode.short_url,
            status: 'pending',
            createdAt: new Date().toISOString(),
            tier: tier,
            userId: userId
        });
        res.json({
            success: true,
            qrId: qrCode.id,
            qrImageUrl: qrCode.image_url,
            shortUrl: qrCode.short_url,
            amount: paymentAmount / 100,
            currency: 'INR',
            message: 'Scan QR code with any UPI app to pay ₹49',
            tier: tier
        });
    } catch (error) {
        console.error('Error creating QR payment:', error);
        res.status(500).json({ error: 'Failed to create QR payment' });
    }
});

// ==================== QR PAYMENT STATUS ====================
app.get('/api/qr-payment-status/:qrId', async (req, res) => {
    try {
        const { qrId } = req.params;
        const qrCode = await razorpay.qrCode.fetch(qrId);
        const isPaid = qrCode.payments_count_received > 0;
        if (isPaid) {
            const userId = qrCode.notes.userId;
            const tier = qrCode.notes.tier || 'INDIVIDUAL';
            subscriptions.set(userId, {
                subscriptionId: 'qr_' + qrId,
                tier: tier,
                status: 'active',
                startDate: new Date().toISOString(),
                usage: {},
                createdAt: new Date().toISOString(),
                paymentMethod: 'qr_code'
            });
        }
        res.json({
            success: true,
            qrId: qrId,
            status: qrCode.status,
            paymentsCount: qrCode.payments_count_received,
            isPaid: isPaid,
            amountReceived: qrCode.payments_amount_received / 100,
            tier: qrCode.notes?.tier || 'INDIVIDUAL'
        });
    } catch (error) {
        console.error('Error checking QR status:', error);
        res.status(500).json({ error: 'Failed to check payment status' });
    }
});

// ==================== QR WEBHOOK ====================
app.post('/api/qr-webhook', async (req, res) => {
    try {
        const webhookSignature = req.headers['x-razorpay-signature'];
        const body = JSON.stringify(req.body);
        const expectedSignature = crypto.createHmac('sha256', process.env.RAZORPAY_WEBHOOK_SECRET || 'test_secret').update(body).digest('hex');
        if (webhookSignature !== expectedSignature) {
            return res.status(400).json({ error: 'Invalid webhook signature' });
        }
        const event = req.body;
        if (event.event === 'qr_code.credited') {
            const qrId = event.payload.qr_code.entity.id;
            const userId = event.payload.qr_code.entity.notes?.userId;
            const tier = event.payload.qr_code.entity.notes?.tier || 'INDIVIDUAL';
            if (userId) {
                subscriptions.set(userId, {
                    subscriptionId: 'qr_' + qrId,
                    tier: tier,
                    status: 'active',
                    startDate: new Date().toISOString(),
                    usage: {},
                    createdAt: new Date().toISOString(),
                    paymentMethod: 'qr_code'
                });
                console.log('QR payment received for user ' + userId);
            }
        }
        res.status(200).json({ received: true });
    } catch (error) {
        console.error('QR Webhook error:', error);
        res.status(500).json({ error: 'Webhook processing failed' });
    }
});

// ==================== VERIFY SUBSCRIPTION ====================
app.post('/api/verify-subscription', async (req, res) => {
    try {
        const { razorpay_subscription_id, razorpay_payment_id, razorpay_signature } = req.body;
        const body = razorpay_subscription_id + '|' + razorpay_payment_id;
        const expectedSignature = crypto.createHmac('sha256', process.env.RAZORPAY_WEBHOOK_SECRET || 'test_secret').update(body).digest('hex');
        if (expectedSignature !== razorpay_signature) {
            return res.status(400).json({ error: 'Invalid signature' });
        }
        let userFound = null;
        for (let [userId, subData] of subscriptions.entries()) {
            if (subData.subscriptionId === razorpay_subscription_id) {
                subData.status = 'active';
                subData.paymentId = razorpay_payment_id;
                subData.activatedAt = new Date().toISOString();
                userFound = userId;
                break;
            }
        }
        res.json({ success: true, message: 'Subscription activated', userId: userFound });
    } catch (error) {
        console.error('Error verifying subscription:', error);
        res.status(500).json({ error: 'Verification failed' });
    }
});

// ==================== SUBSCRIPTION STATUS ====================
app.get('/api/subscription-status/:userId', (req, res) => {
    const { userId } = req.params;
    const subscription = subscriptions.get(userId);
    if (!subscription) {
        return res.json({ active: false, tier: null });
    }
    const now = new Date();
    const currentPeriod = now.getFullYear() + '-' + now.getMonth();
    const usage = subscription.usage?.[currentPeriod] || 0;
    const limit = TIERS[subscription.tier]?.limits?.firPerMonth || 30;
    res.json({
        active: subscription.status === 'active',
        tier: subscription.tier,
        status: subscription.status,
        startDate: subscription.startDate,
        activatedAt: subscription.activatedAt,
        usage: usage,
        limit: limit,
        remaining: Math.max(0, limit - usage)
    });
});

// ==================== CANCEL SUBSCRIPTION ====================
app.post('/api/cancel-subscription', async (req, res) => {
    try {
        const { userId, subscriptionId } = req.body;
        await razorpay.subscriptions.cancel(subscriptionId);
        if (subscriptions.has(userId)) {
            const subData = subscriptions.get(userId);
            subData.status = 'cancelled';
            subData.cancelledAt = new Date().toISOString();
            subscriptions.set(userId, subData);
        }
        res.json({ success: true, message: 'Subscription cancelled' });
    } catch (error) {
        console.error('Error cancelling subscription:', error);
        res.status(500).json({ error: 'Cancellation failed' });
    }
});

// ==================== GENERATE FIR PDF ====================
app.post('/api/generate-fir-pdf', async (req, res) => {
    try {
        const { firContent, userDetails } = req.body;
        const auditLog = {
            timestamp: new Date().toISOString(),
            userDetails: userDetails,
            firHash: crypto.createHash('sha256').update(firContent).digest('hex'),
            ipAddress: req.ip
        };
        console.log('Audit Log:', auditLog);
        res.json({
            success: true,
            auditHash: auditLog.firHash,
            message: 'FIR draft ready for police submission',
            instructions: [
                'Take this draft to your nearest police station',
                'Physical signature required within 3 days as per BNSS Section 173(1)(ii)',
                'Carry valid ID proof',
                'Police will assign FIR number and file in CCTNS database'
            ]
        });
    } catch (error) {
        console.error('Error generating PDF:', error);
        res.status(500).json({ error: 'PDF generation failed' });
    }
});

// ==================== GENERATE API KEY ====================
app.post('/api/generate-api-key', async (req, res) => {
    try {
        const { userId, userEmail, initialBalance } = req.body;
        const apiKey = generateApiKey();
        const balancePaise = (initialBalance || 500) * 100;
        apiKeys.set(apiKey, {
            userId: userId,
            tier: 'API',
            balance: balancePaise,
            createdAt: new Date().toISOString(),
            email: userEmail
        });
        if (!users.has(userId)) {
            users.set(userId, { email: userEmail, createdAt: new Date() });
        }
        res.json({ success: true, apiKey: apiKey, balance: initialBalance || 500 });
    } catch (error) {
        console.error('API key generation error:', error);
        res.status(500).json({ error: 'API key generation failed' });
    }
});
// ⬇️⬇️⬇️ ADD MOCK QR CODE HERE ⬇️⬇️⬇️

// Create Mock QR Payment
app.post('/api/create-qr-payment', async (req, res) => {
    try {
        const { userId, tier = 'INDIVIDUAL' } = req.body;
        
        console.log('📝 MOCK QR: Creating QR for user:', userId, 'tier:', tier);
        
        if (!userId) {
            return res.status(400).json({ error: 'userId required' });
        }

        // Generate a mock QR code (SVG)
        const mockQRSVG = `
            <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 250 250" width="250" height="250">
                <rect width="250" height="250" fill="white" rx="10"/>
                <rect x="30" y="30" width="40" height="40" fill="#1a1a2e"/>
                <rect x="90" y="30" width="20" height="20" fill="#1a1a2e"/>
                <rect x="180" y="30" width="40" height="40" fill="#1a1a2e"/>
                <rect x="30" y="90" width="20" height="20" fill="#1a1a2e"/>
                <rect x="90" y="90" width="20" height="20" fill="#1a1a2e"/>
                <rect x="180" y="90" width="20" height="20" fill="#1a1a2e"/>
                <rect x="30" y="180" width="40" height="40" fill="#1a1a2e"/>
                <rect x="90" y="180" width="20" height="20" fill="#1a1a2e"/>
                <rect x="180" y="180" width="40" height="40" fill="#1a1a2e"/>
                ${Array.from({length: 20}, (_, i) => {
                    const x = 40 + Math.floor(Math.random() * 170);
                    const y = 40 + Math.floor(Math.random() * 170);
                    return `<circle cx="${x}" cy="${y}" r="3" fill="#1a1a2e"/>`;
                }).join('')}
                <text x="70" y="235" font-size="12" fill="#666" font-family="Arial">Scan to Pay</text>
                <text x="145" y="235" font-size="14" fill="#4CAF50" font-family="Arial" font-weight="bold">₹49</text>
                <text x="50" y="220" font-size="10" fill="#999" font-family="Arial">e-FIR Pro</text>
            </svg>
        `;

        const qrId = 'mock_qr_' + Date.now() + '_' + Math.random().toString(36).substr(2, 4);
        
        qrPayments.set(qrId, {
            qrId: qrId,
            qrImageUrl: 'data:image/svg+xml;base64,' + Buffer.from(mockQRSVG).toString('base64'),
            shortUrl: 'https://mock.rzp.io/l/' + qrId,
            status: 'pending',
            createdAt: new Date().toISOString(),
            tier: tier,
            userId: userId
        });

        console.log('✅ MOCK QR: QR created with ID:', qrId);

        res.json({
            success: true,
            qrId: qrId,
            qrImageUrl: 'data:image/svg+xml;base64,' + Buffer.from(mockQRSVG).toString('base64'),
            shortUrl: 'https://mock.rzp.io/l/' + qrId,
            amount: 49,
            currency: 'INR',
            message: 'Scan QR code with any UPI app to pay ₹49 (MOCK MODE)',
            tier: tier
        });
    } catch (error) {
        console.error('❌ MOCK QR Error:', error);
        res.status(500).json({ 
            error: 'Failed to create QR payment',
            details: error.message 
        });
    }
});

// Check Mock QR Payment Status
app.get('/api/qr-payment-status/:qrId', async (req, res) => {
    try {
        const { qrId } = req.params;
        console.log('📝 MOCK QR: Checking status for:', qrId);
        
        const qrData = qrPayments.get(qrId);
        
        if (!qrData) {
            return res.status(404).json({ error: 'QR not found' });
        }

        const now = new Date();
        const created = new Date(qrData.createdAt);
        const elapsed = (now - created) / 1000;
        
        let isPaid = false;
        
        // Auto-activate after 10 seconds
        if (elapsed > 10 && qrData.status === 'pending') {
            qrData.status = 'paid';
            qrPayments.set(qrId, qrData);
            
            const userId = qrData.userId;
            const tier = qrData.tier || 'INDIVIDUAL';
            
            subscriptions.set(userId, {
                subscriptionId: 'qr_mock_' + qrId,
                tier: tier,
                status: 'active',
                startDate: new Date().toISOString(),
                usage: {},
                createdAt: new Date().toISOString(),
                paymentMethod: 'mock_qr'
            });
            
            console.log('✅ MOCK QR: Payment simulated for user:', userId);
            isPaid = true;
        }

        if (qrData.status === 'paid') {
            isPaid = true;
        }

        res.json({
            success: true,
            qrId: qrId,
            status: qrData.status,
            paymentsCount: isPaid ? 1 : 0,
            isPaid: isPaid,
            amountReceived: isPaid ? 49 : 0,
            tier: qrData.tier
        });
    } catch (error) {
        console.error('❌ MOCK QR Status Error:', error);
        res.status(500).json({ error: 'Failed to check payment status' });
    }
});

// Mock QR Webhook
app.post('/api/qr-webhook', async (req, res) => {
    try {
        console.log('📝 MOCK QR: Webhook received');
        const { qrId, userId, tier } = req.body;
        
        if (qrId && qrPayments.has(qrId)) {
            const qrData = qrPayments.get(qrId);
            qrData.status = 'paid';
            qrPayments.set(qrId, qrData);
            
            if (userId) {
                subscriptions.set(userId, {
                    subscriptionId: 'qr_mock_' + qrId,
                    tier: tier || 'INDIVIDUAL',
                    status: 'active',
                    startDate: new Date().toISOString(),
                    usage: {},
                    createdAt: new Date().toISOString(),
                    paymentMethod: 'mock_qr'
                });
                console.log('✅ MOCK QR: Webhook activated for user:', userId);
            }
        }
        
        res.status(200).json({ received: true });
    } catch (error) {
        console.error('❌ MOCK QR Webhook Error:', error);
        res.status(500).json({ error: 'Webhook processing failed' });
    }
});


// ==================== SERVER STARTUP ====================
const PORT = process.env.PORT || 3000;
app.listen(PORT, () => {
    console.log('✅ e-FIR System running on port ' + PORT);
    console.log('📢 Subscribe page: http://localhost:' + PORT + '/subscribe');
    console.log('📡 API endpoints:');
    console.log('  GET  /api/health - Health check');
    console.log('  POST /api/generate-fir - Generate AI FIR draft');
    console.log('  POST /api/mock-activate - Mock subscription (testing)');
    console.log('  GET  /api/subscription-status/:userId - Check subscription');
    console.log('  POST /api/create-subscription - Create subscription');
    console.log('  POST /api/verify-subscription - Verify subscription');
    console.log('  POST /api/razorpay-webhook - Webhook handler');
    console.log('  POST /api/create-qr-payment - Create QR payment');
    console.log('  GET  /api/qr-payment-status/:qrId - Check QR status');
    console.log('  POST /api/qr-webhook - QR webhook handler');
    console.log('  POST /api/generate-api-key - Generate API key');
    console.log('  POST /api/cancel-subscription - Cancel subscription');
    console.log('\n🚀 AI Status: ' + (model ? '✅ Active' : '⚠️ Mock Mode (No Gemini API)'));
});
// ==================== TELEGRAM BOT INTEGRATION ====================
const TelegramBot = require('node-telegram-bot-api');

const TELEGRAM_BOT_TOKEN = process.env.TELEGRAM_BOT_TOKEN;

if (!TELEGRAM_BOT_TOKEN) {
    console.log('⚠️ TELEGRAM_BOT_TOKEN not found. Telegram bot disabled.');
} else {
    const bot = new TelegramBot(TELEGRAM_BOT_TOKEN, { 
        polling: true,
        timeout: 60000
    });
    
    // Store user conversation state
    const userStates = new Map();

    // ==================== TELEGRAM HELPER FUNCTIONS ====================
    
    function getInternalUserId(chatId) {
        return 'telegram_' + chatId;
    }

    // Safe send message with proper escaping
    async function safeSendMessage(chatId, text, options = {}) {
        try {
            // Try with markdown first
            try {
                return await bot.sendMessage(chatId, text, { 
                    parse_mode: 'Markdown',
                    ...options 
                });
            } catch (markdownError) {
                // Fallback to plain text
                console.log('Markdown failed, using plain text for:', chatId);
                return await bot.sendMessage(chatId, text, { ...options });
            }
        } catch (error) {
            console.error('Send message error:', error.message);
            try {
                return await bot.sendMessage(chatId, text);
            } catch (finalError) {
                console.error('Final fallback failed:', finalError.message);
                return null;
            }
        }
    }

    function getUserWelcomeMessage(chatId) {
        const userId = getInternalUserId(chatId);
        const sub = subscriptions.get(userId);
        const isActive = sub && sub.status === 'active';
        const tier = sub?.tier || 'None';
        
        let message = '🚔 Welcome to e-FIR Assistant!\n\n' +
            'I can help you draft a legally compliant First Information Report (FIR) using AI.\n\n' +
            '📌 Commands:\n' +
            '/start - Show this menu\n' +
            '/subscribe - Get ₹49/month plan\n' +
            '/check - Check subscription status\n' +
            '/file - Start filing a complaint\n' +
            '/help - Show all commands\n' +
            '/cancel - Cancel current operation\n\n' +
            '⚖️ Legal Disclaimer: AI-generated draft must be signed at police station within 3 days (BNSS Sec 173).';
        
        if (isActive) {
            const now = new Date();
            const currentPeriod = now.getFullYear() + '-' + now.getMonth();
            const usage = sub?.usage?.[currentPeriod] || 0;
            const limit = TIERS[tier]?.limits?.firPerMonth || 30;
            message += '\n\n✅ Subscription Active (' + tier + ')\n' +
                '📊 Usage: ' + usage + '/' + limit + ' FIRs this month';
        } else {
            message += '\n\n❌ No active subscription. Use /subscribe to get access (₹49/month).';
        }
        
        return message;
    }

    // ==================== TELEGRAM COMMANDS ====================
    
    // /start command
    bot.onText(/\/start/, async (msg) => {
        const chatId = msg.chat.id;
        const userId = getInternalUserId(chatId);
        
        if (!users.has(userId)) {
            users.set(userId, {
                name: msg.from.first_name,
                username: msg.from.username,
                createdAt: new Date().toISOString()
            });
        }
        
        userStates.delete(chatId);
        
        const message = getUserWelcomeMessage(chatId);
        await safeSendMessage(chatId, message);
        
        const opts = {
            reply_markup: {
                inline_keyboard: [
                    [{ text: '📝 File FIR', callback_data: 'file' }],
                    [{ text: '📊 Check Status', callback_data: 'check' }],
                    [{ text: '💳 Subscribe', callback_data: 'subscribe' }]
                ]
            }
        };
        await safeSendMessage(chatId, 'What would you like to do?', opts);
    });

    // /help command
    bot.onText(/\/help/, async (msg) => {
        const chatId = msg.chat.id;
        const message = '📌 Available Commands:\n\n' +
            '/start - Show welcome menu\n' +
            '/subscribe - Get ₹49/month subscription\n' +
            '/check - Check subscription status\n' +
            '/file - Start filing a complaint\n' +
            '/cancel - Cancel current operation\n' +
            '/help - Show this help\n\n' +
            '💡 How to use:\n' +
            '1. Subscribe with /subscribe\n' +
            '2. Use /file to describe your complaint\n' +
            '3. Get AI-generated FIR draft\n' +
            '4. Take it to police station within 3 days';
        await safeSendMessage(chatId, message);
    });

    // /subscribe command
    bot.onText(/\/subscribe/, async (msg) => {
        const chatId = msg.chat.id;
        
        const message = '💳 Subscribe to e-FIR Pro\n\n' +
            '📊 Plans:\n' +
            '👤 Individual Pro - ₹49/month\n' +
            '   • 30 FIR applications/month\n' +
            '   • English & Hindi support\n' +
            '   • BNS section detection\n\n' +
            '⚖️ Advocate Pro - ₹49/month\n' +
            '   • 100 FIR applications/month\n' +
            '   • Priority support\n' +
            '   • Bulk processing\n\n' +
            'Click the button below to subscribe via Razorpay.';
        
        const opts = {
            reply_markup: {
                inline_keyboard: [
                    [{ text: '👤 Individual Pro - ₹49', callback_data: 'sub_INDIVIDUAL' }],
                    [{ text: '⚖️ Advocate Pro - ₹49', callback_data: 'sub_ADVOCATE' }]
                ]
            }
        };
        await safeSendMessage(chatId, message, opts);
    });

    // /check command
    bot.onText(/\/check/, async (msg) => {
        const chatId = msg.chat.id;
        const userId = getInternalUserId(chatId);
        const sub = subscriptions.get(userId);
        
        if (!sub || sub.status !== 'active') {
            await safeSendMessage(chatId, '❌ No active subscription.\nUse /subscribe to get started.');
            return;
        }
        
        const now = new Date();
        const currentPeriod = now.getFullYear() + '-' + now.getMonth();
        const usage = sub.usage?.[currentPeriod] || 0;
        const limit = TIERS[sub.tier]?.limits?.firPerMonth || 30;
        const remaining = Math.max(0, limit - usage);
        
        const message = '📊 Subscription Status\n\n' +
            '✅ Status: Active\n' +
            '📋 Plan: ' + sub.tier + '\n' +
            '📈 Usage: ' + usage + '/' + limit + ' FIRs this month\n' +
            '📊 Remaining: ' + remaining + ' FIRs\n\n' +
            '🔄 Renews automatically each month.';
        
        await safeSendMessage(chatId, message);
    });

    // /file command
    bot.onText(/\/file/, async (msg) => {
        const chatId = msg.chat.id;
        const userId = getInternalUserId(chatId);
        const sub = subscriptions.get(userId);
        
        if (!sub || sub.status !== 'active') {
            await safeSendMessage(chatId, '❌ Subscription required.\nUse /subscribe to get started.');
            return;
        }
        
        if (!checkUsageLimit(userId, sub.tier)) {
            await safeSendMessage(chatId, '❌ Monthly limit reached.\nYou have used all your FIRs for this month.');
            return;
        }
        
        userStates.set(chatId, { 
            step: 'awaiting_language',
            userId: userId,
            tier: sub.tier
        });
        
        const opts = {
            reply_markup: {
                inline_keyboard: [
                    [{ text: '🇬🇧 English', callback_data: 'lang_en' }],
                    [{ text: '🇮🇳 हिंदी (Hindi)', callback_data: 'lang_hi' }]
                ]
            }
        };
        await safeSendMessage(chatId, '🌐 Select language for your FIR:', opts);
    });

    // /cancel command
    bot.onText(/\/cancel/, async (msg) => {
        const chatId = msg.chat.id;
        userStates.delete(chatId);
        await safeSendMessage(chatId, '✅ Operation cancelled. Use /start to begin again.');
    });

    // ==================== TELEGRAM CALLBACK QUERIES ====================
    
    bot.on('callback_query', async (callbackQuery) => {
        const chatId = callbackQuery.message.chat.id;
        const data = callbackQuery.data;
        const userId = getInternalUserId(chatId);
        const userState = userStates.get(chatId);
        
        try {
            if (data === 'sub_INDIVIDUAL' || data === 'sub_ADVOCATE') {
                const tier = data.replace('sub_', '');
                
                await bot.sendChatAction(chatId, 'typing');
                
                try {
                    // Create subscription via API
                    const response = await fetch('http://localhost:3000/api/create-subscription', {
                        method: 'POST',
                        headers: { 'Content-Type': 'application/json' },
                        body: JSON.stringify({
                            userId: userId,
                            userEmail: 'telegram_' + userId + '@efir-system.com',
                            userContact: '9999999999',
                            tier: tier
                        })
                    });
                    
                    const result = await response.json();
                    
                    if (result.success) {
                        const paymentLink = 'https://rzp.io/l/' + result.orderId;
                        const message = '💳 Payment Link\n\n' +
                            'Click the link below to complete your payment:\n' +
                            paymentLink + '\n\n' +
                            'After payment, your subscription will be activated automatically.';
                        await safeSendMessage(chatId, message);
                    } else {
                        // Check if user already has subscription
                        const existingSub = subscriptions.get(userId);
                        if (existingSub && existingSub.status === 'active') {
                            await safeSendMessage(chatId, '✅ You already have an active subscription!\nUse /check to see your status.');
                        } else {
                            await safeSendMessage(chatId, '❌ Failed to create subscription. Please try again later.');
                        }
                    }
                } catch (error) {
                    console.error('Subscription error:', error);
                    await safeSendMessage(chatId, '❌ Error creating subscription. Please try again.');
                }
                await bot.answerCallbackQuery(callbackQuery.id);
                return;
            }
            
            if (data === 'lang_en' || data === 'lang_hi') {
                if (userState) {
                    userState.language = data === 'lang_en' ? 'english' : 'hindi';
                    userState.step = 'awaiting_user_details';
                    userStates.set(chatId, userState);
                    
                    const message = '📝 Please provide your details:\n\n' +
                        'Reply with:\n' +
                        '1. Full Name\n' +
                        '2. Father\'s Name\n' +
                        '3. Address (with city, state, pincode)\n' +
                        '4. Contact Number\n\n' +
                        'Example:\n' +
                        'Rahul Sharma\n' +
                        'Mr. Suresh Sharma\n' +
                        '123, Gandhi Nagar, Delhi-110001\n' +
                        '9876543210';
                    
                    await safeSendMessage(chatId, message);
                    await bot.answerCallbackQuery(callbackQuery.id);
                }
                return;
            }
            
            if (data === 'file') {
                bot.emit('text', { chat: { id: chatId }, text: '/file' });
                await bot.answerCallbackQuery(callbackQuery.id);
                return;
            }
            if (data === 'check') {
                bot.emit('text', { chat: { id: chatId }, text: '/check' });
                await bot.answerCallbackQuery(callbackQuery.id);
                return;
            }
            if (data === 'subscribe') {
                bot.emit('text', { chat: { id: chatId }, text: '/subscribe' });
                await bot.answerCallbackQuery(callbackQuery.id);
                return;
            }
            
            await bot.answerCallbackQuery(callbackQuery.id);
        } catch (error) {
            console.error('Callback error:', error);
            await safeSendMessage(chatId, '❌ An error occurred. Please try again.');
            await bot.answerCallbackQuery(callbackQuery.id);
        }
    });

    // ==================== TELEGRAM TEXT MESSAGE HANDLER ====================
    
    bot.on('message', async (msg) => {
        const chatId = msg.chat.id;
        const text = msg.text;
        
        if (text && text.startsWith('/')) return;
        
        const userState = userStates.get(chatId);
        if (!userState) return;
        
        try {
            if (userState.step === 'awaiting_user_details') {
                const lines = text.split('\n').filter(line => line.trim());
                
                if (lines.length < 4) {
                    await safeSendMessage(chatId, '⚠️ Please provide all required details in the format shown above.\n\nType /cancel to abort.');
                    return;
                }
                
                userState.userDetails = {
                    name: lines[0]?.trim() || '',
                    fatherName: lines[1]?.trim() || '',
                    address: lines[2]?.trim() || '',
                    contact: lines[3]?.trim() || ''
                };
                userState.step = 'awaiting_incident_date';
                userStates.set(chatId, userState);
                
                await safeSendMessage(chatId, '📅 Incident Details\n\n' +
                    'Please provide the incident date (DD/MM/YYYY):\n' +
                    'Example: 15/06/2026');
                return;
            }
            
            if (userState.step === 'awaiting_incident_date') {
                const dateRegex = /^\d{2}\/\d{2}\/\d{4}$/;
                if (!dateRegex.test(text.trim())) {
                    await safeSendMessage(chatId, '⚠️ Please enter a valid date in DD/MM/YYYY format.\nExample: 15/06/2026');
                    return;
                }
                
                userState.incidentDetails = { date: text.trim() };
                userState.step = 'awaiting_incident_location';
                userStates.set(chatId, userState);
                
                await safeSendMessage(chatId, '📍 Please provide the incident location:\n' +
                    'Example: Connaught Place, New Delhi');
                return;
            }
            
            if (userState.step === 'awaiting_incident_location') {
                userState.incidentDetails.location = text.trim();
                userState.step = 'awaiting_incident_description';
                userStates.set(chatId, userState);
                
                await safeSendMessage(chatId, '📝 Describe the incident in detail\n\n' +
                    'Please include:\n' +
                    '• What happened (step by step)\n' +
                    '• Names of accused (if known)\n' +
                    '• Names of witnesses (if any)\n' +
                    '• Any evidence available\n\n' +
                    'Type /cancel to abort.\n\n' +
                    'Send your detailed complaint:');
                return;
            }
            
            if (userState.step === 'awaiting_incident_description') {
                if (text.length < 20) {
                    await safeSendMessage(chatId, '⚠️ Please provide a more detailed description (minimum 20 characters).\n\n' +
                        'Type /cancel to abort.');
                    return;
                }
                
                userState.complaint = text.trim();
                userState.step = 'generating_fir';
                userStates.set(chatId, userState);
                
                await bot.sendChatAction(chatId, 'typing');
                
                try {
                    const response = await fetch('http://localhost:3000/api/generate-fir', {
                        method: 'POST',
                        headers: { 'Content-Type': 'application/json' },
                        body: JSON.stringify({
                            userId: userState.userId,
                            complaint: userState.complaint,
                            language: userState.language || 'english',
                            userDetails: userState.userDetails,
                            incidentDetails: userState.incidentDetails
                        })
                    });
                    
                    const result = await response.json();
                    
                    if (result.success) {
                        // Send FIR in parts if too long
                        const firMessage = result.firDraft;
                        if (firMessage.length > 4000) {
                            const parts = firMessage.match(/.{1,4000}/g);
                            for (const part of parts) {
                                await safeSendMessage(chatId, '📄 FIR Draft (Part ' + (parts.indexOf(part) + 1) + '):\n\n' + part);
                            }
                        } else {
                            await safeSendMessage(chatId, '📄 Generated FIR Draft:\n\n' + firMessage);
                        }
                        
                        // Send summary
                        const summary = '⚖️ BNS Sections: ' + (result.bnsSections?.join(', ') || 'Auto-detected') + '\n' +
                            '🔍 Cognizable: ' + (result.isCognizable ? 'Yes' : 'To be determined') + '\n' +
                            '🔐 Audit Hash: ' + (result.auditHash?.substring(0, 16) || 'N/A') + '...\n\n' +
                            '⚠️ ' + result.disclaimer + '\n\n' +
                            '📌 Next Steps:\n' +
                            '1. Copy this draft\n' +
                            '2. Visit your nearest police station\n' +
                            '3. Get it signed within 3 days (BNSS Sec 173)\n' +
                            '4. Police will assign FIR number';
                        
                        await safeSendMessage(chatId, summary);
                        
                        // Send usage update
                        const sub = subscriptions.get(userState.userId);
                        const now = new Date();
                        const currentPeriod = now.getFullYear() + '-' + now.getMonth();
                        const usage = sub?.usage?.[currentPeriod] || 0;
                        const limit = TIERS[sub?.tier]?.limits?.firPerMonth || 30;
                        const remaining = Math.max(0, limit - usage);
                        await safeSendMessage(chatId, '📊 Usage Update: ' + remaining + '/' + limit + ' FIRs remaining this month.');
                        
                    } else {
                        await safeSendMessage(chatId, '❌ Failed to generate FIR.\n' + (result.error || 'Please try again.'));
                    }
                    
                } catch (error) {
                    console.error('FIR generation error:', error);
                    await safeSendMessage(chatId, '❌ Error generating FIR. Please try again later.');
                }
                
                userStates.delete(chatId);
                return;
            }
        } catch (error) {
            console.error('Message handler error:', error);
            await safeSendMessage(chatId, '❌ An error occurred. Please try again.');
            userStates.delete(chatId);
        }
    });

    console.log('🤖 Telegram bot started successfully!');
}
module.exports = app;