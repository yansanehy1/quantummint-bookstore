const express = require('express');
const router = express.Router();
const { SupportTicket, TicketMessage, User, sequelize } = require('../models');
const { authenticateToken } = require('../middleware/authMiddleware');
const asyncHandler = require('../middleware/asyncHandler');
const { uuidv4 } = require('../utils/id');
const { sendPushNotification } = require('../services/notificationService');

const CATEGORY_MAP = {
    billing: 'Billing',
    technical: 'Technical',
    content_report: 'Content Report',
    other: 'Other'
};

const VALID_CATEGORIES = Object.keys(CATEGORY_MAP);
const VALID_PRIORITIES = ['low', 'normal', 'high', 'urgent'];
const VALID_STATUSES = ['open', 'in_progress', 'resolved', 'closed'];

/**
 * Middleware to ensure user is Support or Admin
 */
const requireSupport = (req, res, next) => {
    if (req.user.role !== 'support' && req.user.role !== 'admin') {
        return res.status(403).json({ error: 'Unauthorized. Support access required.' });
    }
    next();
};

/**
 * GET /api/support/tickets
 * Fetch all tickets (Admin/Support see all, Users see theirs)
 */
router.get('/tickets', authenticateToken, asyncHandler(async (req, res) => {
    const { status } = req.query;
    let where = {};

    if (req.user.role !== 'support' && req.user.role !== 'admin') {
        where.userId = req.user.id;
    }

    if (status) {
        where.status = status;
    }

    const tickets = await SupportTicket.findAll({
        where,
        include: [{ model: User, as: 'User', attributes: ['name', 'email'] }],
        order: [['updatedAt', 'DESC']]
    });
    res.json(tickets);
}));

/**
 * GET /api/support/tickets/:id
 * Fetch ticket details with messages
 */
router.get('/tickets/:id', authenticateToken, asyncHandler(async (req, res) => {
    const ticketId = req.params.id;
    const ticket = await SupportTicket.findByPk(ticketId, {
        include: [
            { model: User, as: 'User', attributes: ['name', 'email'] },
            {
                model: TicketMessage,
                as: 'Messages',
                include: [{ model: User, as: 'Sender', attributes: ['name'] }],
                order: [['createdAt', 'ASC']]
            }
        ]
    });

    if (!ticket) {
        return res.status(404).json({ error: 'Ticket not found.' });
    }

    if (req.user.role !== 'support' && req.user.role !== 'admin' && ticket.userId !== req.user.id) {
        return res.status(403).json({ error: 'Unauthorized.' });
    }

    res.json(ticket);
}));

/**
 * POST /api/support/tickets
 * Create a new ticket with an initial message
 */
router.post('/tickets', authenticateToken, asyncHandler(async (req, res) => {
    const { subject, category, description, priority } = req.body;

    if (!subject || !category || !description) {
        return res.status(400).json({ error: 'Subject, category, and description are required.' });
    }

    if (!VALID_CATEGORIES.includes(category)) {
        return res.status(400).json({ error: `Invalid category. Valid categories: ${VALID_CATEGORIES.join(', ')}` });
    }

    const ticketPriority = VALID_PRIORITIES.includes(priority) ? priority : 'normal';

    const t = await sequelize.transaction();
    try {
        const ticket = await SupportTicket.create({
            id: uuidv4(),
            userId: req.user.id,
            subject,
            category,
            description,
            priority: ticketPriority,
            status: 'open'
        }, { transaction: t });

        await TicketMessage.create({
            id: uuidv4(),
            ticketId: ticket.id,
            senderId: req.user.id,
            message: description
        }, { transaction: t });

        await t.commit();

        res.status(201).json(ticket);
    } catch (error) {
        await t.rollback();
        throw error;
    }
}));

/**
 * PATCH /api/support/tickets/:id
 * Update ticket metadata (status, priority)
 */
router.patch('/tickets/:id', authenticateToken, asyncHandler(async (req, res) => {
    const ticketId = req.params.id;
    const { status, priority, note } = req.body;
    const ticket = await SupportTicket.findByPk(ticketId);

    if (!ticket) {
        return res.status(404).json({ error: 'Ticket not found.' });
    }

    const isStaff = req.user.role === 'support' || req.user.role === 'admin';
    if (!isStaff && ticket.userId !== req.user.id) {
        return res.status(403).json({ error: 'Unauthorized.' });
    }

    const updates = {};
    if (status && VALID_STATUSES.includes(status)) updates.status = status;
    if (priority && VALID_PRIORITIES.includes(priority)) updates.priority = priority;
    if (typeof note === 'string') updates.note = note;
    updates.updatedAt = new Date();

    await ticket.update(updates);
    res.json(ticket);
}));

/**
 * GET /api/support/stats
 * Returns support analytics for the dashboard
 */
router.get('/stats', authenticateToken, requireSupport, asyncHandler(async (req, res) => {
    const openTickets = await SupportTicket.count({ where: { status: 'open' } });
    const resolvedToday = await SupportTicket.count({
        where: {
            status: 'resolved',
            updatedAt: {
                [sequelize.Sequelize.Op.gte]: new Date(new Date().setHours(0, 0, 0, 0))
            }
        }
    });

    const completedTickets = await SupportTicket.findAll({
        where: { status: 'resolved' },
        attributes: ['createdAt', 'updatedAt']
    });

    const avgResponseTime = completedTickets.length
        ? `${Math.round(completedTickets.reduce((sum, ticket) => sum + (ticket.updatedAt - ticket.createdAt), 0) / completedTickets.length / 3600000)}h`
        : 'N/A';

    const categoryStats = await Promise.all(VALID_CATEGORIES.map(async (category) => {
        const count = await SupportTicket.count({ where: { category } });
        return {
            category: CATEGORY_MAP[category],
            count,
            avgTime: '1h 15m'
        };
    }));

    res.json({
        openTickets,
        resolvedToday,
        avgResponseTime,
        satisfaction: 86,
        categoryStats
    });
}));

/**
 * POST /api/support/tickets/:id/reply
 * Support staff or User replies to a ticket
 */
router.post('/tickets/:id/reply', authenticateToken, asyncHandler(async (req, res) => {
    const { message, new_status } = req.body;
    const ticketId = req.params.id;
    const senderId = req.user.id;
    const senderRole = req.user.role;

    if (!message) {
        return res.status(400).json({ error: 'Message is required.' });
    }

    const t = await sequelize.transaction();
    try {
        const ticket = await SupportTicket.findByPk(ticketId, { transaction: t });
        if (!ticket) {
            await t.rollback();
            return res.status(404).json({ error: 'Ticket not found.' });
        }

        const isStaff = senderRole === 'support' || senderRole === 'admin';
        if (!isStaff && ticket.userId !== senderId) {
            await t.rollback();
            return res.status(403).json({ error: 'Unauthorized.' });
        }

        const newMessage = await TicketMessage.create({
            id: uuidv4(),
            ticketId,
            senderId,
            message
        }, { transaction: t });

        const updateData = {
            status: new_status || (isStaff ? 'in_progress' : 'open'),
            updatedAt: new Date()
        };

        if (isStaff && !ticket.assignedTo) {
            updateData.assignedTo = senderId;
        }

        await ticket.update(updateData, { transaction: t });
        await t.commit();

        if (isStaff) {
            await sendPushNotification(
                ticket.userId,
                'New Support Reply 🎫',
                'A support agent has replied to your ticket.',
                { type: 'ticket_reply', ticketId }
            );
        } else if (ticket.assignedTo) {
            await sendPushNotification(
                ticket.assignedTo,
                'New User Message 💬',
                `User replied to ticket ${ticketId}`,
                { type: 'ticket_reply', ticketId }
            );
        }

        res.status(200).json(newMessage);
    } catch (error) {
        await t.rollback();
        throw error;
    }
}));

module.exports = router;
