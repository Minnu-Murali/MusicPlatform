// createUser.js
const { sequelize, User } = require('./models');

(async () => {
  await sequelize.sync();
  if (!(await User.findOne({ where: { username: 'admin' } }))) {
    await User.create({ username: 'admin', email: 'admin@example.com', password: 'secret' });
    console.log('Admin user created');
  }
  process.exit();
})();
