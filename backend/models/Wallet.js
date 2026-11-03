const { DataTypes } = require('sequelize');

module.exports = (sequelize) => {
    const Wallet = sequelize.define('Wallet', {
        id: {
            type: DataTypes.UUID,
            defaultValue: DataTypes.UUIDV4,
            primaryKey: true
        },
        userId: {
            type: DataTypes.UUID,
            allowNull: false,
            unique: true
        },
        availableBalance: {
            type: DataTypes.DECIMAL(15, 4),
            defaultValue: 0.0000
        },
        escrowBalance: {
            type: DataTypes.DECIMAL(15, 4),
            defaultValue: 0.0000
        },
        currency: {
            type: DataTypes.ENUM('SLE', 'SLL', 'USD'),
            defaultValue: 'SLE'
        },
        status: {
            type: DataTypes.ENUM('active', 'frozen', 'closed'),
            defaultValue: 'active'
        }
    }, {
        timestamps: true
    });

    return Wallet;
};
