import React, { useState } from 'react';
import { QRCodeCanvas } from 'qrcode.react';

const SimpleQRCode = ({ value, size = 200, title = 'Scan QR Code' }) => {
    const [showQR, setShowQR] = useState(false);

    if (!value) return null;

    return (
        <div className="simple-qr-container">
            <button 
                onClick={() => setShowQR(!showQR)}
                className="toggle-qr-btn"
            >
                {showQR ? '🔒 Hide QR Code' : '📱 Show QR Code'}
            </button>

            {showQR && (
                <div className="qr-display-box">
                    <h4>{title}</h4>
                    <QRCodeCanvas 
                        value={value} 
                        size={size}
                        bgColor="#ffffff"
                        fgColor="#1a1a2e"
                        level="H"
                        includeMargin={true}
                    />
                    <p className="qr-value">{value.substring(0, 100)}...</p>
                </div>
            )}

            <style>{`
                .simple-qr-container {
                    margin: 10px 0;
                    text-align: center;
                }
                .toggle-qr-btn {
                    background: linear-gradient(135deg, #6c757d, #495057);
                    color: white;
                    padding: 10px 24px;
                    border: none;
                    border-radius: 8px;
                    cursor: pointer;
                    font-size: 14px;
                    font-weight: 600;
                    transition: all 0.3s;
                }
                .toggle-qr-btn:hover {
                    transform: translateY(-2px);
                    box-shadow: 0 4px 15px rgba(0,0,0,0.2);
                }
                .qr-display-box {
                    margin-top: 15px;
                    padding: 25px;
                    background: white;
                    border-radius: 12px;
                    box-shadow: 0 4px 20px rgba(0,0,0,0.1);
                    display: inline-block;
                    animation: fadeIn 0.3s ease;
                }
                .qr-display-box h4 {
                    margin-bottom: 15px;
                    color: #1a1a2e;
                    font-size: 16px;
                }
                .qr-value {
                    font-size: 11px;
                    color: #666;
                    word-break: break-all;
                    max-width: 300px;
                    margin-top: 12px;
                    background: #f8f9fa;
                    padding: 8px;
                    border-radius: 5px;
                    border: 1px solid #e9ecef;
                }
                @keyframes fadeIn {
                    from { opacity: 0; transform: scale(0.95); }
                    to { opacity: 1; transform: scale(1); }
                }
            `}</style>
        </div>
    );
};

export default SimpleQRCode;