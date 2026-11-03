const { DataTypes } = require('sequelize');

module.exports = (sequelize) => {
    const Referral = sequelize.define('Referral', {
        id: {
            type: DataTypes.UUID,
            defaultValue: DataTypes.UUIDV4,
            primaryKey: true
        },
        referrerId: {
            type: DataTypes.UUID,
            allowNull: false
        },
        referredId: {
            type: DataTypes.UUID,
            allowNull: true
        },
        code: {
            type: DataTypes.STRING,
            allowNull: false
        },
        status: {
            type: DataTypes.ENUM('pending', 'completed', 'expired'),
            defaultValue: 'pending'
        },
        rewardAmount: {
            type: DataTypes.DECIMAL(15, 4),
            defaultValue: 5.0000 // 5 SLE as per PRD
        }
    });

    return Referral;
};
