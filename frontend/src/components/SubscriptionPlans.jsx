import React, { useState } from 'react';
import axios from 'axios';
import QRPayment from './QRPayment';

const SubscriptionPlans = ({ userId, onSubscribe }) => {
    const [loading, setLoading] = useState(false);
    const [showQR, setShowQR] = useState(false);
    const [selectedTier, setSelectedTier] = useState(null);

    const plans = [
        {
            id: 'INDIVIDUAL',
            name: 'Individual Pro',
            price: '₹49',
            period: 'month',
            tagline: 'For individual citizens',
            features: [
                '30 FIR applications per month',
                'English & Hindi support',
                'BNS section detection',
                'PDF export with signature space',
                'Audit trail for legal validity',
                'Print-ready format'
            ],
            popular: true,
            icon: '👤'
        },
        {
            id: 'ADVOCATE',
            name: 'Advocate Pro',
            price: '₹49',
            period: 'month',
            tagline: 'For legal professionals',
            features: [
                '100 FIR applications per month',
                'English & Hindi support',
                'BNS section detection',
                'PDF export with signature space',
                'Audit trail for legal validity',
                'Priority support',
                'Bulk processing',
                'Client management'
            ],
            popular: false,
            icon: '⚖️'
        }
    ];

    const handleSubscribe = async (tier) => {
        if (!userId) {
            alert('Please login first');
            return;
        }

        setLoading(true);
        try {
            const userEmail = prompt('Enter your email address:');
            const userContact = prompt('Enter your phone number:');
            
            if (!userEmail || !userEmail.includes('@')) {
                alert('Please enter a valid email address');
                setLoading(false);
                return;
            }
            
            if (!userContact || userContact.length < 10) {
                alert('Please enter a valid 10-digit phone number');
                setLoading(false);
                return;
            }

            const response = await axios.post('/api/create-subscription', {
                userId,
                userEmail: userEmail,
                userContact: userContact,
                tier
            });

            const options = {
                key: response.data.key,
                subscription_id: response.data.subscriptionId,
                name: 'e-FIR System',
                description: tier + ' Plan - ₹49/month',
                handler: async function(razorpayResponse) {
                    try {
                        await axios.post('/api/verify-subscription', {
                            razorpay_subscription_id: razorpayResponse.razorpay_subscription_id,
                            razorpay_payment_id: razorpayResponse.razorpay_payment_id,
                            razorpay_signature: razorpayResponse.razorpay_signature
                        });
                        alert('✅ Subscription activated successfully!');
                        if (onSubscribe) onSubscribe();
                    } catch (error) {
                        console.error('Verification error:', error);
                        alert('Payment was successful but verification failed. Please contact support.');
                    }
                },
                prefill: {
                    email: userEmail,
                    contact: userContact
                },
                theme: {
                    color: '#3399cc'
                }
            };

            const razorpay = new window.Razorpay(options);
            razorpay.open();
        } catch (error) {
            console.error('Subscription error:', error);
            if (error.response?.data?.error) {
                alert('Failed to create subscription: ' + (error.response.data.error.description || error.response.data.error));
            } else {
                alert('Failed to create subscription. Please try again.');
            }
        } finally {
            setLoading(false);
        }
    };

    return (
        <div className="plans-container">
            <div className="plans-header">
                <h1>Choose Your Plan</h1>
                <p className="subtitle">All plans at just ₹49/month • Cancel anytime</p>
            </div>
            
            <div className="plans-grid">
                {plans.map(plan => (
                    <div key={plan.id} className={'plan-card ' + (plan.popular ? 'popular' : '')}>
                        {plan.popular && <div className="popular-badge">⭐ Most Popular</div>}
                        <div className="plan-icon">{plan.icon}</div>
                        <h3>{plan.name}</h3>
                        <p className="plan-tagline">{plan.tagline}</p>
                        <div className="price">
                            {plan.price}
                            <span>/{plan.period}</span>
                        </div>
                        <ul className="features">
                            {plan.features.map((feature, idx) => (
                                <li key={idx}>✓ {feature}</li>
                            ))}
                        </ul>
                        <button 
                            onClick={() => {
                                setSelectedTier(plan.id);
                                setShowQR(true);
                            }}
                            className="qr-pay-btn"
                        >
                            📱 Pay with QR
                        </button>
                        <button 
                            onClick={() => handleSubscribe(plan.id)}
                            disabled={loading}
                            className="subscribe-btn"
                        >
                            {loading ? 'Processing...' : 'Subscribe Now'}
                        </button>
                    </div>
                ))}
            </div>

            {showQR && (
                <div className="qr-modal-overlay" onClick={() => setShowQR(false)}>
                    <div className="qr-modal" onClick={(e) => e.stopPropagation()}>
                        <button className="qr-modal-close" onClick={() => setShowQR(false)}>✕</button>
                        <QRPayment 
                            userId={userId} 
                            tier={selectedTier}
                            onPaymentSuccess={() => {
                                setShowQR(false);
                                if (onSubscribe) onSubscribe();
                            }}
                        />
                    </div>
                </div>
            )}

            <div className="plans-footer">
                <p>🔒 Secure payment via Razorpay</p>
                <p>📜 Legally compliant with BNS 2023</p>
                <p>🕒 3-day signature deadline as per BNSS Sec 173</p>
            </div>
        </div>
    );
};

export default SubscriptionPlans;