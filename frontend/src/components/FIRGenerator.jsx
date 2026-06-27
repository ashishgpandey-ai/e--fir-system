import React, { useState } from 'react';
import axios from 'axios';
import SimpleQRCode from './SimpleQRCode';

const FIRGenerator = ({ userId, subscriptionActive, subscriptionTier }) => {
    const [complaint, setComplaint] = useState('');
    const [language, setLanguage] = useState('english');
    const [firResult, setFirResult] = useState(null);
    const [loading, setLoading] = useState(false);
    const [userDetails, setUserDetails] = useState({
        name: '',
        fatherName: '',
        address: '',
        city: '',
        state: '',
        pincode: '',
        contact: '',
        email: '',
        aadhar: '',
        age: '',
        gender: 'male'
    });

    const [incidentDetails, setIncidentDetails] = useState({
        date: '',
        time: '',
        location: '',
        policeStation: '',
        district: '',
        description: ''
    });

    const generateFIR = async () => {
        if (!subscriptionActive) {
            alert('Please subscribe to generate FIR');
            return;
        }

        if (!userDetails.name || !userDetails.fatherName || !userDetails.address || !userDetails.contact) {
            alert('Please fill in all required user details (Name, Father Name, Address, Contact)');
            return;
        }

        if (!incidentDetails.date || !incidentDetails.location || !complaint) {
            alert('Please fill in incident details (Date, Location, and Description)');
            return;
        }

        setLoading(true);
        try {
            const response = await axios.post('/api/generate-fir', {
                complaint,
                language,
                userId,
                userDetails,
                incidentDetails
            });
            setFirResult(response.data);
            
            document.getElementById('fir-result').scrollIntoView({ behavior: 'smooth' });
        } catch (error) {
            console.error('Generation failed:', error);
            if (error.response?.status === 403) {
                alert('Subscription required. Please purchase a plan.');
            } else if (error.response?.status === 429) {
                alert('Monthly limit reached. Upgrade your plan.');
            } else {
                alert('Failed to generate FIR. Please try again.');
            }
        } finally {
            setLoading(false);
        }
    };

    const copyToClipboard = () => {
        if (firResult?.firDraft) {
            navigator.clipboard.writeText(firResult.firDraft);
            alert('✅ FIR copied to clipboard!');
        }
    };

    const downloadPDF = async () => {
        try {
            const response = await axios.post('/api/generate-fir-pdf', {
                firContent: firResult.firDraft,
                userDetails,
                incidentDetails
            }, { responseType: 'blob' });
            
            const url = window.URL.createObjectURL(new Blob([response.data]));
            const link = document.createElement('a');
            link.href = url;
            link.setAttribute('download', `FIR_Application_${Date.now()}.pdf`);
            document.body.appendChild(link);
            link.click();
            link.remove();
        } catch (error) {
            alert('PDF generation failed. You can still copy the content.');
        }
    };

    const printFIR = () => {
        const printContent = document.getElementById('fir-content-to-print');
        if (!printContent) return;
        
        const originalContents = document.body.innerHTML;
        document.body.innerHTML = `
            <html>
                <head><title>FIR Application</title>
                <style>
                    body { font-family: 'Times New Roman', serif; padding: 40px; max-width: 800px; margin: auto; line-height: 1.8; }
                    h1 { text-align: center; font-size: 24px; }
                    h2 { text-align: center; font-size: 20px; border-bottom: 2px solid #333; padding-bottom: 10px; }
                    .header { text-align: center; margin-bottom: 30px; }
                    .section { margin: 20px 0; }
                    .field { display: flex; margin: 8px 0; }
                    .label { font-weight: bold; width: 150px; }
                    .value { flex: 1; border-bottom: 1px solid #999; padding: 0 10px; }
                    .signature { margin-top: 40px; }
                    .footer { margin-top: 40px; text-align: center; font-size: 12px; color: #666; }
                    .disclaimer { margin-top: 20px; padding: 15px; background: #f5f5f5; border-left: 4px solid #ff6b35; font-size: 12px; }
                    @media print {
                        button { display: none; }
                        .no-print { display: none; }
                    }
                </style>
                </head>
                <body>
                    ${printContent.innerHTML}
                    <div class="footer">
                        <p>This is an AI-generated FIR application. Please visit the police station for official registration.</p>
                        <p>Generated on: ${new Date().toLocaleString()}</p>
                    </div>
                </body>
            </html>
        `;
        window.print();
        document.body.innerHTML = originalContents;
        window.location.reload();
    };

    const mockFIRPreview = `
========================================
FIR APPLICATION
(Under Section 173, Bharatiya Nagarik Suraksha Sanhita (BNSS) 2023)
========================================

To,
The Superintendent of Police / SHO
[Concerned Police Station]
[District]
Date: ${new Date().toLocaleDateString('en-IN')}

Subject: Application for registration of FIR regarding [Incident Description]

Respected Sir/Madam,

I, [Your Name], son/daughter of [Father's Name], aged [age] years, resident of [Your Address], Mobile [Your Contact], Email [Your Email], hereby request you to register a First Information Report (FIR) regarding the following incident.

Incident Details:
Date: [Incident Date]
Time: [Incident Time]
Location: [Incident Location]

[Your detailed complaint description goes here]

Nature of Offence:
- BNS Sections: (To be determined by police)
- Offence Type: Cognizable/Non-Cognizable (To be determined by police)

Accused Details (if known):
[Name, address, description of accused]

Witness Details (if any):
[Name, address, contact of witnesses]

Evidence:
[Description of available evidence]

I, therefore, request you to take appropriate action on my complaint and register my FIR. I am ready to cooperate with the investigation.

Thanking you.

Yours faithfully,

[Your Name]
[Your Contact]
[Your Address]

(Signature)
Date: ${new Date().toLocaleDateString('en-IN')}

----------------------------------------
For Police Station Use:
FIR Number: [Auto-generated]
Officer Name: [______________]
Date: [______________]
Time: [______________]

Note: This is an AI-generated draft. Final FIR must be signed at police station within 3 days as per BNSS Section 173(1)(ii).
    `;

    return (
        <div className="fir-generator-container">
            <div className="form-section">
                <h2>📝 File Your FIR Application</h2>
                
                {/* User Details Section */}
                <div className="form-group">
                    <h3>👤 Complainant Details</h3>
                    <div className="form-row">
                        <input
                            type="text"
                            placeholder="Full Name *"
                            value={userDetails.name}
                            onChange={(e) => setUserDetails({...userDetails, name: e.target.value})}
                            required
                        />
                        <input
                            type="text"
                            placeholder="Father's Name *"
                            value={userDetails.fatherName}
                            onChange={(e) => setUserDetails({...userDetails, fatherName: e.target.value})}
                            required
                        />
                    </div>
                    <div className="form-row">
                        <input
                            type="number"
                            placeholder="Age"
                            value={userDetails.age}
                            onChange={(e) => setUserDetails({...userDetails, age: e.target.value})}
                        />
                        <select 
                            value={userDetails.gender} 
                            onChange={(e) => setUserDetails({...userDetails, gender: e.target.value})}
                        >
                            <option value="male">Male</option>
                            <option value="female">Female</option>
                            <option value="other">Other</option>
                        </select>
                    </div>
                    <div className="form-row">
                        <input
                            type="text"
                            placeholder="Address *"
                            value={userDetails.address}
                            onChange={(e) => setUserDetails({...userDetails, address: e.target.value})}
                            required
                        />
                    </div>
                    <div className="form-row">
                        <input
                            type="text"
                            placeholder="City"
                            value={userDetails.city}
                            onChange={(e) => setUserDetails({...userDetails, city: e.target.value})}
                        />
                        <input
                            type="text"
                            placeholder="State"
                            value={userDetails.state}
                            onChange={(e) => setUserDetails({...userDetails, state: e.target.value})}
                        />
                        <input
                            type="text"
                            placeholder="Pincode"
                            value={userDetails.pincode}
                            onChange={(e) => setUserDetails({...userDetails, pincode: e.target.value})}
                        />
                    </div>
                    <div className="form-row">
                        <input
                            type="tel"
                            placeholder="Contact Number *"
                            value={userDetails.contact}
                            onChange={(e) => setUserDetails({...userDetails, contact: e.target.value})}
                            required
                        />
                        <input
                            type="email"
                            placeholder="Email ID"
                            value={userDetails.email}
                            onChange={(e) => setUserDetails({...userDetails, email: e.target.value})}
                        />
                        <input
                            type="text"
                            placeholder="Aadhar Number"
                            value={userDetails.aadhar}
                            onChange={(e) => setUserDetails({...userDetails, aadhar: e.target.value})}
                        />
                    </div>
                </div>

                {/* Incident Details */}
                <div className="form-group">
                    <h3>📌 Incident Details</h3>
                    <div className="form-row">
                        <input
                            type="date"
                            placeholder="Incident Date *"
                            value={incidentDetails.date}
                            onChange={(e) => setIncidentDetails({...incidentDetails, date: e.target.value})}
                            required
                        />
                        <input
                            type="time"
                            placeholder="Incident Time"
                            value={incidentDetails.time}
                            onChange={(e) => setIncidentDetails({...incidentDetails, time: e.target.value})}
                        />
                    </div>
                    <div className="form-row">
                        <input
                            type="text"
                            placeholder="Incident Location *"
                            value={incidentDetails.location}
                            onChange={(e) => setIncidentDetails({...incidentDetails, location: e.target.value})}
                            required
                        />
                    </div>
                    <div className="form-row">
                        <input
                            type="text"
                            placeholder="Police Station (Jurisdiction)"
                            value={incidentDetails.policeStation}
                            onChange={(e) => setIncidentDetails({...incidentDetails, policeStation: e.target.value})}
                        />
                        <input
                            type="text"
                            placeholder="District"
                            value={incidentDetails.district}
                            onChange={(e) => setIncidentDetails({...incidentDetails, district: e.target.value})}
                        />
                    </div>
                </div>

                {/* Complaint Description */}
                <div className="form-group">
                    <h3>📝 Incident Description *</h3>
                    <textarea
                        className="complaint-input"
                        rows="8"
                        placeholder="Describe the incident in detail...
                        
Please include:
• What happened (step by step)
• Names/descriptions of accused (if known)
• Names of witnesses (if any)
• Any evidence available
• Any other relevant information"
                        value={complaint}
                        onChange={(e) => setComplaint(e.target.value)}
                    />
                </div>

                {/* Language Selection */}
                <div className="form-group">
                    <label>Language: </label>
                    <select value={language} onChange={(e) => setLanguage(e.target.value)}>
                        <option value="english">English</option>
                        <option value="hindi">हिंदी (Hindi)</option>
                    </select>
                </div>

                {/* Subscription Info */}
                {subscriptionActive && (
                    <div className="subscription-info">
                        ✅ Active {subscriptionTier} Plan
                    </div>
                )}

                {/* Generate Button */}
                <button 
                    onClick={generateFIR} 
                    disabled={loading || !subscriptionActive}
                    className="generate-btn"
                >
                    {loading ? '🤖 Generating FIR Application...' : '🚔 Generate FIR Application'}
                </button>
            </div>

            {/* FIR Result Display */}
            <div id="fir-result" className="fir-result-section">
                <div className="result-header">
                    <h3>📄 FIR Application</h3>
                    <div className="action-buttons">
                        <button onClick={copyToClipboard} className="copy-btn">📋 Copy</button>
                        <button onClick={downloadPDF} className="pdf-btn">📥 Download PDF</button>
                        <button onClick={printFIR} className="print-btn">🖨️ Print</button>
                    </div>
                </div>
                
                {/* Show generated FIR or mock preview */}
                <div id="fir-content-to-print" className="fir-content">
                    {firResult ? (
                        <pre>{firResult.firDraft}</pre>
                    ) : (
                        <div className="mock-preview">
                            <div className="mock-badge">🔧 MOCK PREVIEW</div>
                            <p className="mock-hint">Fill the form and click "Generate FIR Application" to see your custom FIR</p>
                            <pre className="mock-fir">{mockFIRPreview}</pre>
                        </div>
                    )}
                </div>
                
                {firResult && (
                    <>
                        <div className="legal-info">
                            <p><strong>⚖️ BNS Sections Identified:</strong> {firResult.bnsSections?.join(', ') || 'Auto-detected'}</p>
                            <p><strong>🔍 Cognizable Offence:</strong> {firResult.isCognizable ? 'Yes' : 'To be determined by police'}</p>
                            <p><strong>🕒 Generated:</strong> {new Date(firResult.generatedAt).toLocaleString()}</p>
                            <p><strong>🔐 Audit Hash:</strong> <code>{firResult.auditHash?.substring(0, 16)}...</code></p>
                            <p><strong>🤖 Mode:</strong> {firResult.usingMock ? 'Mock Mode (Testing)' : 'AI Generated'}</p>
                            <div className="disclaimer">
                                ⚠️ <strong>Legal Disclaimer:</strong> {firResult.disclaimer}
                            </div>
                        </div>

                        {/* QR Code Section - Added Here */}
                        <div className="qr-code-section">
                            <SimpleQRCode 
                                value={firResult.firDraft}
                                size={200}
                                title="🔗 FIR Reference QR Code"
                            />
                        </div>
                    </>
                )}
            </div>

            <style>{`
                .mock-preview {
                    padding: 10px;
                }
                .mock-badge {
                    display: inline-block;
                    background: #ff6b35;
                    color: white;
                    padding: 4px 16px;
                    border-radius: 20px;
                    font-size: 0.8rem;
                    font-weight: 600;
                    margin-bottom: 10px;
                }
                .mock-hint {
                    color: #666;
                    font-size: 0.9rem;
                    margin-bottom: 15px;
                }
                .mock-fir {
                    background: #f5f5f5;
                    padding: 15px;
                    border-radius: 8px;
                    font-family: 'Courier New', monospace;
                    font-size: 13px;
                    line-height: 1.6;
                    white-space: pre-wrap;
                    border: 1px dashed #ccc;
                    max-height: 400px;
                    overflow-y: auto;
                }
                .mock-fir:hover {
                    border-color: #ff6b35;
                }
                .fir-content pre {
                    white-space: pre-wrap;
                    font-family: 'Courier New', monospace;
                    font-size: 13px;
                    line-height: 1.6;
                    background: #f8f9fa;
                    padding: 20px;
                    border-radius: 8px;
                    max-height: 500px;
                    overflow-y: auto;
                }
                .qr-code-section {
                    margin-top: 25px;
                    padding-top: 20px;
                    border-top: 2px solid #e9ecef;
                }
                .qr-code-section h4 {
                    color: #1a1a2e;
                    margin-bottom: 10px;
                }
            `}</style>
        </div>
    );
};

export default FIRGenerator;