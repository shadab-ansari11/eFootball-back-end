const mongoose = require('mongoose');
const bcrypt = require('bcrypt');
const User = require('./models/User');
const connectDB = require('./database');

async function createAdmin() {
  await connectDB();
  
  const username = 'Shadab11';
  const password = 'Shadab@11';
  
  try {
    const existingUser = await User.findOne({ username: { $regex: new RegExp(`^${username}$`, 'i') } });
    if (existingUser) {
      console.log(`Admin ${username} already exists.`);
      // Update password just in case
      existingUser.password = await bcrypt.hash(password, 10);
      existingUser.role = 'admin';
      await existingUser.save();
      console.log(`Admin ${username} password and role updated.`);
    } else {
      const hashedPassword = await bcrypt.hash(password, 10);
      await User.create({ username, password: hashedPassword, role: 'admin' });
      console.log(`Admin ${username} created successfully!`);
    }
  } catch (error) {
    console.error('Error creating admin:', error.message);
  } finally {
    mongoose.connection.close();
  }
}

createAdmin();
