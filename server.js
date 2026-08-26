require('dotenv').config();
const express = require('express');
const cors = require('cors');
const bcrypt = require('bcrypt');
const jwt = require('jsonwebtoken');

// MongoDB Models
const connectDB = require('./database');
const User = require('./models/User');
const Team = require('./models/Team');
const Match = require('./models/Match');
const Schedule = require('./models/Schedule');
const Setting = require('./models/Setting');
const History = require('./models/History');

const app = express();
const PORT = process.env.PORT || 5000;
const JWT_SECRET = process.env.JWT_SECRET || 'super_secret_key_change_me_in_production';

// Middleware
app.use(cors());
app.use(express.json({ limit: '5mb' }));
app.use(express.urlencoded({ extended: true, limit: '5mb' }));

// Connect to MongoDB
connectDB().then(async () => {
  // Seed Database with Admins
  const admins = [
    { username: 'admin', password: 'admin123' },
    { username: 'Shadab11', password: 'Shadab@11' }
  ];

  for (const admin of admins) {
    const exists = await User.findOne({ username: { $regex: new RegExp(`^${admin.username}$`, 'i') } });
    if (!exists) {
      const hashedPassword = await bcrypt.hash(admin.password, 10);
      await User.create({ username: admin.username, password: hashedPassword, role: 'admin' });
      console.log(`Default admin ${admin.username} created.`);
    }
  }

  // Ensure default settings exist
  const statusSetting = await Setting.findOne({ key: 'league_status' });
  if (!statusSetting) await Setting.create({ key: 'league_status', value: 'active' });

  const nameSetting = await Setting.findOne({ key: 'league_name' });
  if (!nameSetting) await Setting.create({ key: 'league_name', value: 'eFootball Pro League' });
});

// Auth Middleware
const authenticateToken = (req, res, next) => {
  const authHeader = req.headers['authorization'];
  const token = authHeader && authHeader.split(' ')[1];
  
  if (!token) return res.status(401).json({ error: 'Access denied, token missing' });

  jwt.verify(token, JWT_SECRET, (err, user) => {
    if (err) return res.status(403).json({ error: 'Invalid or expired token' });
    req.user = user;
    next();
  });
};

const requireAdmin = (req, res, next) => {
  if (req.user.role !== 'admin') return res.status(403).json({ error: 'Admin access required' });
  next();
};

// --- AUTH & USERS ---
app.post('/api/login', async (req, res) => {
  try {
    const { username, password } = req.body;
    const user = await User.findOne({ username: { $regex: new RegExp(`^${username}$`, 'i') } });
    
    if (!user) return res.status(400).json({ error: 'Invalid credentials' });
    const match = await bcrypt.compare(password, user.password);
    if (!match) return res.status(400).json({ error: 'Invalid credentials' });

    const token = jwt.sign({ id: user._id, username: user.username, role: user.role }, JWT_SECRET, { expiresIn: '24h' });
    res.json({ token, role: user.role, username: user.username });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/admin/users', authenticateToken, requireAdmin, async (req, res) => {
  try {
    const { username, password } = req.body;
    if (!username || !password) return res.status(400).json({ error: 'Username and password required' });

    const existingUser = await User.findOne({ username: { $regex: new RegExp(`^${username}$`, 'i') } });
    if (existingUser) return res.status(400).json({ error: 'Username already taken' });

    const hashedPassword = await bcrypt.hash(password, 10);
    const newUser = await User.create({ username, password: hashedPassword, role: 'user' });

    res.json({ message: 'User created successfully', userId: newUser._id });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

app.get('/api/admin/users', authenticateToken, requireAdmin, async (req, res) => {
  try {
    const users = await User.find({ role: 'user' }).select('-password').sort({ createdAt: -1 });
    const result = users.map(u => {
      const obj = u.toObject();
      obj.id = obj._id;
      return obj;
    });
    res.json(result);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// --- SETTINGS & HISTORY ---
app.get('/api/settings', async (req, res) => {
  try {
    const settings = await Setting.find();
    const result = settings.reduce((acc, row) => ({ ...acc, [row.key]: row.value }), {});
    res.json(result);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/admin/settings/league_status', authenticateToken, requireAdmin, async (req, res) => {
  try {
    const { status } = req.body;
    if (status !== 'active' && status !== 'completed') {
      return res.status(400).json({ error: 'Invalid status' });
    }

    const currentSetting = await Setting.findOne({ key: 'league_status' });
    const currentStatus = currentSetting ? currentSetting.value : 'active';

    if (currentStatus === 'completed' && status === 'active') {
      const nameSetting = await Setting.findOne({ key: 'league_name' });
      const leagueName = nameSetting ? nameSetting.value : 'eFootball Pro League';
      
      // Find Top 2 Teams
      const topTeams = await Team.find().sort({ points: -1, goals_for: -1, _id: 1 }).limit(2);
      if (topTeams.length > 0) {
        const winner = topTeams[0];
        const runnerUp = topTeams.length > 1 ? topTeams[1] : null;

        await History.create({
          league_name: leagueName,
          winner_name: winner.name,
          winner_logo: winner.logo,
          points: winner.points,
          goals_for: winner.goals_for,
          goals_against: winner.goals_against,
          runner_up_name: runnerUp ? runnerUp.name : null,
          runner_up_logo: runnerUp ? runnerUp.logo : null
        });
      }

      await Match.deleteMany({});
      await Schedule.deleteMany({});
      await Team.updateMany({}, {
        $set: { played: 0, won: 0, draw: 0, lost: 0, goals_for: 0, goals_against: 0, points: 0 }
      });

      await Setting.updateOne({ key: 'league_status' }, { value: status }, { upsert: true });
      res.json({ message: 'New league started. History saved and stats reset.', status });
    } else {
      await Setting.updateOne({ key: 'league_status' }, { value: status }, { upsert: true });
      res.json({ message: 'League status updated successfully', status });
    }
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/admin/settings/league_name', authenticateToken, requireAdmin, async (req, res) => {
  try {
    const { name } = req.body;
    if (!name) return res.status(400).json({ error: 'League name required' });
    await Setting.updateOne({ key: 'league_name' }, { value: name }, { upsert: true });
    res.json({ message: 'League name updated successfully', name });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.get('/api/history', async (req, res) => {
  try {
    const history = await History.find().sort({ season_date: -1 });
    const result = history.map(h => {
      const obj = h.toObject();
      obj.id = obj._id;
      return obj;
    });
    res.json(result);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// --- TEAMS ---
app.get('/api/teams', async (req, res) => {
  try {
    const teams = await Team.find().sort({ points: -1, goals_for: -1, _id: 1 });
    // MongoDB sorting doesn't support complex arithmetic (goals_for - goals_against) directly in standard sort.
    // To sort by goal difference correctly, we use aggregation.
    const aggregatedTeams = await Team.aggregate([
      {
        $addFields: {
          goal_diff: { $subtract: ["$goals_for", "$goals_against"] }
        }
      },
      {
        $sort: { points: -1, goal_diff: -1, goals_for: -1 }
      }
    ]);
    // Replace id with _id for frontend compatibility if needed
    const result = aggregatedTeams.map(t => ({ ...t, id: t._id }));
    res.json(result);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.get('/api/admin/teams', authenticateToken, requireAdmin, async (req, res) => {
  try {
    const teams = await Team.find().populate('user_id', 'username').sort({ createdAt: -1 });
    const result = teams.map(t => {
      const obj = t.toObject();
      obj.id = obj._id;
      return obj;
    });
    res.json(result);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.put('/api/admin/teams/:id', authenticateToken, requireAdmin, async (req, res) => {
  try {
    const { name, logo } = req.body;
    if (!name || !logo) return res.status(400).json({ error: 'Name and logo required' });

    // Unique name check (case-insensitive)
    const existingName = await Team.findOne({ name: { $regex: new RegExp(`^${name}$`, 'i') }, _id: { $ne: req.params.id } });
    if (existingName) return res.status(400).json({ error: `Team name "${name}" is already taken.` });

    const team = await Team.findByIdAndUpdate(req.params.id, { name, logo }, { new: true });
    if (!team) return res.status(404).json({ error: 'Team not found' });
    
    res.json({ message: 'Team updated successfully', team });
  } catch (err) {
    if (err.code === 11000) return res.status(400).json({ error: 'Team name is already taken.' });
    res.status(500).json({ error: err.message });
  }
});

app.get('/api/user/teams', authenticateToken, async (req, res) => {
  try {
    const team = await Team.findOne({ user_id: req.user.id });
    if (team) {
      const result = team.toObject();
      result.id = result._id;
      return res.json({ team: result });
    }
    res.json({ team: null });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/user/teams', authenticateToken, async (req, res) => {
  try {
    const { name, logo } = req.body;
    if (!name || !logo) return res.status(400).json({ error: 'Name and logo required' });

    const statusSetting = await Setting.findOne({ key: 'league_status' });
    const isLeagueCompleted = statusSetting && statusSetting.value === 'completed';

    // Unique name check (case-insensitive done via index, but check manually for custom error)
    const existingName = await Team.findOne({ name: { $regex: new RegExp(`^${name}$`, 'i') }, user_id: { $ne: req.user.id } });
    if (existingName) return res.status(400).json({ error: `Team name "${name}" is already taken by another manager.` });

    const userTeam = await Team.findOne({ user_id: req.user.id });
    
    if (userTeam) {
      if (!isLeagueCompleted && req.user.role !== 'admin') {
        return res.status(403).json({ error: 'You cannot edit your team while the league is active.' });
      }
      userTeam.name = name;
      userTeam.logo = logo;
      await userTeam.save();
      res.json({ message: 'Team updated successfully' });
    } else {
      const newTeam = await Team.create({ user_id: req.user.id, name, logo });
      res.json({ message: 'Team created successfully', teamId: newTeam._id });
    }
  } catch (err) {
    if (err.code === 11000) return res.status(400).json({ error: 'Team name is already taken.' });
    res.status(500).json({ error: err.message });
  }
});

// --- MATCHES ---
app.post('/api/matches', authenticateToken, requireAdmin, async (req, res) => {
  try {
    const { team_a_id, team_b_id, score_a, score_b } = req.body;

    if (!team_a_id || !team_b_id || score_a === undefined || score_b === undefined) {
      return res.status(400).json({ error: 'Please provide all match details' });
    }

    await Match.create({ team_a_id, team_b_id, score_a, score_b });

    let points_a = 0, points_b = 0;
    let won_a = 0, won_b = 0;
    let draw_a = 0, draw_b = 0;
    let lost_a = 0, lost_b = 0;

    if (score_a > score_b) {
      points_a = 3; won_a = 1; lost_b = 1;
    } else if (score_b > score_a) {
      points_b = 3; won_b = 1; lost_a = 1;
    } else {
      points_a = 1; points_b = 1;
      draw_a = 1; draw_b = 1;
    }

    await Team.findByIdAndUpdate(team_a_id, {
      $inc: { played: 1, won: won_a, draw: draw_a, lost: lost_a, goals_for: score_a, goals_against: score_b, points: points_a }
    });

    await Team.findByIdAndUpdate(team_b_id, {
      $inc: { played: 1, won: won_b, draw: draw_b, lost: lost_b, goals_for: score_b, goals_against: score_a, points: points_b }
    });

    res.json({ message: 'Match added and points updated successfully' });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// --- SCHEDULE ---
app.get('/api/schedule', async (req, res) => {
  try {
    const schedules = await Schedule.find()
      .populate('team_a_id', 'name logo')
      .populate('team_b_id', 'name logo')
      .sort({ _id: 1 });
      
    const result = schedules.map(s => {
      const obj = s.toObject();
      obj.id = obj._id;
      return obj;
    });
    res.json(result);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/admin/schedule/generate', authenticateToken, requireAdmin, async (req, res) => {
  try {
    // Check if league is active
    const statusSetting = await Setting.findOne({ key: 'league_status' });
    if (statusSetting && statusSetting.value === 'completed') {
      return res.status(400).json({ error: 'Cannot generate schedule for a completed league.' });
    }

    const teams = await Team.find();
    if (teams.length < 2) {
      return res.status(400).json({ error: 'Not enough teams to generate a schedule.' });
    }

    // Clear existing unplayed schedule
    await Schedule.deleteMany({ is_played: false });

    const stadiums = ['West City Stadium', 'Lorema Stadium', 'Astariz Stadium', 'Konami Stadium', 'eFootball Arena'];
    let matches = [];
    let dateOffset = 0;

    // Polygon Round-Robin Generation
    let teamIds = teams.map(t => t._id);
    if (teamIds.length % 2 !== 0) {
      teamIds.push(null); // Dummy team for bye
    }
    const numRounds = teamIds.length - 1;
    const halfSize = teamIds.length / 2;
    
    const rounds = [];
    let currentTeamIds = [...teamIds];
    
    for (let round = 0; round < numRounds; round++) {
      let roundMatches = [];
      for (let i = 0; i < halfSize; i++) {
        const teamA = currentTeamIds[i];
        const teamB = currentTeamIds[currentTeamIds.length - 1 - i];
        
        if (teamA !== null && teamB !== null) {
          // Alternate home/away based on round to be fair
          if (round % 2 === 1 && i !== 0) {
            roundMatches.push({ teamA: teamB, teamB: teamA });
          } else {
            roundMatches.push({ teamA, teamB });
          }
        }
      }
      rounds.push(roundMatches);
      
      // Rotate array (keep first element fixed)
      currentTeamIds = [
        currentTeamIds[0],
        currentTeamIds[currentTeamIds.length - 1],
        ...currentTeamIds.slice(1, currentTeamIds.length - 1)
      ];
    }
    
    rounds.forEach(roundMatches => {
      roundMatches.forEach(match => {
        const d = new Date();
        d.setDate(d.getDate() + dateOffset);
        const monthNames = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
        const dateStr = `${monthNames[d.getMonth()]} ${d.getDate()}`;
        
        matches.push({
          team_a_id: match.teamA,
          team_b_id: match.teamB,
          date: dateStr,
          time: '06.00 PM',
          stadium: stadiums[Math.floor(Math.random() * stadiums.length)],
          is_played: false
        });
      });
      dateOffset++; // Ek din mein poori teams ke matches (1 round per day)
    });

    await Schedule.insertMany(matches);
    res.json({ message: `Successfully generated ${matches.length} matches!` });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/admin/schedule/mark_played', authenticateToken, requireAdmin, async (req, res) => {
  try {
    const { schedule_id, score_a, score_b } = req.body;
    if (!schedule_id || score_a === undefined || score_b === undefined) {
      return res.status(400).json({ error: 'Missing data' });
    }

    const schedule = await Schedule.findById(schedule_id);
    if (!schedule) return res.status(404).json({ error: 'Schedule not found' });
    if (schedule.is_played) return res.status(400).json({ error: 'Match already played' });

    // Submit as a regular match
    await Match.create({ team_a_id: schedule.team_a_id, team_b_id: schedule.team_b_id, score_a, score_b });

    let points_a = 0, points_b = 0, won_a = 0, won_b = 0, draw_a = 0, draw_b = 0, lost_a = 0, lost_b = 0;
    if (score_a > score_b) { points_a = 3; won_a = 1; lost_b = 1; } 
    else if (score_b > score_a) { points_b = 3; won_b = 1; lost_a = 1; } 
    else { points_a = 1; points_b = 1; draw_a = 1; draw_b = 1; }

    await Team.findByIdAndUpdate(schedule.team_a_id, {
      $inc: { played: 1, won: won_a, draw: draw_a, lost: lost_a, goals_for: score_a, goals_against: score_b, points: points_a }
    });
    await Team.findByIdAndUpdate(schedule.team_b_id, {
      $inc: { played: 1, won: won_b, draw: draw_b, lost: lost_b, goals_for: score_b, goals_against: score_a, points: points_b }
    });

    schedule.is_played = true;
    schedule.score_a = score_a;
    schedule.score_b = score_b;
    await schedule.save();

    res.json({ message: 'Match marked as played and points updated.' });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.put('/api/admin/schedule/:id', authenticateToken, requireAdmin, async (req, res) => {
  try {
    const { date, time } = req.body;
    if (!date) {
      return res.status(400).json({ error: 'Date is required.' });
    }

    const schedule = await Schedule.findById(req.params.id);
    if (!schedule) {
      return res.status(404).json({ error: 'Schedule not found' });
    }

    schedule.date = date;
    if (time) schedule.time = time;
    
    await schedule.save();

    res.json({ message: 'Schedule updated successfully', schedule });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.listen(PORT, () => {
  console.log(`Server is running on http://localhost:${PORT}`);
});
