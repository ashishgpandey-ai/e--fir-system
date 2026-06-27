import React, { useState, useEffect, useCallback, useRef } from 'react';
import axios from 'axios';

const QRPayment = ({ userId, tier, onPaymentSuccess }) => {
    const [qrImage, setQrImage] = useState(null);
    const [shortUrl, setShortUrl] = useState(null);
    const [loading, setLoading] = useState(false);
    const [status, setStatus] = useState('pending');
    const [checking, setChecking] = useState(false);
    const [countdown, setCountdown] = useState(0);
    const intervalRef = useRef(null);

    // Define startCheckingStatus before createQRPayment
    const startCheckingStatus = useCallback((id) => {
        setChecking(true);
        let attempts = 0;
        const maxAttempts = 30;

        // Clear any existing interval
        if (intervalRef.current) {
            clearInterval(intervalRef.current);
        }

        intervalRef.current = setInterval(async () => {
            attempts++;
            setCountdown(attempts);
            
            try {
                const response = await axios.get(`/api/qr-payment-status/${id}`);
                console.log('Payment Status:', response.data);
                
                if (response.data.isPaid) {
                    clearInterval(intervalRef.current);
                    intervalRef.current = null;
                    setChecking(false);
                    setStatus('paid');
                    alert('✅ Payment received! Subscription activated.');
                    if (onPaymentSuccess) onPaymentSuccess();
                } else if (attempts >= maxAttempts) {
                    clearInterval(intervalRef.current);
                    intervalRef.current = null;
                    setChecking(false);
                    setStatus('expired');
                    alert('⏰ Payment timeout. Please try again.');
                }
            } catch (error) {
                console.error('Status check error:', error);
            }
        }, 5000);
    }, [onPaymentSuccess]);

    const createQRPayment = useCallback(async () => {
        setLoading(true);
        try {
            const response = await axios.post('/api/create-qr-payment', {
                userId,
                tier
            });
            
            console.log('QR Payment Response:', response.data);
            
            setQrImage(response.data.qrImageUrl);
            setShortUrl(response.data.shortUrl);
            
            // Start checking payment status
            startCheckingStatus(response.data.qrId);
            
        } catch (error) {
            console.error('QR creation failed:', error);
            alert('Failed to create QR payment. Please try again.\n\nMock Mode: Payment will auto-activate in 10 seconds.');
            // Show mock QR on error
            setQrImage('data:image/svg+xml;base64,' + btoa(`
                <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 200" width="200" height="200">
                    <rect width="200" height="200" fill="white" rx="10"/>
                    <rect x="30" y="30" width="40" height="40" fill="#1a1a2e"/>
                    <rect x="90" y="30" width="20" height="20" fill="#1a1a2e"/>
                    <rect x="140" y="30" width="30" height="30" fill="#1a1a2e"/>
                    <rect x="30" y="90" width="20" height="20" fill="#1a1a2e"/>
                    <rect x="90" y="90" width="20" height="20" fill="#1a1a2e"/>
                    <rect x="140" y="90" width="30" height="30" fill="#1a1a2e"/>
                    <rect x="30" y="140" width="40" height="40" fill="#1a1a2e"/>
                    <rect x="90" y="140" width="20" height="20" fill="#1a1a2e"/>
                    <rect x="140" y="140" width="30" height="30" fill="#1a1a2e"/>
                    <text x="40" y="190" font-size="12" fill="#666">Mock QR</text>
                    <text x="120" y="190" font-size="14" fill="#4CAF50" font-weight="bold">₹49</text>
                </svg>
            `));
            // Auto-activate after 10 seconds as fallback
            setTimeout(() => {
                alert('✅ Mock: Payment simulated! Subscription activated.');
                if (onPaymentSuccess) onPaymentSuccess();
            }, 10000);
        } finally {
            setLoading(false);
        }
    }, [userId, tier, onPaymentSuccess, startCheckingStatus]);

    useEffect(() => {
        createQRPayment();
        
        // Cleanup interval on unmount
        return () => {
            if (intervalRef.current) {
                clearInterval(intervalRef.current);
                intervalRef.current = null;
            }
        };
    }, [createQRPayment]);

    if (loading) {
        return <div className="qr-loading">⏳ Generating QR Code...</div>;
    }

    return (
        <div className="qr-payment-container">
            <h3>📱 Pay with UPI (Mock Mode)</h3>
            <p className="qr-amount">Amount: ₹49</p>
            <p className="qr-mock-note">🔧 Mock Mode: Payment auto-activates in 10 seconds</p>
            
            {qrImage && (
                <div className="qr-code-display">
                    <img 
                        src={qrImage} 
                        alt="UPI QR Code" 
                        className="qr-image"
                    />
                    <p className="qr-instruction">
                        Scan this QR code with any UPI app<br/>
                        (Mock QR - Testing Mode)
                    </p>
                    {shortUrl && (
                        <button 
                            onClick={() => {
                                navigator.clipboard.writeText(shortUrl);
                                alert('✅ UPI link copied!');
                            }}
                            className="qr-copy-link"
                        >
                            📋 Copy UPI Link
                        </button>
                    )}
                </div>
            )}

            {checking && (
                <div className="qr-waiting">
                    <div className="spinner">⏳</div>
                    <p>Waiting for payment...</p>
                    <p className="qr-timer">Checking for {countdown * 5} seconds</p>
                    <p className="qr-hint">Mock: Payment will auto-activate in 10 seconds</p>
                </div>
            )}

            {status === 'paid' && (
                <div className="qr-success">
                    ✅ Payment Successful!<br/>
                    Your subscription is now active.
                </div>
            )}

            {status === 'expired' && (
                <div className="qr-expired">
                    ⏰ Payment expired. Please try again.
                    <button onClick={createQRPayment} className="retry-btn">
                        🔄 Generate New QR
                    </button>
                </div>
            )}

            <style>{`
                .qr-payment-container {
                    max-width: 400px;
                    margin: 0 auto;
                    padding: 20px;
                    text-align: center;
                }
                .qr-amount {
                    font-size: 24px;
                    font-weight: bold;
                    color: #3399cc;
                }
                .qr-mock-note {
                    color: #ff6b35;
                    font-size: 12px;
                    margin: 5px 0;
                    background: #fff3cd;
                    padding: 5px 10px;
                    border-radius: 5px;
                }
                .qr-image {
                    max-width: 220px;
                    height: auto;
                    margin: 15px auto;
                    border: 2px solid #ddd;
                    border-radius: 10px;
                    padding: 10px;
                    background: white;
                }
                .qr-instruction {
                    color: #666;
                    font-size: 13px;
                    margin: 10px 0;
                }
                .qr-copy-link {
                    display: inline-block;
                    margin-top: 10px;
                    padding: 8px 20px;
                    background: #6c757d;
                    color: white;
                    border: none;
                    border-radius: 5px;
                    cursor: pointer;
                    font-size: 14px;
                }
                .qr-copy-link:hover {
                    background: #5a6268;
                }
                .qr-waiting {
                    margin-top: 20px;
                    padding: 15px;
                    background: #fff3cd;
                    border-radius: 8px;
                }
                .spinner {
                    font-size: 30px;
                    animation: spin 1s linear infinite;
                }
                @keyframes spin {
                    0% { transform: rotate(0deg); }
                    100% { transform: rotate(360deg); }
                }
                .qr-timer {
                    font-size: 12px;
                    color: #666;
                    margin-top: 5px;
                }
                .qr-hint {
                    font-size: 13px;
                    color: #856404;
                    margin-top: 10px;
                    font-weight: bold;
                }
                .qr-success {
                    margin-top: 20px;
                    padding: 20px;
                    background: #d4edda;
                    border-radius: 8px;
                    color: #155724;
                    font-weight: bold;
                }
                .qr-expired {
                    margin-top: 20px;
                    padding: 20px;
                    background: #f8d7da;
                    border-radius: 8px;
                    color: #721c24;
                }
                .retry-btn {
                    margin-top: 10px;
                    padding: 8px 20px;
                    background: #3399cc;
                    color: white;
                    border: none;
                    border-radius: 5px;
                    cursor: pointer;
                }
                .qr-loading {
                    text-align: center;
                    padding: 40px;
                    font-size: 18px;
                }
            `}</style>
        </div>
    );
};

export default QRPayment;