const { DataTypes } = require('sequelize');

module.exports = (sequelize) => {
    const PromoCode = sequelize.define('PromoCode', {
        id: {
            type: DataTypes.UUID,
            defaultValue: DataTypes.UUIDV4,
            primaryKey: true
        },
        code: {
            type: DataTypes.STRING,
            allowNull: false,
            unique: true
        },
        type: {
            type: DataTypes.ENUM('fixed', 'percentage'),
            defaultValue: 'fixed'
        },
        value: {
            type: DataTypes.DECIMAL(15, 4),
            allowNull: false
        },
        currency: {
            type: DataTypes.STRING,
            defaultValue: 'SLE'
        },
        maxUses: {
            type: DataTypes.INTEGER,
            defaultValue: 100
        },
        usedCount: {
            type: DataTypes.INTEGER,
            defaultValue: 0
        },
        expiryDate: {
            type: DataTypes.DATE,
            allowNull: true
        },
        isActive: {
            type: DataTypes.BOOLEAN,
            defaultValue: true
        },
        creatorId: {
            type: DataTypes.UUID,
            allowNull: true, // If linked to a specific creator for tracking
            references: {
                model: 'Users',
                key: 'id'
            }
        }
    });

    return PromoCode;
};
