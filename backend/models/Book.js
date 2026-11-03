const { DataTypes } = require('sequelize');

module.exports = (sequelize) => {
    const Book = sequelize.define('Book', {
        id: {
            type: DataTypes.UUID,
            defaultValue: DataTypes.UUIDV4,
            primaryKey: true
        },
        title: {
            type: DataTypes.STRING,
            allowNull: false
        },
        author: {
            type: DataTypes.STRING,
            allowNull: false
        },
        description: {
            type: DataTypes.TEXT,
            allowNull: true
        },
        priceUSD: {
            type: DataTypes.DECIMAL(10, 2),
            allowNull: false,
            defaultValue: 0.00
        },
        priceSLL: {
            type: DataTypes.DECIMAL(10, 2),
            allowNull: false,
            defaultValue: 0.00
        },
        pricePerMinute: {
            type: DataTypes.DECIMAL(10, 4),
            allowNull: false,
            defaultValue: 0.0500 // Example default 0.05 SLE/min
        },
        coverUrl: {
            type: DataTypes.STRING,
            allowNull: true
        },
        fileUrl: {
            type: DataTypes.STRING,
            allowNull: false
        },
        category: {
            type: DataTypes.STRING,
            allowNull: true
        },
        sellerId: {
            type: DataTypes.UUID,
            allowNull: true
        },
        creatorId: {
            type: DataTypes.VIRTUAL,
            get() {
                return this.sellerId;
            }
        },
        educationLevel: {
            type: DataTypes.ENUM('JSS', 'SSS', 'College', 'University', 'Adult Education', 'General'),
            defaultValue: 'General'
        },
        hasAudio: {
            type: DataTypes.BOOLEAN,
            defaultValue: false
        },
        audioUrl: {
            type: DataTypes.STRING,
            allowNull: true
        },
        voiceId: {
            type: DataTypes.STRING,
            allowNull: true
        },
        durationSeconds: {
            type: DataTypes.INTEGER,
            defaultValue: 0
        },
        isSTEM: {
            type: DataTypes.BOOLEAN,
            defaultValue: false
        },
        hasVideo: {
            type: DataTypes.BOOLEAN,
            defaultValue: false
        },
        videoUrl: {
            type: DataTypes.STRING,
            allowNull: true
        },
        videoMetadata: {
            type: DataTypes.JSONB,
            defaultValue: {}
        },
        videoStatus: {
            type: DataTypes.ENUM('none', 'pending', 'processing', 'completed', 'failed'),
            defaultValue: 'none'
        },
        status: {
            type: DataTypes.ENUM('draft', 'pending', 'published', 'processing'),
            defaultValue: 'pending'
        },
        rejectionReason: {
            type: DataTypes.TEXT,
            allowNull: true
        },
        difficulty_level: {
            type: DataTypes.STRING,
            allowNull: true
        }
    });

    return Book;
};
