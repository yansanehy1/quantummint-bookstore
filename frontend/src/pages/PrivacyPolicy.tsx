import React, { useEffect } from 'react';

const PrivacyPolicy: React.FC = () => {
    useEffect(() => {
        document.title = 'Privacy Policy - Quantummint Bookstore';
    }, []);

    return (
        <div className="privacy-policy-page">
            <div className="policy-container">
                <h1>Privacy Policy</h1>
                <p className="last-updated">Last Updated: November 28, 2024</p>

                <section>
                    <h2>1. Information We Collect</h2>
                    <p>At QuantumMint Bookstore, we collect information that you provide directly to us, including:</p>
                    <ul>
                        <li>Account information (name, email address, phone number)</li>
                        <li>Device identifiers and device IDs for secure DRM and offline escrow tracking</li>
                        <li>KYC documents submitted by creators (National ID, Passport)</li>
                        <li>Reading preferences and analytics</li>
                        <li>Referral program data</li>
                        <li>Communication preferences</li>
                    </ul>
                </section>

                <section>
                    <h2>2. How We Use Your Information</h2>
                    <p>We use the collected information to:</p>
                    <ul>
                        <li>Provide and maintain our services</li>
                        <li>Process your transactions and manage your wallet securely</li>
                        <li>Deliver audiobooks and course materials</li>
                        <li>Improve our platform and personalize your experience</li>
                        <li>Communicate with you about updates, offers, and support</li>
                        <li>Detect and prevent fraud and abuse</li>
                    </ul>
                </section>

                <section>
                    <h2>3. Data Security</h2>
                    <p>We implement industry-standard security measures to protect your personal information:</p>
                    <ul>
                        <li>End-to-end encryption for sensitive data in transit and at rest</li>
                        <li>Secure payment processing via authorized telecom partners and Stripe; wallet balances are stored securely on our servers and transactions are processed by our partners</li>
                        <li>We do not store mobile money PINs on our servers; payment authorizations happen with partners</li>
                        <li>KYC documents are stored on encrypted private servers, used only for identity verification, and are never shared with third parties except as required by law</li>
                        <li>Regular security audits, access controls, and role-based access to sensitive data</li>
                    </ul>
                </section>

                <section>
                    <h2>4. Microphone and Audio Data</h2>
                    <p>Microphone access is used strictly to record a 10-second sample for AI voice processing when creators submit a voice sample. This audio is only used for identity/voice verification and is stored securely for that single purpose. It is not used for advertising or other profiling, and users may request deletion of their voice samples at any time via our support channels.</p>
                </section>

                <section>
                    <h2>5. Third-Party Services</h2>
                    <p>We work with trusted third-party services:</p>
                    <ul>
                        <li><strong>Payment Processors:</strong> Stripe, Orange Money, QMoney</li>
                        <li><strong>SMS Services:</strong> Africa's Talking</li>
                        <li><strong>AI Services:</strong> Google AI, OpenAI (for audiobook generation)</li>
                        <li><strong>Analytics:</strong> Google Analytics, Mixpanel</li>
                    </ul>
                    <p>These partners have their own privacy policies governing their use of your information.</p>
                </section>

                <section>
                    <h2>6. Your Rights</h2>
                    <p>You have the right to:</p>
                    <ul>
                        <li>Access your personal data</li>
                        <li>Request corrections to your information</li>
                        <li>Delete your account and associated data</li>
                        <li>Opt out of marketing communications</li>
                        <li>Export your data in a portable format</li>
                    </ul>
                    <p>To request account deletion, you can use the in-app Settings → Delete Account option (if available) or visit our support page at <a href="/support">https://quantummint.net/support</a> or email privacy@quantummint.net. We will process deletion requests in accordance with applicable law and confirm when complete.</p>
                </section>

                <section>
                    <h2>7. Cookies and Tracking</h2>
                    <p>We use cookies and similar technologies to enhance your experience, analyze usage patterns, and personalize content. You can control cookie preferences through your browser settings.</p>
                </section>

                <section>
                    <h2>8. Children's Privacy</h2>
                    <p>Our service is not intended for children under 13. We do not knowingly collect personal information from children under 13. If you believe we have collected such information, please contact us immediately.</p>
                </section>

                <section>
                    <h2>9. Changes to This Policy</h2>
                    <p>We may update this Privacy Policy from time to time. We will notify you of significant changes via email or through our platform.</p>
                </section>

                <section>
                    <h2>9. Contact Us</h2>
                    <p>If you have questions about this Privacy Policy, please contact us at:</p>
                    <p>
                        <strong>Email:</strong> privacy@quantummint.net<br />
                        <strong>Address:</strong> Freetown, Sierra Leone
                    </p>
                </section>
            </div>

            <style>{`
        .privacy-policy-page {
          padding: 2rem;
          max-width: 900px;
          margin: 0 auto;
          line-height: 1.6;
        }

        .policy-container h1 {
          color: var(--primary);
          margin-bottom: 0.5rem;
        }

        .last-updated {
          color: #666;
          font-size: 0.9rem;
          margin-bottom: 2rem;
        }

        .policy-container section {
          margin-bottom: 2rem;
        }

        .policy-container h2 {
          color: var(--text);
          margin-bottom: 1rem;
          margin-top: 1.5rem;
        }

        .policy-container ul {
          margin-left: 1.5rem;
          margin-bottom: 1rem;
        }

        .policy-container li {
          margin-bottom: 0.5rem;
        }

        .policy-container p {
          margin-bottom: 1rem;
          color: var(--text-secondary);
        }
      `}</style>
        </div>
    );
};

export default PrivacyPolicy;
