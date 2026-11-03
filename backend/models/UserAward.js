const { DataTypes } = require('sequelize');

module.exports = (sequelize) => {
    const UserAward = sequelize.define('UserAward', {
        id: {
            type: DataTypes.UUID,
            defaultValue: DataTypes.UUIDV4,
            primaryKey: true
        },
        userId: {
            type: DataTypes.UUID,
            allowNull: false
        },
        awardId: {
            type: DataTypes.UUID,
            allowNull: false
        },
        unlockedAt: {
            type: DataTypes.DATE,
            defaultValue: DataTypes.NOW
        }
    }, {
        timestamps: true,
        indexes: [
            {
                unique: true,
                fields: ['userId', 'awardId']
            }
        ]
    });

    return UserAward;
};
