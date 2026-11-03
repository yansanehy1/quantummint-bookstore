const { DataTypes } = require('sequelize');

module.exports = (sequelize) => {
    const Transaction = sequelize.define('Transaction', {
        id: {
            type: DataTypes.UUID,
            defaultValue: DataTypes.UUIDV4,
            primaryKey: true
        },
        userId: {
            type: DataTypes.UUID,
            allowNull: false
        },
        walletId: {
            type: DataTypes.UUID,
            allowNull: true
        },
        // Strong FK reference to Book for escrow/PayG transactions.
        // Previously escrow lookups relied on a LIKE match against description
        // which is brittle: book titles can change, wildcards can leak matches,
        // and multiple escrows for the same title resolve to the wrong row.
        bookId: {
            type: DataTypes.UUID,
            allowNull: true,
            comment: 'Reference to Book when transaction relates to a specific title (escrow, payg deduction, purchase, refund)'
        },
        type: {
            type: DataTypes.ENUM(
                'deposit', 
                'purchase', 
                'withdrawal', 
                'referral_bonus', 
                'gift', 
                'admin_adjustment', 
                'refund',
                'payg_deduction',
                'escrow_lock',
                'escrow_refund',
                'creator_earning'
            ),
            allowNull: false
        },
        amount: {
            type: DataTypes.DECIMAL(15, 4),
            allowNull: false
        },
        currency: {
            type: DataTypes.ENUM('SLE', 'SLL', 'USD'),
            defaultValue: 'SLE'
        },
        paymentMethod: {
            type: DataTypes.ENUM('orange_money', 'afrimoney', 'qmoney', 'stripe'),
            allowNull: true
        },
        platformFee: {
            type: DataTypes.DECIMAL(10, 4),
            defaultValue: 0.0000
        },
        externalRef: {
            type: DataTypes.STRING,
            allowNull: true
        },
        phoneNumber: {
            type: DataTypes.STRING,
            allowNull: true
        },
        description: {
            type: DataTypes.STRING,
            allowNull: true
        },
        status: {
            type: DataTypes.ENUM('completed', 'pending', 'failed', 'processing'),
            defaultValue: 'pending'
        }
    }, {
        indexes: [
            // Performance + integrity indexes
            { fields: ['userId', 'type', 'createdAt'] },
            { fields: ['walletId', 'type', 'createdAt'] },
            { fields: ['bookId', 'userId', 'type'] },
            { fields: ['externalRef'], unique: false },
        ]
    });

    return Transaction;
};
