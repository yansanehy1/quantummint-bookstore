const { DataTypes } = require('sequelize');

module.exports = (sequelize) => {
    const Organization = sequelize.define('Organization', {
        id: {
            type: DataTypes.UUID,
            defaultValue: DataTypes.UUIDV4,
            primaryKey: true
        },
        name: {
            type: DataTypes.STRING,
            allowNull: false
        },
        contactEmail: {
            type: DataTypes.STRING,
            allowNull: true,
            validate: {
                isEmail: true
            }
        },
        metadata: {
            type: DataTypes.JSONB,
            allowNull: true
        }
    }, {
        timestamps: true
    });

    return Organization;
};
