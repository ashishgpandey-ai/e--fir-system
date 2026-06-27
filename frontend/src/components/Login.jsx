import React, { useState } from 'react';

const Login = ({ onLogin }) => {
    const [name, setName] = useState('');
    const [email, setEmail] = useState('');
    const [loading, setLoading] = useState(false);

    const handleLogin = async () => {
        if (!name || !email) {
            alert('Please enter name and email');
            return;
        }

        const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
        if (!emailRegex.test(email)) {
            alert('Please enter a valid email address');
            return;
        }

        setLoading(true);
        try {
            const userId = `user_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
            
            localStorage.setItem('userName', name);
            localStorage.setItem('userEmail', email);
            localStorage.setItem('userId', userId);
            
            onLogin(userId);
        } catch (error) {
            console.error('Login error:', error);
            alert('Login failed');
        } finally {
            setLoading(false);
        }
    };

    return (
        <div className="login-container">
            <div className="login-card">
                <div className="login-header">
                    <span className="login-icon">🚔</span>
                    <h2>Welcome Back</h2>
                    <p>Sign in to access your e-FIR dashboard</p>
                </div>
                
                <div className="login-form">
                    <input
                        type="text"
                        placeholder="Full Name"
                        value={name}
                        onChange={(e) => setName(e.target.value)}
                        className="login-input"
                    />
                    <input
                        type="email"
                        placeholder="Email Address"
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        className="login-input"
                    />
                    
                    <button onClick={handleLogin} disabled={loading} className="login-btn">
                        {loading ? '⏳ Creating Account...' : '🚀 Get Started'}
                    </button>
                </div>
                
                <div className="login-footer">
                    <p>By continuing, you agree to our Terms & Privacy Policy</p>
                </div>
            </div>
        </div>
    );
};

export default Login;