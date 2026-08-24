const mongoose = require('mongoose');
const bcrypt = require('bcrypt');
const User = require('./models/User');
const Team = require('./models/Team');

const MONGO_URI = 'mongodb://localhost:27017/efootball';

const seedData = async () => {
  try {
    await mongoose.connect(MONGO_URI);
    console.log('Connected to MongoDB');

    // Clear existing data (optional, but good for clean testing)
    await User.deleteMany({ role: 'user' });
    await Team.deleteMany();
    console.log('Cleared existing users and teams');

    const hashedPassword = await bcrypt.hash('password123', 10);

    const teamsData = [
      { name: 'FC Barcelona', logo: '⚽' },
      { name: 'Real Madrid', logo: '⚽' },
      { name: 'Manchester United', logo: '⚽' },
      { name: 'Bayern Munich', logo: '⚽' },
      { name: 'Paris Saint-Germain', logo: '⚽' },
      { name: 'Juventus', logo: '⚽' },
      { name: 'Liverpool FC', logo: '⚽' },
      { name: 'Manchester City', logo: '⚽' },
      { name: 'Chelsea FC', logo: '⚽' },
      { name: 'Arsenal', logo: '⚽' },
      { name: 'AC Milan', logo: '⚽' },
      { name: 'Inter Milan', logo: '⚽' }
    ];

    for (let i = 0; i < 12; i++) {
      const username = `user${i + 1}`;
      
      const user = new User({
        username,
        password: hashedPassword,
        role: 'user'
      });
      await user.save();
      
      const team = new Team({
        user_id: user._id,
        name: teamsData[i].name,
        logo: teamsData[i].logo
      });
      await team.save();
      console.log(`Created User: ${username} and Team: ${teamsData[i].name}`);
    }

    console.log('Successfully seeded 12 users and 12 teams!');
    process.exit(0);
  } catch (error) {
    console.error('Error seeding data:', error);
    process.exit(1);
  }
};

seedData();
