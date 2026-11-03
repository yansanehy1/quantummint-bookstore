const admin = require('firebase-admin');
const { User } = require('../models');
const { main: logger } = require('../utils/logger');
const path = require('path');
const fs = require('fs');

// Initialize Firebase (Safely handle missing config for dev/test)
const serviceAccountPath = path.join(process.cwd(), 'backend/config/firebase-service-account.json');

if (fs.existsSync(serviceAccountPath)) {
    try {
        const serviceAccount = require(serviceAccountPath);
        admin.initializeApp({
            credential: admin.credential.cert(serviceAccount)
        });
        logger.info('[NotificationService] Firebase Admin initialized successfully.');
    } catch (error) {
        logger.error('[NotificationService] Error initializing Firebase Admin:', error);
    }
} else {
    logger.warn('[NotificationService] Firebase service account file not found. Notifications will be logged but not sent.');
}

/**
 * Sends a push notification to a specific user.
 * @param {string} userId - The UUID of the user in your database.
 * @param {string} title - Notification Title.
 * @param {string} body - Notification Body.
 * @param {object} data - Optional hidden data payload (e.g., { ticketId: "123" }).
 */
async function sendPushNotification(userId, title, body, data = {}) {
    try {
        const user = await User.findByPk(userId, { attributes: ['id', 'fcmToken'] });
        
        if (!user || !user.fcmToken) {
            logger.info(`[NotificationService] User ${userId} has no FCM token. Skipping notification.`);
            return;
        }

        // 2. Construct the message
        const message = {
            notification: { title, body },
            data: data,
            token: user.fcmToken
        };

        // 3. Send via Firebase
        if (admin.apps.length > 0) {
            const response = await admin.messaging().send(message);
            logger.info('[NotificationService] Successfully sent message:', response);
        } else {
            logger.info(`[NotificationService] [DRY-RUN] To: ${userId}, Title: ${title}, Body: ${body}`);
        }
    } catch (error) {
        logger.error('[NotificationService] Error sending push notification:', error);
    }
}

module.exports = { sendPushNotification };
