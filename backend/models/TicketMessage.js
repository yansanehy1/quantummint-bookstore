const { DataTypes } = require('sequelize');

module.exports = (sequelize) => {
    const TicketMessage = sequelize.define('TicketMessage', {
        id: {
            type: DataTypes.UUID,
            defaultValue: DataTypes.UUIDV4,
            primaryKey: true
        },
        ticketId: {
            type: DataTypes.UUID,
            allowNull: false,
            references: {
                model: 'support_tickets',
                key: 'id'
            }
        },
        senderId: {
            type: DataTypes.UUID,
            allowNull: false,
            references: {
                model: 'Users',
                key: 'id'
            }
        },
        message: {
            type: DataTypes.TEXT,
            allowNull: false
        },
        attachmentUrl: {
            type: DataTypes.STRING,
            allowNull: true
        }
    }, {
        tableName: 'ticket_messages',
        timestamps: true,
        underscored: true
    });

    return TicketMessage;
};
