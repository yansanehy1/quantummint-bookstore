const bcrypt = require('bcryptjs');
const { createSequelize } = require('../config/database');
const modelsInit = require('../models');

async function seed() {
    const sequelize = createSequelize();
    const { User } = modelsInit(sequelize);

    await sequelize.authenticate();
    console.log('Connected to database.');

    const passwordHash = await bcrypt.hash('password123', 10);

    const users = [
        {
            id: 'admin-1',
            email: 'admin@quantummint.net',
            password: passwordHash,
            name: 'System Admin',
            role: 'admin',
            usdBalance: 1000,
            sllBalance: 1000000,
            isVerified: true
        },
        {
            id: 'learner-1',
            email: 'learner@quantummint.net',
            password: passwordHash,
            name: 'Quantum Learner',
            role: 'learner',
            usdBalance: 50,
            sllBalance: 50000,
            isVerified: true
        },
        {
            id: 'creator-1',
            email: 'creator@quantummint.net',
            password: passwordHash,
            name: 'Sarah Creator',
            role: 'seller',
            usdBalance: 150,
            sllBalance: 150000,
            isVerified: true
        }
    ];

    for (const userData of users) {
        const [user, created] = await User.findOrCreate({
            where: { email: userData.email },
            defaults: userData
        });

        if (created) {
            console.log(`Created user: ${userData.email}`);
        } else {
            console.log(`User already exists: ${userData.email}. Updating password...`);
            user.password = passwordHash;
            await user.save();
        }
    }

    console.log('Seeding complete.');
    await sequelize.close();
}

seed().catch(err => {
    console.error('Seeding failed:', err);
    process.exit(1);
});
