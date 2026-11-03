const { DataTypes } = require('sequelize');

module.exports = (sequelize) => {
    const Award = sequelize.define('Award', {
        id: {
            type: DataTypes.UUID,
            defaultValue: DataTypes.UUIDV4,
            primaryKey: true
        },
        title: {
            type: DataTypes.STRING,
            allowNull: false
        },
        roleTarget: {
            type: DataTypes.ENUM('learner', 'seller', 'admin'),
            allowNull: false
        },
        description: {
            type: DataTypes.TEXT,
            allowNull: true
        },
        iconUrl: {
            type: DataTypes.STRING,
            allowNull: true
        },
        rewardAmount: {
            type: DataTypes.DECIMAL(15, 4),
            defaultValue: 0.0000
        }
    }, {
        timestamps: true
    });

    return Award;
};
