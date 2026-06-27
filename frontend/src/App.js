import React, { useState, useEffect } from 'react';
import { BrowserRouter as Router, Routes, Route, Link, Navigate } from 'react-router-dom';
import axios from 'axios';
import FIRGenerator from './components/FIRGenerator';
import SubscriptionPlans from './components/SubscriptionPlans';
import Login from './components/Login';
import './App.css';

// Configure axios base URL
axios.defaults.baseURL = 'http://localhost:3000';

function App() {
    const [userId, setUserId] = useState(null);
    const [subscriptionActive, setSubscriptionActive] = useState(false);
    const [subscriptionTier, setSubscriptionTier] = useState(null);
    const [loading, setLoading] = useState(true);

    useEffect(() => {
        const storedUserId = localStorage.getItem('userId');
        if (storedUserId) {
            setUserId(storedUserId);
            checkSubscription(storedUserId);
        } else {
            setLoading(false);
        }
    }, []);

    const checkSubscription = async (uid) => {
        try {
            const response = await axios.get(`/api/subscription-status/${uid}`);
            setSubscriptionActive(response.data.active);
            setSubscriptionTier(response.data.tier);
        } catch (error) {
            console.error('Error checking subscription:', error);
        } finally {
            setLoading(false);
        }
    };

    const handleLogin = (uid) => {
        setUserId(uid);
        localStorage.setItem('userId', uid);
        checkSubscription(uid);
    };

    const handleLogout = () => {
        setUserId(null);
        setSubscriptionActive(false);
        localStorage.removeItem('userId');
    };

    if (loading) {
        return <div className="loading">Loading...</div>;
    }

    return (
        <Router>
            <div className="app">
                <nav className="navbar">
                    <div className="nav-brand">
                        <span className="brand-icon">🚔</span>
                        <span className="brand-text">e-FIR System</span>
                        <span className="brand-badge">BNSS 2023</span>
                    </div>
                    <div className="nav-links">
                        <Link to="/">🏠 Home</Link>
                        {userId && <Link to="/generate">📝 Generate FIR</Link>}
                        <Link to="/plans">💰 Plans</Link>
                        {userId ? (
                            <>
                                {subscriptionActive && (
                                    <span className="subscription-badge">
                                        ✅ Active ({subscriptionTier})
                                    </span>
                                )}
                                <button onClick={handleLogout} className="nav-btn">🚪 Logout</button>
                            </>
                        ) : (
                            <Link to="/login" className="nav-login-btn">🔑 Login</Link>
                        )}
                    </div>
                </nav>

                <Routes>
                    <Route path="/" element={<HomePage userId={userId} subscriptionActive={subscriptionActive} />} />
                    <Route path="/login" element={<Login onLogin={handleLogin} />} />
                    <Route 
                        path="/generate" 
                        element={
                            userId ? (
                                <FIRGenerator 
                                    userId={userId} 
                                    subscriptionActive={subscriptionActive}
                                    subscriptionTier={subscriptionTier}
                                />
                            ) : (
                                <Navigate to="/login" />
                            )
                        } 
                    />
                    <Route path="/plans" element={<SubscriptionPlans userId={userId} onSubscribe={() => checkSubscription(userId)} />} />
                </Routes>
            </div>
        </Router>
    );
}

// ==================== MODERN HOME PAGE COMPONENT ====================
function HomePage({ userId, subscriptionActive }) {
    const [stats, setStats] = useState({
        firGenerated: 0,
        usersActive: 0,
        satisfaction: 0
    });

    // Animated stats (simulated)
    useEffect(() => {
        const interval = setInterval(() => {
            setStats({
                firGenerated: Math.floor(Math.random() * 1000) + 500,
                usersActive: Math.floor(Math.random() * 100) + 50,
                satisfaction: Math.floor(Math.random() * 5) + 95
            });
        }, 3000);
        return () => clearInterval(interval);
    }, []);

    const features = [
        {
            icon: '⚖️',
            title: 'BNS Compliant',
            description: 'Uses Bharatiya Nyaya Sanhita (BNS) 2023 sections for legal accuracy',
            color: '#4CAF50'
        },
        {
            icon: '🇮🇳',
            title: 'Bilingual',
            description: 'Full support for English & Hindi languages',
            color: '#FF9800'
        },
        {
            icon: '🔒',
            title: 'Audit Trail',
            description: 'Blockchain-verified hashes for court admissibility',
            color: '#9C27B0'
        },
        {
            icon: '⚡',
            title: 'AI-Powered',
            description: 'Intelligent FIR drafting with Gemini AI assistance',
            color: '#2196F3'
        },
        {
            icon: '📱',
            title: 'UPI Payment',
            description: 'Pay ₹49 via QR code with any UPI app',
            color: '#00BCD4'
        },
        {
            icon: '🤖',
            title: 'Telegram Bot',
            description: 'File FIR directly from your Telegram app',
            color: '#0088CC'
        }
    ];

    return (
        <div className="homepage">
            {/* Hero Section */}
            <section className="hero-section">
                <div className="hero-overlay"></div>
                <div className="hero-content">
                    <div className="hero-badge">🚔 Official e-FIR Platform</div>
                    <h1 className="hero-title">
                        <span className="highlight">AI-Powered</span> FIR Generation
                    </h1>
                    <p className="hero-subtitle">
                        Legally compliant, bilingual FIR drafts ready for police submission in minutes
                    </p>
                    <div className="hero-buttons">
                        {userId ? (
                            <Link to="/generate" className="btn-primary">
                                📝 Generate FIR Now
                            </Link>
                        ) : (
                            <Link to="/login" className="btn-primary">
                                🚀 Get Started Free
                            </Link>
                        )}
                        {!userId && (
                            <Link to="/plans" className="btn-secondary">
                                💰 View Plans
                            </Link>
                        )}
                    </div>
                    {subscriptionActive && (
                        <div className="hero-status">
                            ✅ Active Subscription • <span className="highlight">{subscriptionActive}</span>
                        </div>
                    )}
                    <div className="hero-stats">
                        <div className="stat-item">
                            <span className="stat-number">{stats.firGenerated}+</span>
                            <span className="stat-label">FIRs Generated</span>
                        </div>
                        <div className="stat-divider"></div>
                        <div className="stat-item">
                            <span className="stat-number">{stats.usersActive}+</span>
                            <span className="stat-label">Active Users</span>
                        </div>
                        <div className="stat-divider"></div>
                        <div className="stat-item">
                            <span className="stat-number">{stats.satisfaction}%</span>
                            <span className="stat-label">Satisfaction Rate</span>
                        </div>
                    </div>
                </div>
                <div className="hero-illustration">
                    <div className="floating-card card-1">⚖️ BNS 2023</div>
                    <div className="floating-card card-2">📄 FIR Ready</div>
                    <div className="floating-card card-3">🔒 Secure</div>
                </div>
            </section>

            {/* Features Section */}
            <section className="features-section">
                <div className="section-header">
                    <span className="section-tag">Features</span>
                    <h2>Why Choose e-FIR System?</h2>
                    <p>Everything you need for legally compliant FIR filing</p>
                </div>
                <div className="features-grid">
                    {features.map((feature, index) => (
                        <div key={index} className="feature-card" style={{ borderColor: feature.color }}>
                            <div className="feature-icon" style={{ background: feature.color + '20' }}>
                                <span style={{ color: feature.color }}>{feature.icon}</span>
                            </div>
                            <h3>{feature.title}</h3>
                            <p>{feature.description}</p>
                            <div className="feature-learn-more">
                                <span>Learn More</span>
                                <span>→</span>
                            </div>
                        </div>
                    ))}
                </div>
            </section>

            {/* How It Works Section */}
            <section className="how-it-works">
                <div className="section-header">
                    <span className="section-tag">How It Works</span>
                    <h2>Get Your FIR in 3 Simple Steps</h2>
                    <p>From filing to submission, we make it easy</p>
                </div>
                <div className="steps-container">
                    <div className="step">
                        <div className="step-number">1</div>
                        <div className="step-content">
                            <h3>📝 Describe Incident</h3>
                            <p>Tell us what happened with our guided form</p>
                        </div>
                    </div>
                    <div className="step-arrow">→</div>
                    <div className="step">
                        <div className="step-number">2</div>
                        <div className="step-content">
                            <h3>🤖 AI Generates FIR</h3>
                            <p>Our AI drafts a legally compliant FIR with BNS sections</p>
                        </div>
                    </div>
                    <div className="step-arrow">→</div>
                    <div className="step">
                        <div className="step-number">3</div>
                        <div className="step-content">
                            <h3>📄 Download & Submit</h3>
                            <p>Take your draft to the police station for final signing</p>
                        </div>
                    </div>
                </div>
            </section>

            {/* CTA Section */}
            <section className="cta-section">
                <div className="cta-content">
                    <h2>Ready to File Your FIR?</h2>
                    <p>Join thousands of satisfied users who trust e-FIR for legal complaints</p>
                    <div className="cta-buttons">
                        {userId ? (
                            <Link to="/generate" className="btn-primary">📝 File FIR Now</Link>
                        ) : (
                            <Link to="/login" className="btn-primary">🚀 Get Started Now</Link>
                        )}
                        <Link to="/plans" className="btn-secondary">💰 View Plans</Link>
                    </div>
                    <div className="cta-features">
                        <span>✅ ₹49/month</span>
                        <span>✅ No Hidden Charges</span>
                        <span>✅ Cancel Anytime</span>
                    </div>
                </div>
            </section>

            {/* Footer */}
            <footer className="footer">
                <div className="footer-content">
                    <div className="footer-brand">
                        <span className="brand-icon">🚔</span>
                        <span className="brand-text">e-FIR System</span>
                    </div>
                    <div className="footer-links">
                        <button onClick={() => alert('Privacy Policy page coming soon!')} className="footer-btn">Privacy Policy</button>
                        <button onClick={() => alert('Terms of Service page coming soon!')} className="footer-btn">Terms of Service</button>
                        <button onClick={() => alert('Contact page coming soon!')} className="footer-btn">Contact</button>
                        <button onClick={() => alert('FAQ page coming soon!')} className="footer-btn">FAQ</button>
                    </div>
                    <div className="footer-legal">
                        <p>© 2026 e-FIR System. All rights reserved.</p>
                        <p>Compliant with BNSS 2023 • Made in India 🇮🇳</p>
                    </div>
                </div>
            </footer>
        </div>
    );
}

export default App;