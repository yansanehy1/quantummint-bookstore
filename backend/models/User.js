const { DataTypes } = require('sequelize');

module.exports = (sequelize) => {
    const User = sequelize.define('User', {
        id: {
            type: DataTypes.UUID,
            defaultValue: DataTypes.UUIDV4,
            primaryKey: true
        },
        email: {
            type: DataTypes.STRING,
            allowNull: false,
            unique: true,
            validate: {
                isEmail: true
            }
        },
        phoneNumber: {
            type: DataTypes.STRING,
            allowNull: true,
            unique: true
        },
        referralCode: {
            type: DataTypes.STRING(10),
            unique: true,
            allowNull: true
        },
        referredBy: {
            type: DataTypes.UUID,
            allowNull: true
        },
        password: {
            type: DataTypes.STRING,
            allowNull: false
        },
        name: {
            type: DataTypes.STRING,
            allowNull: false
        },
        fullName: {
            type: DataTypes.VIRTUAL,
            get() {
                return this.name;
            }
        },
        role: {
            type: DataTypes.ENUM('learner', 'seller', 'admin', 'support', 'org_admin', 'creator'),
            defaultValue: 'learner'
        },
        usdBalance: {
            type: DataTypes.DECIMAL(15, 2),
            defaultValue: 0.00
        },
        sllBalance: {
            type: DataTypes.DECIMAL(15, 2),
            defaultValue: 0.00
        },
        avatarUrl: {
            type: DataTypes.STRING,
            allowNull: true
        },
        cugId: {
            type: DataTypes.UUID,
            allowNull: true,
            comment: 'For B2B Close User Groups'
        },
        isVerified: {
            type: DataTypes.BOOLEAN,
            defaultValue: false
        },
        kycStatus: {
            type: DataTypes.ENUM('unverified', 'pending', 'approved', 'rejected'),
            defaultValue: 'unverified'
        },
        kycDocumentUrl: {
            type: DataTypes.STRING,
            allowNull: true
        },
        kycSubmittedAt: {
            type: DataTypes.DATE,
            allowNull: true
        },
        fcmToken: {
            type: DataTypes.STRING,
            allowNull: true
        }
    });

    return User;
};
